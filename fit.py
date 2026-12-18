import json
from pathlib import Path

import cv2
import numpy as np

from backend.head import score


def iou(a, b):
    lo = np.maximum(a[:, None, :2] - a[:, None, 2:] / 2, b[:, :2] - b[:, 2:] / 2)
    hi = np.minimum(a[:, None, :2] + a[:, None, 2:] / 2, b[:, :2] + b[:, 2:] / 2)
    area = np.maximum(0, hi - lo).prod(2)
    return area / (a[:, None, 2:].prod(2) + b[:, 2:].prod(1) - area + 1e-9)


def samples(split):
    for p in sorted(Path("instance/features").glob(split + "-*.npz")):
        with np.load(p) as d:
            yield d["raw"], d["features"], d["gt"]


def metrics(data, head):
    tp = fp = fn = 0
    for r, x, g in data:
        pred = score(r, x, head)
        keep = pred[4] >= head["threshold"]
        bb = pred[:4, keep].T
        xy = bb.copy()
        xy[:, :2] -= xy[:, 2:] / 2
        ids = cv2.dnn.NMSBoxes(xy.tolist(), pred[4, keep].tolist(), 0.0, 0.45)
        overlaps = iou(bb, g)
        used = set()
        for i in ids:
            match = next(
                (
                    j
                    for j in np.argsort(-overlaps[i])
                    if overlaps[i, j] >= 0.5 and j not in used
                ),
                None,
            )
            if match is not None:
                used.add(match)
        tp += len(used)
        fp += len(ids) - len(used)
        fn += len(g) - len(used)
    return dict(
        images=len(data),
        tp=tp,
        fp=fp,
        fn=fn,
        precision=round(tp / max(1, tp + fp), 4),
        recall=round(tp / max(1, tp + fn), 4),
        f1=round(2 * tp / max(1, 2 * tp + fp + fn), 4),
    )


def fit():
    train = list(samples("train"))
    tune = list(samples("tune"))
    assert len(train) > 300 and len(tune) > 40
    x = np.vstack([x for r, x, g in train])
    x = np.column_stack([x, np.ones(len(x))])
    p = np.clip(np.concatenate([r[4] for r, x, g in train]), 1e-6, 0.999999)
    prior = np.log(p / (1 - p))
    y = np.concatenate(
        [iou(r[:4].T, g).max(axis=1, initial=0) >= 0.5 for r, x, g in train]
    )
    print(len(train), len(tune), len(x), y.sum(), flush=True)
    b = np.zeros(65)
    m = v = 0
    options = []
    for step in range(1, 201):
        probs = 1 / (1 + np.exp(-np.clip(prior + x @ b, -40, 40)))
        grad = x.T @ (probs - y) / len(y) + 0.003 * b
        m = 0.9 * m + 0.1 * grad
        v = 0.999 * v + 0.001 * grad**2
        b -= 0.012 * (m / (1 - 0.9**step)) / (np.sqrt(v / (1 - 0.999**step)) + 1e-8)
        if step in [10, 30, 80, 200]:
            for threshold in [
                0.10,
                0.15,
                0.2,
                0.25,
                0.3,
                0.35,
                0.4,
                0.45,
                0.5,
                0.55,
                0.6,
                0.65,
                0.7,
            ]:
                h = dict(
                    weights=b[:64].tolist(),
                    bias=float(b[-1]),
                    threshold=threshold,
                    steps=step,
                )
                options.append((metrics(tune, h)["f1"], h))
    best = max(options, key=lambda x: x[0])[1]
    baseline = dict(weights=[0] * 64, bias=0, threshold=0.35)
    test = list(samples("test"))
    assert len(test) > 100
    stats = dict(
        train=len(train),
        tune=len(tune),
        step=best["steps"],
        threshold=best["threshold"],
        baseline=metrics(test, baseline),
        trained=metrics(test, best),
    )
    print(stats)
    Path("backend/head.json").write_text(json.dumps(best, indent=2) + "\n")
    Path("metrics.json").write_text(json.dumps(stats, indent=2) + "\n")


if __name__ == "__main__":
    fit()

"""Features from the three frozen YOLO classification scales."""

import numpy as np


def forward(net):
    names = [
        f"onnx_node!/model.23/cv3.{i}/cv3.{i}.1/cv3.{i}.1.1/act/Mul" for i in range(3)
    ]
    out, *levels = net.forward(list(net.getUnconnectedOutLayersNames()) + names)
    features = np.concatenate([f.reshape(64, -1) for f in levels], axis=1).T
    keep = (out[0, 4] > 0.002) & (out[0, 4] > out[0, 5])
    return out[0, :, keep].T.copy(), features[keep].copy()


def score(raw, features, head):
    output = raw.copy()
    p = np.clip(raw[4], 1e-6, 1 - 1e-6)
    logits = (
        np.log(p / (1 - p))
        + features @ np.asarray(head["weights"], dtype=np.float32)
        + head["bias"]
    )
    output[4] = 1 / (1 + np.exp(-np.clip(logits, -40, 40)))
    return output

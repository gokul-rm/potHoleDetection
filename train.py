"""Run from the repository root with the verified ONNX backbone installed."""

import hashlib
import zipfile
from pathlib import Path

import cv2
import numpy as np
import requests

from backend.detector import DIGEST, MODEL
from backend.head import forward

URL = "https://huggingface.co/datasets/rupesh002/pothole-detection-dataset/resolve/0f6d3b29297ef32e1f7d6f13928de053dbf4aefa/pothole_dataset.zip"
ARCHIVE = Path("instance/data.zip")
SHA = "959b10b040c7f4b33b2a731fe44b3c300996b0618df60dc15b4710d1e5abf65a"


def extract():
    if not ARCHIVE.exists():
        r = requests.get(URL, timeout=180)
        r.raise_for_status()
        ARCHIVE.write_bytes(r.content)
    if (
        hashlib.sha256(ARCHIVE.read_bytes()).hexdigest() != SHA
        or hashlib.sha256(MODEL.read_bytes()).hexdigest() != DIGEST
    ):
        raise ValueError("Unexpected data or model checksum")
    cv2.setNumThreads(3)
    net = cv2.dnn.readNetFromONNX(str(MODEL))
    seen = set()
    with zipfile.ZipFile(ARCHIVE) as z:
        paths = sorted(f for f in z.namelist() if f.endswith(".jpg"))
        for i, f in enumerate(paths):
            image = cv2.imdecode(np.frombuffer(z.read(f), np.uint8), 1)
            digest = hashlib.sha256(image.tobytes()).digest()
            if digest in seen:
                continue
            seen.add(digest)
            h, w = image.shape[:2]
            scale = 320 / max(h, w)
            wh = np.rint(np.array([w, h]) * scale).astype(int)
            x, y = (320 - wh) // 2
            padded = np.full((320, 320, 3), 114, np.uint8)
            padded[y : y + wh[1], x : x + wh[0]] = cv2.resize(image, tuple(wh))
            net.setInput(cv2.dnn.blobFromImage(padded, 1 / 255, swapRB=True))
            raw, features = forward(net)
            lines = (
                z.read(f.replace("/images/", "/labels/")[:-4] + ".txt")
                .decode()
                .splitlines()
            )
            if any(
                len(l.split()) != 5 or not l.startswith("0 ")
                for l in lines
                if l.strip()
            ):
                continue
            gt = np.array(
                [list(map(float, l.split()[1:])) for l in lines if l.strip()]
            ).reshape(-1, 4)
            gt = gt * [w * scale, h * scale, w * scale, h * scale] + [x, y, 0, 0]
            split = (
                "test" if "/valid/" in f else ("tune" if digest[0] < 40 else "train")
            )
            np.savez(
                Path("instance/features") / f"{split}-{i}.npz",
                raw=raw,
                features=features,
                gt=gt,
            )
            if i % 100 == 0:
                print(i, flush=True)


if __name__ == "__main__":
    Path("instance/features").mkdir(exist_ok=True)
    extract()

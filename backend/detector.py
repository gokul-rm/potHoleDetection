"""YOLO11n inference via OpenCV DNN. Only class 0 denotes a pothole."""

import json
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from threading import Lock

import cv2
import numpy as np
import requests
from PIL import Image, ImageOps, UnidentifiedImageError

from .head import forward, score

ROOT = Path(__file__).resolve().parents[1]
MODEL = ROOT / "instance/pothole.onnx"
URL = (
    "https://huggingface.co/tahaUgan/pothole-yolo11n/resolve/"
    "5cc2892b1366ca3c70d4ef4b13f1a940dddb2cc5/pothole2v_320.onnx"
)
DIGEST = "c91b4211d06c915ae94519de9def87461703d612569d3ce239bf69bd7baa8c26"
SIZE = 320


def download():
    response = requests.get(URL, timeout=(10, 90))
    response.raise_for_status()
    if sha256(response.content).hexdigest() != DIGEST:
        raise RuntimeError("Unexpected model checksum. No files changed.")
    MODEL.parent.mkdir(exist_ok=True)
    temp = MODEL.with_suffix(".part")
    temp.write_bytes(response.content)
    temp.replace(MODEL)


def decode(stream):
    """Validate before allocating pixels. Re-encode to strip names and EXIF."""
    try:
        with Image.open(stream, formats=["JPEG", "PNG", "WEBP"]) as im:
            if im.width * im.height > 24_000_000 or min(im.size) < 32:
                raise ValueError("Choose a photo between 32 px per side and 24 MP.")
            im.thumbnail((1600, 1600))
            image = ImageOps.exif_transpose(im).convert("RGB")
            out = BytesIO()
            image.save(out, "JPEG", quality=88)
            return np.array(image), out.getvalue()
    except (
        UnidentifiedImageError,
        OSError,
        Image.DecompressionBombError,
        SyntaxError,
    ) as exc:
        raise ValueError("Choose a valid JPEG, PNG or WebP photo.") from exc


def boxes(output, width, height, scale, left, top, threshold):
    candidates, scores = [], []
    for cx, cy, w, h, pothole, manhole in output[0].T:
        if pothole < threshold or manhole >= pothole:
            continue
        x1 = max(0, int((cx - w / 2 - left) / scale))
        y1 = max(0, int((cy - h / 2 - top) / scale))
        x2 = min(width, int((cx + w / 2 - left) / scale))
        y2 = min(height, int((cy + h / 2 - top) / scale))
        if x2 > x1 and y2 > y1:
            candidates.append([x1, y1, x2 - x1, y2 - y1])
            scores.append(float(pothole))
    result = []
    for i in cv2.dnn.NMSBoxes(candidates, scores, 0.0, 0.45):
        x, y, w, h = candidates[i]
        result.append(
            {
                "x": x / width,
                "y": y / height,
                "w": w / width,
                "h": h / height,
                "confidence": round(scores[i], 4),
            }
        )
    return result


class Detector:
    def __init__(self, path=MODEL, threshold=None):
        self.path = path
        self.head = json.loads(Path(__file__).with_name("head.json").read_text())
        self.threshold = self.head["threshold"] if threshold is None else threshold
        self.net = None
        self.lock = Lock()

    def predict(self, rgb):
        height, width = rgb.shape[:2]
        scale = SIZE / max(width, height)
        w, h = max(1, round(width * scale)), max(1, round(height * scale))
        left, top = (SIZE - w) // 2, (SIZE - h) // 2
        padded = np.full((SIZE, SIZE, 3), 114, dtype=np.uint8)
        padded[top : top + h, left : left + w] = cv2.resize(rgb, (w, h))
        with self.lock:
            if self.net is None:
                if (
                    not self.path.exists()
                    or sha256(self.path.read_bytes()).hexdigest() != DIGEST
                ):
                    raise RuntimeError(
                        "Detector unavailable. Run python -m backend model."
                    )
                self.net = cv2.dnn.readNetFromONNX(str(self.path))
            self.net.setInput(cv2.dnn.blobFromImage(padded, 1.0 / 255))
            raw, features = forward(self.net)
            output = score(raw, features, self.head)[None]
            output[0, 5] = 0  # Manhole candidates were removed before rescoring.
        return boxes(output, width, height, scale, left, top, self.threshold)

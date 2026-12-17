"""Offline video review or opt-in, GPS-tagged upload for a fixed road segment."""

import argparse
import json
import math
import time
from functools import reduce
from getpass import getpass
from operator import xor
from pathlib import Path
from urllib.parse import urlparse

import cv2
import requests
import serial

from . import regions
from .detector import Detector


def gga(sentence):
    """Accept only checksum-valid GGA with a current position fix."""
    try:
        body, check = sentence.strip().removeprefix("$").split("*")
        if reduce(xor, body.encode(), 0) != int(check, 16):
            return None
        fields = body.split(",")
        if fields[0] not in ("GPGGA", "GNGGA") or int(fields[6]) not in (1, 2, 4, 5):
            return None
        coords = []
        for i, hemispheres, limit in ((2, ("N", "S"), 90), (4, ("E", "W"), 180)):
            degrees, minutes = divmod(float(fields[i]), 100)
            value = degrees + minutes / 60
            if not (0 <= minutes < 60 and 0 <= value <= limit):
                return None
            coords.append(value * (1, -1)[hemispheres.index(fields[i + 1])])
        return tuple(coords)
    except (ValueError, IndexError):
        return None


def distance(a, b):
    lat1, lon1, lat2, lon2 = map(math.radians, (*a, *b))
    h = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    )
    return 12742000 * math.asin(math.sqrt(min(1, h)))


def get_fix(port):
    port.reset_input_buffer()
    deadline = time.monotonic() + 2.5
    while time.monotonic() < deadline:
        fix = gga(port.readline().decode("ascii", errors="ignore"))
        if fix:
            return fix
    return None


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", help="Local video filename or camera index, e.g. 0")
    parser.add_argument("--stride", type=int, default=10)
    parser.add_argument("--output", type=Path, default=Path("instance/survey.jsonl"))
    location = parser.add_mutually_exclusive_group()
    location.add_argument("--gps", help="Serial GPS port for live cameras")
    location.add_argument("--coords", nargs=2, type=float, metavar=("LAT", "LNG"))
    parser.add_argument("--baud", type=int, default=9600)
    parser.add_argument("--submit", help="API origin, e.g. http://127.0.0.1:4000")
    parser.add_argument("--email")
    parser.add_argument("--district", choices=regions["districts"])
    parser.add_argument("--authority", choices=regions["authorities"])
    parser.add_argument("--area")
    parser.add_argument("--road")
    parser.add_argument("--severity", type=int, choices=range(1, 6))
    args = parser.parse_args()
    camera = args.source.isdecimal()
    if not camera and not Path(args.source).is_file():
        parser.error("Choose a camera index or local video.")
    if args.stride < 1 or (args.gps and not camera):
        parser.error("Use a positive stride and live GPS only with a camera.")
    if args.coords and not (
        -90 <= args.coords[0] <= 90 and -180 <= args.coords[1] <= 180
    ):
        parser.error("Invalid coordinates.")
    client = requests.Session()
    if args.submit:
        url = urlparse(args.submit)
        if url.scheme != "https" and not (
            url.scheme == "http" and url.hostname in ("localhost", "127.0.0.1")
        ):
            parser.error("Use HTTPS outside localhost.")
        if not all(
            (
                args.email,
                args.district,
                args.authority,
                args.area,
                args.road,
                args.severity,
                args.coords or args.gps,
            )
        ):
            parser.error(
                "Submission requires an email, location, road, area, district, authority and severity."
            )
        api = args.submit.rstrip("/") + "/api"
        response = client.post(
            api + "/auth/login",
            json={"email": args.email, "password": getpass()},
            timeout=15,
            allow_redirects=False,
        )
        response.raise_for_status()
        client.headers.update(Authorization="Bearer " + response.json()["token"])
    capture = cv2.VideoCapture(int(args.source) if camera else args.source)
    port = None
    sent = []
    model = Detector()
    try:
        if not capture.isOpened():
            parser.error("Could not open camera or video.")
        if args.gps:
            port = serial.Serial(args.gps, args.baud, timeout=0.5)
        args.output.parent.mkdir(exist_ok=True, parents=True)
        index = 0
        with args.output.open("x", encoding="utf8") as log:
            while True:
                ok, frame = capture.read()
                if not ok:
                    if not index or camera:
                        raise RuntimeError("Camera disconnected or video unreadable.")
                    break
                index += 1
                if (index - 1) % args.stride:
                    continue
                detections = model.predict(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
                if not detections:
                    continue
                fix = get_fix(port) if port else args.coords
                row = {"frame": index, "position": fix, "boxes": detections}
                print(json.dumps(row), file=log, flush=True)
                if (
                    args.submit
                    and fix
                    and all(distance(fix, prev) >= 15 for prev in sent)
                ):
                    photo = cv2.imencode(".jpg", frame)[1].tobytes()
                    response = client.post(
                        api + "/potholes",
                        timeout=30,
                        files={"photo": ("frame.jpg", photo, "image/jpeg")},
                        data={
                            "road": args.road,
                            "area": args.area,
                            "district": args.district,
                            "authority": args.authority,
                            "severity": args.severity,
                            "lat": fix[0],
                            "lng": fix[1],
                        },
                    )
                    if response.status_code == 422:
                        continue
                    response.raise_for_status()
                    sent.append(fix)
                    print("Created report", response.json()["id"])
        print(f"Reviewed {index} frames. Uploaded {len(sent)} reports.")
    finally:
        capture.release()
        if port:
            port.close()
        if args.submit:
            client.post(api + "/logout", timeout=10)
        client.close()


if __name__ == "__main__":
    run()

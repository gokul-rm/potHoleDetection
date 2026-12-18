# Namma Road

Report potholes in Tamil Nadu, review computer vision detections and track repairs. This repository contains a React and TypeScript dashboard, a Flask API, and an OpenCV command-line tool for camera and video surveys.

A citizen submits a photo, location and severity estimate. The server runs YOLO11n, stores the evidence and routes the report by district and road authority. An officer can start work and close the report with a repair photo and notes. Citizens can see the result.

## Run locally

On Windows with Python and Node installed, double-click **Start Namma Road.cmd**. It prepares the environment, builds the app and opens http://127.0.0.1:4000/. Keep the console open. Opening index.html directly cannot run the API. If the server is already running, just open the local URL.

Use Python 3.12 and Node.js 22.12+ or 24 with npm. Run these commands from the repository root. The setup needs internet access for packages and a one-time model download.

```sh
git clone https://github.com/gokul-rm/potHoleDetection.git
cd potHoleDetection
python -m venv .venv
```

Activate the virtual environment with `.venv\Scripts\Activate.ps1` in PowerShell or `source .venv/bin/activate` on macOS and Linux. If PowerShell blocks activation, use `.venv\Scripts\python.exe` in place of `python` below.

```sh
python -m pip install -r requirements.txt
python -m backend model
npm ci
npm run build
python -m backend
```

Open [Namma Road](http://127.0.0.1:4000). The API and dashboard share one origin. The default database is created at `instance/roads.db`. To edit the UI, keep the API running and run `npm run dev` in a second terminal. Vite proxies `/api` to port 4000.

## Try a complete repair

1. Create a citizen account. Use a unique email and at least ten password characters.
2. Select **Report pothole**. Use a JPEG, PNG or WebP under 9 MB and 24 MP. Review the boxes. If the model misses a pothole, confirm it manually. One report represents a location, even if the photo contains several defects.
3. Choose a district and a road authority, for example **Coimbatore** and **Urban Local Bodies**. Enter the road and area. Use GPS at the site or enter the correct latitude and longitude. Choose a severity from 1 to 5. Confidence measures detection confidence, and the reporter estimates severity.
4. In another activated terminal, create an officer for the same jurisdiction. The command prompts for a password. Only an operator with server access can provision an officer.

```sh
python -m backend authority officer@example.org Coimbatore urbanRoads
```

5. Sign out, then sign in with the officer account. Open a report, select **Start work**, then reopen it and attach a repair photo and notes to **Mark as fixed**. The server rejects out-of-order changes and requests from officers outside the assigned jurisdiction.
6. Use **Report** to filter by submission date, view repair times and print or save to PDF through the browser. Sign back in as a citizen to review both photos. Use **Refresh** to retrieve changes from another session.

All 38 district names and the four authority keys are in [jurisdictions.json](jurisdictions.json). Map tiles use OpenStreetMap and require internet access. Browser geolocation needs permission and localhost or HTTPS. The grid and manual coordinate entry work without map tiles.

## MySQL

SQLite is sufficient for a single workstation. For a shared installation, create a dedicated empty MySQL 8 database with utf8mb4 and an application user with schema creation and read/write privileges for that database. Set `DATABASE_URL` in every server and officer-provisioning terminal before starting the backend.

```powershell
$env:DATABASE_URL = "mysql+pymysql://USER:PASSWORD@127.0.0.1:3306/namma_road?charset=utf8mb4"
```

On Linux, use `export DATABASE_URL='mysql+pymysql://USER:PASSWORD@127.0.0.1:3306/namma_road?charset=utf8mb4'`. URL-encode reserved characters in credentials. Store real credentials outside Git. The application creates its tables on first start. Switching databases does not copy records.

The original Express/Prisma prototype and duplicate UI were retired. Existing Prisma databases are not automatically migrated. Preserve any old database separately. Start with the new database and provision accounts again. Do not reuse passwords from the old sample database.

## Video and Raspberry Pi surveys

The CLI uses the same verified model as the API. Run it on a laptop or on a 64-bit Raspberry Pi with compatible Python wheels, a V4L2 camera and optionally a serial GPS receiver. For Pi installations, build the React bundle on another machine if needed. A capture-only device needs Python dependencies and the model, with no Node build.

```sh
python -m backend.survey drive.mp4 --stride 10 --output instance/route-1.jsonl
python -m backend.survey 0 --gps /dev/ttyUSB0 --baud 9600 --output instance/live-1.jsonl
```

A numeric source selects a camera. Use `COM3` or the actual GPS port on Windows. Stop a camera survey with Ctrl+C. Each run needs a fresh output path. The local JSON Lines log includes the frame number, position if available, and normalized detection boxes. Positions refer to the camera, not the exact pothole centre. Recorded videos do not use live GPS.

For **opt-in submission**, use a citizen account and a single road segment with a consistent authority and severity estimate. The following example prompts for a password and uploads detected frames only when a valid GPS fix is available.

```sh
python -m backend.survey 0 --gps /dev/ttyUSB0 --submit http://127.0.0.1:4000 --email survey@example.org --district Coimbatore --authority urbanRoads --area Peelamedu --road "Avinashi Road" --severity 3 --output instance/live-2.jsonl
```

Use HTTPS for a remote API. Instead of `--gps`, `--coords 11.02 76.99` assigns a single fixed position to a stationary recording. Within a session, detections less than 15 metres from a successful upload are skipped. This can group nearby defects. Missing fixes are logged locally and never submitted. Review the footage before operational use. GPS timing and camera throughput depend on the hardware.

## Detection

[The pretrained YOLO11n model by tahaUgan](https://huggingface.co/tahaUgan/pothole-yolo11n) is downloaded separately. The [pinned revision](https://huggingface.co/tahaUgan/pothole-yolo11n/tree/5cc2892b1366ca3c70d4ef4b13f1a940dddb2cc5) lists CC BY 4.0. See the model card for attribution and terms. The downloader verifies SHA-256 before installing the ONNX file. No weights or training photos are in this repository.

OpenCV letterboxes RGB inputs to 320 × 320. After filtering manholes, a locally trained classification layer adjusts the pothole scores using 64 features from each candidate. The app uses a 0.70 threshold and non-maximum suppression at 0.45 IoU. The backbone and box regression remain frozen. Photos can produce missed or incorrect detections. The system does not estimate depth or establish whether a road is safe to drive.

### Training and evaluation

The fitted weights are in [backend/head.json](backend/head.json). To reproduce with the verified ONNX model installed, run `python train.py` to download the [pinned YOLO dataset](https://huggingface.co/datasets/rupesh002/pothole-detection-dataset) and extract features. Then run `python fit.py` to train, evaluate and replace the weights and metrics. Restart the API to load new weights. No PyTorch or GPU is needed.

After removing exact duplicate images and a malformed annotation, 416 images supplied 19,279 candidate boxes. A logistic layer learned corrections to the frozen logits with Adam. The 68-image tuning set selected 80 steps and a 0.70 cutoff. The archive's validation split supplied the 129 held-out images. Each prediction can match one label at IoU ≥ 0.5. [Metrics](metrics.json) use model-space boxes before pixel rounding.

| Configuration | Precision | Recall | F1 | Correct detections | False positives | Missed |
|---|---:|---:|---:|---:|---:|---:|
| Original at 0.35 | 73.1% | 49.5% | 59.1% | 106 | 39 | 108 |
| Trained layer at 0.70 | 73.9% | 52.8% | 61.6% | 113 | 40 | 101 |

This compares two operating configurations. Overlap with the original model's pretraining data is unknown. The test cannot establish performance on a particular camera, road network or weather condition. Keep human review enabled.

## API and data

- `GET /api/health` checks the database connection. Use `POST /api/auth/register` or `POST /api/auth/login` with JSON email and password. Subsequent requests use `Authorization: Bearer <token>`. Tokens expire after 24 hours. `POST /api/logout` revokes a token.
- `POST /api/detect` accepts multipart `photo` and returns boxes without persisting the photo. `POST /api/potholes` takes `photo, road, area, district, authority, lat, lng, severity` and optional `manual=yes`. The server repeats inference when saving.
- `GET /api/potholes` lists visible reports. `GET /api/potholes/<id>/photo` and `/proof` return authenticated JPEGs. `POST /api/potholes/<id>/start` starts a repair. `POST /api/potholes/<id>/fix` requires multipart `photo` and `note`.
- `POST /api/feedback` records a JSON rating from 1 to 5 and a message. Feedback is stored for the database operator.

The app re-encodes photos without EXIF metadata. Registered citizens can see all report photos, coordinates and repair notes. Officers see their assigned jurisdiction. Avoid identifying details, faces and licence plates. The local setup is for development and demonstrations. Before public deployment, configure HTTPS, rate limits, account verification, backups, retention and moderation. The app has no connection to government dispatch systems.

## Verification

```sh
python -m pip install pytest
python -m pytest -q
npm run build
```

The tests use separate SQLite files by default. For MySQL use an empty disposable schema named `namma_road_test` and set `TEST_DATABASE_URL` to its `mysql+pymysql://` URL ending in `/namma_road_test`. Tests create and drop their own tables. The model smoke test is skipped if the weights have not been downloaded. The other tests exercise authentication, location and file validation, manual reports, feedback, repair evidence, jurisdiction checks, bounding boxes and GPS parsing.

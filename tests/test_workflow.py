import os
from io import BytesIO

import numpy as np
import pytest
from PIL import Image
from sqlalchemy import create_engine, inspect

from backend import Feedback, Session, create_app, create_user, db
from backend.detector import MODEL, Detector, boxes
from backend.survey import distance, gga

PASSWORD = "local-test-password"


class StubDetector:
    def predict(self, rgb):
        return (
            []
            if not rgb.any()
            else [{"x": 0.2, "y": 0.3, "w": 0.4, "h": 0.5, "confidence": 0.9}]
        )


@pytest.fixture()
def app(tmp_path):
    url = "sqlite:///" + (tmp_path / "test.db").as_posix()
    if os.getenv("TEST_DATABASE_URL"):
        url = os.environ["TEST_DATABASE_URL"]
        if not (
            url.startswith("mysql+pymysql://") and url.endswith("/namma_road_test")
        ):
            pytest.fail("Use a dedicated namma_road_test database.")
        engine = create_engine(url)
        assert not inspect(engine).get_table_names(), "Test database must be empty"
        engine.dispose()
    app = create_app({"TESTING": True, "SQLALCHEMY_DATABASE_URI": url}, StubDetector())
    with app.app_context():
        for district in ("Chennai", "Coimbatore"):
            create_user(district + "@example.org", PASSWORD, district, "urbanRoads")
        create_user("rural@example.org", PASSWORD, "Chennai", "ruralRoads")
    yield app
    with app.app_context():
        db.session.remove()
        db.drop_all()


def client(app, account="citizen"):
    c = app.test_client()
    action = "register" if account == "citizen" else "login"
    result = c.post(
        "/api/auth/" + action,
        json={
            "email": account + "@example.org",
            "password": PASSWORD,
            "authority": "urbanRoads",
            "role": "OFFICIAL",
        },
    )
    assert result.status_code == 200
    assert "password" not in result.json["user"]
    c.environ_base["HTTP_AUTHORIZATION"] = "Bearer " + result.json["token"]
    return c


def image(color="blue"):
    f = BytesIO()
    Image.new("RGB", (120, 80), color).save(f, "PNG")
    f.seek(0)
    return f, "road.png"


def data(**updates):
    return dict(
        {
            "photo": image(),
            "lat": "13",
            "lng": "80",
            "district": "Chennai",
            "authority": "urbanRoads",
            "road": "Test Road",
            "area": "Park",
            "severity": "3",
        },
        **updates,
    )


def test_complete_lifecycle(app):
    citizen = client(app)
    assert not citizen.get("/api/me").json["authority"]
    assert citizen.post("/api/detect", data={"photo": image()}).json["boxes"]
    result = citizen.post("/api/potholes", data=data())
    assert result.status_code == 201
    path = "/api/potholes/" + str(result.json["id"])
    assert result.json["status"] == "Open"
    assert citizen.post(path + "/start").status_code == 403
    assert app.test_client().get(path + "/photo").status_code == 401
    for other in ("Coimbatore", "rural"):
        stranger = client(app, other)
        assert stranger.get("/api/potholes").json == []
        assert stranger.post(path + "/start").status_code == 404
        assert stranger.get(path + "/photo").status_code == 404
    officer = client(app, "Chennai")
    assert officer.get(path + "/photo").data.startswith(b"\xff\xd8")
    assert (
        officer.post(
            path + "/fix", data={"photo": image(), "note": "Early"}
        ).status_code
        == 409
    )
    assert officer.post(path + "/start").json["status"] == "In Progress"
    assert officer.post(path + "/start").status_code == 409
    assert officer.post(path + "/fix", data={"note": "No photo"}).status_code == 400
    fixed = officer.post(path + "/fix", data={"photo": image(), "note": "Patched"})
    assert fixed.json["fixed"] and fixed.json["note"] == "Patched"
    assert citizen.get("/api/potholes").json[0]["status"] == "Fixed"
    assert citizen.get(path + "/proof").mimetype == "image/jpeg"
    assert officer.post(path + "/start").status_code == 409


def test_feedback_and_session(app):
    c = client(app)
    assert (
        c.post("/api/feedback", json={"rating": 7, "message": "x"}).status_code == 400
    )
    assert (
        c.post("/api/feedback", json={"rating": 5, "message": "Works"}).status_code
        == 204
    )
    with app.app_context():
        assert db.session.scalar(db.select(Feedback)).message == "Works"
    assert c.post("/api/logout").status_code == 204
    assert c.get("/api/me").status_code == 401
    assert (
        c.post(
            "/api/auth/login",
            json={"email": "citizen@example.org", "password": "incorrect"},
        ).status_code
        == 401
    )
    assert (
        c.post(
            "/api/auth/register",
            json={"email": "citizen@example.org", "password": PASSWORD},
        ).status_code
        == 400
    )
    officer = client(app, "Chennai")
    with app.app_context():
        db.session.execute(db.update(Session).values(expires=1))
        db.session.commit()
    assert officer.get("/api/potholes").status_code == 401


def test_manual_confirmation_and_validation(app):
    c = client(app)
    for key, value in [
        ("lat", "nan"),
        ("lat", 91),
        ("lng", -181),
        ("road", " "),
        ("authority", "any"),
        ("district", "Unknown"),
        ("severity", 0),
        ("photo", (BytesIO(b"broken"), "fake.jpg")),
    ]:
        assert c.post("/api/potholes", data=data(**{key: value})).status_code == 400
    assert c.post("/api/potholes", data=data(photo=image("black"))).status_code == 422
    accepted = c.post("/api/potholes", data=data(photo=image("black"), manual="yes"))
    assert accepted.status_code == 201
    assert accepted.json["boxes"] == []


def test_nms_class_and_letterboxing():
    raw = np.array(
        [
            [160, 160, 160, 80, 0.85, 0.1],
            [160, 160, 160, 80, 0.7, 0.2],
            [60, 120, 20, 20, 0.5, 0.8],
            [30, 110, 10, 20, 0.09, 0.01],
        ]
    )
    assert boxes(raw.T[None], 640, 320, 0.5, 0, 80, 0.35) == [
        {"x": 0.25, "y": 0.25, "w": 0.5, "h": 0.5, "confidence": 0.85}
    ]


def test_gps():
    sentence = "$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47"
    assert gga(sentence) == pytest.approx((48.1173, 11.5166667))
    assert gga(sentence[:-2] + "00") is None
    assert gga("$GPGGA,garbage*00") is None
    assert distance((11, 76), (11.0001, 76)) == pytest.approx(11.12, abs=0.02)


@pytest.mark.skipif(not MODEL.exists(), reason="Run python -m backend model first")
def test_model_smoke():
    assert Detector().predict(np.zeros((160, 240, 3), dtype=np.uint8)) == []

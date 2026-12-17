"""Namma Road application factory and authenticated HTTP API."""

import hashlib
import json
import math
import os
import re
import secrets
import time
from datetime import UTC, datetime

from flask import Flask, abort, g, jsonify, request, send_file, send_from_directory
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy.dialects.mysql import MEDIUMBLOB
from sqlalchemy.exc import IntegrityError
from werkzeug.exceptions import HTTPException
from werkzeug.security import check_password_hash, generate_password_hash

from .detector import ROOT, Detector, decode

db = SQLAlchemy()
regions = json.loads((ROOT / "jurisdictions.json").read_text(encoding="utf8"))
blob = db.LargeBinary().with_variant(MEDIUMBLOB(), "mysql")


def today():
    return datetime.now(UTC).date().isoformat()


class User(db.Model):
    __tablename__ = "road_users"
    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(254), unique=True, nullable=False)
    password = db.Column(db.String(256), nullable=False)
    district = db.Column(db.String(60))
    authority = db.Column(db.String(40))

    def public(self):
        return {
            "email": self.email,
            "district": self.district,
            "authority": self.authority,
        }


class Session(db.Model):
    __tablename__ = "road_sessions"
    digest = db.Column(db.String(64), primary_key=True)
    uid = db.Column(db.ForeignKey(User.id), nullable=False)
    expires = db.Column(db.BigInteger, nullable=False)


class Report(db.Model):
    __tablename__ = "road_reports"
    id = db.Column(db.Integer, primary_key=True)
    reporter = db.Column(db.ForeignKey(User.id), nullable=False)
    road = db.Column(db.String(120), nullable=False)
    area = db.Column(db.String(80), nullable=False)
    district = db.Column(db.String(60), nullable=False)
    authority = db.Column(db.String(40), nullable=False)
    lat = db.Column(db.Double, nullable=False)
    lng = db.Column(db.Double, nullable=False)
    severity = db.Column(db.Integer, nullable=False)
    detected = db.Column(db.String(10), default=today, nullable=False)
    status = db.Column(db.String(16), default="Open", nullable=False)
    boxes = db.Column(db.JSON, nullable=False)
    photo = db.deferred(db.Column(blob, nullable=False))
    proof = db.deferred(db.Column(blob))
    started_by = db.Column(db.ForeignKey(User.id))
    fixed_by = db.Column(db.ForeignKey(User.id))
    fixed = db.Column(db.String(10))
    note = db.Column(db.String(300))
    __table_args__ = (db.Index("jurisdiction", "district", "authority", "status"),)

    def public(self):
        fields = (
            "id",
            "road",
            "area",
            "district",
            "authority",
            "lat",
            "lng",
            "severity",
            "detected",
            "status",
            "boxes",
            "fixed",
            "note",
        )
        return {name: getattr(self, name) for name in fields}


class Feedback(db.Model):
    __tablename__ = "road_feedback"
    id = db.Column(db.Integer, primary_key=True)
    uid = db.Column(db.ForeignKey(User.id), nullable=False)
    message = db.Column(db.String(1000), nullable=False)
    rating = db.Column(db.Integer, nullable=False)


def jurisdiction(district, authority):
    if district not in regions["districts"] or authority not in regions["authorities"]:
        raise ValueError("Choose a listed district and road authority.")


def create_user(email, password, district=None, authority=None):
    if (
        not isinstance(email, str)
        or len(email) > 254
        or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email)
    ):
        raise ValueError("Enter a valid email.")
    if not isinstance(password, str) or not 10 <= len(password) <= 128:
        raise ValueError("Use 10 to 128 characters for your password.")
    if district is not None or authority is not None:
        jurisdiction(district, authority)
    user = User(
        email=email.lower(),
        password=generate_password_hash(password),
        district=district,
        authority=authority,
    )
    db.session.add(user)
    try:
        db.session.commit()
    except IntegrityError as exc:
        db.session.rollback()
        raise ValueError("Email is already registered.") from exc
    return user


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def text(data, key, limit=120):
    value = data.get(key)
    if not isinstance(value, str) or not 1 <= len(value.strip()) <= limit:
        raise ValueError(f"Enter {key} (1–{limit} characters).")
    return value.strip()


def number(key, low, high, cast=float):
    try:
        value = cast(request.form.get(key, ""))
    except ValueError:
        value = math.nan
    if not low <= value <= high:
        raise ValueError(f"Choose {key} between {low} and {high}.")
    return value


def photo():
    if "photo" not in request.files:
        raise ValueError("Attach a road photo.")
    return decode(request.files["photo"].stream)


def payload():
    data = request.get_json()
    if not isinstance(data, dict):
        abort(400)
    return data


def scope():
    query = db.select(Report)
    if g.user.authority:
        query = query.filter_by(district=g.user.district, authority=g.user.authority)
    return query


def create_app(config=None, detector=None):
    app = Flask(__name__, static_folder=None, instance_path=str(ROOT / "instance"))
    os.makedirs(app.instance_path, exist_ok=True)
    app.config.update(
        SQLALCHEMY_DATABASE_URI=os.getenv("DATABASE_URL", "sqlite:///roads.db"),
        SQLALCHEMY_ENGINE_OPTIONS={"pool_pre_ping": True},
        MAX_CONTENT_LENGTH=10 * 1024 * 1024,
    )
    app.config.update(config or {})
    db.init_app(app)
    with app.app_context():
        db.create_all()
    model = detector or Detector()

    @app.errorhandler(HTTPException)
    def failure(error):
        return jsonify(message=error.description), error.code

    @app.errorhandler(ValueError)
    def invalid(error):
        return jsonify(message=str(error)), 400

    @app.before_request
    def authenticate():
        if not request.path.startswith("/api/") or request.endpoint in (
            "auth",
            "health",
        ):
            return
        token = request.headers.get("Authorization", "")
        if not token.startswith("Bearer "):
            abort(401)
        g.session = db.session.get(Session, digest(token[7:]))
        if not g.session or g.session.expires <= time.time():
            abort(401, "Session expired. Sign in again.")
        g.user = db.session.get(User, g.session.uid)
        if not g.user:
            abort(401)

    @app.after_request
    def headers(response):
        if request.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response

    @app.get("/api/health")
    def health():
        db.session.execute(db.text("SELECT 1"))
        return jsonify(ok=True)

    @app.post("/api/auth/<action>")
    def auth(action):
        data = payload()
        email = text(data, "email", 254).lower()
        password = data.get("password")
        if action == "register":
            user = create_user(email, password)
        elif action == "login":
            user = db.session.scalar(db.select(User).filter_by(email=email))
            if not (
                user
                and isinstance(password, str)
                and len(password) <= 128
                and check_password_hash(user.password, password)
            ):
                abort(401, "Incorrect email or password.")
        else:
            abort(404)
        token = secrets.token_urlsafe(32)
        db.session.execute(db.delete(Session).where(Session.expires <= time.time()))
        db.session.add(
            Session(uid=user.id, digest=digest(token), expires=int(time.time()) + 86400)
        )
        db.session.commit()
        return jsonify(token=token, user=user.public())

    @app.get("/api/me")
    def me():
        return g.user.public()

    @app.post("/api/logout")
    def logout():
        db.session.delete(g.session)
        db.session.commit()
        return "", 204

    def infer(rgb):
        try:
            return model.predict(rgb)
        except RuntimeError as exc:
            abort(503, str(exc))

    @app.post("/api/detect")
    def detect():
        return jsonify(boxes=infer(photo()[0]))

    @app.get("/api/potholes")
    def list_reports():
        rows = db.session.scalars(scope().order_by(Report.id.desc()))
        return jsonify([row.public() for row in rows])

    @app.post("/api/potholes")
    def submit():
        if g.user.authority:
            abort(403)
        data = request.form
        district = text(data, "district", 60)
        authority = text(data, "authority", 40)
        jurisdiction(district, authority)
        report = Report(
            reporter=g.user.id,
            district=district,
            authority=authority,
            road=text(data, "road"),
            area=text(data, "area", 80),
            lat=number("lat", -90, 90),
            lng=number("lng", -180, 180),
            severity=number("severity", 1, 5, int),
        )
        rgb, report.photo = photo()
        report.boxes = infer(rgb)
        if not report.boxes and data.get("manual") != "yes":
            abort(
                422, "No pothole detected. Check the photo or confirm a manual report."
            )
        db.session.add(report)
        db.session.commit()
        return report.public(), 201

    @app.get("/api/potholes/<int:rid>/<kind>")
    def media(rid, kind):
        row = db.session.scalar(scope().filter_by(id=rid))
        if not row or kind not in ("photo", "proof") or not getattr(row, kind):
            abort(404)
        return app.response_class(getattr(row, kind), mimetype="image/jpeg")

    @app.post("/api/potholes/<int:rid>/<action>")
    def transition(rid, action):
        if not g.user.authority:
            abort(403)
        if not db.session.scalar(scope().filter_by(id=rid)):
            abort(404)
        if action == "start":
            old = "Open"
            updates = {"status": "In Progress", "started_by": g.user.id}
        elif action == "fix":
            old = "In Progress"
            updates = {
                "status": "Fixed",
                "fixed": today(),
                "fixed_by": g.user.id,
                "note": text(request.form, "note", 300),
                "proof": photo()[1],
            }
        else:
            abort(404)
        result = db.session.execute(
            db.update(Report)
            .where(
                Report.id == rid,
                Report.status == old,
                Report.district == g.user.district,
                Report.authority == g.user.authority,
            )
            .values(**updates)
        )
        if result.rowcount != 1:
            abort(409, "This status has changed. Refresh the list.")
        db.session.commit()
        return db.session.get(Report, rid).public()

    @app.post("/api/feedback")
    def feedback():
        data = payload()
        rating = data.get("rating")
        if type(rating) is not int or not 1 <= rating <= 5:
            abort(400)
        db.session.add(
            Feedback(uid=g.user.id, rating=rating, message=text(data, "message", 1000))
        )
        db.session.commit()
        return "", 204

    @app.get("/")
    def index():
        return send_file(ROOT / "dist/index.html")

    @app.get("/assets/<path:name>")
    def assets(name):
        return send_from_directory(ROOT / "dist/assets", name)

    return app

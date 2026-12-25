"""CampusHire. Session and workspace boundaries live on the server."""

import json
import math
import os
import re
import secrets
from datetime import datetime
from pathlib import Path
from uuid import uuid4

from flask import Flask, Response, abort, g, request, send_from_directory, session
from werkzeug.exceptions import HTTPException
from werkzeug.security import check_password_hash, generate_password_hash

from . import intelligence as ai
from .db import database, dump, initialize
from .documents import MAX_TEXT, extract
from .schedule import IST, allocate, calendar_event, fill_waitlist, now


def uid():
    return uuid4().hex


def clean(value, length=150, required=True):
    if (
        not isinstance(value, str)
        or len(value) > length
        or "\x00" in value
        or (required and not value.strip())
    ):
        abort(400, f"Check the required fields and length (up to {length:,} characters).")
    return value.strip()


def number(value, low, high, whole=False):
    try:
        n = float(value)
    except (TypeError, ValueError):
        abort(400, "Enter a valid number.")
    if not math.isfinite(n) or not low <= n <= high or (whole and not n.is_integer()):
        abort(400, f"Enter a value from {low} to {high}.")
    return int(n) if whole else n


def labels(value):
    if not isinstance(value, list) or len(value) > 100:
        abort(400, "Please enter up to 100 skills.")
    return list({clean(s, 60).casefold(): s.strip() for s in value}.values())


def email(value):
    addr = clean(value, 180).lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", addr):
        abort(400, "Check your email address.")
    return addr


def inputs():
    body = request.get_json()
    if not isinstance(body, dict):
        abort(400, "Expected a JSON object.")
    return body


def profile(data):
    p = {
        k: clean(data.get(k, ""), 3000, False)
        for k in ("education", "projects", "experience", "certifications")
    }
    p.update(
        name=clean(data.get("name"), 80),
        roll=clean(data.get("roll", ""), 40, False),
        text=clean(data.get("text", ""), MAX_TEXT, False),
        skills=labels(data.get("skills", [])),
    )
    for key, high in [("cgpa", 10), ("backlogs", 99)]:
        val = data.get(key)
        p[key] = "" if val in ("", None) else number(val, 0, high, key == "backlogs")
    if not p["text"] and not p["skills"]:
        abort(400, "Add résumé text or at least one skill.")
    return p


def role(*allowed):
    if not g.user or g.user["role"] not in allowed:
        abort(403, "This action is unavailable for your account.")


def unpack_job(row):
    return {
        **row,
        "required": json.loads(row["required"]),
        "preferred": json.loads(row["preferred"]),
    }


APP_SQL = """SELECT a.*, j.title,j.company,j.owner,j.duration,s.name AS candidate,
             s.email AS student_email,r.email AS contact, s.demo
             FROM applications a JOIN jobs j ON j.id=a.job JOIN accounts s ON s.id=a.student
             JOIN accounts r ON r.id=j.owner """


def permitted(a):
    u = g.user
    return (
        a
        and u["demo"] == a["demo"]
        and (u["role"] == "admin" or u["id"] in (a["student"], a["owner"]))
    )


def get_app(db, aid):
    a = db.one(APP_SQL + "WHERE a.id=?", aid)
    if not permitted(a):
        abort(404, "Application not found.")
    return a


def public(user):
    return {k: user[k] for k in ("id", "role", "name", "company", "demo", "email")}


def sign_in(account):
    session.clear()
    session["uid"] = account["id"]
    return {"ok": True}


def create_app(config=None):
    app = Flask(__name__, static_folder="static")
    folder = Path(os.getenv("CAMPUSHIRE_HOME", app.instance_path))
    app.config.update(
        DATABASE=os.getenv("CAMPUSHIRE_DATABASE", str(folder / "campus.sqlite")),
        SECRET_KEY=os.getenv("CAMPUSHIRE_SECRET"),
        DEMO=os.getenv("CAMPUSHIRE_DEMO", "1") == "1",
        AI=os.getenv("CAMPUSHIRE_AI", "1") == "1",
        MAX_CONTENT_LENGTH=6 * 1024 * 1024,
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Strict",
        TRUSTED_HOSTS=["127.0.0.1", "localhost"],
    )
    app.config.update(config or {})
    if not app.testing:
        folder.mkdir(exist_ok=True, parents=True)
    if not app.secret_key:
        key = folder / "session.key"
        if not key.exists():
            key.write_text(secrets.token_hex(32))
        app.secret_key = key.read_text().strip()
    with app.app_context():
        initialize()

    @app.errorhandler(HTTPException)
    def message(exc):
        return {"error": exc.description}, exc.code

    @app.before_request
    def auth():
        if not request.path.startswith("/api/"):
            return
        if request.method == "POST":
            if request.headers.get("X-CampusHire") != "1":
                abort(403, "Refresh CampusHire and try again.")
            if request.origin and request.origin != request.host_url.rstrip("/"):
                abort(403, "Only same-origin requests are allowed.")
        if not session.get("uid") and not session.get("signed_out") and app.config["DEMO"]:
            session["uid"] = "demo-recruiter"
        with database() as db:
            g.user = db.one("SELECT * FROM accounts WHERE id=?", session.get("uid", ""))
        if g.user and g.user["demo"] and not app.config["DEMO"]:
            g.user = None
        if not g.user and request.path not in (
            "/api/state",
            "/api/login",
            "/api/register",
            "/api/demo",
            "/api/logout",
        ):
            abort(401, "Please sign in again.")

    @app.after_request
    def headers(response):
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline'"
        )
        response.headers["Cache-Control"] = (
            "no-store" if request.path.startswith("/api/") else "no-cache"
        )
        return response

    @app.get("/")
    def index():
        return send_from_directory(app.static_folder, "index.html")

    @app.post("/api/logout")
    def logout():
        session.clear()
        session["signed_out"] = True
        return {"ok": True}

    @app.post("/api/demo")
    def demo():
        if not app.config["DEMO"]:
            abort(404)
        with database() as db:
            row = db.one("SELECT * FROM accounts WHERE id=? AND demo=1", clean(inputs().get("id")))
            if not row:
                abort(404)
            return sign_in(row)

    @app.post("/api/register")
    def register():
        data = inputs()
        name, addr = clean(data.get("name"), 80), email(data.get("email"))
        password = clean(data.get("password"), 200)
        kind = data.get("role")
        if kind not in ("student", "recruiter") or len(password) < 10 or addr.endswith(".test"):
            abort(
                400,
                "Choose a student or recruiter account, a non-demo address and a password of at least 10 characters.",
            )
        company = clean(data.get("company"), 80) if kind == "recruiter" else ""
        hashed = generate_password_hash(password)
        with database(True) as db:
            if db.one("SELECT id FROM accounts WHERE email=?", addr):
                abort(409, "An account already exists for that address.")
            key = uid()
            db.execute(
                "INSERT INTO accounts(id,role,email,password_hash,name,company,demo) VALUES (?,?,?,?,?,?,0)",
                key,
                kind,
                addr,
                hashed,
                name,
                company,
            )
            return sign_in({"id": key})

    @app.post("/api/login")
    def login():
        data = inputs()
        with database() as db:
            u = db.one("SELECT * FROM accounts WHERE email=? AND demo=0", email(data.get("email")))
        if not u or not check_password_hash(u["password_hash"], clean(data.get("password"), 200)):
            abort(401, "Email or password did not match.")
        return sign_in(u)

    @app.get("/api/state")
    def state():
        u = g.user
        payload = {"hasDemo": app.config["DEMO"], "user": public(u) if u else None, "now": now()}
        if not u:
            return payload
        with database() as db:
            if u["demo"]:
                payload["people"] = [
                    public(r) for r in db.all("SELECT * FROM accounts WHERE demo=1 ORDER BY name")
                ]
            if u["role"] == "admin":
                payload["directory"] = [
                    public(r)
                    for r in db.all("SELECT * FROM accounts WHERE demo=? ORDER BY name", u["demo"])
                ]
            sql = "SELECT j.* FROM jobs j JOIN accounts r ON r.id=j.owner WHERE r.demo=?"
            args = [u["demo"]]
            if u["role"] == "recruiter":
                sql += " AND j.owner=?"
                args.append(u["id"])
            jobs = [unpack_job(r) for r in db.all(sql + " ORDER BY j.created DESC,j.id", *args)]
            query = APP_SQL + "WHERE s.demo=?"
            params = [u["demo"]]
            if u["role"] != "admin":
                query += " AND (a.student=? OR j.owner=?)"
                params.extend([u["id"], u["id"]])
            apps = []
            for a in db.all(query + " ORDER BY a.created DESC,a.id", *params):
                a["report"] = json.loads(a["report"])
                a["snapshot"] = json.loads(a["snapshot"])
                a["candidate"] = a["snapshot"]["name"]
                apps.append(a)
            payload.update(
                jobs=jobs,
                applications=apps,
                profile=json.loads(u["profile"]),
                windows=db.all(
                    "SELECT * FROM windows WHERE owner=? AND end_at>? ORDER BY start_at",
                    u["id"],
                    now(),
                ),
            )
        return payload

    def models():
        return ai.models() if app.config["AI"] else {}

    @app.get("/api/models")
    def available():
        return {"models": models()}

    @app.post("/api/parse")
    def parse():
        role("student")
        if "file" in request.files:
            try:
                text = extract(request.files["file"])
            except ValueError as exc:
                abort(400, str(exc))
            enhance = request.form.get("ai") == "true"
        else:
            data = inputs()
            text = clean(data.get("text"), MAX_TEXT)
            enhance = data.get("ai") is True
        result = ai.parse(text)
        if enhance:
            model = models().get("llm")
            if model:
                try:
                    ai.enrich(result, model)
                except ai.MODEL_ERRORS:
                    result["notice"] = "Local model could not finish. Review the parser results."
            else:
                result["notice"] = "Local model unavailable. Review the parser results."
        return result

    @app.post("/api/profile")
    def save():
        role("student")
        p = profile(inputs())
        with database(True) as db:
            db.execute(
                "UPDATE accounts SET profile=?,name=? WHERE id=?", dump(p), p["name"], g.user["id"]
            )
        return {"ok": True}

    @app.post("/api/analyse")
    def analyse():
        role("recruiter")
        return ai.suggest_job(clean(inputs().get("description"), 6000))

    @app.post("/api/jobs")
    def job():
        role("recruiter")
        d = inputs()
        required = labels(d.get("required", []))
        preferred = labels(d.get("preferred", []))
        if not required or {s.lower() for s in required} & {s.lower() for s in preferred}:
            abort(400, "Include at least one required skill and keep the two skill lists distinct.")
        duration = number(d.get("duration"), 15, 120, True)
        if duration % 15:
            abort(400, "Use a multiple of 15 minutes.")
        key = uid()
        with database(True) as db:
            db.execute(
                """INSERT INTO jobs (id,owner,title,company,location,description,required,preferred,min_cgpa,
                    max_backlogs,duration,created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
                key,
                g.user["id"],
                clean(d.get("title"), 90),
                g.user["company"],
                clean(d.get("location"), 100),
                clean(d.get("description"), 6000),
                dump(required),
                dump(preferred),
                number(d.get("min_cgpa"), 0, 10),
                number(d.get("max_backlogs"), 0, 99, True),
                duration,
                now(),
            )
        return {"id": key}

    @app.post("/api/jobs/<jid>/toggle")
    def toggle(jid):
        role("recruiter")
        with database(True) as db:
            if not db.execute(
                "UPDATE jobs SET live=1-live WHERE id=? AND owner=?", jid, g.user["id"]
            ).rowcount:
                abort(404)
        return {"ok": True}

    @app.post("/api/jobs/<jid>/apply")
    def apply(jid):
        role("student")
        u = g.user
        with database(True) as db:
            job = db.one(
                "SELECT j.* FROM jobs j JOIN accounts r ON r.id=j.owner WHERE j.id=? AND j.live=1 AND r.demo=?",
                jid,
                u["demo"],
            )
            if not job:
                abort(404, "This role is not accepting applications.")
            p = json.loads(db.one("SELECT profile FROM accounts WHERE id=?", u["id"])["profile"])
            if not p:
                abort(400, "Review and save your profile before applying.")
            if db.one("SELECT id FROM applications WHERE student=? AND job=?", u["id"], jid):
                abort(409, "You have already applied for this role.")
            if (
                db.one(
                    "SELECT COUNT(*) AS n FROM applications WHERE student=? AND status IN ('In review','Awaiting slot','Scheduled')",
                    u["id"],
                )["n"]
                >= 3
            ):
                abort(409, "Limit reached. You can have three active applications.")
            key = uid()
            report = ai.evidence(p, unpack_job(job))
            db.execute(
                """INSERT INTO applications(id,job,student,created,snapshot,report,status)
                        VALUES(?,?,?,?,?,?,'In review')""",
                key,
                jid,
                u["id"],
                now(),
                dump(p),
                dump(report),
            )
        return {"id": key}

    @app.post("/api/applications/<aid>/ask")
    def ask(aid):
        with database() as db:
            a = get_app(db, aid)
        return ai.ask(
            clean(inputs().get("question"), 350), json.loads(a["snapshot"])["text"], models()
        )

    @app.post("/api/applications/<aid>/brief")
    def brief(aid):
        with database() as db:
            a = get_app(db, aid)
            job = unpack_job(db.one("SELECT * FROM jobs WHERE id=?", a["job"]))
        return ai.interview_brief(job, json.loads(a["snapshot"]), json.loads(a["report"]), models())

    @app.post("/api/windows")
    def schedule():
        role("student", "recruiter")
        data = inputs()
        owner = g.user["id"]
        with database(True) as db:
            if data.get("remove"):
                db.execute(
                    "DELETE FROM windows WHERE id=? AND owner=?", clean(data["remove"]), owner
                )
            else:
                try:

                    def stamp(k):
                        return int(
                            datetime.strptime(data[k], "%Y-%m-%dT%H:%M")
                            .replace(tzinfo=IST)
                            .timestamp()
                        )

                    start, end = stamp("start"), stamp("end")
                except (TypeError, ValueError, KeyError):
                    abort(400, "Check the date and times.")
                if start < now() or end - start < 900 or end - start > 86400:
                    abort(400, "Choose a future window between 15 minutes and one day long.")
                if db.one(
                    "SELECT id FROM windows WHERE owner=? AND start_at<? AND end_at>?",
                    owner,
                    end,
                    start,
                ):
                    abort(409, "This overlaps an existing availability window.")
                db.execute("INSERT INTO windows VALUES(?,?,?,?)", uid(), owner, start, end)
                fill_waitlist(db, owner)
        return {"ok": True}

    @app.post("/api/applications/<aid>/<action>")
    def act(aid, action):
        with database(True) as db:
            a = get_app(db, aid)
            status = a["status"]
            if action in ("approve", "decline"):
                role("recruiter", "admin")
                if status != "In review":
                    abort(409, "This application has already been reviewed.")
                if action == "approve":
                    allocate(db, a)
                else:
                    db.execute("UPDATE applications SET status='Declined' WHERE id=?", aid)
            elif action == "retry" and status == "Awaiting slot":
                allocate(db, a)
            elif action == "confirm" and status == "Scheduled":
                role("student")
                db.execute("UPDATE applications SET confirmed=1 WHERE id=?", aid)
            elif action == "reschedule" and status == "Scheduled":
                if allocate(db, a, replacing=True) is None:
                    abort(409, "No other shared time yet. Your current interview is still booked.")
                for owner in (a["student"], a["owner"]):
                    fill_waitlist(db, owner)
            elif action == "withdraw" and status in ("In review", "Awaiting slot", "Scheduled"):
                role("student")
                db.execute(
                    "UPDATE applications SET status='Withdrawn',start_at=NULL,end_at=NULL,confirmed=0 WHERE id=?",
                    aid,
                )
                for owner in (a["student"], a["owner"]):
                    fill_waitlist(db, owner)
            elif action == "complete" and status == "Scheduled" and a["end_at"] <= now():
                role("admin", "recruiter")
                db.execute("UPDATE applications SET status='Completed' WHERE id=?", aid)
            else:
                abort(409, "This action is unavailable. Refresh and check the status.")
            return {"status": get_app(db, aid)["status"]}

    @app.get("/api/calendar/<aid>.ics")
    def calendar(aid):
        with database() as db:
            a = get_app(db, aid)
            if a["status"] != "Scheduled":
                abort(404)
        a["candidate"] = json.loads(a["snapshot"])["name"]
        return Response(
            calendar_event(a),
            mimetype="text/calendar",
            headers={"Content-Disposition": 'attachment; filename="interview.ics"'},
        )

    return app

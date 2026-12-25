"""Intersect availability with a two-pointer scan, skipping occupied intervals."""

from datetime import datetime, timedelta, timezone
from time import time

IST = timezone(timedelta(hours=5, minutes=30))
STEP = 900


def now():
    return int(time())


def find_slot(a, b, busy, seconds, earliest):
    i = j = k = 0
    while i < len(a) and j < len(b):
        left, right = a[i], b[j]
        t = max(left[0], right[0], earliest)
        stop = min(left[1], right[1])
        t = ((t + STEP - 1) // STEP) * STEP
        while t + seconds <= stop:
            while k < len(busy) and busy[k][1] <= t:
                k += 1
            if k == len(busy) or busy[k][0] >= t + seconds:
                return t
            t = ((busy[k][1] + STEP - 1) // STEP) * STEP
        if left[1] <= right[1]:
            i += 1
        else:
            j += 1
    return None


def allocate(db, app, replacing=False):
    def windows(owner):
        return [
            (r["start_at"], r["end_at"])
            for r in db.all("SELECT * FROM windows WHERE owner=? ORDER BY start_at", owner)
        ]

    busy = [
        (r["start_at"], r["end_at"])
        for r in db.all(
            """SELECT a.start_at,a.end_at FROM applications a JOIN jobs j ON a.job=j.id
           WHERE (a.student=? OR j.owner=?) AND a.start_at IS NOT NULL ORDER BY a.start_at""",
            app["student"],
            app["owner"],
        )
    ]
    duration = app["duration"] * 60
    start = find_slot(windows(app["student"]), windows(app["owner"]), busy, duration, now() + 300)
    if start is not None:
        db.execute(
            """UPDATE applications SET status='Scheduled',start_at=?,end_at=?,
                   confirmed=0,revision=revision+1 WHERE id=?""",
            start,
            start + duration,
            app["id"],
        )
    elif not replacing:
        db.execute("UPDATE applications SET status='Awaiting slot' WHERE id=?", app["id"])
    return start


def fill_waitlist(db, owner):
    for row in db.all(
        """SELECT a.*,j.owner,j.duration FROM applications a JOIN jobs j ON j.id=a.job
              WHERE a.status='Awaiting slot' AND (a.student=? OR j.owner=?)
              ORDER BY a.created,a.id""",
        owner,
        owner,
    ):
        allocate(db, row)


def calendar_event(app):
    def stamp(ts):
        return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y%m%dT%H%M%SZ")

    def escape(s):
        return (
            s.replace("\\", "\\\\")
            .replace("\r", "")
            .replace("\n", "\\n")
            .replace(",", "\\,")
            .replace(";", "\\;")
        )

    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//CampusHire//Interviews//EN",
        "BEGIN:VEVENT",
        f"UID:{app['id']}@campushire.local",
        f"SEQUENCE:{app['revision']}",
        "DTSTAMP:" + stamp(now()),
        "DTSTART:" + stamp(app["start_at"]),
        "DTEND:" + stamp(app["end_at"]),
        "SUMMARY:" + escape(f"{app['company']} | {app['title']} interview"),
        "DESCRIPTION:" + escape("Candidate: " + app["candidate"] + " • Contact: " + app["contact"]),
        "END:VEVENT",
        "END:VCALENDAR",
    ]
    folded = []
    for line in lines:
        part = ""
        for ch in line:
            if len((part + ch).encode()) > 75:
                folded.append(part)
                part = " "
            part += ch
        folded.append(part)
    return "\r\n".join(folded) + "\r\n"

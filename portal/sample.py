"""Fictional local sandbox with relative dates. Registered accounts never enter this cohort."""

from datetime import datetime, timedelta

from .db import dump
from .intelligence import evidence, parse
from .schedule import IST, allocate, now

JOBS = [
    (
        "Backend Engineer",
        "Bengaluru · Hybrid",
        "Build Python services, design REST APIs and work with PostgreSQL. Docker experience is a plus.",
        ["Python", "REST APIs", "SQL", "Git"],
        ["Docker", "AWS"],
        7,
        1,
        45,
    ),
    (
        "Product Designer",
        "Remote",
        "Prototype accessible mobile workflows in Figma and conduct user research.",
        ["Figma", "Prototyping", "User Research"],
        ["Design Systems", "Accessibility"],
        6.5,
        2,
        30,
    ),
    (
        "Data Analyst",
        "Chennai · On-site",
        "Use SQL, data analysis and Python to explain product usage with clear dashboards.",
        ["SQL", "Python", "Data Analysis", "Excel"],
        ["Tableau", "Power BI"],
        7.5,
        0,
        45,
    ),
    (
        "Frontend Engineer",
        "Hyderabad · Hybrid",
        "Ship accessible React interfaces with TypeScript and CSS.",
        ["React", "TypeScript", "CSS", "Git"],
        ["Jest", "Figma"],
        7,
        1,
        30,
    ),
]
STUDENTS = [
    (
        "Aanya Iyer",
        "Computer Science",
        8.7,
        0,
        "Python, Git, Docker",
        "Built REST APIs in Flask for a library with 2,000 books. Used PostgreSQL to track borrowing and returns.",
        0,
    ),
    (
        "Kabir Mehta",
        "Interaction Design",
        8.2,
        0,
        "Figma, User Research",
        "Designed a campus shuttle map in Figma. Ran six usability sessions with student commuters.",
        1,
    ),
    (
        "Meera Nair",
        "Data Science",
        9.1,
        0,
        "Python, Excel, Power BI",
        "Used SQL and Python for data analysis of monthly transit demand. Built a Power BI dashboard.",
        2,
    ),
    (
        "Rohan Kapoor",
        "Computer Science",
        7.8,
        1,
        "React, CSS, JavaScript, Git",
        "Developed a React cart with keyboard navigation and responsive CSS.",
        3,
    ),
    (
        "Nila Thomas",
        "Computer Science",
        8.1,
        0,
        "Python, SQL, Git",
        "Built a Python data importer and optimized SQL queries. Wrote tests with Pytest.",
        0,
    ),
    (
        "Ishaan Roy",
        "Data Science",
        7.9,
        0,
        "SQL, Python, Tableau",
        "Created a Tableau dashboard for an energy data analysis project using SQL.",
        2,
    ),
    (
        "Diya Sharma",
        "Information Technology",
        8.6,
        0,
        "Python, Git, REST APIs, Docker",
        "Developed a Python service with PostgreSQL to manage hostel room assignments.",
        0,
    ),
    (
        "Arjun Patel",
        "Interaction Design",
        8.9,
        0,
        "Figma, Prototyping, Design Systems",
        "Led user research and created an interactive Figma prototype for a canteen.",
        1,
    ),
    (
        "Leah Joseph",
        "Computer Science",
        8.5,
        0,
        "TypeScript, React, CSS, Git",
        "Shipped a React dashboard with TypeScript and Jest for an open source project.",
        3,
    ),
    (
        "Vihaan Das",
        "Data Science",
        8.3,
        0,
        "Python, SQL, Excel",
        "Used Python for data analysis of air quality measurements from public sensors.",
        2,
    ),
]


def seed(db):
    def account(key, kind, name, addr, company="", p=None):
        db.execute(
            "INSERT INTO accounts(id,role,email,name,company,demo,profile) VALUES(?,?,?,?,?,1,?)",
            key,
            kind,
            addr + "@campushire.test",
            name,
            company,
            dump(p or {}),
        )

    account("demo-admin", "admin", "Riya Sen", "admin", "Placement office")
    account("demo-recruiter", "recruiter", "Maya Rao", "maya", "Orbit Labs")
    ts = now()
    opening = (datetime.now(IST) + timedelta(days=1)).replace(
        hour=10, minute=0, second=0, microsecond=0
    )

    def window(key, offset):
        start = int((opening + timedelta(days=offset)).timestamp())
        db.execute(
            "INSERT INTO windows VALUES(?,?,?,?)", key + str(offset), key, start, start + 3 * 3600
        )

    account("demo-applicant", "student", "Sample Applicant", "applicant")
    for day in range(3):
        window("demo-recruiter", day)
        window("demo-applicant", day)
    jobs = []
    for i, (title, place, description, req, pref, cgpa, backs, mins) in enumerate(JOBS):
        db.execute(
            """INSERT INTO jobs VALUES(?,? ,?,?,?,?,?,?,?,?,?,1,?)""",
            "job" + str(i),
            "demo-recruiter",
            title,
            "Orbit Labs",
            place,
            description,
            dump(req),
            dump(pref),
            cgpa,
            backs,
            mins,
            ts - 86400 * (i + 3),
        )
        jobs.append(dict(required=req, preferred=pref, min_cgpa=cgpa, max_backlogs=backs))
    for i, (name, degree, cgpa, backlogs, skills, project, j) in enumerate(STUDENTS):
        key = "student" + str(i)
        text = (
            f"{name}\nEducation\nB.Tech in {degree}, Lakeside Institute, 2027\nCGPA: {cgpa}/10\n"
            f"Backlogs: {backlogs}\nTechnical skills\n{skills}\nProjects\n{project}"
        )
        p = parse(text)
        p.update(cgpa=cgpa, backlogs=backlogs, roll="PD" + str(100 + i))
        account(key, "student", name, "student" + str(i), p=p)
        if i != 9:
            for day in range(0 if i < 7 else 1, 3):
                window(key, day)
        app_id = "app" + str(i)
        db.execute(
            """INSERT INTO applications(id,job,student,created,snapshot,report,status)
                  VALUES (?,?,?,?,?,?,'In review')""",
            app_id,
            "job" + str(j),
            key,
            ts - ((i + 1) ** 2) * 1020,
            dump(p),
            dump(evidence(p, jobs[j])),
        )
        if i >= 6:
            allocate(db, dict(id=app_id, owner="demo-recruiter", student=key, duration=JOBS[j][-1]))
        if i in (6, 8):
            db.execute("UPDATE applications SET confirmed=1 WHERE id=?", app_id)

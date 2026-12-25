import io
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path
from unittest.mock import patch
from zipfile import ZipFile

from portal import ai, create_app
from portal.schedule import IST, find_slot

ROOT = Path(__file__).resolve().parents[1]
HEADERS = {"X-CampusHire": "1"}


class PortalTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.app = create_app(
            dict(
                TESTING=True,
                SECRET_KEY="only-in-tests",
                AI=False,
                DEMO=True,
                DATABASE=str(Path(tmp.name) / "test.db"),
            )
        )
        self.client = self.app.test_client()

    def state(self):
        return self.client.get("/api/state").json

    def post(self, path, code=200, **data):
        response = self.client.post("/api/" + path, json=data, headers=HEADERS)
        self.assertEqual(response.status_code, code, response.text)
        return response.json

    def upload(self, content, name, code=200):
        response = self.client.post(
            "/api/parse", data={"file": (io.BytesIO(content), name)}, headers=HEADERS
        )
        self.addCleanup(response.request.input_stream.close)
        self.addCleanup(response.close)
        self.assertEqual(response.status_code, code, response.text)
        return response.json

    def student(self):
        self.post("demo", id="student0")

    def recruiter(self):
        self.post("demo", id="demo-recruiter")

    def register(self, name, kind):
        self.post(
            "register",
            name=name,
            email=name + "@example.org",
            company="Example",
            role=kind,
            password="example123456",
        )

    def test_demo_data(self):
        state = self.state()
        self.assertEqual(len(state["jobs"]), 4)
        self.assertEqual(len(state["applications"]), 10)
        self.assertEqual(len([a for a in state["applications"] if a["status"] == "Scheduled"]), 3)
        self.assertEqual(state["applications"][0]["report"]["matched"], 4)
        self.assertNotIn("password_hash", str(state))

    def test_csrf_and_signed_out(self):
        self.assertEqual(self.client.post("/api/logout").status_code, 403)
        self.assertEqual(
            self.client.post(
                "/api/logout", headers={**HEADERS, "Origin": "http://elsewhere.local"}
            ).status_code,
            403,
        )
        self.post("logout")
        self.assertIsNone(self.state()["user"])
        self.post("profile", 401)

    def test_registered_boundary_and_roles(self):
        self.register("Nora", "student")
        self.assertFalse(self.state()["jobs"])
        self.post("jobs/job0/apply", 404)
        self.post("applications/app0/ask", 404, question="Python")
        self.post("jobs", 403)
        self.post(
            "register", 400, email="foo@example.org", name="x", password="12345678901", role="admin"
        )
        self.post("demo", 404, id=self.state()["user"]["id"])
        self.register("Alex", "recruiter")
        self.assertFalse(self.state()["applications"])
        self.post("jobs/job0/toggle", 404)
        self.post("applications/app0/approve", 404)
        self.post("profile", 403)
        self.post("logout")
        self.post("login", 401, email="Alex@example.org", password="wrong")
        self.post("login", email="Alex@example.org", password="example123456")
        self.assertEqual(self.state()["user"]["name"], "Alex")

    def test_profile_snapshot_duplicate_limit_and_hidden_roles(self):
        self.student()
        self.post("jobs/job0/apply", 409)
        self.post("profile", name="Jaya", skills=["Python"], cgpa=8, text="Python", roll="100")
        self.post("jobs/job1/apply")
        self.post("jobs/job2/apply")
        self.post("jobs/job3/apply", 409)
        self.post("profile", name="Name changed", skills=["SQL"])
        self.recruiter()
        app = next(
            a
            for a in self.state()["applications"]
            if a["candidate"] == "Jaya" and a["job"] == "job1"
        )
        self.assertEqual(app["report"]["matched"], 0)
        self.assertEqual(app["status"], "In review")
        self.assertEqual(app["snapshot"]["skills"], ["Python"])
        self.assertFalse(
            any(
                a["student"] == "student0" and a["job"] == "job3"
                for a in self.state()["applications"]
            )
        )

    def test_saved_profile_validation(self):
        self.student()
        self.post("profile", 400, name="Jaya", skills=["Python"], cgpa=11)
        self.post("profile", 400, name="Jaya", skills=["Python"], cgpa="NaN")
        self.post("profile", 400, name="Jaya", skills=["Python"], backlogs=-1)
        self.post("profile", 400, name="Jaya", skills=[])
        self.post("applications/app0/approve", 403)
        self.post("applications/app1/ask", 404, question="skills")
        self.assertEqual(self.client.get("/api/calendar/app7.ics").status_code, 404)

    def test_files(self):
        self.student()
        p = self.upload((ROOT / "samples" / "Resume-Jaya.txt").read_bytes(), "jaya.txt")
        self.assertIn("B.Tech", p["education"])
        self.assertIn("Python", p["skills"])
        self.assertEqual(p["backlogs"], "0")
        self.assertEqual(p["cgpa"], "8.65")
        self.assertIn("intern", p["experience"])
        file = io.BytesIO()
        with ZipFile(file, "w") as doc:
            doc.writestr(
                "word/document.xml",
                """<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:t>Built Python and SQL tools at school.</w:t></w:r></w:p></w:document>""",
            )
        self.assertIn("SQL", self.upload(file.getvalue(), "Example.docx")["skills"])
        self.upload(b"not a word document", "bad.docx", 400)
        self.upload(b"abc", "sample.html", 400)
        self.upload(b"xyz", "bad.txt", 400)
        self.upload(b"x" * 5_300_000, "huge.txt", 400)

    def test_pdf(self):
        self.student()
        p = self.upload((ROOT / "samples" / "Resume-Jaya.pdf").read_bytes(), "jaya.pdf")
        self.assertIn("PostgreSQL", p["skills"])
        self.assertIn("B.Tech", p["education"])
        self.assertIn("Built REST APIs", p["projects"])

    def test_job_suggestions(self):
        d = self.post("analyse", description=(ROOT / "samples" / "Backend-role.txt").read_text())
        self.assertIn("Python", d["required"])
        self.assertIn("AWS", d["preferred"])
        self.assertNotIn("Docker", d["required"])
        self.post("jobs", 400, required=["Python"], preferred=["python"])

    def test_new_role(self):
        data = self.post(
            "jobs",
            title="Intern",
            location="Remote",
            description="Python",
            required=["Python"],
            preferred=[],
            min_cgpa=7,
            max_backlogs=0,
            duration=60,
        )
        self.post("jobs/" + data["id"] + "/toggle")
        self.student()
        self.post("jobs/" + data["id"] + "/apply", 404)

    def test_approvals_avoid_conflicts_and_export(self):
        self.post("applications/app0/approve")
        self.post("applications/app0/approve", 409)
        self.post("applications/app1/approve")
        self.post("applications/app2/decline")
        self.post("applications/app2/approve", 409)
        schedule = sorted(
            (a["start_at"], a["end_at"]) for a in self.state()["applications"] if a["start_at"]
        )
        self.assertTrue(all(a[1] <= b[0] for a, b in zip(schedule, schedule[1:])))
        self.assertEqual(len(schedule), 5)
        self.student()
        self.post("applications/app0/confirm")
        a = self.state()["applications"][0]
        self.assertTrue(a["confirmed"])
        rsp = self.client.get("/api/calendar/app0.ics")
        self.assertIn("BEGIN:VEVENT", rsp.text)
        self.assertIn("DTSTART:", rsp.text)
        self.post("applications/app0/reschedule")
        b = self.state()["applications"][0]
        self.assertFalse(b["confirmed"])
        self.assertNotEqual(b["start_at"], a["start_at"])
        self.post("applications/app0/withdraw")
        self.assertEqual(self.client.get("/api/calendar/app0.ics").status_code, 404)

    def test_waitlist(self):
        self.post("demo", id="student9")
        self.assertEqual(self.state()["applications"][0]["status"], "Awaiting slot")
        date = (datetime.now(IST) + timedelta(days=2)).strftime("%Y-%m-%dT")
        self.post("windows", start=date + "11:15", end=date + "12:00")
        self.post("windows", 409, start=date + "11:30", end=date + "12:00")
        self.assertEqual(self.state()["applications"][0]["status"], "Scheduled")
        self.post("applications/app9/reschedule", 409)
        self.assertEqual(self.state()["applications"][0]["status"], "Scheduled")
        self.post("windows", remove=self.state()["windows"][0]["id"])
        self.assertEqual(self.state()["applications"][0]["status"], "Scheduled")

    def test_concurrent_approvals(self):
        def approve(i):
            with self.app.test_client() as client:
                return client.post(
                    f"/api/applications/app{i}/approve", headers=HEADERS, json={}
                ).status_code

        with ThreadPoolExecutor(4) as pool:
            results = list(pool.map(approve, [0, 1, 2, 3]))
        self.assertEqual(results, [200] * 4)
        schedule = sorted(
            (a["start_at"], a["end_at"]) for a in self.state()["applications"] if a["start_at"]
        )
        self.assertEqual(len(schedule), 7)
        self.assertTrue(all(a[1] <= b[0] for a, b in zip(schedule, schedule[1:])))

    def test_ask(self):
        result = self.post("applications/app0/ask", question="What was built with Flask?")
        self.assertIsNone(result["model"])
        self.assertIn("Flask", result["sources"][0]["text"])
        self.assertFalse(self.post("applications/app0/ask", question="Kubernetes")["sources"])

    def test_interview_brief_without_model(self):
        b = self.post("applications/app0/brief")
        self.assertIsNone(b["model"])
        self.assertTrue(b["questions"])
        self.assertTrue(any("Flask" in r["text"] for r in b["sources"]))
        self.student()
        self.post("applications/app1/brief", 404)

    def test_withdrawn_application_cannot_be_approved(self):
        self.student()
        self.post("applications/app0/withdraw")
        self.assertFalse(self.state()["applications"][0]["start_at"])
        self.recruiter()
        self.post("applications/app0/approve", 409)

    def test_separate_private_workflow(self):
        self.register("Hiring", "recruiter")
        jid = self.post(
            "jobs",
            title="Backend",
            location="Remote",
            description="Python and Git",
            required=["Python", "Git"],
            min_cgpa=7,
            max_backlogs=1,
            duration=30,
        )["id"]
        date = (datetime.now(IST) + timedelta(days=3)).strftime("%Y-%m-%dT")
        self.post("windows", start=date + "11:00", end=date + "12:00")
        self.register("Person", "student")
        self.post("profile", name="Person", skills=["Python"], text="Technical skills: Python")
        aid = self.post("jobs/" + jid + "/apply")["id"]
        self.post("windows", start=date + "11:15", end=date + "12:00")
        self.assertEqual(len(self.state()["applications"]), 1)
        self.register("Other", "recruiter")
        self.assertEqual(self.state()["applications"], [])
        self.post("applications/" + aid + "/approve", 404)
        self.post("login", email="hiring@example.org", password="example123456")
        self.assertEqual(self.post("applications/" + aid + "/approve")["status"], "Scheduled")
        self.recruiter()
        self.assertFalse(any(a["id"] == aid for a in self.state()["applications"]))


class LogicTests(unittest.TestCase):
    def test_slot_boundaries(self):
        self.assertIsNone(find_slot([(0, 3600)], [(1800, 4500)], [(2700, 3600)], 1800, 0))
        self.assertEqual(find_slot([(0, 7200)], [(600, 7200)], [(900, 3600)], 1800, 0), 3600)
        self.assertEqual(find_slot([(0, 1800)], [(0, 1800)], [(1800, 3600)], 1800, 0), 0)

    def test_skills_and_negation(self):
        skills = ai.skills("JavaScript React.js C++ Postgres GitHub")
        self.assertIn("C++", skills)
        self.assertNotIn("C", skills)
        self.assertNotIn("Java", skills)
        self.assertNotIn("Git", skills)
        self.assertIn("React", skills)
        self.assertIn("SQL", skills)
        report = ai.evidence(
            ai.parse("No experience with Python"),
            dict(required=["Python"], preferred=[], min_cgpa=7, max_backlogs=1),
        )
        self.assertEqual(report["matched"], 0)
        self.assertEqual(report["checks"][0]["result"], "Unknown")

    def test_unsupported_answers_are_removed(self):
        with patch.object(ai, "generate", return_value={"answer": "Unsupported", "citations": [9]}):
            self.assertFalse(ai.ask("SQL", "Built SQL reports", {"llm": "test"})["answer"])
        with patch.object(ai, "generate", return_value={"answer": "SQL reports", "citations": [1]}):
            self.assertEqual(
                ai.ask("SQL", "Built SQL reports", {"llm": "test"})["answer"], "SQL reports"
            )

    def test_extraction_checks_verbatim(self):
        with patch.object(
            ai,
            "generate",
            return_value=dict(
                name=["Invented"],
                education=[],
                experience=[],
                projects=[],
                skills=["Quantum computing", "Flask"],
                certifications=[],
            ),
        ):
            p = ai.parse("Priya Shah\nSkills: Flask")
            ai.enrich(p, "test")
            self.assertEqual(p["name"], "Priya Shah")
            self.assertEqual(p["skills"], ["Flask"])


if __name__ == "__main__":
    unittest.main()

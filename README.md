# CampusHire

CampusHire helps a college placement office coordinate applications and interviews. Students upload a résumé once, recruiters check the evidence behind each skill, and the app books a shared time after a person approves the interview.

![CampusHire recruiter dashboard with fictional applications and appointments](docs/desktop.png)

[Quick start](#run-on-windows) · [Demo walkthrough](#five-minute-demo) · [Architecture](#architecture) · [Testing](VERIFICATION.md)

## Architecture

```mermaid
flowchart TD
    A[Student] --> UI[React dashboard]
    R[Recruiter] --> UI
    P[Placement officer] --> UI
    UI --> API[Flask API]
    API --> Docs[PDF, DOCX or text parser]
    Docs --> Draft[Student reviews draft]
    Draft --> DB[(SQLite or PostgreSQL)]
    DB --> Match[Application snapshot and role checklist]
    Match --> Search[TF-IDF passage retrieval]
    Search --> LLM[Optional local Ollama model]
    LLM --> Review[Interview brief with sources]
    Search --> Review
    Review --> Human{Recruiter approves?}
    Human -->|Yes| Slot[Intersect availability and skip conflicts]
    Slot --> Calendar[Booking or waiting list]
    Calendar --> DB
```

| Component | Implementation |
| --- | --- |
| Interface | React, Lucide, CSS and esbuild |
| Server | Python, Flask and Waitress |
| Document reading | pypdf and defusedxml |
| Retrieval and generation | TF-IDF, cosine similarity, optional local embeddings and Ollama |
| Persistence | SQLite by default, PostgreSQL via psycopg |
| Scheduling | Sorted interval intersection, transactional reservations and iCalendar export |

## Run on Windows

1. Install Python with pip, then clone the project with `git clone https://github.com/SAHESH-debug/CampusHire.git` or extract the GitHub ZIP. Open the CampusHire folder.
2. Double-click **Start CampusHire.cmd**. It starts the local server and opens **http://127.0.0.1:5068**. Keep the terminal window open. Press Ctrl+C in that window to stop it.
3. The first launch needs internet access to install Python dependencies inside the project. Tested on Windows with Python 3.15. The frontend is prebuilt. No Node installation is needed to run it.
4. Ollama is optional. Start it before opening CampusHire to enable the local language model. Look for **Local AI** in the sidebar, or use the refresh icon after starting Ollama. The first query may take several minutes while the model loads.

No Redis, Celery, API key or cloud account is needed. The sample documents, source and installed models stay separate. The package does not include model weights.

## Five-minute demo

Use fictional data only in the shared demo. The top-right **Demo** menu switches accounts. At small screen sizes the menu icon at top left opens the navigation.

1. Start in **Recruiter**. Open **Aanya Iyer** in the review queue. See the academic checks, required skills and exact excerpts. Choose **Prepare interview brief** or ask “What did the candidate build with Flask?”.
2. Select **Demo → Sample Applicant → Open student view**. Choose **My résumé** and upload `samples/Resume-Jaya.pdf`. The student already has upcoming availability. Confirm the extracted CGPA of 8.65, check the projects and select **Save profile**. A profile name change updates this account's display name. It remains labeled Sample Applicant in the menu.
3. In **Find roles**, choose **Backend Engineer**, then **Apply now**. Confirm sharing the saved profile and résumé text. The test address in the résumé does not replace the signed-in account's contact email.
4. Switch back to **Recruiter**, open Jaya's application and inspect the excerpts. Ask “What evidence of SQL is there?” or generate a brief. Review the claims, then choose **Approve interview**. An available slot is booked inside CampusHire.
5. Return to **Sample Applicant → Interviews**. Open the appointment to confirm, download the calendar file or reschedule. In the admin view, check the directory and applications across this demo workspace.
6. To try a new opening, choose **Post a role**. Paste the description in `samples/Backend-role.txt`, select **Suggest skills from description**, edit the required and preferred lists, then publish. For best results put each list on a separate line. Role descriptions are analysed with a local dictionary.

Demo data persists across restarts. The sample dates are calculated when the database is first created. If they have passed, add future windows in both account views. To start a separate sandbox without deleting prior work, stop the server and set CAMPUSHIRE_HOME to a new empty directory before restarting.

## How decisions and scheduling work

![Application review with academic checks and résumé evidence](docs/review.png)


- Each student can have three active applications, one per specific role. A withdrawal, decline or completion frees an active place. A submitted application keeps a snapshot, even after profile edits. An existing application cannot be resubmitted to the same opening.
- The checklist counts required skills found in submitted text. For example, 3/4 means three of four required skills have text evidence. A mention is not proof of proficiency. Context labels use simple action words. A missing mention is unverified. Preferred skills, academic requirements and backlogs appear separately. The algorithm makes no automatic approval or rejection.
- Only an application to that role can be reviewed. A recruiter can see their own openings and applicants. Students see their own applications. An admin can review the whole workspace. Registered users and demo accounts cannot see each other's applications.
- Approval finds the first shared time in the two in-app availability lists. It uses the full interview duration, a five-minute lead time, 15-minute start increments and existing bookings for either participant. Times display in IST (UTC+05:30). One recruiter account represents one interviewer.
- If no time fits, the status becomes **Awaiting slot**. Adding a window retries eligible waiting applications. The student can confirm or withdraw. Rescheduling keeps the old booking when no replacement exists. Removing an availability window does not cancel appointments. After the end time the recruiter can mark an interview completed.
- The calendar download is an iCalendar file. It does not check Google or Outlook availability, create a Meet link or send email. Import the latest file after changes and check your calendar for stale entries. The contact addresses appear in the booking details.

## AI and retrieval

The parser accepts text PDFs up to 12 pages, DOCX, UTF-8 TXT and pasted text. The upload limit is 5 MB and extracted text is limited to 32,000 characters. The app reads DOCX body paragraphs. It has no OCR, so image-only scans need a text layer. Multi-column layouts and incomplete headings can cause mistakes. Check every field.

The built-in parser extracts sections, a name, email, CGPA, backlogs and skill terms. If enabled, a local model can supplement the draft with verbatim spans from the first 7,800 characters. The student can correct values before saving. The profile editor preserves the source separately so edits to skill tags cannot silently manufacture supporting passages.

For résumé questions, the app retrieves section-labeled passages from that single application using TF-IDF, cosine similarity and a small vocabulary of related terms. The interview brief also uses the role description and matched excerpts. When available, Ollama generates an answer with numbered source references. Citation indices are checked, but the model's claims can be wrong. Read the original excerpts. Without a model, the app shows retrieved passages and rule-based interview prompts.

Ollama requests go to the loopback address on port 11434. The tested model was `gemma4:e4b`. Set CAMPUSHIRE_LLM to the exact name of a locally installed model that supports structured generation. An optional compatible embedding model can rerank the first 32 passages. Set CAMPUSHIRE_EMBED to an installed model such as `all-minilm:latest`. The tested path used TF-IDF without a dense embedding model. No vector extension or long-term embedding store is needed for a single résumé.

## Separate accounts

Choose **Sign out** and **Create account**. Student and recruiter self-registration use an email address and password of at least 10 characters. Use distinct addresses. The .test domain is reserved for demo users. Registered accounts start outside the demo. Post a new opening as a registered recruiter and add future availability for both accounts. Use separate browser profiles or sign out between roles.

For a local administrator, run `python run.py --admin` in the project directory after the Windows launcher has installed its dependencies. There are no bundled admin passwords. Set CAMPUSHIRE_DEMO to 0 to hide demo access.

## Development

In a new PowerShell window in this directory, use a Python virtual environment for source work.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
.\.venv\Scripts\python.exe run.py
```

Use `python run.py --port 5060` if the default port is occupied. The convenience launcher uses packages under instance/deps for the same Python version, if present.

The default database is SQLite at `instance/campus.sqlite`. For PostgreSQL, install `requirements-postgres.txt`, then set CAMPUSHIRE_DATABASE to your connection URI for a dedicated, empty development database. Set connection details privately outside source control. The application creates its own tables. Existing projects are not migrated. CAMPUSHIRE_HOME sets the default data directory. CAMPUSHIRE_SECRET can override the random session secret. CAMPUSHIRE_AI=0 disables all model calls.

To rebuild the frontend or run the isolated browser test, use Node.js with npm and installed Microsoft Edge. Make sure the Python command resolves to the environment with the packages installed.

```powershell
npm.cmd ci
npm.cmd run build
node tests/browser.cjs
$env:TEST_LOCAL_AI = "1"
node tests/browser.cjs
```

The browser test uses a temporary SQLite database and port 5089. The second run expects a functioning local model. No external messages are sent. See [Verification](VERIFICATION.md) for the checks performed.

## Source map

| File | Purpose |
| --- | --- |
| run.py | Loopback-only Waitress server and admin setup |
| portal/__init__.py | Flask routes, permissions, profile snapshots and application workflow |
| portal/documents.py | PDF, DOCX and TXT extraction |
| portal/intelligence.py | Skills, evidence, retrieval, local generation and fallback |
| portal/schedule.py | Two-pointer interval intersection, busy-time scan and calendar export |
| portal/db.py | Database schema and transactional writes |
| portal/sample.py | Fictional accounts, jobs and future availability |
| ui/ | React source and styles |
| portal/static/ | Prebuilt interface and font licenses |
| tests/ | Python tests and headless Edge workflow |

## Limits before any real deployment

This is a local prototype for controlled demonstrations. Keep it on loopback and use trusted sample files. Shared demo accounts are intentionally accessible to anyone who can use the running app. Uploaded binaries are not retained by the app, but saved text, profile copies and bookings persist in the database. Existing application copies remain after withdrawal. Protect the instance folder and keep it out of any distribution.

For institution-wide use, add verified recruiter onboarding, authentication hardening, comprehensive audit logs, secure file isolation, consent and deletion workflows, data protection review and evaluation on representative résumés. Test extraction errors and fairness with human reviewers before considering any use in hiring. The prototype has no automated hiring decision, fraud verification or measured hiring accuracy.


## Roadmap

- Evaluate extraction and retrieval against manually labelled résumés.
- Add OCR for scanned documents and support more résumé layouts.
- Integrate calendar availability, meeting links and email notifications with user consent.
- Add recruiter verification and a retention policy for application snapshots.

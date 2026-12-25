# Verification notes

## Automated checks

The Python suite passed **20 tests** with isolated SQLite databases. These cover account and demo separation, student and recruiter permissions, cross-origin write rejection, résumé input and validation, job creation, duplicate applications, the application limit, snapshots, waitlists, conflicting appointments, rescheduling, confirmation, calendar export and concurrent approvals. Run `python -m unittest discover -s tests -v` in an environment with the dependencies installed.

## Browser walkthrough

A headless Microsoft Edge session opened the bundled React interface with a separate sample database. The test posted a Platform Intern role, extracted requirements, uploaded the sample PDF as Sample Applicant and checked the extracted name and 8.65 CGPA. It submitted the application, switched to Recruiter, generated a brief and asked for SQL evidence. It approved the interview, switched back, confirmed the slot, downloaded the calendar event and opened the admin directory.

The dashboard was checked for horizontal overflow at 320, 390, 768, 1050, 1100, 1240 and 1440 pixels. Desktop and mobile previews were inspected visually.

## Local AI check

The local model and PostgreSQL checks were performed before the project was renamed. The CampusHire browser workflow was retested with the model disabled.

The working local path used Ollama with **gemma4:e4b**, sparse TF-IDF retrieval, term expansion and numbered source excerpts. In the PDF trial the interview brief referred to Flask APIs for managing equipment loans and automated tests with Pytest. Both passages were present in the supplied sample. The SQL question returned the skill list and the PostgreSQL transaction excerpt.

Local model startup may be slow. The separate dense embedding route was not validated with a dedicated embedding model. The installed small Gemma model failed the embedding check and is excluded from automatic embedding selection. Text retrieval and rule-based questions also work with model calls disabled.

## Database and packaging

The PostgreSQL smoke test used a disposable PostgreSQL 19 cluster on loopback. It initialized the demo, loaded the dashboard, booked an interview and exported the event. No existing database or external calendar was used. The full test suite uses SQLite.

The package contains a prebuilt frontend, app source, Windows launcher, Python dependency lists and fictional example files. No user résumé, original database, credentials, installed Ollama weights or active sessions are included.

These are functional checks with fictional examples. They do not establish predictive validity, extraction accuracy across résumé formats, production security or suitability for automated employment decisions.

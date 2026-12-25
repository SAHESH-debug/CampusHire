import React, { useState, useRef } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CalendarPlus,
  Clock3,
  FileUp,
  FileText,
  Sparkles,
  Plus,
  Send,
  Trash2,
  Search,
  MapPin,
} from "lucide-react";
import {
  api,
  day,
  time,
  dateISO,
  words,
  join,
  spinner,
  Avatar,
  Status,
  TagList,
  Field,
  Empty,
  Title,
  Panel,
  Link,
  Modal,
  Meter,
  ApplicationRows,
  Appointment,
  Meeting,
} from "./shared";

export function Profile({ s, models, run, go, notify }) {
  const [p, set] = useState({ name: s.user.name, ...s.profile, skillText: join(s.profile.skills) });
  const [loading, busy] = useState(false),
    [ai, enhance] = useState(true),
    [info, note] = useState("");
  const ref = useRef();
  const field = (k, label, options) => (
    <Field
      label={label}
      value={p[k] ?? ""}
      onChange={(e) => set({ ...p, [k]: e.target.value })}
      {...options}
    />
  );
  async function parse(file) {
    if (!file && !p.text?.trim()) return notify("Choose a file or paste the résumé first.", true);
    let body = { text: p.text, ai: ai && !!models.llm };
    if (file) {
      body = new FormData();
      body.append("file", file);
      body.append("ai", String(ai && !!models.llm));
    }
    busy(true);
    note("");
    try {
      const data = await api("parse", body);
      set({ ...p, ...data, skillText: join(data.skills), name: data.name || p.name });
      note(
        data.notice || "Draft extracted with " + data.engine + ". Check every field before saving.",
      );
    } catch (e) {
      notify(e.message, true);
    } finally {
      busy(false);
      ref.current.value = "";
    }
  }
  return (
    <>
      <Title title="My résumé" sub="Check the draft before sharing it with a recruiter." />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run("profile", { ...p, skills: words(p.skillText) }, "Profile saved", () => go("roles"));
        }}
        className="profileGrid"
      >
        <Panel title="Résumé source" right={<FileText size={19} />}>
          <div className="pad stack">
            {s.user.demo === 1 ? (
              <div className="notice">The demo is shared. Use fictional details only.</div>
            ) : null}
            <input
              ref={ref}
              type="file"
              hidden
              accept=".pdf,.docx,.txt"
              onChange={(e) => e.target.files[0] && parse(e.target.files[0])}
            />
            <button
              disabled={loading}
              type="button"
              className="upload"
              onClick={() => ref.current.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer.files[0]) parse(e.dataTransfer.files[0]);
              }}
            >
              <FileUp size={26} />
              <strong>Upload résumé</strong>
              <small>Drop or select PDF, DOCX or TXT · 5 MB</small>
            </button>
            {models.llm ? (
              <label className="opt">
                <input type="checkbox" checked={ai} onChange={(e) => enhance(e.target.checked)} />
                Use local AI · {models.llm}
              </label>
            ) : (
              <small>Using the built-in parser. No model connected.</small>
            )}
            {field("text", "Or paste résumé text", {
              area: true,
              rows: 11,
              placeholder: "Education, skills, projects and experience…",
              maxLength: 32000,
              disabled: loading,
            })}
            <button disabled={loading} type="button" className="secondary" onClick={() => parse()}>
              {loading ? spinner : <Sparkles />}
              {loading ? "Extracting…" : "Extract from text"}
            </button>
            {loading && (
              <small>The first local model run can take a few minutes. Stay on this page.</small>
            )}
            {info && <div className="notice good">{info}</div>}
            <p className="muted">
              CampusHire saves the text and profile you submit. The original file is discarded.
            </p>
          </div>
        </Panel>
        <Panel title="Profile details">
          <fieldset className="pad stack" disabled={loading}>
            <div className="two">
              {field("name", "Full name", { required: true, maxLength: 80 })}
              {field("roll", "Roll number", { maxLength: 40 })}
            </div>
            <small>
              Account contact · {s.user.email}
              {p.email && p.email !== s.user.email ? " (résumé lists " + p.email + ")" : ""}
            </small>
            {field("education", "Education", { area: true, rows: 3 })}
            <div className="two">
              {field("cgpa", "CGPA out of 10", {
                type: "number",
                step: "0.01",
                min: 0,
                max: 10,
                placeholder: "Unknown",
              })}
              {field("backlogs", "Active backlogs", {
                type: "number",
                min: 0,
                max: 99,
                placeholder: "Unknown",
              })}
            </div>
            {field("skillText", "Skills · separate with commas", {
              area: true,
              rows: 2,
              placeholder: "Python, SQL, …",
            })}
            {field("projects", "Projects", { area: true, rows: 3 })}
            {field("experience", "Experience & internships", { area: true, rows: 3 })}
            {field("certifications", "Certifications", { area: true, rows: 2 })}
            <p className="muted">
              New applications use this profile. Existing applications keep their original copy.
            </p>
            <button className="primary">
              <Check />
              Save profile
            </button>
          </fieldset>
        </Panel>
      </form>
    </>
  );
}

export function RoleEditor({ close, run, notify }) {
  const [draft, set] = useState({
    title: "",
    description: "",
    location: "",
    required: "",
    preferred: "",
    min_cgpa: 0,
    max_backlogs: 0,
    duration: 45,
  });
  const field = (k, label, options) => (
    <Field
      label={label}
      value={draft[k]}
      onChange={(e) => set({ ...draft, [k]: e.target.value })}
      required
      {...options}
    />
  );
  async function analyse() {
    try {
      const data = await api("analyse", { description: draft.description });
      if (!data.required.length && !data.preferred.length)
        return notify("No known skills detected. Enter them below.", true);
      set({ ...draft, required: join(data.required), preferred: join(data.preferred) });
    } catch (e) {
      notify(e.message, true);
    }
  }
  return (
    <Modal title="Post a role" close={close}>
      <form
        className="pad stack"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            "jobs",
            { ...draft, required: words(draft.required), preferred: words(draft.preferred) },
            "Role published",
            close,
          );
        }}
      >
        {field("title", "Job title", { placeholder: "e.g. Product Designer", maxLength: 90 })}
        {field("location", "Location & work mode", {
          placeholder: "e.g. Bengaluru · Hybrid",
          maxLength: 100,
        })}
        {field("description", "Job description", {
          area: true,
          rows: 5,
          placeholder: "List required skills, then preferred skills on a new line…",
          maxLength: 6000,
        })}
        <button type="button" className="secondary" onClick={analyse}>
          <Sparkles />
          Suggest skills from description
        </button>
        {field("required", "Required skills · comma separated", {
          placeholder: "Figma, User Research",
        })}
        {field("preferred", "Preferred skills · optional", {
          required: false,
          placeholder: "Design Systems, Prototyping",
        })}
        <div className="two">
          {field("min_cgpa", "Minimum CGPA", { type: "number", min: 0, max: 10, step: 0.01 })}
          {field("max_backlogs", "Allowed backlogs", { type: "number", min: 0, max: 99 })}
        </div>
        {field("duration", "Interview length in minutes", {
          type: "number",
          min: 15,
          max: 120,
          step: 15,
        })}
        <button className="primary">
          Publish role <ArrowRight />
        </button>
      </form>
    </Modal>
  );
}

export function Roles({ s, run, go, create, open, filterRole }) {
  const [term, set] = useState(""),
    student = s.user.role === "student";
  const rows = s.jobs.filter(
    (j) =>
      (j.live || !student) &&
      [j.title, j.company, j.location, ...j.required, ...j.preferred]
        .join(" ")
        .toLowerCase()
        .includes(term.toLowerCase()),
  );
  return (
    <>
      <Title
        title={student ? "Find roles" : "Job roles"}
        sub={
          student
            ? "Apply for up to three active roles at a time."
            : "Manage openings and view applications by role."
        }
      >
        {s.user.role === "recruiter" && (
          <button className="primary" onClick={create}>
            <Plus />
            Post a role
          </button>
        )}
      </Title>
      <div className="filter">
        <Search size={18} />
        <input
          placeholder="Search titles, locations or skills"
          aria-label="Search roles"
          value={term}
          onChange={(e) => set(e.target.value)}
        />
      </div>
      <div className="jobs">
        {rows.map((j) => {
          const applicants = s.applications.filter((a) => a.job === j.id),
            applied = student && applicants[0];
          return (
            <section key={j.id} className="panel job pad stack">
              <div className="spread">
                <span className="eyebrow">{j.company}</span>
                <Status value={j.live ? "Open" : "Closed"} />
              </div>
              <div>
                <h2>{j.title}</h2>
                <small className="inline">
                  <MapPin size={14} />
                  {j.location}
                </small>
              </div>
              <p className="prose">{j.description}</p>
              <div>
                <h4>Required</h4>
                <TagList items={j.required} />
              </div>
              {j.preferred.length > 0 && (
                <div>
                  <h4>Preferred</h4>
                  <TagList items={j.preferred} />
                </div>
              )}
              <small>
                CGPA ≥ {j.min_cgpa} · Backlogs ≤ {j.max_backlogs} · {j.duration} min interview
              </small>
              {student ? (
                <footer>
                  {applied ? (
                    <Link onClick={() => open(applied)}>View application</Link>
                  ) : !s.profile.name ? (
                    <Link onClick={() => go("profile")}>Complete your profile</Link>
                  ) : (
                    <button
                      className="primary"
                      onClick={() => {
                        if (
                          confirm(
                            "Share your saved profile, résumé text and account email with " +
                              j.company +
                              " for " +
                              j.title +
                              "?",
                          )
                        )
                          run("jobs/" + j.id + "/apply", {}, "Application submitted", () =>
                            go("applications"),
                          );
                      }}
                    >
                      Apply now
                      <ArrowUpRight />
                    </button>
                  )}
                </footer>
              ) : (
                <footer>
                  <Link onClick={() => filterRole(j.id)}>{applicants.length} applications</Link>
                  {s.user.role === "recruiter" && (
                    <button
                      className="subtle"
                      onClick={() =>
                        run(
                          "jobs/" + j.id + "/toggle",
                          {},
                          j.live ? "Role closed to new applicants" : "Role reopened",
                        )
                      }
                    >
                      {j.live ? "Close role" : "Reopen"}
                    </button>
                  )}
                </footer>
              )}
            </section>
          );
        })}
      </div>
      {!rows.length && (
        <Empty
          title="No matching roles"
          detail={
            student ? "New openings will appear here." : "Publish a role or try another search."
          }
        />
      )}
    </>
  );
}

function Ask({ a, models }) {
  const [q, set] = useState(""),
    [result, show] = useState(null),
    [waiting, busy] = useState(false);
  async function submit(e, brief = false) {
    e.preventDefault();
    busy(true);
    show(null);
    try {
      show(
        await api(
          "applications/" + a.id + (brief ? "/brief" : "/ask"),
          brief ? {} : { question: q },
        ),
      );
    } catch (e) {
      show({ error: e.message });
    } finally {
      busy(false);
    }
  }
  return (
    <section className="ask stack">
      <div className="spread">
        <h3 className="inline">
          <Sparkles size={17} />
          Ask this résumé
        </h3>
        <small>{models.llm || "Text search"}</small>
      </div>
      <button className="secondary" disabled={waiting} onClick={(e) => submit(e, true)}>
        Prepare interview brief <ArrowRight />
      </button>
      <form onSubmit={submit}>
        <input
          aria-label="Question"
          required
          placeholder="What projects used SQL?"
          value={q}
          maxLength={350}
          onChange={(e) => set(e.target.value)}
        />
        <button className="primary" aria-label="Ask" disabled={waiting}>
          {waiting ? spinner : <Send />}
        </button>
      </form>
      {waiting && <small>Searching this résumé. The first model run may take a few minutes.</small>}
      {!waiting && !result && (
        <small>
          Ask about a specific skill or project. Check the cited text before using an answer.
        </small>
      )}
      {result &&
        (result.error ? (
          <p role="alert">{result.error}</p>
        ) : (
          <>
            {result.answer ? (
              <p>{result.answer}</p>
            ) : (
              <p>
                {result.questions
                  ? "Suggested questions based on the skill checklist. No AI summary was generated."
                  : result.sources.length
                    ? "Search results only. No AI answer was generated."
                    : "No supporting passage found. Try a more specific question."}
              </p>
            )}
            {result.questions?.map((q, i) => (
              <p key={i}>
                <strong>{i + 1}.</strong> {q}
              </p>
            ))}
            <small>
              {result.retrieval}
              {result.model ? " · Generated by " + result.model : ""}
            </small>
            {result.sources.map((p, i) => (
              <blockquote key={i}>
                <b>
                  [{p.number || i + 1}] {p.section}
                </b>{" "}
                {p.text}
              </blockquote>
            ))}
          </>
        ))}
    </section>
  );
}

export function Review({ a, s, close, models, run }) {
  const student = s.user.role === "student",
    p = a.snapshot,
    r = a.report;
  const act = (action) =>
    run("applications/" + a.id + "/" + action, {}, (data) =>
      data.status === "Awaiting slot"
        ? "Approved · awaiting availability"
        : data.status === "Scheduled"
          ? "Interview updated"
          : "Application updated",
    );
  return (
    <Modal title="Application details" close={close} wide>
      <div className="pad stack">
        <div className="spread">
          <div className="person">
            <Avatar name={a.candidate} large />
            <span>
              <h2>{a.candidate}</h2>
              <small>
                {a.title} · {a.company}
              </small>
            </span>
          </div>
          <Status value={a.status} />
        </div>
        <small>
          {p.roll && p.roll + " · "}
          {a.student_email} · Applied {day(a.created)}
        </small>
        <Meeting a={a} act={act} student={student} />
        <div className="two">
          {r.checks.map((c) => (
            <div className="check" key={c.label}>
              <div>
                <strong>
                  {c.label} · {c.value === "" ? "—" : c.value}
                </strong>
                <small>Required {c.rule}</small>
              </div>
              <Status value={c.result} />
            </div>
          ))}
        </div>
        <div>
          <div className="spread">
            <h3>Required skills found</h3>
            <Meter r={r} />
          </div>
          <p className="muted">
            Coverage counts résumé mentions. It does not measure proficiency. Check each excerpt.
          </p>
        </div>
        <Ask a={a} models={models} />
        <div className="evidence">
          {r.items.map((x) => (
            <div key={x.skill}>
              <div className="spread">
                <strong>
                  {x.skill}
                  {x.level === "preferred" && <small> · Preferred</small>}
                </strong>
                <Status value={x.state} />
              </div>
              {x.source ? (
                <p>
                  <b>{x.source.section}</b> “{x.source.text}”
                </p>
              ) : (
                <p>
                  {x.state === "Self-reported"
                    ? "Listed in the profile only."
                    : "No clear evidence found. Ask the candidate."}
                </p>
              )}
            </div>
          ))}
        </div>
        <details>
          <summary>View submitted profile & résumé</summary>
          <div className="stack pad">
            {["education", "projects", "experience", "certifications"].map(
              (k) =>
                p[k] && (
                  <div key={k}>
                    <h4>{k}</h4>
                    <p className="prose">{p[k]}</p>
                  </div>
                ),
            )}
            <TagList items={p.skills} />
            <pre>{p.text || "No résumé text submitted."}</pre>
          </div>
        </details>
        {student && ["In review", "Awaiting slot", "Scheduled"].includes(a.status) && (
          <button
            className="danger"
            onClick={() => {
              if (
                confirm(
                  "Withdraw this application and release any booking? You cannot reapply to this role.",
                )
              )
                act("withdraw");
            }}
          >
            Withdraw application
          </button>
        )}
        {!student && a.status === "In review" && (
          <footer className="decision">
            <small>Approval books the earliest shared slot.</small>
            <div className="buttons">
              <button
                className="danger"
                onClick={() => {
                  if (confirm("Decline this application? This is final.")) act("decline");
                }}
              >
                Decline
              </button>
              <button className="primary" onClick={() => act("approve")}>
                <CalendarPlus />
                Approve interview
              </button>
            </div>
          </footer>
        )}
      </div>
    </Modal>
  );
}

export function Interviews({ s, open, run }) {
  const [date, setDate] = useState(dateISO(s.now + 86400)),
    [from, setFrom] = useState("10:00"),
    [to, setTo] = useState("12:00");
  const student = s.user.role === "student",
    admin = s.user.role === "admin";
  const booked = s.applications
    .filter((a) => a.status === "Scheduled")
    .sort((a, b) => a.start_at - b.start_at);
  const waiting = s.applications.filter((a) => a.status === "Awaiting slot");
  return (
    <>
      <Title title="Interviews" sub="All times are in India Standard Time (UTC+5:30)." />
      <div className={admin ? "stack" : "split"}>
        <div className="stack">
          <Panel title="Booked interviews" right={<span className="count">{booked.length}</span>}>
            {booked.map((a) => (
              <div className="booked" key={a.id}>
                <Appointment {...{ a, open, student }} />
                <div className="buttons">
                  <Status value={a.confirmed ? "Confirmed" : "Pending confirmation"} />
                  <a
                    className="icon"
                    title="Download calendar file"
                    href={"/api/calendar/" + a.id + ".ics"}
                  >
                    <CalendarPlus size={18} />
                  </a>
                </div>
              </div>
            ))}
            {!booked.length && (
              <Empty
                title="No interviews yet"
                detail="Approved applications are booked when both sides are available."
              />
            )}
          </Panel>
          <Panel title="Awaiting a shared slot">
            <ApplicationRows rows={waiting} {...{ student, open }} />
          </Panel>
        </div>
        {!admin && (
          <Panel title="My availability" right={<Clock3 size={18} />}>
            <form
              className="pad stack"
              onSubmit={(e) => {
                e.preventDefault();
                run(
                  "windows",
                  { start: date + "T" + from, end: date + "T" + to },
                  "Availability added · approved applications checked",
                );
              }}
            >
              <p>Share a window for automatic booking. Start times fall on 15-minute intervals.</p>
              <Field
                label="Date"
                type="date"
                min={dateISO(s.now)}
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
              <div className="two">
                <Field
                  label="From"
                  type="time"
                  required
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
                <Field
                  label="To"
                  type="time"
                  required
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </div>
              <button className="primary">
                <Plus />
                Add availability
              </button>
              {s.windows.map((w) => (
                <div className="spread window" key={w.id}>
                  <div>
                    <strong>{day(w.start_at)}</strong>
                    <small>
                      {time(w.start_at)} – {time(w.end_at)}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="icon"
                    aria-label="Remove window"
                    onClick={() =>
                      run(
                        "windows",
                        { remove: w.id },
                        "Window removed. Booked times are unchanged.",
                      )
                    }
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              ))}
              <small>Removing a window keeps existing bookings.</small>
            </form>
          </Panel>
        )}
      </div>
    </>
  );
}

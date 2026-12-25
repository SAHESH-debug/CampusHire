import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeft,
  Plus,
  Search,
  Sparkles,
  UsersRound,
  CircleAlert,
  RefreshCw,
  Layers3,
  CalendarCheck2,
} from "lucide-react";
import {
  api,
  fmt,
  spinner,
  Avatar,
  Brand,
  Field,
  Empty,
  Title,
  Panel,
  Link,
  Modal,
  ApplicationRows,
  Appointment,
} from "./shared";
import { Profile, Roles, RoleEditor, Review, Interviews } from "./workflows";
import "./styles.css";

function Login({ s, run }) {
  const [create, set] = useState(false),
    [role, choose] = useState("student");
  return (
    <main className="login">
      <div>
        <Brand />
        <section className="panel pad stack">
          <h1>{create ? "Create account" : "Welcome back"}</h1>
          <p>Sign in to your campus placement workspace.</p>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              run(
                create ? "register" : "login",
                Object.fromEntries(new FormData(e.target)),
                create ? "Account created" : "Signed in",
              );
            }}
          >
            {create && (
              <>
                <Field label="Account type">
                  <select name="role" value={role} onChange={(e) => choose(e.target.value)}>
                    <option value="student">Student</option>
                    <option value="recruiter">Recruiter</option>
                  </select>
                </Field>
                <Field label="Full name" name="name" required />
                {role === "recruiter" && <Field label="Company" name="company" required />}
              </>
            )}
            <Field label="Email" name="email" type="email" autoComplete="username" required />
            <Field
              label="Password"
              type="password"
              autoComplete={create ? "new-password" : "current-password"}
              name="password"
              minLength={10}
              required
              placeholder="At least 10 characters"
            />
            <button className="primary">
              {create ? "Create account" : "Sign in"}
              <ArrowRight />
            </button>
          </form>
          <button className="subtle" onClick={() => set(!create)}>
            {create ? "Already registered? Sign in" : "New here? Create account"}
          </button>
          {s.hasDemo && (
            <button
              className="secondary"
              onClick={() => run("demo", { id: "demo-recruiter" }, "Demo workspace")}
            >
              Explore the demo
            </button>
          )}
        </section>
      </div>
    </main>
  );
}
function Accounts({ s, close, run }) {
  const [selected, pick] = useState(s.user.role === "student" ? s.user.id : "student0");
  const change = (id) => run("demo", { id }, "Demo account switched", close);
  return (
    <Modal title="Switch demo view" close={close}>
      <div className="pad stack">
        <p>
          Demo edits are saved and shared on this computer. Use fictional details only. To try a
          fresh application, choose Sample Applicant.
        </p>
        <button className="account" onClick={() => change("demo-recruiter")}>
          <Building2 />
          <span>
            <strong>Recruiter</strong>
            <small>Maya Rao · Orbit Labs</small>
          </span>
          <ChevronRight />
        </button>
        <div className="stack group">
          <div className="inline">
            <GraduationCap />
            <strong>Student</strong>
          </div>
          <select aria-label="Student" value={selected} onChange={(e) => pick(e.target.value)}>
            {s.people
              .filter((p) => p.role === "student")
              .map((p) => (
                <option value={p.id} key={p.id}>
                  {p.id === "demo-applicant"
                    ? "Sample Applicant · " +
                      (p.name === "Sample Applicant" ? "Test upload" : p.name)
                    : p.name}
                </option>
              ))}
          </select>
          <button className="primary" onClick={() => change(selected)}>
            Open student view <ArrowRight />
          </button>
        </div>
        <button className="account" onClick={() => change("demo-admin")}>
          <Layers3 />
          <span>
            <strong>Placement admin</strong>
            <small>Riya Sen · All applications</small>
          </span>
          <ChevronRight />
        </button>
        <button className="subtle" onClick={() => run("logout", {}, "", close)}>
          Sign in or create a separate account
        </button>
      </div>
    </Modal>
  );
}

function Overview({ s, student, go, open, create, filterRole }) {
  const apps = s.applications,
    live = s.jobs.filter((j) => j.live),
    queue = apps.filter((a) => a.status === "In review");
  const upcoming = apps
    .filter((a) => a.status === "Scheduled" && a.end_at > s.now)
    .sort((a, b) => a.start_at - b.start_at);
  const stats = [
    ["Open roles", live.length, BriefcaseBusiness, "roles"],
    ["Applications", apps.length, UsersRound, "applications"],
    ["In review", queue.length, ClipboardList, "review"],
    ["Upcoming interviews", upcoming.length, CalendarCheck2, "interviews"],
  ];
  return (
    <>
      <Title
        title={student ? "Welcome, " + s.user.name.split(" ")[0] : "Hiring overview"}
        sub={
          student
            ? "Track applications and plan your next interview."
            : fmt(s.now, { weekday: "long", day: "numeric", month: "long", year: "numeric" })
        }
      >
        {s.user.role === "recruiter" && (
          <button className="primary" onClick={create}>
            <Plus />
            Post a role
          </button>
        )}
        {student && (
          <button className="primary" onClick={() => go("profile")}>
            <FileText />
            My résumé
          </button>
        )}
      </Title>
      <div className="stats">
        {stats.map(([title, n, Icon, page], i) => (
          <button onClick={() => go(page)} className={"stat s" + i} key={title}>
            <div className="spread">
              <span className="statIcon">
                <Icon size={21} />
              </span>
              <ArrowUpRight size={17} />
            </div>
            <div>
              <div className="num">{n}</div>
              <small>{title}</small>
            </div>
          </button>
        ))}
      </div>
      {student && (!s.profile.name || !s.windows.length) && (
        <div className="notice spread">
          <div>
            <h3>{s.profile.name ? "Add interview availability" : "Complete your profile"}</h3>
            <p>
              {s.profile.name
                ? "Share a time window so approved interviews can be booked."
                : "Upload your résumé and review the extracted details."}
            </p>
          </div>
          <Link onClick={() => go(s.profile.name ? "interviews" : "profile")}>Get started</Link>
        </div>
      )}
      <div className="split">
        <Panel
          title={student ? "My applications" : "Review queue"}
          right={<Link onClick={() => go(student ? "applications" : "review")}>View all</Link>}
        >
          <ApplicationRows rows={(student ? apps : queue).slice(0, 5)} {...{ open, student }} />
        </Panel>
        <Panel title="Next interviews" right={<span className="count">IST</span>} cls="upcoming">
          {upcoming.slice(0, 3).map((a) => (
            <Appointment key={a.id} {...{ a, open, student }} />
          ))}
          {!upcoming.length && (
            <Empty
              title="No upcoming interviews"
              detail="Set your availability before the next shortlist."
            />
          )}
          <div className="bottom">
            <button className="secondary" onClick={() => go("interviews")}>
              <CalendarDays />
              View schedule
            </button>
          </div>
        </Panel>
      </div>
      <Panel title="Open roles" right={<Link onClick={() => go("roles")}>Browse roles</Link>}>
        {live.slice(0, 4).map((j) => (
          <button
            className="jobLine"
            key={j.id}
            onClick={() => (student ? go("roles") : filterRole(j.id))}
          >
            <BriefcaseBusiness size={19} />
            <strong>{j.title}</strong>
            <small>{j.location}</small>
            <small>
              {student ? j.company : apps.filter((a) => a.job === j.id).length + " applications"}
            </small>
            <ChevronRight size={16} />
          </button>
        ))}
        {!live.length && (
          <Empty title="No open roles" detail="New opportunities will appear here." />
        )}
      </Panel>
    </>
  );
}

function Applications({ s, open, student, initial }) {
  const [term, set] = useState(""),
    [filter, choose] = useState(initial.status || ""),
    [job, select] = useState(initial.job || "");
  const rows = s.applications.filter(
    (a) =>
      (!filter || a.status === filter) &&
      (!job || a.job === job) &&
      [a.candidate, a.company, a.title, a.snapshot.roll]
        .join(" ")
        .toLowerCase()
        .includes(term.toLowerCase()),
  );
  return (
    <>
      <Title
        title="Applications"
        sub="Open an application to compare the résumé with role requirements."
      />
      <div className="filters">
        <div className="filter">
          <Search size={18} />
          <input
            aria-label="Search applications"
            placeholder="Search applications"
            value={term}
            onChange={(e) => set(e.target.value)}
          />
        </div>
        <select aria-label="Role filter" value={job} onChange={(e) => select(e.target.value)}>
          <option value="">All roles</option>
          {s.jobs.map((j) => (
            <option key={j.id} value={j.id}>
              {j.title}
            </option>
          ))}
        </select>
        <select aria-label="Status filter" value={filter} onChange={(e) => choose(e.target.value)}>
          <option value="">All statuses</option>
          {["In review", "Scheduled", "Awaiting slot", "Completed", "Withdrawn", "Declined"].map(
            (v) => (
              <option key={v}>{v}</option>
            ),
          )}
        </select>
      </div>
      <Panel title={rows.length + " application" + (rows.length === 1 ? "" : "s")}>
        <ApplicationRows {...{ rows, open, student }} />
      </Panel>
    </>
  );
}
function Directory({ s }) {
  const [term, search] = useState("");
  return (
    <>
      <Title title="Directory" sub="Students, recruiters and administrators in this workspace." />
      <div className="filter">
        <Search size={18} />
        <input
          placeholder="Find a person"
          aria-label="Find a person"
          value={term}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <Panel title="Accounts">
        {s.directory
          .filter((a) =>
            [a.name, a.email, a.company, a.role]
              .join(" ")
              .toLowerCase()
              .includes(term.toLowerCase()),
          )
          .map((a) => (
            <div className="spread directory" key={a.id}>
              <span className="person">
                <Avatar name={a.name} />
                <span>
                  <strong>{a.name}</strong>
                  <small>{a.email}</small>
                </span>
              </span>
              <small>
                {a.company} · {a.role}
              </small>
            </div>
          ))}
      </Panel>
    </>
  );
}
function Main() {
  const [s, update] = useState(),
    [models, detect] = useState({}),
    [page, nav] = useState("home"),
    [initial, preset] = useState({}),
    [modal, show] = useState(""),
    [toast, msg] = useState(null),
    [busy, lock] = useState(false),
    [mobile, toggle] = useState(false);
  const timeout = useRef();
  function notify(message, error = false) {
    clearTimeout(timeout.current);
    msg({ message, error });
    timeout.current = setTimeout(() => msg(null), 5000);
  }
  function go(page, job) {
    preset(page === "review" ? { status: "In review" } : job ? { job } : {});
    nav(page === "review" ? "applications" : page);
    show("");
    toggle(false);
    window.scrollTo(0, 0);
  }
  async function reload() {
    const state = await api("state");
    update(state);
    if (state.user)
      api("models")
        .then((d) => detect(d.models))
        .catch(() => detect({}));
  }
  async function run(path, data, message, ok) {
    if (busy) return;
    lock(true);
    try {
      const res = await api(path, data);
      if (["logout", "login", "register", "demo"].includes(path)) {
        go("home");
        detect({});
      }
      await reload();
      if (message) notify(typeof message === "function" ? message(res) : message);
      if (ok) ok(res);
    } catch (e) {
      notify(e.message, true);
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    reload().catch((e) => notify(e.message, true));
  }, []);
  const u = s?.user,
    student = u?.role === "student";
  const navs = [
    ["home", "Overview", LayoutDashboard],
    ...(student ? [["profile", "My résumé", FileText]] : []),
    ["roles", student ? "Find roles" : "Job roles", BriefcaseBusiness],
    ["applications", "Applications", UsersRound],
    ["interviews", "Interviews", CalendarDays],
    ...(u?.role === "admin" ? [["directory", "Directory", Building2]] : []),
  ];
  const props = {
    s,
    go,
    models,
    run,
    notify,
    student,
    open: (a) => show(a.id),
    create: () => show("new"),
    filterRole: (j) => go("applications", j),
    close: () => show(""),
    initial,
  };
  const selected = s?.applications?.find((a) => a.id === modal);
  const alert = toast ? (
    <div className={"toast" + (toast.error ? " error" : "")} role="status">
      {toast.error ? <CircleAlert size={18} /> : <Check size={18} />}
      {toast.message}
    </div>
  ) : null;
  useEffect(() => {
    const dialog = document.querySelector("dialog");
    if (dialog && toast) {
      const el = document.createElement("div");
      el.className = "toast" + (toast.error ? " error" : "");
      el.textContent = toast.message;
      el.role = "status";
      dialog.appendChild(el);
      return () => el.remove();
    }
  }, [toast, modal]);
  if (!s)
    return (
      <main className="login">
        <div>
          <Brand />
          <button
            className="secondary"
            onClick={() => reload().catch((e) => notify(e.message, true))}
          >
            Connecting · Retry
          </button>
        </div>
        {alert}
      </main>
    );
  if (!u)
    return (
      <>
        <Login {...props} />
        {alert}
      </>
    );
  const Page =
    {
      home: Overview,
      profile: Profile,
      roles: Roles,
      applications: Applications,
      interviews: Interviews,
      directory: Directory,
    }[page] || Overview;
  return (
    <div className="shell">
      {mobile && (
        <button className="overlay" aria-label="Close menu" onClick={() => toggle(false)} />
      )}
      <aside className={mobile ? "visible" : ""}>
        <Brand />
        <div className="workspace">
          <div>
            <Building2 size={17} />
          </div>
          <div>
            <strong>{u.company || "Student portal"}</strong>
            <small>
              {u.role === "admin"
                ? "Placement admin"
                : student
                  ? "Campus recruitment"
                  : "Recruiter workspace"}
            </small>
          </div>
        </div>
        <p className="navtitle">Workspace</p>
        <nav>
          {navs.map(([id, label, Icon]) => (
            <button key={id} className={page === id ? "active" : ""} onClick={() => go(id)}>
              <Icon size={18} />
              {label}
              {id === "applications" && s.applications.some((a) => a.status === "In review") && (
                <b>{s.applications.filter((a) => a.status === "In review").length}</b>
              )}
            </button>
          ))}
        </nav>
        <div className="spacer" />
        <div className="model">
          <div className="inline">
            <Sparkles size={17} />
            <strong>{models.llm ? "Local AI" : "Local search"}</strong>
            <i />
          </div>
          <small>{models.llm || "Text retrieval"} · On device</small>
        </div>
        <div className="accountBar">
          <Avatar name={u.name} />
          <span>
            <strong>{u.name}</strong>
            <small>{u.role}</small>
          </span>
          <button
            className="icon"
            title="Sign out"
            aria-label="Sign out"
            onClick={() => run("logout", {})}
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <div className="body">
        <div className="top">
          <button className="icon menu" aria-label="Menu" onClick={() => toggle(true)}>
            <Menu />
          </button>
          <span className="crumb">
            <PanelLeft size={17} />
            <i />
            Workspace <ChevronRight size={14} />
          </span>
          <strong>{navs.find((n) => n[0] === page)?.[1]}</strong>
          <div className="spacer" />
          <button
            className="icon"
            aria-label="Refresh data"
            title="Refresh data"
            onClick={() =>
              reload()
                .then(() => notify("Up to date"))
                .catch((e) => notify(e.message, true))
            }
          >
            <RefreshCw size={16} />
          </button>
          {u.demo === 1 && (
            <button className="switch" onClick={() => show("accounts")}>
              <span>Demo</span>
              <b>{u.role}</b>
              <ChevronDown size={15} />
            </button>
          )}
        </div>
        <main className="content">
          <Page key={u.id + page + JSON.stringify(initial)} {...props} />
        </main>
      </div>
      {modal === "accounts" && <Accounts {...props} />}
      {modal === "new" && <RoleEditor {...props} />}
      {selected && <Review a={selected} {...props} />}
      {!modal && alert}
      {busy && <div className="busy">{spinner}</div>}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<Main />);

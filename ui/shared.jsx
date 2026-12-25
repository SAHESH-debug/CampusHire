import React, { useEffect, useRef, useState } from "react";
import {
  X,
  LoaderCircle,
  ArrowRight,
  ChevronRight,
  CalendarPlus,
  RefreshCw,
  Check,
  Inbox,
} from "lucide-react";

export async function api(path, body) {
  const form = body instanceof FormData;
  const res = await fetch(
    "/api/" + path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: {
            "X-CampusHire": "1",
            ...(!form ? { "Content-Type": "application/json" } : {}),
          },
          body: form ? body : JSON.stringify(body),
        },
  );
  let data;
  try {
    data = await res.json();
  } catch {
    throw Error("Server error. Check the CampusHire window.");
  }
  if (!res.ok) throw Error(data.error || "Please try again.");
  return data;
}

export const fmt = (seconds, opts) =>
  new Date(seconds * 1000).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", ...opts });
export const day = (t) => fmt(t, { day: "numeric", month: "short", weekday: "short" });
export const time = (t) =>
  fmt(t, { hour: "numeric", minute: "2-digit", hour12: true }).toUpperCase();
export const dateISO = (t) => new Date((t + 19800) * 1000).toISOString().slice(0, 10);
export const words = (v) =>
  v
    .split(/[,;\n]+/)
    .map((x) => x.trim())
    .filter(Boolean);
export const join = (v) => (v || []).join(", ");
export const spinner = <LoaderCircle className="spin" size={18} />;
export function Avatar({ name, large }) {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((v) => v[0])
    .join("")
    .toUpperCase();
  return (
    <span
      className={
        "avatar tint" +
        (Array.from(name).reduce((a, x) => a + x.charCodeAt(0), 0) % 6) +
        (large ? " large" : "")
      }
    >
      {letters}
    </span>
  );
}
export function Brand() {
  return (
    <div className="brand">
      <img src="/static/mark.svg" width="35" alt="" />
      CampusHire <span>AI</span>
    </div>
  );
}
export function Status({ value }) {
  return (
    <span
      className={
        "pill " +
        ({
          Scheduled: "mint",
          Confirmed: "mint",
          Meets: "mint",
          "In context": "mint",
          "In review": "blue",
          Mentioned: "blue",
          "Awaiting slot": "amber",
          Review: "amber",
          Unknown: "amber",
          "Self-reported": "amber",
          Open: "mint",
        }[value] || "slate")
      }
    >
      <i />
      {value}
    </span>
  );
}
export function TagList({ items }) {
  return (
    <div className="tags">
      {items.map((t) => (
        <span key={t}>{t}</span>
      ))}
    </div>
  );
}
export function Field({ label, area = false, children, ...props }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children || (area ? <textarea {...props} /> : <input {...props} />)}
    </label>
  );
}
export function Empty({ title, detail, children }) {
  return (
    <div className="empty">
      <Inbox size={26} />
      <strong>{title}</strong>
      <p>{detail}</p>
      {children}
    </div>
  );
}
export function Title({ title, sub, children }) {
  return (
    <header className="title">
      <div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      {children}
    </header>
  );
}
export function Panel({ title, children, right, cls = "" }) {
  return (
    <section className={"panel " + cls}>
      <header>
        <h2>{title}</h2>
        {right}
      </header>
      {children}
    </section>
  );
}
export function Link({ children, onClick }) {
  return (
    <button className="link" onClick={onClick}>
      {children} <ArrowRight size={15} />
    </button>
  );
}
export function Modal({ close, title, children, wide = false }) {
  const ref = useRef();
  useEffect(() => {
    let el = ref.current;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      el.close();
    };
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      className={wide ? "wide" : ""}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modal">
        <header>
          <h2>{title}</h2>
          <button className="icon" onClick={close} aria-label="Close">
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function Meter({ r }) {
  return (
    <div className="meter" title="Required skills with résumé evidence">
      <span>
        <i style={{ width: (r.matched / r.total) * 100 + "%" }} />
      </span>
      <b>
        {r.matched}/{r.total}
      </b>
    </div>
  );
}
export function ApplicationRows({ rows, open, student }) {
  if (!rows.length)
    return (
      <Empty title="No applications here" detail="Applications will appear here when submitted." />
    );
  return (
    <div className="appRows">
      <div className="rowLabel">
        <span>{student ? "Position" : "Candidate"}</span>
        <span>Required skills</span>
        <span>Status</span>
        <span />
      </div>
      {rows.map((a) => (
        <button key={a.id} className="appRow" onClick={() => open(a)}>
          <span className="person">
            <Avatar name={student ? a.company : a.candidate} />
            <span>
              <strong>{student ? a.title : a.candidate}</strong>
              <small>{student ? a.company : a.title}</small>
            </span>
          </span>
          <Meter r={a.report} />
          <Status value={a.status} />
          <ChevronRight size={17} />
        </button>
      ))}
    </div>
  );
}
export function Appointment({ a, open, student }) {
  return (
    <button className="appointment" onClick={() => open(a)}>
      <span className="calendarBox">
        {fmt(a.start_at, { month: "short" })}
        <b>{fmt(a.start_at, { day: "2-digit" })}</b>
      </span>
      <span>
        <strong>{student ? a.company : a.candidate}</strong>
        <small>{a.title}</small>
        <small className="time">
          {time(a.start_at)} · {a.duration} min
        </small>
      </span>
      <ChevronRight size={16} />
    </button>
  );
}
export function Meeting({ a, act, student }) {
  if (a.status === "Awaiting slot")
    return (
      <div className="notice">
        <h3>Approved · awaiting a shared slot</h3>
        <p>
          Add matching availability in Interviews. CampusHire will retry automatically when a new
          window opens.
        </p>
        <button className="secondary" onClick={() => act("retry")}>
          <RefreshCw /> Check again
        </button>
      </div>
    );
  if (a.status !== "Scheduled") return null;
  return (
    <div className="notice good">
      <h3>
        {day(a.start_at)} · {time(a.start_at)} – {time(a.end_at)} IST
      </h3>
      <p>
        {a.confirmed ? "Confirmed by candidate" : "Waiting for candidate confirmation"} · Coordinate
        meeting details with {student ? a.contact : a.student_email}.
      </p>
      <div className="buttons">
        {student && !a.confirmed ? (
          <button className="primary" onClick={() => act("confirm")}>
            <Check />
            Confirm time
          </button>
        ) : null}
        <a className="secondary" href={"/api/calendar/" + a.id + ".ics"}>
          <CalendarPlus />
          Calendar file
        </a>
        {a.end_at > Date.now() / 1000 ? (
          <button
            className="secondary"
            onClick={() => {
              if (
                confirm(
                  "Move to the next available shared time? This releases the current time only if another is found.",
                )
              )
                act("reschedule");
            }}
          >
            Reschedule
          </button>
        ) : !student ? (
          <button className="secondary" onClick={() => act("complete")}>
            Mark completed
          </button>
        ) : null}
      </div>
    </div>
  );
}

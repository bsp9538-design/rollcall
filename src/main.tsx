import { hasRecords, signInUrl } from "./signIn";
import CollegeSignIn, { type SignInMode } from "./CollegeSignIn";
import { useAutoSync } from "./AutoSync";
import { applyAuto } from "./autoData";
import { semester, termLabel } from "./semesters";
import { OfflineStatus, localRelay } from "./Install";
import GradeView, { GradeHero } from "./GradeView";
import { newPlanner } from "./grades";
import { GraduationCap } from "lucide-react";
import { ScheduleHero, Timetable } from "./Timetable";
import { today, fetchedAt } from "./schedule";
import { collegeRefresh, switchSemester } from "./storage";
import { CalendarRange } from "lucide-react";
import { Marks, MarksHero } from "./MarksView";
import { useState, useEffect, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import {
  RefreshCw,
  SlidersHorizontal,
  Target,
  Layers,
  Radical,
  Monitor,
  Database,
  Cpu,
  Network,
  RotateCcw,
  CheckCircle2,
  TriangleAlert,
  CalendarDays,
  ArrowUpRight,
  Clock3,
  ClipboardList,
  BookOpen,
  Plus,
  CalendarCheck,
} from "lucide-react";
import "@fontsource-variable/manrope";
import "./style.css";
import { stats, type Course } from "./data";
import { initial, key, readSaved, storeSaved, type Model } from "./storage";
import { VIEW_MS, startCountdown } from "./expiry";
import Settings from "./Settings";

import ClassHistory from "./ClassHistory";
import Timeline from "./Timeline";
import { Orbit } from "./Orbit";

const icons = [Layers, Radical, Monitor, Database, Cpu, Network];
const colors = [
  "#b9adff",
  "#ffbe87",
  "#85d5fc",
  "#88dec7",
  "#f49bbe",
  "#dce999",
];
const format = (n: number) => n.toFixed(1).replace(/\.0$/, "");
function App() {
  const [warning, setWarning] = useState("");
  const [model, setModel] = useState<Model>(() => {
    try {
      return readSaved(localStorage);
    } catch {
      return initial;
    }
  });
  const [dialog, setDialog] = useState<"refresh" | "settings" | null>(null);
  const [day, setDay] = useState(today);
  const [tab, setTab] = useState("subjects");
  const [riskOnly, setRiskOnly] = useState(false);
  const [sim, setSim] = useState<Record<number, Course>>({});
  const [expiry, setExpiry] = useState(0);
  const { courses, target, source, checked } = model;
  const term = semester(model.semester);
  const [syncNote, setSyncNote] = useState("");
  const [connecting, setConnecting] = useState(false);
  const savedRecords = hasRecords(model);
  const [signIn, setSignIn] = useState(
    () => !savedRecords || new URLSearchParams(location.search).has("code"),
  );
  async function finishRefresh(snapshots: unknown) {
    const { next, replacing, missing } = collegeRefresh(model, snapshots);
    if (
      replacing &&
      !window.confirm(
        "We can’t verify that the saved records belong to this account. Replace records for the returned semesters? Your grade plans will stay on this device.",
      )
    )
      return;
    let updated = next;
    if (
      !hasRecords(model) &&
      !updated.courses.length &&
      Array.isArray(snapshots) &&
      snapshots.length
    ) {
      updated = switchSemester(updated, semester(snapshots[0].term));
    }
    save(updated);
    setSignIn(false);
    if (missing.length)
      setSyncNote(
        "No new report for " +
          missing.map(termLabel).join(", ") +
          ". Existing records there are unchanged.",
      );
  }
  async function connect(code?: string, state?: string, collegeId?: string) {
    setSyncNote("");
    setConnecting(true);
    setWarning("");
    try {
      const saved = localStorage.getItem(key);
      const result = await fetch("/api/college", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(22000),
        body: JSON.stringify(
          code ? { action: "finish", code, state } : { action: "start", term },
        ),
      });
      if (result.status === 503) {
        setWarning(
          "College sign-in isn’t configured yet. Use Settings → Import for now.",
        );
        return;
      }
      if (!result.ok) throw Error();
      const data = await result.json();
      if (!code) {
        location.replace(signInUrl(data.url, collegeId));
        return;
      }
      if (data.term !== term || localStorage.getItem(key) !== saved)
        throw Error();
      await finishRefresh(data.snapshots);
    } catch {
      setWarning(
        "College sign-in didn’t finish. Your saved records are unchanged.",
      );
    } finally {
      setConnecting(false);
    }
  }
  async function connectToken(rawToken: string) {
    const accessToken = rawToken.trim().replace(/^x-access-token:\s*/i, "");
    if (!accessToken) return;
    setSyncNote("");
    setConnecting(true);
    setWarning("");
    try {
      const saved = localStorage.getItem(key);
      const result = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Rollcall": "1" },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(22000),
        body: JSON.stringify({ action: "aub", accessToken }),
      });
      if (result.status === 401) {
        setWarning(
          "Your AUB x-access-token was rejected or expired. Copy a fresh token and try again.",
        );
        return;
      }
      if (!result.ok) throw Error();
      const data = await result.json();
      if (localStorage.getItem(key) !== saved) throw Error();
      await finishRefresh(data.snapshots);
    } catch {
      setWarning(
        "AUB sign-in didn’t finish. Your saved records are unchanged.",
      );
    } finally {
      setConnecting(false);
    }
  }
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (!q.has("code") && !q.has("error")) return;
    history.replaceState(null, "", location.pathname);
    if (q.get("code") && q.get("state"))
      void connect(q.get("code")!, q.get("state")!);
    else setWarning("Sign-in cancelled. Your saved records are unchanged.");
  }, []);
  const auto = useAutoSync(term, (snapshot) => {
    try {
      const next = applyAuto(model, snapshot);
      if (next !== model) {
        save(next, true);
        setSim({});
        setExpiry(0);
        setRiskOnly(false);
      }
    } catch {
      setWarning(
        "Could not read the attendance report. Saved results are unchanged.",
      );
    }
  });
  const plan = model.planner ?? newPlanner();
  if (!model.planner) plan.terms[0].name = termLabel(term) + " 2026–27";
  function requestRefresh() {
    setDialog(localRelay ? "refresh" : "settings");
  }
  function reset() {
    setSim({});
    setRiskOnly(false);
    setDialog(null);
    setExpiry(0);
  }
  function save(next: Model, settingsOnly = false) {
    try {
      setModel(storeSaved(localStorage, next));
      setWarning("");
    } catch {
      setModel(next);
      setWarning(
        "Browser storage unavailable. These changes will last only in this tab.",
      );
    }
    if (!settingsOnly) reset();
  }
  function clear() {
    try {
      auto.disable();
      localStorage.removeItem(key);
      setModel(initial);
      reset();
      setTab("subjects");
      setWarning("");
    } catch {
      setWarning("Could not clear browser storage.");
      setDialog(null);
    }
  }
  useEffect(() => {
    function sync(e: StorageEvent) {
      if (e.key !== key && e.key !== null) return;
      try {
        setModel(readSaved(localStorage));
        reset();
        setWarning("");
      } catch {
        setWarning("Unable to read updated attendance.");
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  useEffect(() => {
    if (!expiry) return;
    const { update, stop } = startCountdown(
      expiry,
      () => {},
      () => {
        setSim({});
        setRiskOnly(false);
        setExpiry(0);
      },
    );
    document.addEventListener("visibilitychange", update);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", update);
    };
  }, [expiry]);
  if (signIn)
    return (
      <CollegeSignIn
        saved={savedRecords}
        busy={connecting}
        warning={warning}
        start={(value, mode: SignInMode) =>
          void (mode === "token"
            ? connectToken(value)
            : connect(undefined, undefined, value))
        }
        home={() => {
          setSignIn(false);
          setWarning("");
        }}
      />
    );
  const list = courses.map((base, i) => {
    const c = sim[i] ?? base;
    return { ...c, i, ...stats(c, target) };
  });
  const sum = (k: "a" | "h" | "safe") => list.reduce((s, c) => s + c[k], 0);
  const risk = list.filter((c) => c.risk).length;
  const overall = stats({ a: sum("a"), h: sum("h") }, target);
  const marksTimes = courses.flatMap((c) =>
    c.marksChecked ? [c.marksChecked] : [],
  );
  const lastUpdate =
    tab === "timetable"
      ? model.scheduleChecked
      : tab === "marks"
        ? marksTimes.length
          ? Math.max(...marksTimes)
          : courses.some((c) => c.marks?.length)
            ? checked
            : undefined
        : checked;
  const testing = Object.keys(sim).length > 0;
  return (
    <main className="max-w-[440px] mx-auto px-4 pb-12">
      <header className="top">
        <div className="brand">
          <svg width="31" height="32" viewBox="0 0 32 32" aria-hidden="true">
            <path
              d="M3 21L10 28L28 6M3 10L10 17L20 5"
              stroke="currentColor"
              fill="none"
              strokeWidth="4.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Rollcall
        </div>
        <button
          className="refresh ml-auto"
          disabled={connecting}
          onClick={() => {
            setWarning("");
            setSignIn(true);
          }}
        >
          <RefreshCw size={15} />
          {connecting
            ? "Connecting…"
            : source === "College"
              ? "Refresh"
              : "Sign in"}
        </button>
        <button
          className="square"
          aria-label="Settings"
          onClick={() => setDialog("settings")}
        >
          <SlidersHorizontal size={18} />
        </button>
      </header>
      <OfflineStatus />
      {syncNote && (
        <p className="notice" role="status">
          {syncNote}
        </p>
      )}
      {auto.issue && (
        <p className="notice" role="alert">
          {auto.issue}
        </p>
      )}
      {auto.state === "on" && !auto.issue && (
        <p className="text-xs muted mb-3" role="status">
          {source === "AUB auto"
            ? "Attendance synced from AUB · Marks and history unchanged"
            : "Auto-sync on · Sign in on the AUB portal to update attendance"}
        </p>
      )}
      {auto.state === "missing" && (
        <p className="notice">
          Check auto-sync in Settings. Showing saved data.
        </p>
      )}
      {warning && (
        <p className="notice" role="alert">
          {warning}
        </p>
      )}
      {tab === "grades" ? (
        <GradeHero plan={plan} />
      ) : tab === "timetable" ? (
        <ScheduleHero day={day} schedule={model.schedule} />
      ) : tab === "marks" ? (
        <MarksHero courses={courses} />
      ) : !courses.length ? (
        <section className="hero timetable-hero">
          <Orbit />
          <div className="relative">
            <p className="text-sm font-bold">{termLabel(term)} 2026–27</p>
            <h1>Attendance</h1>
            <button className="goal" onClick={() => setDialog("settings")}>
              <Target size={15} />
              Target {target}%
            </button>
          </div>
        </section>
      ) : (
        <section className="hero" aria-live="polite">
          <Orbit />
          <div className="relative">
            <h1>{testing ? "Simulated attendance" : "Overall attendance"}</h1>
            <div className="percent">
              {sum("h") ? format(overall.pct) : "—"}
              <span>%</span>
            </div>
            <button className="goal" onClick={() => setDialog("settings")}>
              <Target size={15} />
              Target {target}%<ArrowUpRight size={13} />
            </button>
          </div>
          <div className="metrics">
            <div>
              <span>
                <CalendarCheck />
                {sum("a")}
                <small>/{sum("h")}</small>
              </span>
              Attended
            </div>
            <div>
              <span>
                <CheckCircle2 />
                {sum("safe")}
              </span>
              Safe bunks
            </div>
            <button
              onClick={() => {
                setTab("subjects");
                setRiskOnly(!riskOnly);
              }}
            >
              <span>
                <TriangleAlert />
                {risk}
              </span>
              At risk {riskOnly ? "×" : "›"}
            </button>
          </div>
        </section>
      )}
      <div className="sync-line">
        <Clock3 size={13} />
        {tab === "grades"
          ? warning
            ? "Check storage"
            : model.planner
              ? "Saved on this device"
              : "Grade calculator"
          : lastUpdate
            ? (tab === "marks" ? "Last fetched " : "Updated ") +
              fetchedAt(lastUpdate)
            : checked
              ? "Not fetched"
              : source}
        <button
          className="ml-auto text-[#c5baff] font-bold"
          aria-label="Semester settings"
          onClick={() => setDialog("settings")}
        >
          {termLabel(term)} 2026–27 ▾
        </button>
      </div>
      <nav className="view-switch">
        <button
          aria-pressed={tab === "subjects"}
          onClick={() => setTab("subjects")}
        >
          <BookOpen size={17} />
          Subjects <span>{courses.length}</span>
        </button>
        <button
          aria-pressed={tab === "history"}
          onClick={() => setTab("history")}
        >
          <CalendarDays size={17} />
          History
        </button>
        <button aria-pressed={tab === "marks"} onClick={() => setTab("marks")}>
          <ClipboardList size={17} />
          Marks
        </button>
        <button
          aria-pressed={tab === "timetable"}
          onClick={() => setTab("timetable")}
        >
          <CalendarRange size={17} />
          Timetable
        </button>
        <button
          aria-pressed={tab === "grades"}
          onClick={() => setTab("grades")}
        >
          <GraduationCap size={17} />
          SGPA
        </button>
      </nav>
      {testing && tab === "subjects" && (
        <div className="notice flex items-center justify-between">
          Simulation · resets after 3 min
          <button
            className="flex gap-2 items-center"
            onClick={() => {
              setSim({});
              setExpiry(0);
            }}
          >
            <RotateCcw size={14} />
            Reset all
          </button>
        </div>
      )}
      {tab === "grades" ? (
        <GradeView
          key={term}
          plan={plan}
          courses={courses}
          change={(planner) => save({ ...model, planner }, true)}
        />
      ) : tab === "timetable" ? (
        <Timetable
          day={day}
          schedule={model.schedule}
          stale={
            source !== "AUB auto" &&
            !!model.scheduleChecked &&
            model.scheduleChecked !== checked
          }
          select={setDay}
          refresh={requestRefresh}
        />
      ) : tab === "marks" ? (
        <Marks courses={courses} checked={checked} refresh={requestRefresh} />
      ) : tab === "history" ? (
        <Timeline courses={courses} />
      ) : (
        <>
          {!courses.length && (
            <div className="panel text-sm text-center">
              <h2 className="font-bold">
                No {termLabel(term)} classes saved yet
              </h2>
              <p className="muted mt-2">
                {localRelay
                  ? "Refresh from AUB or add your courses in Settings."
                  : "Open Settings to connect attendance or enter your subjects manually."}
              </p>
              <button className="primary" onClick={requestRefresh}>
                {localRelay ? "Refresh from AUB" : "Open settings"}
              </button>
            </div>
          )}
          {riskOnly && (
            <button
              className="notice w-full"
              onClick={() => setRiskOnly(false)}
            >
              At risk only · Show all subjects
            </button>
          )}
          {riskOnly && !risk && (
            <p className="notice">No subjects below {target}%.</p>
          )}
          {list
            .filter((c) => !riskOnly || c.risk)
            .map(({ code, name, a, h, i, pct, risk, safe, need }) => {
              const Icon = icons[i % icons.length];
              function simulate(n: number) {
                setSim({ ...sim, [i]: { code, name, a: a + n, h: h + 1 } });
                setExpiry(Date.now() + VIEW_MS);
              }
              const amount = risk ? need : safe;
              return (
                <article
                  key={i + name + (checked ?? "")}
                  className={"panel subject " + (risk ? "low" : "")}
                >
                  <div className="flex gap-3 items-center">
                    <span
                      className="tile"
                      style={
                        { "--icon": colors[i % colors.length] } as CSSProperties
                      }
                    >
                      <Icon size={21} />
                    </span>
                    <div className="min-w-0 break-words">
                      <p className="code">{code}</p>
                      <h2>{name}</h2>
                    </div>
                    <strong className="ml-auto">
                      {h ? format(pct) + "%" : "—"}
                    </strong>
                  </div>
                  <div className="bar">
                    <div style={{ width: pct + "%" }} />
                    <i
                      title={"Target " + target + "%"}
                      style={{ left: target + "%" }}
                    />
                  </div>
                  <div className="flex gap-1 items-center justify-between text-xs">
                    <span className="muted">
                      <b className="text-white">
                        {a}/{h}
                      </b>{" "}
                      attended
                    </span>
                    <span className="badge">
                      {risk ? (
                        <TriangleAlert size={13} />
                      ) : (
                        <CheckCircle2 size={13} />
                      )}
                      {!h
                        ? "No classes yet"
                        : (risk ? "Attend next " : "Can bunk ") +
                          amount +
                          (amount === 1 ? " class" : " classes")}
                    </span>
                  </div>
                  <div className="actions">
                    <button onClick={() => simulate(1)}>
                      <Plus size={15} />1 Attend
                    </button>
                    <button onClick={() => simulate(0)}>
                      <Plus size={15} />1 Bunk
                    </button>
                    {sim[i] && (
                      <button
                        aria-label={"Reset " + name}
                        onClick={() => {
                          const next = { ...sim };
                          delete next[i];
                          setSim(next);
                          if (!Object.keys(next).length) setExpiry(0);
                        }}
                      >
                        <RotateCcw size={15} />
                      </button>
                    )}
                  </div>
                  {courses[i].history !== undefined && (
                    <ClassHistory records={courses[i].history} />
                  )}
                </article>
              );
            })}
        </>
      )}
      <button className="manage" onClick={() => setDialog("settings")}>
        <SlidersHorizontal size={15} />
        Manage data
      </button>
      {dialog === "settings" && (
        <Settings
          auto={auto}
          model={model}
          close={() => setDialog(null)}
          save={save}
          clear={clear}
        />
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

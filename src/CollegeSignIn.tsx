import { useState, useEffect, useRef, type FormEvent } from "react";
import {
  ArrowRight,
  LockKeyhole,
  LoaderCircle,
  TriangleAlert,
} from "lucide-react";
import { semesters, termLabel, type Semester } from "./semesters";
import type { RefreshData } from "./storage";
import { parseCourses } from "./data";
import { parseSchedule } from "./schedule";

export default function CollegeSignIn({
  term,
  busy,
  warning,
  startOAuth,
  onAubLogin,
  home,
  saved,
}: {
  term: Semester;
  busy: boolean;
  warning: string;
  startOAuth: (id: string) => void;
  onAubLogin: (data: RefreshData, selected: Semester) => void;
  home: () => void;
  saved: boolean;
}) {
  const [status, setStatus] = useState<
    "checking" | "oauth" | "aub" | "offline"
  >("checking");
  const [id, setId] = useState("");
  const [selected, setSelected] = useState<Semester>(term);
  const [aubBusy, setAubBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    setSelected(term);
  }, [term]);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("checking");
    fetch("/api/college", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "status" }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(7000)]),
    })
      .then(async (r) => {
        const state =
          r.status === 503
            ? "aub"
            : r.ok && (await r.json()).ready === true
              ? "oauth"
              : "offline";
        if (!controller.signal.aborted) setStatus(state);
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("offline");
      });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    function clear() {
      request.current?.abort();
      form.current?.reset();
      setAubBusy(false);
    }
    window.addEventListener("pagehide", clear);
    return () => {
      window.removeEventListener("pagehide", clear);
      request.current?.abort();
    };
  }, []);

  async function loginAub(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (aubBusy || busy) return;
    setError("");
    setAubBusy(true);
    const controller = new AbortController();
    request.current = controller;
    const node = event.currentTarget;
    try {
      const pending = fetch("/api/attendance", {
        method: "POST",
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        headers: { "Content-Type": "application/json", "X-Rollcall": "1" },
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(21000),
        ]),
        body: JSON.stringify({
          action: "student-view",
          semester: selected,
          username: (
            node.elements.namedItem("uid") as HTMLInputElement
          ).value.trim(),
          password: (node.elements.namedItem("password") as HTMLInputElement)
            .value,
          allowHttp: true,
        }),
      });
      node.reset();
      const response = await pending;
      if (controller.signal.aborted) return;
      if (!response.ok) {
        setError(
          response.status === 401
            ? "Sign-in failed. Check your student ID or full campus email and password."
            : response.status === 429
              ? "AUB has limited sign-ins. Try again later."
              : response.status === 403
                ? "Complete student sign-in or any required password change through the college portal."
                : "Could not load " +
                  termLabel(selected) +
                  " 2026–27 attendance. Check your connection or use Settings → Import.",
        );
        return;
      }
      const result = await response.json();
      const courses = parseCourses(result.courses);
      if (!controller.signal.aborted)
        onAubLogin(
          {
            courses,
            account: result.account,
            schedule: parseSchedule(result.schedule),
          },
          selected,
        );
    } catch {
      if (!controller.signal.aborted)
        setError(
          "Could not load attendance. Check your connection or use Settings → Import.",
        );
    } finally {
      node.reset();
      if (!controller.signal.aborted) setAubBusy(false);
    }
  }

  const working = busy || aubBusy;
  const isAub = status === "aub";
  const oauthReady = status === "oauth" && !working;
  const activeError = error || warning;

  return (
    <main className="max-w-[440px] mx-auto px-5 min-h-dvh flex flex-col pb-8">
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
      </header>
      <section className="my-auto py-8">
        <div className="text-xs uppercase tracking-widest text-[#b9adff] mb-3">
          Student sign-in
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight">
          {isAub ? "Sign in to AUB" : "Enter your college ID"}
        </h1>
        <p className="muted mt-3 text-sm">
          {isAub
            ? "Sign in with your SCFAS student ID or campus email to load attendance, timetable, history, and marks."
            : "Continue to your college’s sign-in page to enter your password. Rollcall will open your dashboard after sign-in."}
        </p>

        {isAub ? (
          <form
            method="post"
            ref={form}
            autoComplete="off"
            className="rounded-3xl bg-[#1c1c23] border border-[#303038] p-5 mt-7"
            onSubmit={loginAub}
          >
            <div className="tabs mb-4" role="group" aria-label="Semester">
              {semesters.map((value) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={selected === value}
                  disabled={working}
                  onClick={() => {
                    setSelected(value);
                    setError("");
                  }}
                >
                  {termLabel(value)}
                </button>
              ))}
            </div>
            <fieldset disabled={working}>
              <label>
                Student ID or campus email
                <input
                  required
                  name="uid"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="Your SCFAS login"
                />
              </label>
              <label>
                Password
                <input
                  required
                  name="password"
                  type="password"
                  autoComplete="off"
                  placeholder="College password"
                />
              </label>
              <div className="flex gap-2 text-amber-200 bg-amber-300/5 rounded-xl p-3 my-4 text-xs leading-relaxed">
                <TriangleAlert size={16} className="shrink-0 mt-0.5" />
                AUB uses HTTP. Anyone intercepting this connection could read
                your ID, password, token, attendance, timetable and marks.
                Clearing Rollcall cannot undo that exposure.
              </div>
              <label className="flex items-center gap-2">
                <input
                  className="size-4 shrink-0 m-0"
                  required
                  type="checkbox"
                />
                I accept sending my login to AUB over HTTP.
              </label>
              <button className="primary flex items-center justify-center gap-2 disabled:cursor-default">
                {working ? (
                  <>
                    <LoaderCircle className="animate-spin" size={17} />
                    Signing in…
                  </>
                ) : (
                  <>
                    Sign in &amp; fetch
                    <ArrowRight size={18} />
                  </>
                )}
              </button>
            </fieldset>
            <p className="text-xs text-stone-400 mt-4 leading-relaxed">
              Rollcall uses your login for one refresh and stores a one-way
              account hash in this browser. It does not save your ID, password,
              or login token.
            </p>
          </form>
        ) : (
          <form
            className="rounded-3xl bg-[#1c1c23] border border-[#303038] p-5 mt-7"
            onSubmit={(e) => {
              e.preventDefault();
              if (oauthReady && id.trim()) {
                startOAuth(id.trim());
                setId("");
              }
            }}
          >
            <label>
              College ID
              <input
                required
                disabled={!oauthReady}
                maxLength={128}
                value={id}
                onChange={(e) => setId(e.target.value)}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="go"
                placeholder="Your student ID"
              />
            </label>
            <button
              className="primary flex items-center justify-center gap-2 disabled:cursor-default"
              disabled={!oauthReady || !id.trim()}
            >
              {working ? (
                <>
                  <LoaderCircle className="animate-spin" size={17} />
                  Connecting…
                </>
              ) : (
                <>
                  Continue
                  <ArrowRight size={18} />
                </>
              )}
            </button>
            <div role="status" className="text-sm mt-4">
              {working ? null : status === "checking" ? (
                "Checking sign-in availability…"
              ) : status === "offline" ? (
                <>
                  Can’t reach the sign-in service.{" "}
                  <button
                    type="button"
                    className="underline"
                    onClick={() => retry((n) => n + 1)}
                  >
                    Retry
                  </button>
                </>
              ) : (
                <p className="flex items-center gap-2 muted">
                  <LockKeyhole size={16} />
                  Your password stays with your college.
                </p>
              )}
            </div>
          </form>
        )}

        {activeError && (
          <p className="notice" role="alert">
            {activeError}
          </p>
        )}
        <button
          type="button"
          disabled={working}
          className="block mx-auto mt-6 p-3 text-sm text-[#cfc8ff]"
          onClick={home}
        >
          {saved ? "Back to dashboard" : "Continue without signing in"}
        </button>
      </section>
    </main>
  );
}

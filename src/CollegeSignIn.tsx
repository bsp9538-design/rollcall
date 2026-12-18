import { useState, useEffect } from "react";
import { ArrowRight, LockKeyhole, LoaderCircle } from "lucide-react";

export type SignInMode = "oauth" | "token";

export default function CollegeSignIn({
  busy,
  warning,
  start,
  home,
  saved,
}: {
  busy: boolean;
  warning: string;
  start: (value: string, mode: SignInMode) => void;
  home: () => void;
  saved: boolean;
}) {
  const [status, setStatus] = useState<
    "checking" | SignInMode | "offline"
  >("checking");
  const [value, setValue] = useState("");
  const [attempt, retry] = useState(0);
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
            ? "token"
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
  const mode: SignInMode | null =
    status === "oauth" || status === "token" ? status : null;
  const ready = mode !== null && !busy;
  const isToken = status === "token";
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
          {isToken ? "Sign in with AUB token" : "Enter your college ID"}
        </h1>
        <p className="muted mt-3 text-sm">
          {isToken
            ? "Paste your x-access-token from the AUB attendance portal. Rollcall will fetch your attendance and open your dashboard."
            : "Continue to your college’s sign-in page to enter your password. Rollcall will open your dashboard after sign-in."}
        </p>
        <form
          className="rounded-3xl bg-[#1c1c23] border border-[#303038] p-5 mt-7"
          onSubmit={(e) => {
            e.preventDefault();
            if (mode && !busy && value.trim()) {
              start(value.trim(), mode);
              setValue("");
            }
          }}
        >
          <label>
            {isToken ? "AUB x-access-token" : "College ID"}
            <input
              required
              type={isToken ? "password" : "text"}
              disabled={!ready}
              maxLength={isToken ? 8192 : 128}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="go"
              placeholder={isToken ? "Paste x-access-token" : "Your student ID"}
            />
          </label>
          <button
            className="primary flex items-center justify-center gap-2 disabled:cursor-default"
            disabled={!ready || !value.trim()}
          >
            {busy ? (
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
            {busy ? null : status === "checking" ? (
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
                {isToken
                  ? "Used once to sync your attendance. Never saved on the server."
                  : "Your password stays with your college."}
              </p>
            )}
          </div>
          {isToken && (
            <details className="mt-3 text-xs muted">
              <summary className="cursor-pointer">
                How to copy x-access-token
              </summary>
              <p className="mt-2 leading-relaxed">
                Open the AUB portal Attendance page, open browser DevTools →
                Network, select the <code>courses?slot_year=</code> request, and
                copy the <code>x-access-token</code> request header.
              </p>
            </details>
          )}
        </form>
        {warning && (
          <p className="notice" role="alert">
            {warning}
          </p>
        )}
        <button
          type="button"
          disabled={busy}
          className="block mx-auto mt-6 p-3 text-sm text-[#cfc8ff]"
          onClick={home}
        >
          {saved ? "Back to dashboard" : "Continue without signing in"}
        </button>
      </section>
    </main>
  );
}

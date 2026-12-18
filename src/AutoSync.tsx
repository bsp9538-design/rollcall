import { useState, useEffect, useRef } from "react";
import { RefreshCw, ChevronDown } from "lucide-react";
import type { Semester } from "./semesters";
import { termLabel } from "./semesters";
import type { SnapshotMessage } from "./autoData";

const key = "rollcall-auto-id";
export const supported =
  location.origin ===
    (import.meta.env.VITE_ROLLCALL_ORIGIN ||
      "https://rollcall-aub-2026.brownchutney512.chatgpt.site") ||
  location.origin === "http://localhost:5173";
function send(action: string, id: string, term: Semester) {
  window.postMessage(
    { type: "rollcall-auto", action, id, term },
    location.origin,
  );
}
export function useAutoSync(
  term: Semester,
  receive: (v: SnapshotMessage) => void,
) {
  const [state, setState] = useState("off");
  const [issue, setIssue] = useState("");
  const id = useRef("");
  const handler = useRef(receive);
  handler.current = receive;
  useEffect(() => {
    if (!supported) return;
    let timer: number | undefined;
    function message(event: MessageEvent) {
      const data = event.data;
      if (
        event.origin !== location.origin ||
        event.source !== window ||
        !id.current ||
        data?.id !== id.current
      )
        return;
      if (data.type === "rollcall-declined") {
        id.current = "";
        setState("off");
        return;
      }
      if (data.type !== "rollcall-auto-result") return;
      clearTimeout(timer);
      try {
        localStorage.setItem(key, id.current);
      } catch {
        setIssue("Browser storage blocked.");
        return;
      }
      setState("on");
      setIssue(
        data.issue
          ? "Account mismatch. Use a separate Chrome profile for each student."
          : "",
      );
      if (data.snapshot?.term === term && !data.issue)
        handler.current(data.snapshot);
    }
    function watch() {
      try {
        id.current = localStorage.getItem(key) ?? "";
      } catch {
        return;
      }
      if (!id.current) {
        setState("off");
        return;
      }
      setState("connecting");
      send("watch", id.current, term);
      clearTimeout(timer);
      timer = window.setTimeout(
        () => setState((s) => (s === "connecting" ? "missing" : s)),
        4000,
      );
    }
    function storage(e: StorageEvent) {
      if (e.key === key) watch();
    }
    window.addEventListener("message", message);
    window.addEventListener("storage", storage);
    watch();
    return () => {
      clearTimeout(timer);
      window.removeEventListener("message", message);
      window.removeEventListener("storage", storage);
    };
  }, [term]);
  function enable() {
    id.current = crypto.randomUUID();
    setIssue("");
    setState("connecting");
    send("enable", id.current, term);
    const attempt = id.current;
    window.setTimeout(() => {
      if (id.current === attempt)
        setState((s) => (s === "connecting" ? "missing" : s));
    }, 6000);
  }
  function disable() {
    if (id.current) send("disable", id.current, term);
    localStorage.removeItem(key);
    id.current = "";
    setState("off");
    setIssue("");
  }
  return { state, issue, enable, disable, term };
}
export type AutoControls = ReturnType<typeof useAutoSync>;
export function AutoSync({ controls }: { controls: AutoControls }) {
  if (!supported) return null;
  const { state, issue, enable, disable, term } = controls;
  return (
    <details className="setting-row">
      <summary>
        <RefreshCw size={18} />
        Auto-sync attendance{" "}
        <span className="text-xs muted">
          {state === "on"
            ? "On"
            : state === "connecting"
              ? "Connecting…"
              : state === "missing"
                ? "Check setup"
                : "Off"}
        </span>
        <ChevronDown size={16} />
      </summary>
      {state !== "on" && (
        <>
          <p>
            On desktop Chrome, download and unzip the{" "}
            <a
              href={import.meta.env.BASE_URL + "rollcall-tab.zip"}
              className="underline"
              download
            >
              Rollcall extension v2
            </a>
            . Remove the old extension if installed. In chrome://extensions
            enable Developer mode, choose Load unpacked, select the unzipped
            folder and reload both tabs.
          </p>
          <p>
            Use a personal Chrome profile. The first student account to sync is
            linked to this profile using a local hash of its displayed
            enrollment number.
          </p>
        </>
      )}
      <p>
        After AUB sign-in, the extension opens My Attendance for{" "}
        {termLabel(term)} 2026–27. It saves course names and counts on your
        device without reading passwords or tokens. The portal uses unencrypted
        HTTP.
      </p>
      {state === "missing" && (
        <p role="alert" className="text-amber-200">
          Extension not responding. Check the installation and reload this page.
        </p>
      )}
      {issue && (
        <p role="alert" className="text-amber-200">
          {issue}
        </p>
      )}
      {state !== "on" && (
        <button
          className="primary"
          disabled={state === "connecting"}
          onClick={enable}
        >
          Enable auto-sync
        </button>
      )}
      {(state === "on" || state === "missing") && (
        <button className="small mt-3" onClick={disable}>
          Turn off auto-sync
        </button>
      )}
    </details>
  );
}

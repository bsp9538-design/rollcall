import { useState } from "react";
import { readPortalTab } from "./sync";
import { portalText } from "./portalText";
import { parseCourses, type Course } from "./data";
import { termLabel, type Semester } from "./semesters";
export default function PortalImport({
  term,
  save,
}: {
  term: Semester;
  save: (courses: Course[]) => void;
}) {
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<Course[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function load(tab: boolean) {
    setBusy(true);
    setError("");
    setPreview([]);
    try {
      setPreview(
        tab ? parseCourses(await readPortalTab(term)) : portalText(text),
      );
    } catch {
      setError(
        tab
          ? "Open one matching attendance tab in desktop Chrome. Check the extension is installed and refresh both tabs."
          : "Copy the course titles and attended/total counts together, or choose manual entry.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="mb-5">
      <h3 className="font-bold text-base">Import from AUB</h3>
      <p>
        On your college portal, open Attendance and load {termLabel(term)}{" "}
        2026–27. Rollcall is independent of AUB. Never paste your password, ID
        or token here.
      </p>
      <p className="text-amber-200">
        The college portal uses unencrypted HTTP. Ask AUB for secure access
        before entering credentials.
      </p>
      {location.origin ===
        (import.meta.env.VITE_ROLLCALL_ORIGIN ||
          "https://rollcall-aub-2026.brownchutney512.chatgpt.site") && (
        <>
          <button
            disabled={busy}
            className="primary"
            onClick={() => load(true)}
          >
            {busy ? "Reading…" : "Read open AUB tab"}
          </button>
          <details className="my-3">
            <summary className="cursor-pointer">Manual Chrome setup</summary>
            <p>
              Download and unzip the{" "}
              <a
                className="underline"
                download
                href={import.meta.env.BASE_URL + "rollcall-tab.zip"}
              >
                Rollcall extension
              </a>
              . In chrome://extensions enable Developer mode, choose Load
              unpacked and select the unzipped folder. Reload both tabs.
            </p>
            <p>
              The extension checks the displayed course cards for the chosen
              semester. For automatic updates, use Settings → Auto-sync
              attendance. It reads no passwords or cookies.
            </p>
          </details>
        </>
      )}
      <label className="mt-3">
        On mobile or without the extension, copy and paste the visible course
        cards.
        <textarea
          rows={3}
          autoComplete="off"
          spellCheck={false}
          value={text}
          onChange={(e) => {
            setPreview([]);
            setText(e.target.value);
          }}
          placeholder="Paste your course cards here"
        />
      </label>
      <button
        disabled={busy}
        className="small w-full"
        onClick={() => load(false)}
      >
        Preview pasted classes
      </button>
      {error && (
        <p role="alert" className="text-amber-200">
          {error}
        </p>
      )}
      {preview.length > 0 && (
        <div className="notice mt-4">
          {preview.map((c, i) => (
            <div key={i} className="flex justify-between gap-2 py-1">
              <span>
                {c.code} · {c.name}
              </span>
              <b>
                {c.a}/{c.h}
              </b>
            </div>
          ))}
          <p>
            Replaces this semester’s subjects, marks, history and timetable on
            this browser. Other people using the same browser profile can see
            the saved data.
          </p>
          <button className="primary" onClick={() => save(preview)}>
            Save {preview.length} subjects
          </button>
        </div>
      )}
    </section>
  );
}

import { AutoSync, type AutoControls } from "./AutoSync";
import PortalImport from "./PortalImport";
import {
  semester,
  semesters,
  termLabel,
  attendanceURL,
  aubEndpoint,
} from "./semesters";
import { Install, localRelay } from "./Install";
import { backup, restore, switchSemester, keepPlans } from "./storage";
import { fetchAttendance, readPortalTab } from "./sync";
import { useRef, useState, useEffect } from "react";
import { X, Trash2, FolderInput, ChevronDown, Archive } from "lucide-react";
import type { Model } from "./storage";
import { parseCourses } from "./data";

const blank = { code: "", name: "", a: "", h: "" };
export default function Settings({
  auto,
  model,
  save,
  close,
  clear,
}: {
  auto: AutoControls;
  model: Model;
  save: (m: Model) => void;
  close: () => void;
  clear: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const current = semester(model.semester);
  const [term, setTerm] = useState(current);
  const url = attendanceURL(current);
  const [target, setTarget] = useState(String(model.target));
  const [endpoint, setEndpoint] = useState(model.endpoint);
  const [auth, setAuth] = useState("AUB access token");
  const [secret, setSecret] = useState("");
  const [mode, setMode] = useState(localRelay ? 0 : 1);
  const [backupError, setBackupError] = useState("");
  const [pending, setPending] = useState<Model | null>(null);
  const [json, setJson] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState(
    !model.courses.length
      ? [blank]
      : model.courses.map((c) => ({ ...c, a: String(c.a), h: String(c.h) })),
  );
  const direct = endpoint.trim() === url;
  const [confirm, setConfirm] = useState(false);
  async function submit(settingsOnly = false, tab = false) {
    setError("");
    const next = {
      ...model,
      target: Number(target),
      endpoint: endpoint.trim(),
    };
    if (!Number.isInteger(next.target) || next.target < 1 || next.target > 99)
      return setError("Enter a whole target from 1 to 99%.");
    try {
      if (settingsOnly && term !== current) {
        save({ ...switchSemester(model, term), target: Number(target) });
        return;
      }
      if (aubEndpoint(next.endpoint) && !direct)
        return setError("Select the matching semester before using this URL.");
      if (settingsOnly)
        next.endpoint =
          endpoint.trim().startsWith("https://") || direct
            ? endpoint.trim()
            : model.endpoint;
      if (!settingsOnly) {
        let data: unknown;
        if (localRelay && tab) {
          setBusy(true);
          data = await readPortalTab(current);

          next.endpoint = "";
        } else if (mode === 2) data = rows;
        else if (mode === 1) data = JSON.parse(json);
        else if (localRelay) {
          setBusy(true);
          const credential = secret.trim()
            ? auth === "Session cookie"
              ? { cookie: secret.trim().replace(/^cookie:\s*/i, "") }
              : auth === "AUB access token"
                ? {
                    accessToken: secret
                      .trim()
                      .replace(/^x-access-token:\s*/i, ""),
                  }
                : { token: secret.trim().replace(/^Bearer\s+/i, "") }
            : undefined;
          const result = await fetchAttendance(
            {
              endpoint: next.endpoint,
              oneShot: true,
            },
            credential,
          );
          data = result.data;
        }
        next.checked = Date.now();
        if (mode !== 0) next.endpoint = model.endpoint;
        delete next.account;
        delete next.schedule;
        delete next.scheduleChecked;
        next.courses = parseCourses(data);
        next.source = tab ? "AUB tab" : ["SCFAS", "Imported", "Manual"][mode];
      }
      if (ref.current?.open) save(next);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      setError(
        /^(Enter your AUB|Open one AUB|Check course|Expected a non-empty|Use an HTTPS)/.test(
          msg,
        )
          ? msg
          : mode === 0
            ? direct
              ? "AUB sync failed. Check your connection and paste a fresh x-access-token."
              : "Check the HTTPS endpoint and session. If blocked by CORS, use Paste JSON or Manual entry."
            : "Check your JSON and course fields.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog ref={ref} onCancel={close} className="panel">
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-xl">Settings</h2>
        <button className="square" aria-label="Close" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <fieldset disabled={busy}>
        <legend className="text-sm pt-5 font-bold">Semester · 2026–27</legend>
        <div className="tabs mt-2" role="group" aria-label="Semester">
          {semesters.map((value) => (
            <button
              type="button"
              key={value}
              aria-pressed={term === value}
              onClick={() => {
                setTerm(value);
                setError("");
              }}
            >
              {termLabel(value)}
            </button>
          ))}
        </div>
        {term !== current && (
          <p>
            Save settings to switch to {termLabel(term)}. Your{" "}
            {termLabel(current)} records will stay on this device.
          </p>
        )}
        <div className="flex items-end gap-3 my-5">
          <label className="flex-1">
            Target (%)
            <input
              type="number"
              min="1"
              max="99"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>
          <button className="square px-4 h-11" onClick={() => submit(true)}>
            Save settings
          </button>
        </div>
        {term === current && <AutoSync controls={auto} />}
        <Install />
        {term !== current && error && (
          <p role="alert" className="text-amber-300">
            {error}
          </p>
        )}
        {term === current && (
          <>
            <details className="setting-row">
              <summary>
                <FolderInput size={18} />
                Import
                <ChevronDown size={16} />
              </summary>
              {!localRelay && (
                <PortalImport
                  term={current}
                  save={(courses) =>
                    save({
                      ...model,
                      courses,
                      checked: Date.now(),
                      source: "AUB import",
                      endpoint: "",
                      account: undefined,
                      schedule: undefined,
                      scheduleChecked: undefined,
                    })
                  }
                />
              )}
              <h3 className="font-bold">Attendance data</h3>
              <div className="tabs my-3">
                {["SCFAS API", "Paste JSON", "Manual entry"].map((m, i) =>
                  i === 0 && !localRelay ? null : (
                    <button
                      key={m}
                      aria-pressed={i === mode}
                      onClick={() => {
                        setMode(i);
                        setError("");
                      }}
                    >
                      {m}
                    </button>
                  ),
                )}
              </div>
              {localRelay && !mode ? (
                <>
                  <div className="border-b border-white/10 pb-4 mb-4">
                    <strong>AUB · {termLabel(current)} 2026–27</strong>
                    <button
                      className="primary"
                      onClick={() => {
                        setEndpoint(url);
                        setSecret("");
                        setAuth("AUB access token");
                        setError("");
                      }}
                    >
                      {direct ? "AUB URL selected" : "Use AUB attendance URL"}
                    </button>
                    <details className="mt-3">
                      <summary className="cursor-pointer text-xs">
                        Alternative · Import from open tab
                      </summary>
                      <p>
                        With the Rollcall Chrome extension installed, load
                        attendance in one AUB tab. Refresh the portal first,
                        then copy the displayed counts here.
                      </p>
                      <button
                        className="primary"
                        onClick={() => submit(false, true)}
                      >
                        Import open AUB tab
                      </button>
                    </details>
                  </div>
                  <label>
                    SCFAS endpoint URL
                    <input
                      type="url"
                      placeholder="https://…"
                      value={endpoint}
                      onChange={(e) => {
                        setEndpoint(e.target.value);
                        setSecret("");
                        if (e.target.value.trim() === url)
                          setAuth("AUB access token");
                      }}
                    />
                  </label>
                  {endpoint.startsWith("http://") && (
                    <p className="text-amber-300">
                      {direct
                        ? "HTTP sends your session token and attendance unencrypted. Someone on the network could read or reuse your token. Only continue if you accept this risk."
                        : "Only the selected AUB semester URL supports HTTP. Use HTTPS or Paste JSON."}
                    </p>
                  )}
                  <select
                    aria-label="Authentication"
                    disabled={direct}
                    value={auth}
                    onChange={(e) => {
                      setAuth(e.target.value);
                      setSecret("");
                    }}
                  >
                    <option>AUB access token</option>
                    <option>Bearer token</option>
                    <option>Session cookie</option>
                  </select>
                  {direct && (
                    <p>
                      Copy x-access-token from the attendance request headers.
                      Never enter your password here.
                    </p>
                  )}
                  <input
                    type="password"
                    aria-label={auth}
                    autoComplete="off"
                    value={secret}
                    onChange={(e) => setSecret(e.target.value)}
                    placeholder={
                      auth === "Session cookie"
                        ? "session=value"
                        : "Paste token"
                    }
                  />
                  <p>
                    Fetch &amp; save imports attendance once. Use a trusted URL
                    without embedded secrets. The URL and attendance are stored
                    in this browser.{" "}
                    {direct
                      ? ""
                      : "Leave the credential blank to use browser cookies."}
                  </p>
                </>
              ) : mode === 1 ? (
                <label>
                  AUB students can copy the Response from the courses?slot_year
                  request in Network after loading semester attendance. Paste
                  only the JSON array below. All components use your chosen
                  target here.
                  <textarea
                    rows={8}
                    value={json}
                    onChange={(e) => setJson(e.target.value)}
                    placeholder="Paste your attendance JSON here"
                  />
                </label>
              ) : (
                <>
                  {rows.map((row, i) => (
                    <div
                      key={i}
                      className="grid grid-cols-2 gap-x-2 border-b border-white/10 pb-3 mb-3"
                    >
                      {(["code", "name", "a", "h"] as const).map((k, j) => (
                        <label key={k}>
                          {
                            ["Course code", "Course name", "Attended", "Total"][
                              j
                            ]
                          }
                          <input
                            type={j > 1 ? "number" : "text"}
                            value={row[k]}
                            onChange={(e) =>
                              setRows(
                                rows.map((r, n) =>
                                  n === i ? { ...r, [k]: e.target.value } : r,
                                ),
                              )
                            }
                          />
                        </label>
                      ))}
                      <button
                        className="flex gap-1 items-center text-xs text-stone-400"
                        onClick={() => setRows(rows.filter((_, n) => n !== i))}
                      >
                        <Trash2 size={13} />
                        Remove
                      </button>
                    </div>
                  ))}
                  <button
                    className="small"
                    onClick={() => setRows([...rows, blank])}
                  >
                    + Add course
                  </button>
                </>
              )}
              <p>
                Imports replace saved subjects, marks, timetable and history.
                Saving settings or data clears simulations.
              </p>
              {error && (
                <p role="alert" className="text-amber-300">
                  {error}
                </p>
              )}
              <button className="primary" onClick={() => submit()}>
                {busy
                  ? "Fetching…"
                  : ["Fetch & save", "Import JSON", "Save courses"][mode]}
              </button>
            </details>
            <details className="setting-row">
              <summary>
                <Archive size={18} />
                Backup &amp; restore
                <ChevronDown size={16} />
              </summary>
              <p>
                Transfer attendance, marks, timetable and SGPA between devices.
                Keep the JSON file private.
              </p>
              <button
                className="small my-3"
                onClick={() => {
                  const link = document.createElement("a");
                  link.href = URL.createObjectURL(
                    new Blob([backup(model)], { type: "application/json" }),
                  );
                  link.download = "rollcall-backup.json";
                  link.click();
                  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
                }}
              >
                Download backup
              </button>
              <label>
                Restore a Rollcall backup
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setPending(null);
                    setBackupError("");
                    try {
                      setPending(restore(await file.text()));
                    } catch {
                      setBackupError("Choose a valid Rollcall backup.");
                    }
                  }}
                />
              </label>
              {backupError && (
                <p role="alert" className="text-amber-300">
                  {backupError}
                </p>
              )}
              {pending && (
                <>
                  <p>
                    This replaces all semesters. The backup opens on{" "}
                    {termLabel(semester(pending.semester))} with{" "}
                    {pending.courses.length} subjects.
                  </p>
                  {(model.planner ||
                    Object.values(model.others ?? {}).some(
                      (s) => s.planner,
                    )) && (
                    <button
                      className="small mt-3 w-full"
                      onClick={() => save(keepPlans(pending, model))}
                    >
                      Import records, keep my SGPA plans
                    </button>
                  )}
                  <button className="primary" onClick={() => save(pending)}>
                    Replace with backup
                  </button>
                </>
              )}
            </details>
            {(model.others ||
              model.planner ||
              model.source !== "No data" ||
              model.endpoint ||
              model.target !== 75) && (
              <div className="mt-5 pt-4 border-t border-white/10">
                {confirm ? (
                  <>
                    <p>
                      Remove all semesters, saved courses, history, timetable,
                      marks, SGPA and settings from this browser?
                    </p>
                    <div className="flex gap-6 mt-4">
                      <button onClick={() => setConfirm(false)}>Cancel</button>
                      <button className="text-red-300" onClick={clear}>
                        Remove permanently
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    className="text-red-300 flex items-center gap-2"
                    onClick={() => setConfirm(true)}
                  >
                    <Trash2 size={15} />
                    Clear saved data
                  </button>
                )}
              </div>
            )}
          </>
        )}{" "}
      </fieldset>
    </dialog>
  );
}

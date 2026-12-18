import {
  aubEndpoint,
  attendanceURL,
  termLabel,
  type Semester,
} from "./semesters.ts";
export const AUB_FALL = attendanceURL("FALL");
export type Connection = {
  endpoint: string;
  session?: string;
  oneShot?: boolean;
};
export async function fetchAttendance(
  { endpoint, session, oneShot }: Connection,
  credential?: { cookie?: string; token?: string; accessToken?: string },
) {
  const url = new URL(endpoint);
  if (aubEndpoint(endpoint)) {
    if (
      credential?.cookie ||
      credential?.token ||
      !(credential?.accessToken?.trim() || session)
    )
      throw Error("Enter your AUB x-access-token for direct sync.");
  } else if (url.protocol !== "https:" || url.username || url.password)
    throw Error("Use an HTTPS endpoint without embedded credentials.");
  const options: RequestInit = {
    signal: AbortSignal.timeout(15000),
    redirect: "error",
    cache: "no-store",
    referrerPolicy: "no-referrer",
  };
  const response =
    credential || session
      ? await fetch("/api/attendance", {
          ...options,
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Rollcall": "1" },
          body: JSON.stringify({
            ...credential,
            endpoint: url.href,
            session,
            oneShot,
          }),
        })
      : await fetch(url, { ...options, credentials: "include" });
  if (!response.ok) throw Error("Request failed");
  return {
    data: await response.json(),
    session: response.headers.get("X-Rollcall-Session") ?? session,
  };
}

export function readPortalTab(term: Semester): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    function done(rows?: unknown) {
      clearTimeout(timer);
      window.removeEventListener("message", receive);
      if (rows) resolve(rows);
      else
        reject(
          Error(
            "Open one AUB tab showing " +
              termLabel(term) +
              " 2026–27 attendance. Reload the extension and refresh both tabs.",
          ),
        );
    }
    function receive(event: MessageEvent) {
      if (
        event.source === window &&
        event.origin === location.origin &&
        event.data?.type === "rollcall-result" &&
        event.data.id === id
      )
        done(event.data.term === term ? event.data.rows : null);
    }
    const timer = setTimeout(() => done(), 4000);
    window.addEventListener("message", receive);
    window.postMessage({ type: "rollcall-request", term, id }, location.origin);
  });
}

export async function disconnectSession(session: string) {
  const response = await fetch("/api/attendance", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Rollcall": "1" },
    body: JSON.stringify({ disconnect: true, session }),
    redirect: "error",
  });
  if (!response.ok) throw Error("Disconnect failed");
}

import { useEffect, useState } from "react";
import { Download, WifiOff } from "lucide-react";
export const localRelay =
  import.meta.env.MODE !== "shared" &&
  ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
type InstallEvent = Event & { prompt: () => Promise<unknown> };
let failedSetup = false;
let alreadyInstalled = false;
let pending: InstallEvent | undefined;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  pending = event as InstallEvent;
});
window.addEventListener("appinstalled", () => {
  alreadyInstalled = true;
  pending = undefined;
});
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker
    .register(import.meta.env.BASE_URL + "sw.js")
    .catch(() => {
      failedSetup = true;
      window.dispatchEvent(new Event("shellfailed"));
    });
}
export function OfflineStatus() {
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const network = () => setOffline(!navigator.onLine);
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    return () => {
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
    };
  }, []);
  return offline ? (
    <p className="notice flex gap-2 items-center">
      <WifiOff size={15} /> Offline · Using data on this device
    </p>
  ) : null;
}
export function Install() {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(failedSetup);

  const [help, setHelp] = useState(false);
  const [installed, setInstalled] = useState(
    alreadyInstalled || matchMedia("(display-mode: standalone)").matches,
  );
  useEffect(() => {
    function error() {
      setFailed(true);
    }
    function done() {
      setInstalled(true);
      setHelp(false);
      pending = undefined;
    }
    if (import.meta.env.PROD && "serviceWorker" in navigator)
      navigator.serviceWorker.ready.then(() => setReady(true));
    window.addEventListener("appinstalled", done);
    window.addEventListener("shellfailed", error);
    return () => {
      window.removeEventListener("appinstalled", done);
      window.removeEventListener("shellfailed", error);
    };
  }, []);
  async function install() {
    if (!pending) {
      setHelp(!help);
      return;
    }
    const event = pending;
    pending = undefined;
    try {
      await event.prompt();
    } catch {
      setHelp(true);
    }
  }
  return (
    <div className="setting-row">
      <button
        type="button"
        disabled={installed}
        aria-expanded={help}
        onClick={install}
      >
        <Download size={18} />
        {installed ? "App installed" : "Install app"}
        <span>
          {failed || !("serviceWorker" in navigator)
            ? "Offline unavailable"
            : ready
              ? "Ready offline"
              : import.meta.env.PROD
                ? "Setting up…"
                : "Instructions"}
        </span>
      </button>
      {help && !installed && (
        <div className="pb-4">
          {import.meta.env.DEV && (
            <p>
              Use the deployed site or production preview for offline
              installation.
            </p>
          )}
          <p>
            <b>iPhone</b> · Open Rollcall in Safari, tap Share, choose Add to
            Home Screen and enable Open as Web App.
          </p>
          <p>
            <b>Android</b> · In Chrome, open the menu and choose Add to Home
            screen, then Install.
          </p>
          <p>Open the installed app once while online.</p>
        </div>
      )}
    </div>
  );
}

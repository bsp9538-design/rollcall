export const VIEW_MS = 180000;
export function startCountdown(
  end: number,
  tick: (seconds: number) => void,
  expire: () => void,
) {
  let active = true;
  function stop() {
    active = false;
    clearTimeout(timeout);
    clearInterval(interval);
  }
  function update() {
    if (!active) return;
    const left = Math.ceil((end - Date.now()) / 1000);
    if (left <= 0) {
      stop();
      expire();
    } else tick(left);
  }
  const interval = setInterval(update, 1000);
  const timeout = setTimeout(update, Math.max(0, end - Date.now()));
  return { stop, update };
}

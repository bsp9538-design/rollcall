import type { Model } from "./storage.ts";

export function hasRecords(model: Model) {
  return [model, ...Object.values(model.others ?? {})].some(
    (s) => s.courses.length || s.schedule?.length || s.planner,
  );
}

export function signInUrl(endpoint: string, id = "") {
  const url = new URL(endpoint);
  if (
    (url.protocol !== "https:" && url.protocol !== "http:") ||
    url.username ||
    url.password ||
    !id.trim()
  )
    throw Error();
  url.searchParams.set("login_hint", id.trim());
  url.searchParams.set("prompt", "login");
  return url.href;
}

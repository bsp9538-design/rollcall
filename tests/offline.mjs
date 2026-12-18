import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";
test(
  "built worker serves the app offline and leaves API, login and cross-origin requests alone",
  { skip: !existsSync("dist/sw.js") },
  async () => {
    const files = new Map(),
      events = {},
      origin = "https://example.org";
    const base = readFileSync("dist/index.html", "utf8").match(
      /href="([^"]+)manifest.webmanifest"/,
    )[1];
    const cache = {
      async addAll(requests) {
        for (const r of requests)
          files.set(r.url, readFileSync("dist/" + r.url.slice(base.length)));
      },
      async match(path) {
        return files.get(path);
      },
    };
    vm.runInNewContext(readFileSync("dist/sw.js", "utf8"), {
      URL,
      Request: class {
        constructor(url) {
          this.url = url;
        }
      },
      caches: { open: async () => cache },
      self: {
        location: { origin },
        registration: { scope: origin + base },
        addEventListener: (name, fn) => (events[name] = fn),
      },
    });
    let task;
    events.install({ waitUntil: (p) => (task = p) });
    await task;
    function load(url, method = "GET") {
      let result;
      events.fetch({
        request: { method, url },
        respondWith: (p) => (result = p),
      });
      return result;
    }
    const html = (await load(origin + base)).toString();
    assert(html.includes('rel="manifest"'));
    for (const [, path] of html.matchAll(/(?:href|src)="(\/[^"]+)"/g))
      assert(files.has(path), path);
    const manifest = JSON.parse(files.get(base + "manifest.webmanifest"));
    for (const icon of manifest.icons) {
      const size = Number(icon.sizes.split("x")[0]);
      assert.equal(
        files.get(new URL(icon.src, origin + base).pathname).readUInt32BE(16),
        size,
      );
    }
    assert.equal(load(origin + "/api/attendance", "POST"), undefined);
    assert.equal(load(origin + "/api/attendance"), undefined);
    assert.equal(load("https://elsewhere.example/"), undefined);
  },
);

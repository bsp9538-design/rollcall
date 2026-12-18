import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const files = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => e.parentPath.replace(/^dist/, "") + "/" + e.name)
  .filter((p) => !["/sw.js", "/_headers"].includes(p))
  .sort();
const source = readFileSync("scripts/worker.js", "utf8");
const hash = createHash("sha256").update(source);
for (const path of files) hash.update(path).update(readFileSync("dist" + path));
writeFileSync(
  "dist/sw.js",
  source
    .replace("__VERSION__", hash.digest("hex").slice(0, 16))
    .replace("__ASSETS__", JSON.stringify(files)),
);

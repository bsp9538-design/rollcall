import type { IncomingMessage } from "node:http";
import { defineConfig, type Plugin } from "vite";
import tailwindcss from "@tailwindcss/vite";

function localApi(): Plugin {
  const routes: Record<string, string> = {
    "/api/college": "/api/college.ts",
    "/api/attendance": "/api/attendance.ts",
  };
  return {
    name: "rollcall-local-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = req.url?.split("?")[0] ?? "";
        const target = routes[path];
        if (!target) return next();
        try {
          if (req.method === "POST") {
            const chunks: Buffer[] = [];
            let size = 0;
            for await (const chunk of req) {
              const buf = Buffer.isBuffer(chunk)
                ? chunk
                : Buffer.from(String(chunk));
              size += buf.length;
              if (size > 65536) {
                res.statusCode = 413;
                return res.end(JSON.stringify({ error: "too_large" }));
              }
              chunks.push(buf);
            }
            const raw = Buffer.concat(chunks).toString("utf8");
            (req as IncomingMessage & { body?: unknown }).body = raw
              ? JSON.parse(raw)
              : {};
          }
          const mod = await server.ssrLoadModule(target);
          await mod.default(req, res);
        } catch (err) {
          if (!res.headersSent) {
            res.statusCode = err instanceof SyntaxError ? 400 : 500;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: "dev_api_error" }));
          }
        }
      });
    },
  };
}

export default defineConfig({ plugins: [tailwindcss(), localApi()] });

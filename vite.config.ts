import type {IncomingMessage, ServerResponse} from "node:http";
import {loadEnv, type Plugin} from "vite";
import {defineConfig} from "vitest/config";
import react from "@vitejs/plugin-react";

function citizenApiDevPlugin(): Plugin {
  return {
    name: "city311-citizen-api-dev",
    configureServer(server) {
      const loaded = loadEnv(server.config.mode, process.cwd(), "");
      if (!process.env.DATABASE_URL && loaded.DATABASE_URL) {
        process.env.DATABASE_URL = loaded.DATABASE_URL;
      }
      for (const name of ["ANALYST_KEY", "GEMINI_API_KEY", "GEMINI_MODEL"]) {
        if (!process.env[name] && loaded[name]) process.env[name] = loaded[name];
      }

      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url ?? "";
        const pathname = rawUrl.split("?")[0] ?? "";
        if (!pathname.startsWith("/api/")) {
          next();
          return;
        }

        let modulePath: string | null = null;
        if (/^\/api\/complaints\/?$/.test(pathname)) {
          modulePath = "/api/complaints/index.ts";
        } else if (/^\/api\/complaints\/[^/]+\/?$/.test(pathname)) {
          modulePath = "/api/complaints/[ref].ts";
        } else if (/^\/api\/analyst\/complaints\/?$/.test(pathname)) {
          modulePath = "/api/analyst/complaints/index.ts";
        } else if (/^\/api\/analyst\/complaints\/[^/]+\/status\/?$/.test(pathname)) {
          modulePath = "/api/analyst/complaints/[ref]/status.ts";
        } else if (/^\/api\/ai\/?$/.test(pathname)) {
          modulePath = "/api/ai.ts";
        }

        if (!modulePath) {
          res.statusCode = 404;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify({error: "API route not found."}));
          return;
        }

        const mod = (await server.ssrLoadModule(modulePath)) as {
          default: (req: IncomingMessage, res: ServerResponse) => Promise<void>;
        };
        await mod.default(req, res);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), citizenApiDevPlugin()],
  build: {
    rollupOptions: {
      input: {
        main: "index.html",
        app: "app.html",
        kit: "kit.html",
        citizen: "citizen.html",
        deck: "deck.html",
        report: "report.html",
        desk: "desk.html",
        qr: "qr.html",
        qrPlain: "qr-plain.html",
      },
    },
  },
  test: {
    include: ["tests/**/*.test.{ts,js}"],
  },
});

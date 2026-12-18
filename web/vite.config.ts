import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

import { securityHeaders } from "./security-headers.ts";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  // Versions the service worker's cache, so a new deploy drops the old one.
  define: { __BUILD_ID__: JSON.stringify(Date.now().toString(36)) },
  worker: { format: "es" },
  optimizeDeps: { include: ["@neslinesli93/qpdf-wasm"] },
  plugins: [
    nitro({
      // The build:cloudflare / build:vercel / build:netlify scripts set NITRO_PRESET; Docker keeps bun.
      preset: process.env.NITRO_PRESET || "bun",
      // Route rules, not Start middleware: prerendered pages and the worker script are served as files.
      routeRules:
        process.env.NODE_ENV === "production" ? { "/**": { headers: securityHeaders } } : {},
      // Nitro's Vercel header routes lack `continue`, so routing stops at /assets/** and the PDF worker
      // would get no CSP. This route goes first and applies the headers to every path.
      vercel: {
        config: {
          version: 3,
          routes: [{ src: "/(.*)", headers: securityHeaders, continue: true }],
        },
      },
    }),
    tailwindcss(),
    tanstackStart({ prerender: { enabled: true, crawlLinks: true, failOnError: true } }),
    viteReact(),
  ],
});

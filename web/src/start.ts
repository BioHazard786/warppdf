import { createMiddleware, createStart } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";

import { securityHeaders } from "../security-headers";

// Route rules in vite.config.ts cover files; this covers what is rendered per request (the 404 page).
const headers = createMiddleware().server(({ next }) => {
  if (import.meta.env.PROD)
    for (const [name, value] of Object.entries(securityHeaders)) setResponseHeader(name, value);
  return next();
});

export const startInstance = createStart(() => ({ requestMiddleware: [headers] }));

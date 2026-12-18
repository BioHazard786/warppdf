# syntax=docker/dockerfile:1
FROM --platform=$BUILDPLATFORM oven/bun:1.4-alpine AS web-build
WORKDIR /src/web
COPY web/package.json web/bun.lock ./
RUN bun install --frozen-lockfile
COPY web/ ./
RUN bun run build

FROM oven/bun:1.4-alpine
WORKDIR /app
COPY --from=web-build /src/web/.output ./.output
USER bun
ENV NODE_ENV=production PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s CMD ["bun", "-e", "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["bun", ".output/server/index.mjs"]

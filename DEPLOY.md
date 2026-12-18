# Deploying WarpPDF

WarpPDF has no database, no volumes and no secrets. The server only hands out the app; all PDF work happens in the visitor's browser. Pick a host:

- [**Cloudflare Workers**](#cloudflare-workers) (what runs [pdf.warplabs.info](https://pdf.warplabs.info)): connect the GitHub repo, every push to `main` deploys.
- [**Vercel**](#vercel) and [**Netlify**](#netlify): the same, on their platforms.
- [**Docker**](#docker): one prebuilt image from GitHub Container Registry, behind your own reverse proxy.

Every target serves the same security headers from [`web/security-headers.ts`](web/security-headers.ts). The platform builds run Vite under Node (`bun run build:<platform>` picks the Nitro preset), because Wrangler, which Nitro uses to prerender for Cloudflare, does not run under Bun.

## Cloudflare Workers

The repo is built by Cloudflare itself (Workers Builds), no GitHub Action involved.

1. In the Cloudflare dashboard: **Workers & Pages → Create → Import a repository**, pick this repo.
2. Settings:

   | Setting | Value |
   |---|---|
   | Root directory | `web` |
   | Build command | `bun install --frozen-lockfile && bun run build:cloudflare` |
   | Deploy command | `npx wrangler deploy` (the default) |

3. Deploy. [`web/wrangler.jsonc`](web/wrangler.jsonc) names the Worker `warppdf` and attaches the custom domain `pdf.warplabs.info`. The domain's zone must be on the same Cloudflare account, and Cloudflare creates the DNS record and certificate itself.

The security headers become a `_headers` file, so static assets carry the same Content-Security-Policy as the Docker build. To host under another domain, change `routes` in `web/wrangler.jsonc`.

## Vercel

1. **Add New → Project**, import this repo.
2. Set **Root Directory** to `web`. Leave the rest: [`web/vercel.json`](web/vercel.json) sets the install and build commands (`bun run build:vercel`), and the build writes Vercel's output format itself.
3. Deploy, then add your domain under **Settings → Domains**.

## Netlify

1. **Add new project → Import an existing project**, pick this repo.
2. Leave the settings empty: [`netlify.toml`](netlify.toml) sets the base directory (`web`), the build command (`bun run build:netlify`) and the publish directory.
3. Deploy, then add your domain under **Domain management**.

The security headers become a `_headers` file in the published directory.

## Docker

The image is built by [`.github/workflows/release.yml`](.github/workflows/release.yml) and published to `ghcr.io/biohazard786/warppdf` for `linux/amd64` and `linux/arm64`: every push to `main` publishes `:latest` and `:sha-<commit>`, and a `v1.2.3` tag also publishes `:1.2.3` and `:1.2`. The first time, make the package public: GitHub → Packages → warppdf → Package settings → Change visibility.

### 1. Run it

```bash
mkdir warppdf && cd warppdf
curl -fsSL https://raw.githubusercontent.com/BioHazard786/warppdf/main/docker-compose.yml -o docker-compose.yml
docker compose up -d
curl -s http://127.0.0.1:3000/ | head -c 100
```

It listens on `127.0.0.1:3000`. Settings, all optional, go in `.env`:

| Variable | Default | What it does |
|---|---|---|
| `WARPPDF_PORT` | `3000` | Host port on loopback |
| `WARPPDF_VERSION` | `latest` | Image tag, for example `1.2.3` to pin a release |

To run your own changes, clone the repository and build under a local tag: `docker build -t ghcr.io/biohazard786/warppdf:dev . && WARPPDF_VERSION=dev docker compose up -d`.

Without Docker (needs Bun 1.4):

```bash
cd web
bun install
bun run build
PORT=3000 bun run start
```

### 2. Put it behind Caddy

With Caddy running on the host as a systemd service, add to `/etc/caddy/Caddyfile` (change the domain if you host elsewhere):

```caddyfile
pdf.warplabs.info {
	encode zstd gzip
	reverse_proxy 127.0.0.1:3000
}
```

Then `sudo systemctl reload caddy`. Caddy gets the certificate itself.

### 3. Updating

```bash
docker compose pull && docker compose up -d
```

## Notes

- The app sends its own `Content-Security-Policy` (see `web/security-headers.ts`). Don't strip or override it at the proxy or in Cloudflare rules: `connect-src 'self'` is what stops the page from sending files to another host.
- Serve it over HTTPS (or on `localhost`). Browsers restrict some APIs the app uses on plain-HTTP origins.

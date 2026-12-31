# WarpPDF

PDF tools that never see your PDFs. Everything runs in your browser, on your device. No upload, no account, self-hostable.

Part of the Warp family: [warplabs.info](https://warplabs.info).

## Get it

| Where   | How                                                                                     |
| ------- | --------------------------------------------------------------------------------------- |
| **Web** | [pdf.warplabs.info](https://pdf.warplabs.info). Drop a PDF, pick a tool, nothing leaves your tab. |

## Tools

| Tool | What it does |
| --- | --- |
| Merge | Combine several PDFs into one |
| Split | Extract a page range, or save each page as its own PDF |
| Organize | Reorder, rotate and delete pages from thumbnails |
| Replace pages | Swap pages for pages from another PDF, one for one |
| Rotate | Turn all pages or a range |
| Compress | Re-encode images and repack the file |
| PDF to JPG | Export pages as JPG or PNG, 72 to 300 dpi |
| JPG to PDF | Build a PDF from images; EXIF location data is stripped |
| Protect | Add a password (AES-256) |
| Unlock | Remove a password you know |
| Watermark | Stamp text across every page |
| Page numbers | Number pages, six positions |

### Invoices

For businesses in India. Documents are saved in your browser, on your device, as you type.

| Tool | What it does |
| --- | --- |
| GST invoice maker | Invoices, proforma invoices, credit notes and delivery challans, with a UPI payment QR code on invoices and proformas |
| Quotation maker | Quotations with GST, turned into an invoice in one click |
| GST calculator | Add GST to a price or take it out, split into CGST, SGST and IGST |
| Bulk invoices | Turn a CSV from Excel or Sheets into a zip of GST invoice PDFs |

## Why trust it

- **There is nowhere for your file to go.** The server only hands out the app. PDF work runs in a Web Worker in your tab.
- **The browser enforces it.** Every response carries a Content-Security-Policy with `connect-src 'self'`, so the page cannot send data to another host. Open DevTools and check.
- **No third parties.** No analytics, no CDN, no external fonts. The WASM engines are served from the same origin.

## Self-host

No database, no secrets, nothing to configure. Pick a host:

| Target | How |
| --- | --- |
| **Docker** | `ghcr.io/biohazard786/warppdf`, one small container behind any reverse proxy |
| **Cloudflare Workers** | Import the repo in the dashboard, every push to `main` deploys |
| **Vercel** | Import the repo, root directory `web` |
| **Netlify** | Import the repo, `netlify.toml` does the rest |

```bash
curl -fsSL https://raw.githubusercontent.com/BioHazard786/warppdf/main/docker-compose.yml -o docker-compose.yml
docker compose up -d   # http://localhost:3000
```

Settings for each target, the Caddy setup and running without Docker are in [DEPLOY.md](DEPLOY.md).

## Develop

```bash
cd web
bun install
bun run dev        # http://localhost:3000
bun run test
bun run build
```

TanStack Start (prerendered, served by Bun), React 19, Tailwind 4, shadcn on Base UI. PDF work is in [web/src/engine/](web/src/engine/).

## Built on

- [PDFium](https://pdfium.googlesource.com/pdfium/) (BSD-3-Clause / Apache-2.0), via [@embedpdf/pdfium](https://www.npmjs.com/package/@embedpdf/pdfium) (MIT)
- [qpdf](https://github.com/qpdf/qpdf) (Apache-2.0), via [@neslinesli93/qpdf-wasm](https://www.npmjs.com/package/@neslinesli93/qpdf-wasm) (ISC)
- [Takumi](https://takumi.kane.tw/docs/) (MIT / Apache-2.0), which draws the invoice PDFs

## Known limits

- Files are processed in memory, so the ceiling is your device's RAM.
- Merge, split, organize and replace copy pages into a new document, so bookmarks don't carry over.
- Watermark text is Latin-only for now.

## License

MIT

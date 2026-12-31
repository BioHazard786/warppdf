import type { Totals } from "@/lib/gst";
import type { Doc } from "@/lib/invoice-db";

// The geist package's exports map hides its font files, so they are reached by path.
import bold from "../../../node_modules/geist/dist/fonts/geist-sans/Geist-Bold.woff2?url";
import medium from "../../../node_modules/geist/dist/fonts/geist-sans/Geist-Medium.woff2?url";
import regular from "../../../node_modules/geist/dist/fonts/geist-sans/Geist-Regular.woff2?url";
import semibold from "../../../node_modules/geist/dist/fonts/geist-sans/Geist-SemiBold.woff2?url";

import { FONT, InvoiceDocument } from "./template";

let ready: ReturnType<typeof load> | undefined;
async function load() {
  const [{ default: init, render }, { default: wasmUrl }] = await Promise.all([
    import("takumi-pdf/no-init"),
    import("takumi-pdf/wasm-url"),
  ]);
  const fontsP = Promise.all(
    (
      [
        [regular, 400],
        [medium, 500],
        [semibold, 600],
        [bold, 700],
      ] as const
    ).map(async ([url, weight]) => ({
      name: FONT,
      weight,
      data: await (await fetch(url)).arrayBuffer(),
    })),
  );
  await init({ module_or_path: wasmUrl });
  return { render, fonts: await fontsP };
}

/** Starts loading the ~4 MB renderer early, so the first download doesn't wait for it. */
export const warmUp = () => (ready ??= load()).catch(() => (ready = undefined));

export async function renderInvoice(doc: Doc, t?: Totals): Promise<File> {
  const { render, fonts } = await (ready ??= load());
  const bytes = await render(<InvoiceDocument doc={doc} t={t} />, {
    fonts,
    margin: { top: 48, bottom: 48, left: 48, right: 48 },
    metadata: {
      title: `${doc.number} ${doc.client.name}`.trim(),
      authors: doc.seller.name ? [doc.seller.name] : undefined,
    },
    // shortcut: text no Geist glyph covers (Devanagari, Tamil…) draws as boxes; register Noto fonts if users need it.
    uncoveredText: "placeholder",
  });
  return new File([bytes], `${fileName(doc)}.pdf`, { type: "application/pdf" });
}

export const fileName = (doc: Doc) =>
  [doc.number, doc.client.name]
    .filter(Boolean)
    .join(" ")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .trim() || "invoice";

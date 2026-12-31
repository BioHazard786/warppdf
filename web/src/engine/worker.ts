/// <reference lib="webworker" />
import pdfiumWasm from "@embedpdf/pdfium/pdfium.wasm?url";
import qpdfWasm from "../../node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url";

import * as pdf from "./pdfium";
import * as qpdf from "./qpdf";
import { parseRanges } from "./ranges";
import { type Job, Locked, type Output, type Reply } from "./types";

const progress = (done: number, total: number) =>
  postMessage({ type: "progress", done, total } satisfies Reply);

async function encode(
  image: { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number },
  type: string,
  quality: number,
  maxSide = Infinity,
): Promise<Uint8Array> {
  let canvas = new OffscreenCanvas(image.width, image.height);
  canvas.getContext("2d")!.putImageData(new ImageData(image.data, image.width, image.height), 0, 0);
  const scale = maxSide / Math.max(image.width, image.height);
  if (scale < 1) {
    const small = new OffscreenCanvas(
      Math.round(image.width * scale),
      Math.round(image.height * scale),
    );
    const ctx = small.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas, 0, 0, small.width, small.height);
    canvas = small;
  }
  return new Uint8Array(await (await canvas.convertToBlob({ type, quality })).arrayBuffer());
}

async function decode(file: File): Promise<pdf.EncodedImage> {
  // Re-encoding applies the EXIF rotation and drops the rest of the EXIF, GPS location included.
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(`${file.name} isn't an image this browser can read.`);
  });
  const { width, height } = bitmap;
  const kind = file.type === "image/jpeg" ? "jpeg" : "png";
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  bitmap.close();
  const blob = await canvas.convertToBlob({ type: `image/${kind}`, quality: 0.92 });
  return { kind, width, height, bytes: new Uint8Array(await blob.arrayBuffer()) };
}

const LEVELS = {
  strong: { quality: 0.5, maxSide: 1200 },
  balanced: { quality: 0.7, maxSide: 1800 },
  light: { quality: 0.82, maxSide: 2600 },
};

const load = () => pdf.loadPdfium(async () => (await fetch(pdfiumWasm)).arrayBuffer());

/** For anything headed into qpdf, whose wasm build gives up on damage that PDFium reads past. */
async function repaired(bytes: Uint8Array, password = ""): Promise<Uint8Array> {
  await load();
  try {
    return pdf.repair(bytes, password);
  } catch {
    return bytes; // wrong password, or beyond repair: qpdf's own error is the one to show
  }
}

/** File `i` as an unencrypted PDF. Unlock PDF reads it raw: taking the password off is its whole job. */
async function open(job: Job, i: number): Promise<Uint8Array> {
  const file = job.files[i]!;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (job.op === "unlock" || !qpdf.isEncrypted(bytes)) return bytes;
  // Files with only an owner password (print/copy limits) open with the empty one, without asking.
  const password = job.passwords?.[i] ?? "";
  const sound = await repaired(bytes, password);
  try {
    return await qpdf.unlock(sound, qpdfWasm, password);
  } catch {
    throw new Locked(
      password
        ? `That isn't the password for ${file.name}.`
        : `${file.name} is password protected.`,
      i,
    );
  }
}

async function run(job: Job): Promise<Output[]> {
  const stem = (file: File) => file.name.replace(/\.pdf$/i, "");
  if (job.op === "probe") {
    for (const i of job.files.keys()) await open(job, i);
    return [];
  }
  await load();

  if (job.op === "images-to-pdf") {
    const images = [];
    for (const [i, file] of job.files.entries()) {
      images.push(await decode(file));
      progress(i + 1, job.files.length);
    }
    return [{ name: "images.pdf", bytes: pdf.imagesToPdf(images, job.size) }];
  }
  if (job.op === "merge") {
    const files = await Promise.all(job.files.map((_, i) => open(job, i)));
    return [{ name: "merged.pdf", bytes: pdf.merge(files) }];
  }

  const file = job.files[0]!;
  const bytes = await open(job, 0);
  const name = (suffix: string) => `${stem(file)}-${suffix}.pdf`;

  switch (job.op) {
    case "split": {
      const indices = parseRanges(job.ranges, pdf.pageCount(bytes));
      if (!job.each) return [{ name: name("pages"), bytes: pdf.extract(bytes, [indices])[0]! }];
      const unique = [...new Set(indices)];
      return pdf
        .extract(
          bytes,
          unique.map((i) => [i]),
        )
        .map((out, n) => ({ name: name(`page-${unique[n]! + 1}`), bytes: out }));
    }
    case "remove-pages": {
      if (!job.ranges.trim()) throw new Error("Type the pages to remove, for example 2, 5-7.");
      const count = pdf.pageCount(bytes);
      const gone = new Set(parseRanges(job.ranges, count));
      const kept = [...Array(count).keys()].filter((i) => !gone.has(i));
      if (!kept.length) throw new Error("That would remove every page. Keep at least one.");
      // Copied into a new document: deleting in place can leave the removed pages' content in the file.
      return [{ name: name("trimmed"), bytes: pdf.extract(bytes, [kept])[0]! }];
    }
    case "replace-pages": {
      if (!job.files[1]) throw new Error("Add the PDF the new pages come from.");
      if (!job.ranges.trim()) throw new Error("Type the pages to replace, for example 2, 5-7.");
      const other = await open(job, 1);
      const targets = [...new Set(parseRanges(job.ranges, pdf.pageCount(bytes)))];
      const sources = parseRanges(job.source, pdf.pageCount(other));
      return [{ name: name("replaced"), bytes: pdf.replace(bytes, targets, other, sources) }];
    }
    case "flatten":
      return [{ name: name("flattened"), bytes: pdf.flatten(bytes) }];
    case "text": {
      const text = pdf.text(bytes);
      if (!text) throw new Error("This PDF has no text in it. It's probably a scan.");
      return [{ name: `${stem(file)}.txt`, bytes: new TextEncoder().encode(text) }];
    }
    case "repair":
      try {
        return [{ name: name("repaired"), bytes: pdf.repair(bytes) }];
      } catch {
        throw new Error("This file is too damaged to repair.");
      }
    case "strip-metadata":
      return [
        { name: name("clean"), bytes: await qpdf.stripMetadata(await repaired(bytes), qpdfWasm) },
      ];
    case "organize":
      return [{ name: name("organized"), bytes: pdf.arrange(bytes, job.pages) }];
    case "rotate":
      return [
        {
          name: name("rotated"),
          bytes: pdf.rotate(bytes, parseRanges(job.ranges, pdf.pageCount(bytes)), job.turns),
        },
      ];
    case "watermark":
      return [{ name: name("watermarked"), bytes: pdf.watermark(bytes, job) }];
    case "page-numbers":
      return [{ name: name("numbered"), bytes: pdf.pageNumbers(bytes, job) }];
    case "protect":
      return [
        {
          name: name("protected"),
          bytes: await qpdf.protect(await repaired(bytes), qpdfWasm, job.password),
        },
      ];
    case "unlock":
      return [
        {
          name: name("unlocked"),
          bytes: await qpdf.unlock(await repaired(bytes, job.password), qpdfWasm, job.password),
        },
      ];
    case "compress": {
      const { quality, maxSide } = LEVELS[job.level];
      const images = await pdf.recompressImages(
        await repaired(bytes),
        (image) => encode(image, "image/jpeg", quality, maxSide),
        progress,
      );
      const out = await qpdf.optimize(images, qpdfWasm);
      // Never hand back something bigger than what came in.
      return [{ name: name("compressed"), bytes: out.length < bytes.length ? out : bytes }];
    }
    case "pdf-to-image": {
      const out: Output[] = [];
      const ext = job.format === "jpeg" ? "jpg" : "png";
      await pdf.renderPages(
        bytes,
        (count) => [...new Set(parseRanges(job.ranges, count))],
        () => job.dpi / 72,
        async (image, index, done, total) => {
          out.push({
            name: `${stem(file)}-page-${index + 1}.${ext}`,
            bytes: await encode(image, `image/${job.format}`, 0.9),
          });
          progress(done, total);
        },
      );
      return out;
    }
    case "thumbnails": {
      const out: Output[] = [];
      let [count, points] = [0, 0];
      await pdf.renderPages(
        bytes,
        (n) => {
          const start = Math.min(job.start ?? 0, (count = n));
          return [...Array(Math.min(n - start, job.limit ?? n)).keys()].map((i) => start + i);
        },
        (w, h) => (job.size ?? 240) / (points = Math.max(w, h)),
        async (image, index, done, total) => {
          out.push({
            name: `${index}`,
            bytes: await encode(image, "image/jpeg", 0.75),
            page: { count, points },
          });
          progress(done, total);
        },
      );
      return out;
    }
  }
}

addEventListener("message", async (e: MessageEvent<Job>) => {
  try {
    const outputs = await run(e.data);
    postMessage(
      { type: "done", outputs } satisfies Reply,
      outputs.map((o) => o.bytes.buffer as ArrayBuffer),
    );
  } catch (error) {
    postMessage({
      type: "error",
      message: error instanceof Error ? error.message : String(error),
      locked: error instanceof Locked ? error.file : undefined,
    } satisfies Reply);
  }
});

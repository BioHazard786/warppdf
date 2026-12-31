import { init, type WrappedPdfiumModule } from "@embedpdf/pdfium";

type M = WrappedPdfiumModule;

let loading: Promise<M> | undefined;
let m: M;

export async function loadPdfium(wasm: () => Promise<ArrayBuffer | Uint8Array>) {
  loading ??= (async () => {
    const mod = await init({ wasmBinary: (await wasm()) as ArrayBuffer });
    mod.PDFiumExt_Init();
    return mod;
  })();
  m = await loading;
}

const malloc = (n: number) => {
  const p = m.pdfium.wasmExports.malloc(n);
  if (!p) throw new Error("Not enough memory for this file.");
  return p;
};
const free = (p: number) => m.pdfium.wasmExports.free(p);
const heap = () => (m.pdfium as unknown as { HEAPU8: Uint8Array<ArrayBuffer> }).HEAPU8;

function withBytes<T>(bytes: Uint8Array, fn: (ptr: number) => T): T {
  const ptr = malloc(bytes.length);
  heap().set(bytes, ptr);
  try {
    return fn(ptr);
  } finally {
    free(ptr);
  }
}

function withDoc<T>(bytes: Uint8Array, fn: (doc: number) => T, password = ""): T {
  return withBytes(bytes, (ptr) => {
    const doc = m.FPDF_LoadMemDocument(ptr, bytes.length, password);
    if (!doc) {
      if (m.FPDF_GetLastError() === 4)
        throw new Error("This PDF is password protected. Run it through Unlock PDF first.");
      throw new Error("This file couldn't be read as a PDF. It may be damaged.");
    }
    try {
      return fn(doc);
    } finally {
      m.FPDF_CloseDocument(doc);
    }
  });
}

function withNewDoc<T>(fn: (doc: number) => T): T {
  const doc = m.FPDF_CreateNewDocument();
  try {
    return fn(doc);
  } finally {
    m.FPDF_CloseDocument(doc);
  }
}

function withPage<T>(doc: number, index: number, fn: (page: number) => T): T {
  const page = m.FPDF_LoadPage(doc, index);
  if (!page) throw new Error(`Page ${index + 1} couldn't be read.`);
  try {
    return fn(page);
  } finally {
    m.FPDF_ClosePage(page);
  }
}

function save(doc: number): Uint8Array {
  const writer = m.PDFiumExt_OpenFileWriter();
  try {
    if (!m.PDFiumExt_SaveAsCopy(doc, writer)) throw new Error("The new PDF couldn't be written.");
    const size = m.PDFiumExt_GetFileWriterSize(writer);
    const ptr = malloc(size);
    try {
      m.PDFiumExt_GetFileWriterData(writer, ptr, size);
      return heap().slice(ptr, ptr + size);
    } finally {
      free(ptr);
    }
  } finally {
    m.PDFiumExt_CloseFileWriter(writer);
  }
}

function copyPages(dest: number, src: number, indices: number[]) {
  withBytes(new Uint8Array(new Int32Array(indices).buffer), (ptr) => {
    if (!m.FPDF_ImportPagesByIndex(dest, src, ptr, indices.length, m.FPDF_GetPageCount(dest)))
      throw new Error("Pages couldn't be copied out of this PDF.");
  });
}

export const pageCount = (bytes: Uint8Array) => withDoc(bytes, (doc) => m.FPDF_GetPageCount(doc));

export function merge(files: Uint8Array[]): Uint8Array {
  return withNewDoc((dest) => {
    for (const bytes of files)
      withDoc(bytes, (src) => {
        if (!m.FPDF_ImportPages(dest, src, null as unknown as string, m.FPDF_GetPageCount(dest)))
          throw new Error("Pages couldn't be copied out of one of these PDFs.");
      });
    return save(dest);
  });
}

/** One output PDF per group of zero-based page indices. */
export function extract(bytes: Uint8Array, groups: number[][]): Uint8Array[] {
  return withDoc(bytes, (src) =>
    groups.map((indices) =>
      withNewDoc((dest) => {
        copyPages(dest, src, indices);
        return save(dest);
      }),
    ),
  );
}

/** Page `targets[n]` makes way for page `sources[n]` of `other`; both zero-based. */
export function replace(
  bytes: Uint8Array,
  targets: number[],
  other: Uint8Array,
  sources: number[],
): Uint8Array {
  if (targets.length !== sources.length)
    throw new Error(
      `Pages are swapped one for one, but you picked ${targets.length} to replace and ${sources.length} to put in.`,
    );
  const count = pageCount(bytes);
  const order = [...Array(count).keys()];
  targets.forEach((target, n) => (order[target] = count + sources[n]!));
  return extract(merge([bytes, other]), [order])[0]!;
}

/** `rotate` is in clockwise quarter turns, added to the page's own rotation. */
export function arrange(bytes: Uint8Array, pages: { index: number; rotate: number }[]): Uint8Array {
  if (pages.length === 0) throw new Error("A PDF needs at least one page.");
  return withDoc(bytes, (src) =>
    withNewDoc((dest) => {
      copyPages(
        dest,
        src,
        pages.map((p) => p.index),
      );
      pages.forEach((p, i) => {
        if (p.rotate)
          withPage(dest, i, (page) =>
            m.FPDFPage_SetRotation(page, (m.FPDFPage_GetRotation(page) + p.rotate) & 3),
          );
      });
      return save(dest);
    }),
  );
}

// Edits in place, so bookmarks and form fields survive.
export function rotate(bytes: Uint8Array, indices: number[], turns: number): Uint8Array {
  return withDoc(bytes, (doc) => {
    for (const i of new Set(indices))
      withPage(doc, i, (page) =>
        m.FPDFPage_SetRotation(page, (m.FPDFPage_GetRotation(page) + turns) & 3),
      );
    return save(doc);
  });
}

// PDFium rebuilds a broken xref while loading. Not qpdf: its wasm build stops at the first error.
// An encrypted file needs its password here, and comes out still encrypted with it.
export const repair = (bytes: Uint8Array, password = "") => withDoc(bytes, save, password);

const WIDGET = 20;

// Flatten bakes only appearance streams, and form fillers often save a typed value without one
// (or with a stale one and /NeedAppearances): without drawing them first, those values are lost.
export function flatten(bytes: Uint8Array): Uint8Array {
  return withDoc(bytes, (doc) => {
    const info = m.PDFiumExt_OpenFormFillInfo();
    const form = m.PDFiumExt_InitFormFillEnvironment(doc, info);
    try {
      let flattened = 0;
      for (let i = 0; i < m.FPDF_GetPageCount(doc); i++)
        withPage(doc, i, (page) => {
          if (form) m.FORM_OnAfterLoadPage(page, form); // redraws appearances a form asks for
          try {
            for (let j = 0; j < m.FPDFPage_GetAnnotCount(page); j++) {
              const annot = m.FPDFPage_GetAnnot(page, j);
              if (
                m.FPDFAnnot_GetSubtype(annot) === WIDGET &&
                !m.EPDFAnnot_HasAppearanceStream(annot, 0)
              )
                m.EPDFAnnot_GenerateFormFieldAP(annot);
              m.FPDFPage_CloseAnnot(annot);
            }
          } finally {
            if (form) m.FORM_OnBeforeClosePage(page, form);
          }
          // 0 is failure; 2 is "nothing to flatten".
          const done = m.FPDFPage_Flatten(page, 0);
          if (done === 0) throw new Error(`Page ${i + 1} couldn't be flattened.`);
          if (done === 1) flattened++;
        });
      if (!flattened) throw new Error("This PDF has no form fields or annotations to flatten.");
      return save(doc);
    } finally {
      if (form) m.PDFiumExt_ExitFormFillEnvironment(form);
      m.PDFiumExt_CloseFormFillInfo(info);
    }
  });
}

/** The text layer of every page, pages separated by a blank line. */
export function text(bytes: Uint8Array): string {
  return withDoc(bytes, (doc) => {
    const pages: string[] = [];
    for (let i = 0; i < m.FPDF_GetPageCount(doc); i++)
      withPage(doc, i, (page) => {
        const tp = m.FPDFText_LoadPage(page);
        if (!tp) throw new Error(`Page ${i + 1} couldn't be read.`);
        try {
          const count = m.FPDFText_CountChars(tp);
          if (count <= 0) return;
          // Room for a surrogate pair per character, plus the terminator.
          const ptr = malloc((count * 2 + 1) * 2);
          try {
            const units = m.FPDFText_GetText(tp, 0, count, ptr);
            const raw = heap().slice(ptr, ptr + Math.max(0, units - 1) * 2);
            const found = new TextDecoder("utf-16le").decode(raw).trim();
            if (found) pages.push(found);
          } finally {
            free(ptr);
          }
        } finally {
          m.FPDFText_ClosePage(tp);
        }
      });
    return pages.join("\n\n");
  });
}

/** Maps a point in the page as displayed (origin bottom-left, after /Rotate) to PDF user space. */
function displaySpace(page: number) {
  const ptr = malloc(16);
  let l: number, t: number, r: number, b: number;
  try {
    if (!m.FPDF_GetPageBoundingBox(page, ptr)) throw new Error("A page has no readable size.");
    [l, t, r, b] = new Float32Array(heap().buffer, ptr, 4) as unknown as [
      number,
      number,
      number,
      number,
    ];
  } finally {
    free(ptr);
  }
  const w = r - l;
  const h = t - b;
  const turns = m.FPDFPage_GetRotation(page);
  const sideways = turns % 2 === 1;
  return {
    width: sideways ? h : w,
    height: sideways ? w : h,
    turns,
    toUser(x: number, y: number): [number, number] {
      if (turns === 1) return [l + w - y, b + x];
      if (turns === 2) return [l + w - x, b + h - y];
      if (turns === 3) return [l + y, b + h - x];
      return [l + x, b + y];
    },
  };
}

function textObject(doc: number, text: string, size: number) {
  const obj = m.FPDFPageObj_NewTextObj(doc, "Helvetica", size);
  const ptr = malloc((text.length + 1) * 2);
  try {
    m.pdfium.stringToUTF16(text, ptr, (text.length + 1) * 2);
    m.FPDFText_SetText(obj, ptr);
  } finally {
    free(ptr);
  }
  const box = malloc(16);
  try {
    m.FPDFPageObj_GetBounds(obj, box, box + 4, box + 8, box + 12);
    const [left, bottom, right, top] = new Float32Array(heap().buffer, box, 4);
    return { obj, width: right! - left!, height: top! - bottom! };
  } finally {
    free(box);
  }
}

export function watermark(
  bytes: Uint8Array,
  opts: { text: string; opacity: number; diagonal: boolean },
): Uint8Array {
  const text = opts.text.trim();
  if (!text) throw new Error("Type the watermark text first.");
  // shortcut: the built-in Helvetica only has Latin-1 glyphs, embed a font when other scripts are needed
  if (!/^[\x20-\x7e\xa0-\xff]+$/.test(text))
    throw new Error("The watermark can only use Latin letters, numbers and punctuation for now.");
  return withDoc(bytes, (doc) => {
    for (let i = 0; i < m.FPDF_GetPageCount(doc); i++)
      withPage(doc, i, (page) => {
        const s = displaySpace(page);
        const angle = opts.diagonal ? Math.atan2(s.height, s.width) : 0;
        const probe = textObject(doc, text, 100);
        m.FPDFPageObj_Destroy(probe.obj);
        const run = opts.diagonal ? Math.hypot(s.width, s.height) : s.width;
        const size = Math.min((100 * run * 0.7) / probe.width, s.height * 0.3);
        const t = textObject(doc, text, size);
        // Start point that puts the middle of the text on the middle of the page.
        const x = s.width / 2 - (Math.cos(angle) * t.width) / 2 + (Math.sin(angle) * t.height) / 2;
        const y = s.height / 2 - (Math.sin(angle) * t.width) / 2 - (Math.cos(angle) * t.height) / 2;
        const [ux, uy] = s.toUser(x, y);
        const a = angle + (s.turns * Math.PI) / 2;
        m.FPDFPageObj_SetFillColor(t.obj, 128, 128, 128, Math.round(opts.opacity * 255));
        m.FPDFPageObj_Transform(t.obj, Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), ux, uy);
        m.FPDFPage_InsertObject(page, t.obj);
        m.FPDFPage_GenerateContent(page);
      });
    return save(doc);
  });
}

export type NumberPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export function pageNumbers(
  bytes: Uint8Array,
  opts: { position: NumberPosition; start: number; total: boolean },
): Uint8Array {
  if (!Number.isSafeInteger(opts.start) || opts.start < 0)
    throw new Error("The first number has to be a whole number, 0 or more.");
  return withDoc(bytes, (doc) => {
    const count = m.FPDF_GetPageCount(doc);
    for (let i = 0; i < count; i++)
      withPage(doc, i, (page) => {
        const s = displaySpace(page);
        const n = opts.start + i;
        const t = textObject(doc, opts.total ? `${n} / ${opts.start + count - 1}` : `${n}`, 11);
        const margin = 28;
        const [edge, side] = opts.position.split("-");
        const x =
          side === "left"
            ? margin
            : side === "right"
              ? s.width - margin - t.width
              : (s.width - t.width) / 2;
        const y = edge === "top" ? s.height - margin - t.height : margin;
        const [ux, uy] = s.toUser(x, y);
        const a = (s.turns * Math.PI) / 2;
        m.FPDFPageObj_Transform(t.obj, Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), ux, uy);
        m.FPDFPage_InsertObject(page, t.obj);
        m.FPDFPage_GenerateContent(page);
      });
    return save(doc);
  });
}

export type EncodedImage = {
  kind: "jpeg" | "png";
  bytes: Uint8Array;
  width: number;
  height: number;
};

const PAPER = { a4: [595.28, 841.89], letter: [612, 792] } as const;
export type PageSize = "fit" | keyof typeof PAPER;

export function imagesToPdf(images: EncodedImage[], size: PageSize): Uint8Array {
  return withNewDoc((doc) => {
    images.forEach((img, i) => {
      // "fit" treats pixels as 96 dpi, which is what browsers assume.
      let pw = img.width * 0.75;
      let ph = img.height * 0.75;
      if (size !== "fit") {
        [pw, ph] = PAPER[size];
        if (img.width > img.height) [pw, ph] = [ph, pw];
      }
      const scale = Math.min(pw / img.width, ph / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      const page = m.FPDFPage_New(doc, i, pw, ph);
      const obj = m.FPDFPageObj_NewImageObj(doc);
      const set = img.kind === "jpeg" ? m.EPDFImageObj_SetJpeg : m.EPDFImageObj_SetPng;
      const ok = withBytes(img.bytes, (ptr) => set(0, 0, obj, ptr, img.bytes.length));
      if (!ok) {
        m.FPDF_ClosePage(page);
        throw new Error(`Image ${i + 1} couldn't be added.`);
      }
      m.FPDFImageObj_SetMatrix(obj, w, 0, 0, h, (pw - w) / 2, (ph - h) / 2);
      m.FPDFPage_InsertObject(page, obj);
      m.FPDFPage_GenerateContent(page);
      m.FPDF_ClosePage(page);
    });
    return save(doc);
  });
}

type Rgba = { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number };

function renderPage(page: number, scaleFor: (w: number, h: number) => number): Rgba {
  const pw = m.FPDF_GetPageWidthF(page);
  const ph = m.FPDF_GetPageHeightF(page);
  // Keeps one bitmap under ~40 megapixels, so a poster-sized page can't exhaust memory.
  const scale = Math.min(scaleFor(pw, ph), Math.sqrt(40e6 / (pw * ph)));
  const width = Math.max(1, Math.round(pw * scale));
  const height = Math.max(1, Math.round(ph * scale));
  const ptr = malloc(width * height * 4);
  const bitmap = m.FPDFBitmap_CreateEx(width, height, 4, ptr, width * 4);
  try {
    m.FPDFBitmap_FillRect(bitmap, 0, 0, width, height, 0xffffffff);
    // 0x01 draws annotations, 0x10 writes RGBA instead of BGRA.
    m.FPDF_RenderPageBitmap(bitmap, page, 0, 0, width, height, 0, 0x11);
    return {
      data: new Uint8ClampedArray(heap().slice(ptr, ptr + width * height * 4).buffer),
      width,
      height,
    };
  } finally {
    m.FPDFBitmap_Destroy(bitmap);
    free(ptr);
  }
}

export async function renderPages(
  bytes: Uint8Array,
  pick: (count: number) => number[],
  scaleFor: (w: number, h: number) => number,
  each: (image: Rgba, index: number, done: number, total: number) => Promise<void>,
) {
  const ptr = malloc(bytes.length);
  heap().set(bytes, ptr);
  const doc = m.FPDF_LoadMemDocument(ptr, bytes.length, "");
  try {
    if (!doc) {
      if (m.FPDF_GetLastError() === 4)
        throw new Error("This PDF is password protected. Run it through Unlock PDF first.");
      throw new Error("This file couldn't be read as a PDF. It may be damaged.");
    }
    const indices = pick(m.FPDF_GetPageCount(doc));
    for (const [done, index] of indices.entries()) {
      const image = withPage(doc, index, (page) => renderPage(page, scaleFor));
      await each(image, index, done + 1, indices.length);
    }
  } finally {
    if (doc) m.FPDF_CloseDocument(doc);
    free(ptr);
  }
}

/** An image's own pixels as RGBA, or null when it is something a JPEG would damage. */
function readOpaqueImage(doc: number, page: number, obj: number): Rgba | null {
  // FPDFPageObj_HasTransparency is false for soft-masked images, so look at rendered alpha.
  const rendered = m.FPDFImageObj_GetRenderedBitmap(doc, page, obj);
  if (!rendered) return null;
  try {
    if (m.FPDFBitmap_GetFormat(rendered) === 4) {
      const p = m.FPDFBitmap_GetBuffer(rendered);
      const end = p + m.FPDFBitmap_GetStride(rendered) * m.FPDFBitmap_GetHeight(rendered);
      const h = heap();
      for (let i = p + 3; i < end; i += 4) if (h[i]! < 250) return null;
    }
  } finally {
    m.FPDFBitmap_Destroy(rendered);
  }
  const bitmap = m.FPDFImageObj_GetBitmap(obj);
  if (!bitmap) return null;
  try {
    const format = m.FPDFBitmap_GetFormat(bitmap);
    const channels = [0, 1, 3, 4, 4][format];
    if (!channels) return null;
    const width = m.FPDFBitmap_GetWidth(bitmap);
    const height = m.FPDFBitmap_GetHeight(bitmap);
    const stride = m.FPDFBitmap_GetStride(bitmap);
    const src = m.FPDFBitmap_GetBuffer(bitmap);
    const h = heap();
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0, o = 0; y < height; y++)
      for (let x = 0, i = src + y * stride; x < width; x++, i += channels, o += 4) {
        if (channels === 1) data[o] = data[o + 1] = data[o + 2] = h[i]!;
        else {
          data[o] = h[i + 2]!;
          data[o + 1] = h[i + 1]!;
          data[o + 2] = h[i]!;
        }
        data[o + 3] = 255;
      }
    return { data, width, height };
  } finally {
    m.FPDFBitmap_Destroy(bitmap);
  }
}

// shortcut: only re-encodes images placed directly on a page, walk form XObjects too if real files need it
export async function recompressImages(
  bytes: Uint8Array,
  toJpeg: (image: Rgba) => Promise<Uint8Array>,
  onProgress: (done: number, total: number) => void,
): Promise<Uint8Array> {
  const ptr = malloc(bytes.length);
  heap().set(bytes, ptr);
  const doc = m.FPDF_LoadMemDocument(ptr, bytes.length, "");
  try {
    if (!doc) {
      if (m.FPDF_GetLastError() === 4)
        throw new Error("This PDF is password protected. Run it through Unlock PDF first.");
      throw new Error("This file couldn't be read as a PDF. It may be damaged.");
    }
    const count = m.FPDF_GetPageCount(doc);
    let changedAny = false;
    for (let i = 0; i < count; i++) {
      const page = m.FPDF_LoadPage(doc, i);
      if (!page) throw new Error(`Page ${i + 1} couldn't be read.`);
      try {
        let changed = false;
        for (let j = 0; j < m.FPDFPage_CountObjects(page); j++) {
          const obj = m.FPDFPage_GetObject(page, j);
          if (m.FPDFPageObj_GetType(obj) !== 3) continue;
          const stored = m.FPDFImageObj_GetImageDataRaw(obj, 0, 0);
          if (stored < 20_000) continue;
          const image = readOpaqueImage(doc, page, obj);
          if (!image) continue;
          const jpeg = await toJpeg(image);
          if (jpeg.length > stored * 0.9) continue;
          if (withBytes(jpeg, (p) => m.EPDFImageObj_SetJpeg(0, 0, obj, p, jpeg.length)))
            changed = true;
        }
        if (changed) m.FPDFPage_GenerateContent(page);
        changedAny ||= changed;
      } finally {
        m.FPDF_ClosePage(page);
      }
      onProgress(i + 1, count);
    }
    return changedAny ? save(doc) : bytes;
  } finally {
    if (doc) m.FPDF_CloseDocument(doc);
    free(ptr);
  }
}

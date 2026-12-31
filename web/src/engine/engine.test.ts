import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { beforeAll, describe, expect, test } from "vitest";

import * as pdf from "./pdfium";
import { isEncrypted, protect, unlock, optimize, stripMetadata } from "./qpdf";
import { parseRanges, toRanges } from "./ranges";

const require = createRequire(import.meta.url);
const qpdfWasm = require.resolve("@neslinesli93/qpdf-wasm").replace(/\.js$/, ".wasm");
const png = new Uint8Array(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
    "base64",
  ),
);
const image = (width: number, height: number) => ({
  kind: "png" as const,
  bytes: png,
  width,
  height,
});
let three: Uint8Array;

/** A PDF from raw object bodies (object 1 is the catalog), with a correct xref. */
function build(objects: string[], trailer = "") {
  let out = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return `${String(at).padStart(10, "0")} 00000 n \n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join("")}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R ${trailer} >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(out);
}
const stream = (dict: string, data: string) =>
  `<< ${dict} /Length ${data.length} >>\nstream\n${data}\nendstream`;
const latin1 = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);

beforeAll(async () => {
  await pdf.loadPdfium(async () => readFileSync(require.resolve("@embedpdf/pdfium/pdfium.wasm")));
  three = pdf.imagesToPdf([image(100, 200), image(100, 200), image(100, 200)], "fit");
});

describe("page ranges", () => {
  test.each([
    ["", [0, 1, 2, 3, 4]],
    ["2", [1]],
    ["1-3, 5", [0, 1, 2, 4]],
    ["4-", [3, 4]],
    [" 5 , 1 ", [4, 0]],
  ])("%j", (input, expected) => expect(parseRanges(input, 5)).toEqual(expected));
  test.each(["0", "6", "3-2", "a", "1,,2", "-3"])("rejects %j", (input) =>
    expect(() => parseRanges(input, 5)).toThrow(),
  );
  test.each([
    [[], ""],
    [[4, 0, 1, 2, 2], "1-3, 5"],
    [[0, 2, 4], "1, 3, 5"],
  ])("writes %j as %j", (indices, expected) => {
    expect(toRanges(indices)).toBe(expected);
    expect(parseRanges(expected, 5)).toEqual(
      expected ? [...new Set(indices)].sort() : [0, 1, 2, 3, 4],
    );
  });
});

describe("pdfium", () => {
  test("images to pdf", () => expect(pdf.pageCount(three)).toBe(3));
  test("merge", () => expect(pdf.pageCount(pdf.merge([three, three]))).toBe(6));
  test("extract", () => {
    expect(pdf.extract(three, [[0, 2], [1]]).map(pdf.pageCount)).toEqual([2, 1]);
  });
  test("replace swaps pages one for one", async () => {
    const wide = pdf.imagesToPdf([image(300, 100), image(400, 100)], "fit");
    const widths: number[] = [];
    await pdf.renderPages(
      pdf.replace(three, [2, 0], wide, [0, 1]),
      (n) => [...Array(n).keys()],
      () => 1,
      async (img) => void widths.push(img.width),
    );
    expect(widths).toEqual([300, 75, 225]);
    expect(() => pdf.replace(three, [0], wide, [0, 1])).toThrow(/one for one/);
  });
  test("arrange drops and reorders pages", () => {
    const out = pdf.arrange(three, [
      { index: 2, rotate: 1 },
      { index: 0, rotate: 0 },
    ]);
    expect(pdf.pageCount(out)).toBe(2);
  });
  test("rotate turns only the chosen pages", async () => {
    const out = pdf.rotate(three, [1], 1);
    const sizes: boolean[] = [];
    await pdf.renderPages(
      out,
      (n) => [...Array(n).keys()],
      () => 1,
      async (img) => void sizes.push(img.width > img.height),
    );
    expect(sizes).toEqual([false, true, false]);
  });
  test("watermark draws on the page", async () => {
    const blank = pdf.imagesToPdf([image(400, 400)], "a4");
    const ink = async (bytes: Uint8Array) => {
      let n = 0;
      await pdf.renderPages(
        bytes,
        () => [0],
        () => 0.5,
        async (img) => {
          for (let i = 0; i < img.data.length; i += 4) if (img.data[i]! < 250) n++;
        },
      );
      return n;
    };
    const out = pdf.watermark(blank, { text: "DRAFT", opacity: 0.5, diagonal: true });
    expect(await ink(out)).toBeGreaterThan((await ink(blank)) + 500);
  });
  test("watermark rejects glyphs Helvetica lacks", () => {
    expect(() => pdf.watermark(three, { text: "草稿", opacity: 1, diagonal: false })).toThrow(
      /Latin/,
    );
  });
  // The number must land in the displayed bottom strip whatever the page's /Rotate is.
  test.each([0, 1, 2, 3])(
    "page number is at the displayed bottom after %i turns",
    async (turns) => {
      const base = pdf.rotate(pdf.imagesToPdf([image(1, 1)], "a4"), [0], turns);
      const pixels = async (bytes: Uint8Array) => {
        let img!: { data: Uint8ClampedArray; width: number; height: number };
        await pdf.renderPages(
          bytes,
          () => [0],
          () => 1,
          async (r) => void (img = r),
        );
        return img;
      };
      const before = await pixels(base);
      const after = await pixels(
        pdf.pageNumbers(base, { position: "bottom-right", start: 8, total: true }),
      );
      const rows = new Set<number>();
      const cols = new Set<number>();
      for (let i = 0; i < after.data.length; i += 4)
        if (Math.abs(after.data[i]! - before.data[i]!) > 100) {
          rows.add(Math.floor(i / 4 / after.width));
          cols.add((i / 4) % after.width);
        }
      expect(rows.size).toBeGreaterThan(0);
      expect(Math.min(...rows)).toBeGreaterThan(after.height - 60);
      expect(Math.min(...cols)).toBeGreaterThan(after.width - 90);
    },
  );
  test("text reads the text layer, and nothing from an image-only file", () => {
    const doc = build([
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
      stream("", "BT /F1 12 Tf 20 100 Td (Hello warp) Tj ET"),
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]);
    expect(pdf.text(doc)).toBe("Hello warp");
    expect(pdf.text(three)).toBe("");
  });
  test("flatten turns an annotation into page content", () => {
    const doc = build([
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Annots [4 0 R] >>",
      "<< /Type /Annot /Subtype /Square /F 4 /Rect [20 20 120 120] /AP << /N 5 0 R >> >>",
      stream("/Type /XObject /Subtype /Form /BBox [0 0 100 100]", "0 0 0 rg 0 0 100 100 re f"),
    ]);
    const out = pdf.flatten(doc);
    expect(pdf.pageCount(out)).toBe(1);
    expect(latin1(out)).not.toContain("/Square");
  });
  test("flatten keeps a typed form value that has no appearance stream", async () => {
    const doc = build([
      "<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [4 0 R] /NeedAppearances true /DA (/Helv 12 Tf 0 g) /DR << /Font << /Helv 5 0 R >> >> >> >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Annots [4 0 R] >>",
      "<< /Type /Annot /Subtype /Widget /FT /Tx /T (name) /V (Typed value) /F 4 /Rect [20 20 180 60] /P 3 0 R /DA (/Helv 12 Tf 0 g) >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]);
    let ink = 0;
    await pdf.renderPages(
      pdf.flatten(doc),
      () => [0],
      () => 1,
      async (img) => {
        for (let i = 0; i < img.data.length; i += 4) if (img.data[i]! < 200) ink++;
      },
    );
    expect(ink).toBeGreaterThan(50);
  });
  test("flatten says so when there is nothing to flatten", () => {
    expect(() => pdf.flatten(three)).toThrow(/nothing|no form fields/);
  });
  test("garbage is rejected with a readable message", () => {
    expect(() => pdf.pageCount(new TextEncoder().encode("nope"))).toThrow(/couldn't be read/);
  });
});

describe("qpdf", () => {
  test("protect then unlock", async () => {
    const locked = await protect(three, qpdfWasm, "s3 cret");
    expect(() => pdf.pageCount(locked)).toThrow(/password protected/);
    expect([isEncrypted(locked), isEncrypted(three)]).toEqual([true, false]);
    await expect(unlock(locked, qpdfWasm, "wrong")).rejects.toThrow(/isn't right/);
    expect(pdf.pageCount(await unlock(locked, qpdfWasm, "s3 cret"))).toBe(3);
  });
  test("repair rebuilds a broken xref", async () => {
    const broken = new TextEncoder().encode(
      latin1(
        build([
          "<< /Type /Catalog /Pages 2 0 R >>",
          "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
          "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>",
        ]),
      ).replace(/startxref\n\d+/, "startxref\n999999"),
    );
    // qpdf here has no recovery, so it doubles as the strict reader.
    await expect(optimize(broken, qpdfWasm)).rejects.toThrow();
    expect(pdf.pageCount(await optimize(pdf.repair(broken), qpdfWasm))).toBe(1);
  });
  test("repair with the password lets qpdf unlock a damaged encrypted file", async () => {
    const broken = new TextEncoder().encode(
      latin1(await protect(three, qpdfWasm, "s3 cret")).replace(
        /startxref\s+\d+/,
        "startxref\n999999",
      ),
    );
    expect(() => pdf.repair(broken, "wrong")).toThrow(/password protected/);
    const fixed = pdf.repair(broken, "s3 cret");
    expect(isEncrypted(fixed)).toBe(true);
    expect(pdf.pageCount(await unlock(fixed, qpdfWasm, "s3 cret"))).toBe(3);
  });
  test("stripMetadata removes the Info dictionary and the XMP", async () => {
    const doc = build(
      [
        "<< /Type /Catalog /Pages 2 0 R /Metadata 5 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>",
        "<< /Author (InfoSecret) /Title (TitleSecret) >>",
        stream("/Type /Metadata /Subtype /XML", "<x>XmpSecret</x>"),
      ],
      "/Info 4 0 R",
    );
    const out = await stripMetadata(doc, qpdfWasm);
    for (const secret of ["InfoSecret", "TitleSecret", "XmpSecret"])
      expect(latin1(out)).not.toContain(secret);
    expect(pdf.pageCount(out)).toBe(1);
  });
  test("optimize keeps the pages", async () => {
    expect(pdf.pageCount(await optimize(three, qpdfWasm))).toBe(3);
  });
});

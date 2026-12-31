import type { NumberPosition, PageSize } from "./pdfium";

export type Options =
  | { op: "merge" }
  | { op: "split"; ranges: string; each: boolean }
  | { op: "organize"; pages: { index: number; rotate: number }[] }
  | { op: "rotate"; ranges: string; turns: number }
  | { op: "compress"; level: "light" | "balanced" | "strong" }
  | { op: "pdf-to-image"; ranges: string; format: "jpeg" | "png"; dpi: number }
  | { op: "images-to-pdf"; size: PageSize }
  | { op: "protect"; password: string }
  | { op: "unlock"; password: string }
  | { op: "watermark"; text: string; opacity: number; diagonal: boolean }
  | { op: "page-numbers"; position: NumberPosition; start: number; total: boolean }
  | { op: "remove-pages"; ranges: string }
  /** `ranges` are pages of the first file, `source` the pages of the second that take their place. */
  | { op: "replace-pages"; ranges: string; source: string }
  | { op: "flatten" }
  | { op: "text" }
  | { op: "repair" }
  | { op: "strip-metadata" }
  | { op: "thumbnails"; start?: number; limit?: number; size?: number }
  | { op: "probe" };

/** `passwords[i]` opens `files[i]` when it is encrypted; missing means try the empty password. */
export type Job = Options & { files: File[]; passwords?: string[] };
/** `page` comes with thumbnails: the document's page count, and the page's longer side in points. */
export type Output = { name: string; bytes: Uint8Array; page?: { count: number; points: number } };
export type Reply =
  | { type: "progress"; done: number; total: number }
  | { type: "done"; outputs: Output[] }
  | { type: "error"; message: string; locked?: number };

/** A file that needs a password (or a different one) before anything can be done with it. */
export class Locked extends Error {
  constructor(
    message: string,
    readonly file: number,
  ) {
    super(message);
  }
}

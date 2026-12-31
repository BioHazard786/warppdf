import type { PageItem } from "@/components/page-grid";
import type { NumberPosition, PageSize } from "@/engine/pdfium";
import type { Options } from "@/engine/types";
import type { Slug } from "@/tools";

export const initial = {
  ranges: "",
  source: "",
  each: "one",
  turns: "1",
  level: "balanced",
  format: "jpeg",
  dpi: "150",
  size: "fit",
  password: "",
  confirm: "",
  text: "CONFIDENTIAL",
  opacity: "30",
  angle: "diagonal",
  position: "bottom-center",
  start: "1",
  total: "no",
};
export type Form = typeof initial;

export const ACTIONS: Record<Slug, string> = {
  "merge-pdf": "Merge",
  "split-pdf": "Split",
  "organize-pdf": "Save PDF",
  "rotate-pdf": "Rotate",
  "compress-pdf": "Compress",
  "pdf-to-jpg": "Convert",
  "jpg-to-pdf": "Make PDF",
  "protect-pdf": "Protect",
  "unlock-pdf": "Unlock",
  "watermark-pdf": "Add watermark",
  "add-page-numbers": "Add numbers",
  "remove-pages": "Remove pages",
  "replace-pages": "Replace pages",
  "pdf-to-text": "Extract text",
  "flatten-pdf": "Flatten",
  "repair-pdf": "Repair",
  "remove-metadata": "Remove metadata",
};

export function options(slug: Slug, f: Form, pages: PageItem[] | null): Options {
  switch (slug) {
    case "merge-pdf":
      return { op: "merge" };
    case "split-pdf":
      return { op: "split", ranges: f.ranges, each: f.each === "each" };
    case "organize-pdf":
      return { op: "organize", pages: pages ?? [] };
    case "remove-pages":
      return { op: "remove-pages", ranges: f.ranges };
    case "replace-pages":
      return { op: "replace-pages", ranges: f.ranges, source: f.source };
    case "pdf-to-text":
      return { op: "text" };
    case "flatten-pdf":
      return { op: "flatten" };
    case "repair-pdf":
      return { op: "repair" };
    case "remove-metadata":
      return { op: "strip-metadata" };
    case "rotate-pdf":
      return { op: "rotate", ranges: f.ranges, turns: Number(f.turns) };
    case "compress-pdf":
      return { op: "compress", level: f.level as "balanced" };
    case "pdf-to-jpg":
      return {
        op: "pdf-to-image",
        ranges: f.ranges,
        format: f.format as "jpeg",
        dpi: Number(f.dpi),
      };
    case "jpg-to-pdf":
      return { op: "images-to-pdf", size: f.size as PageSize };
    case "protect-pdf":
      return { op: "protect", password: f.password };
    case "unlock-pdf":
      return { op: "unlock", password: f.password };
    case "watermark-pdf":
      return {
        op: "watermark",
        text: f.text,
        opacity: Number(f.opacity) / 100,
        diagonal: f.angle === "diagonal",
      };
    case "add-page-numbers":
      return {
        op: "page-numbers",
        position: f.position as NumberPosition,
        start: f.start.trim() ? Number(f.start) : NaN,
        total: f.total === "yes",
      };
  }
}

// Said only once something is typed in Confirm, so it doesn't nag while the first field is filled in.
export const mismatch = (f: Form) => f.confirm !== "" && f.confirm !== f.password;

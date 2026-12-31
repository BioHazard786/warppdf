import { downloadZip } from "client-zip";
import { useEffect, useState } from "react";

import { tools } from "@/tools";

export const fits = (file: File, images: boolean) =>
  images
    ? file.type.startsWith("image/")
    : file.type === "application/pdf" || /\.pdf$/i.test(file.name);

/** The tools that can take `files` as they are. Several PDFs at once only fit Merge. */
export function toolsFor(files: File[]) {
  if (!files.length) return [];
  if (files.every((f) => fits(f, true))) return tools.filter((t) => t.slug === "jpg-to-pdf");
  if (!files.every((f) => fits(f, false))) return [];
  return tools.filter(
    (t) => t.slug !== "jpg-to-pdf" && (files.length === 1 || t.slug === "merge-pdf"),
  );
}

// In memory only: it carries files across one client-side navigation, with or without keep.
let handoff: File[] | null = null;
export const setHandoff = (files: File[]) => void (handoff = files);
export function takeHandoff() {
  const files = handoff;
  handoff = null;
  return files;
}

/** `name` names the zip when there is more than one file. */
export async function download(files: File[], name: string) {
  const single = files.length === 1 ? files[0]! : null;
  const blob = single ?? (await downloadZip(files).blob());
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = single ? single.name : `${name}.zip`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  png: "image/png",
  txt: "text/plain",
};
export const kindOf = (file: File) =>
  file.type === "text/plain" ? "TXT" : (file.type.split("/")[1] ?? "file").toUpperCase();
// Past this many results only the zip holds the rest, as warpdrop caps its list.
export const SHOWN = 50;

export type State =
  | { phase: "idle"; notice?: string }
  | { phase: "failed"; error: string }
  | { phase: "running"; done: number; total: number; abort: AbortController }
  | { phase: "done"; outputs: File[] };

/** `checking` until the worker has looked for encryption; `locked` until a password opens it. */
export type Item = {
  id: number;
  file: File;
  status: "checking" | "locked" | "ok";
  password: string;
  error?: string;
  /** Its id in the database, once a copy is kept on this device. */
  storedId?: number;
};

/** A blob URL for the file's own preview, revoked when it is no longer shown. */
export function useObjectUrl(file: File | undefined) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!file) return;
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

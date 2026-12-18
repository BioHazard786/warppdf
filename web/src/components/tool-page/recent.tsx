import { IconCheck, IconFileTypePdf, IconPhoto } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";

import { fits } from "./files";
import { Section } from "@/components/section";
import { Button } from "@/components/ui/button";
import { db, fileOf, keep, useKeep } from "@/lib/db";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";

const same = (a: File, b: File) => a.name === b.name && a.size === b.size;

/** Kept files and single-file results this tool can open, newest first. */
export function RecentFiles({
  images,
  many,
  onPick,
}: {
  images: boolean;
  many: boolean;
  onPick: (files: File[]) => void;
}) {
  const kept = useKeep();
  const [picked, setPicked] = useState<File[]>([]);
  const files = useLiveQuery(async () => {
    if (!keep()) return [];
    const [inputs, runs] = await Promise.all([db.inputs.toArray(), db.runs.toArray()]);
    const byId = new Map(runs.map((r) => [r.id, r]));
    const all = [
      ...inputs.map((input) => ({ savedAt: input.savedAt, file: fileOf(input, byId) })),
      ...runs.flatMap((r) => (r.files.length === 1 ? [{ ...r, file: r.files[0]! }] : [])),
    ]
      .sort((a, b) => b.savedAt - a.savedAt)
      .flatMap(({ file }) => (file && fits(file, images) ? [file] : []));
    return all.filter((file, i) => all.findIndex((f) => same(f, file)) === i).slice(0, 6);
  }, [kept, images]);
  if (!kept || !files?.length) return null;

  const isPicked = (file: File) => picked.some((f) => same(f, file));
  const toggle = (file: File) =>
    setPicked(isPicked(file) ? picked.filter((f) => !same(f, file)) : [...picked, file]);
  const Icon = images ? IconPhoto : IconFileTypePdf;
  return (
    <div className="mt-5">
      <Section
        title="Recent files"
        aside={
          <Link to="/history" className="underline underline-offset-4 hover:text-foreground">
            history
          </Link>
        }
      >
        <ul className="grid gap-2 sm:grid-cols-2">
          {files.map((file, i) => (
            <li key={i} className="min-w-0">
              <button
                type="button"
                title={file.name}
                aria-pressed={many ? isPicked(file) : undefined}
                onClick={() => (many ? toggle(file) : onPick([file]))}
                className={cn(
                  "flex w-full min-w-0 items-center gap-3 rounded-xl border bg-card p-2.5 text-left outline-none transition-colors",
                  "hover:bg-muted/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
                  "aria-pressed:border-foreground",
                )}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                  {many && isPicked(file) ? (
                    <IconCheck className="size-5" />
                  ) : (
                    <Icon className="size-5" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{file.name}</span>
                  <span className="block font-mono text-xs text-muted-foreground tabular-nums">
                    {formatBytes(file.size)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {picked.length > 0 && (
          <Button type="button" className="self-start" onClick={() => onPick(picked)}>
            Add {picked.length} {picked.length === 1 ? "file" : "files"}
          </Button>
        )}
      </Section>
    </div>
  );
}

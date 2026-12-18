import { Dexie, type EntityTable } from "dexie";
import { useSyncExternalStore } from "react";

import type { PageItem } from "@/components/page-grid";
import type { Form } from "@/components/tool-page/form";
import type { Slug } from "@/tools";

// One entry per job: splitting or converting to images can make hundreds of files.
export type Run = { id: number; tool: Slug; savedAt: number; size: number; files: File[] };
// shortcut: deduped by name, size and lastModified, so a renamed copy is stored twice; hash the bytes if that matters.
// A result opened in another tool is not stored again: its row holds `from`, [run id, file index], and size 0.
export type Input = {
  id: number;
  key: string;
  savedAt: number;
  size: number;
  file?: File;
  from?: [run: number, index: number];
};
type Draft = {
  slug: Slug;
  /** Ids in `inputs`, in the tool's order, so a draft doesn't hold a second copy of its files. */
  inputIds: number[];
  pages: PageItem[] | null;
  form: Omit<Form, "password" | "confirm">;
  savedAt: number;
};

export const MAX_RUNS = 50;
export const MAX_INPUTS = 50;
// shortcut: fixed budget for inputs and results together, move to quota-based if users hit it.
export const MAX_BYTES = 1024 ** 3;
const DAY = 86_400_000;

export const db = new Dexie("warppdf") as Dexie & {
  runs: EntityTable<Run, "id">;
  inputs: EntityTable<Input, "id">;
  drafts: EntityTable<Draft, "slug">;
};
db.version(1).stores({
  runs: "++id, savedAt",
  inputs: "++id, &key, savedAt",
  drafts: "slug, savedAt",
});

// Everything below checks this before touching `db`: opening it would create it.
export function keep() {
  try {
    return localStorage.getItem("keep") === "1";
  } catch {
    return false;
  }
}

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
export const useKeep = () => useSyncExternalStore(subscribe, keep, () => false);

/** Turning it off deletes everything that was kept. */
export async function setKeep(on: boolean) {
  localStorage.setItem("keep", on ? "1" : "0");
  listeners.forEach((listener) => listener());
  if (on) void navigator.storage?.persist?.();
  else await db.delete({ disableAutoOpen: false });
}

export const clearAll = () =>
  db.transaction("rw", db.runs, db.inputs, db.drafts, () =>
    Promise.all([db.runs.clear(), db.inputs.clear(), db.drafts.clear()]),
  );

const keyOf = (file: File) => `${file.name}:${file.size}:${file.lastModified}`;

/** The kept file behind an input, or undefined once the run it points into is gone. */
export const fileOf = (input: Input, runs: Map<number, Run>) =>
  input.file ?? (input.from && runs.get(input.from[0])?.files[input.from[1]]);

const runsById = async () => new Map((await db.runs.toArray()).map((run) => [run.id, run]));

async function evict() {
  const allRuns = await db.runs.toArray();
  const allInputs = await db.inputs.toArray();
  const newest = [
    ...allRuns.map(({ id, savedAt, size }) => ({ id, savedAt, size, run: true })),
    // Pointers into a run take no room of their own: they go with their run, below.
    ...allInputs
      .filter((input) => !input.from)
      .map(({ id, savedAt, size }) => ({ id, savedAt, size, run: false })),
  ].sort((a, b) => b.savedAt - a.savedAt);
  const drop = { runs: [] as number[], inputs: [] as number[] };
  let runs = 0;
  let inputs = 0;
  let bytes = 0;
  newest.forEach((e, i) => {
    const tooMany = e.run ? ++runs > MAX_RUNS : ++inputs > MAX_INPUTS;
    if (!tooMany) bytes += e.size;
    // The newest entry stays even when it is over the budget on its own.
    if (tooMany || (i > 0 && bytes > MAX_BYTES)) drop[e.run ? "runs" : "inputs"].push(e.id);
  });
  const left = new Set(allRuns.map((run) => run.id).filter((id) => !drop.runs.includes(id)));
  for (const input of allInputs)
    if (input.from && !left.has(input.from[0])) drop.inputs.push(input.id);
  await db.runs.bulkDelete(drop.runs);
  await db.inputs.bulkDelete(drop.inputs);
}

/** Stores the files that aren't kept yet, marks the others as just used, and returns their ids. */
export async function saveInputs(files: File[]): Promise<number[]> {
  if (!keep()) return [];
  return db.transaction("rw", db.runs, db.inputs, async () => {
    const savedAt = Date.now();
    const runs = await runsById();
    const ids: number[] = [];
    for (const file of files) {
      const key = keyOf(file);
      const found = await db.inputs.where({ key }).first();
      if (found && fileOf(found, runs)) {
        await db.inputs.update(found.id, { savedAt });
        ids.push(found.id);
        continue;
      }
      let from: Input["from"];
      for (const run of runs.values()) {
        const index = run.files.findIndex((f) => keyOf(f) === key);
        if (index >= 0) {
          from = [run.id, index];
          break;
        }
      }
      const entry = from
        ? { key, savedAt, size: 0, from }
        : { key, savedAt, size: file.size, file };
      // A row whose run was deleted is reused, as `key` is unique.
      ids.push(await (found ? db.inputs.put({ ...entry, id: found.id }) : db.inputs.add(entry)));
    }
    await evict();
    return ids;
  });
}

export async function saveRun(tool: Slug, files: File[]) {
  if (!keep() || !files.length) return;
  await db.transaction("rw", db.runs, db.inputs, async () => {
    const size = files.reduce((n, f) => n + f.size, 0);
    await db.runs.add({ tool, savedAt: Date.now(), size, files });
    await evict();
  });
}

export async function saveDraft(
  slug: Slug,
  inputIds: number[],
  pages: PageItem[] | null,
  form: Form,
) {
  if (!keep()) return;
  // Passwords are never written to disk.
  const { password: _password, confirm: _confirm, ...rest } = form;
  await db.drafts.put({ slug, inputIds, pages, form: rest, savedAt: Date.now() });
}

export async function loadDraft(slug: Slug) {
  if (!keep()) return null;
  await db.drafts
    .where("savedAt")
    .below(Date.now() - DAY)
    .delete();
  const draft = await db.drafts.get(slug);
  if (!draft) return null;
  const found = await db.inputs.bulkGet(draft.inputIds);
  const runs = await runsById();
  const files = found.flatMap((input) => {
    const file = input && fileOf(input, runs);
    return file ? [file] : [];
  });
  const missing = found.length - files.length;
  // Page indexes belong to the file they were made from, so they go if a file is gone.
  return { files, missing, form: draft.form, pages: missing ? null : draft.pages };
}

export async function dropDraft(slug: Slug) {
  if (keep()) await db.drafts.delete(slug);
}

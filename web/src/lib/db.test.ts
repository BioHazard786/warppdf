import "fake-indexeddb/auto";

import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { initial } from "../components/tool-page/form";
import {
  MAX_BYTES,
  MAX_INPUTS,
  MAX_RUNS,
  db,
  loadDraft,
  saveDraft,
  saveInputs,
  saveRun,
  setKeep,
} from "./db";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
});

let now = 0;
const file = (name: string, size?: number) => {
  const f = new File(["x"], name, { type: "application/pdf", lastModified: 1 });
  if (size !== undefined) Object.defineProperty(f, "size", { value: size });
  return f;
};

beforeEach(async () => {
  now = 1_000_000_000;
  vi.spyOn(Date, "now").mockImplementation(() => now++);
  await setKeep(true);
});
afterEach(async () => {
  await db.delete({ disableAutoOpen: false });
  vi.restoreAllMocks();
});

test("nothing is stored, or even created, while keep is off", async () => {
  await setKeep(false);
  expect(await saveInputs([file("a.pdf")])).toEqual([]);
  await saveRun("merge-pdf", [file("out.pdf")]);
  await saveDraft("merge-pdf", [1], null, initial);
  expect(await loadDraft("merge-pdf")).toBeNull();
  expect((await indexedDB.databases()).map((d) => d.name)).not.toContain("warppdf");
});

test("turning keep off deletes what was kept", async () => {
  await saveRun("merge-pdf", [file("out.pdf")]);
  await setKeep(false);
  expect((await indexedDB.databases()).map((d) => d.name)).not.toContain("warppdf");
  await setKeep(true);
  expect(await db.runs.count()).toBe(0);
});

test("the same file is stored once", async () => {
  const [first] = await saveInputs([file("a.pdf")]);
  const [again] = await saveInputs([file("a.pdf")]);
  expect(again).toBe(first);
  expect(await db.inputs.count()).toBe(1);
});

test("runs and inputs are each capped, oldest first", async () => {
  for (let i = 0; i < MAX_RUNS + 2; i++) await saveRun("merge-pdf", [file(`${i}.pdf`)]);
  for (let i = 0; i < MAX_INPUTS + 2; i++) await saveInputs([file(`in-${i}.pdf`)]);
  const runs = await db.runs.orderBy("savedAt").toArray();
  const inputs = await db.inputs.orderBy("savedAt").toArray();
  expect(runs).toHaveLength(MAX_RUNS);
  expect(inputs).toHaveLength(MAX_INPUTS);
  expect(runs[0]!.id).toBe(3);
  expect(inputs[0]!.id).toBe(3);
});

test("the byte budget is shared, and the newest entry survives on its own", async () => {
  await saveInputs([file("old.pdf", MAX_BYTES * 0.6)]);
  await saveRun("merge-pdf", [file("new.pdf", MAX_BYTES * 0.6)]);
  expect(await db.inputs.count()).toBe(0);
  expect(await db.runs.count()).toBe(1);
  await saveRun("merge-pdf", [file("huge.pdf", MAX_BYTES * 2)]);
  expect((await db.runs.toArray()).map((r) => r.size)).toEqual([MAX_BYTES * 2]);
});

test("a result opened in another tool is not stored twice, and goes with its run", async () => {
  const out = new File(["result"], "out.pdf", { type: "application/pdf" });
  await saveRun("merge-pdf", [file("other.pdf"), out]);
  const ids = await saveInputs([out]);
  const run = (await db.runs.toArray())[0]!;
  expect(await db.inputs.get(ids[0]!)).toMatchObject({ size: 0, from: [run.id, 1] });
  expect((await db.inputs.get(ids[0]!))!.file).toBeUndefined();
  expect(await saveInputs([out])).toEqual(ids);

  await saveDraft("split-pdf", ids, null, initial);
  expect((await loadDraft("split-pdf"))!.files.map((f) => f.name)).toEqual(["out.pdf"]);

  // Deleting the run leaves a dangling pointer; adding the file again stores it for real.
  await db.runs.delete(run.id);
  expect(await loadDraft("split-pdf")).toMatchObject({ missing: 1 });
  expect(await saveInputs([out])).toEqual(ids);
  expect((await db.inputs.get(ids[0]!))!.size).toBe(out.size);
});

test("pointers into an evicted run are dropped with it", async () => {
  await saveRun("merge-pdf", [file("0.pdf")]);
  await saveInputs([file("0.pdf")]);
  for (let i = 1; i <= MAX_RUNS; i++) await saveRun("merge-pdf", [file(`r${i}.pdf`)]);
  expect(await db.inputs.count()).toBe(0);
});

test("a draft comes back without its passwords", async () => {
  const ids = await saveInputs([file("a.pdf")]);
  const pages = [{ index: 0, rotate: 1 }];
  await saveDraft("organize-pdf", ids, pages, {
    ...initial,
    password: "s3cret",
    confirm: "s3cret",
  });
  expect(JSON.stringify(await db.drafts.toArray())).not.toContain("s3cret");
  expect(await loadDraft("organize-pdf")).toMatchObject({ missing: 0, pages });
});

test("a draft with an evicted file loses its page order", async () => {
  const ids = await saveInputs([file("a.pdf"), file("b.pdf")]);
  await saveDraft("merge-pdf", ids, [{ index: 0, rotate: 0 }], initial);
  await db.inputs.delete(ids[0]!);
  const draft = await loadDraft("merge-pdf");
  expect(draft).toMatchObject({ missing: 1, pages: null });
  expect(draft!.files).toHaveLength(1);
});

test("drafts expire after a day", async () => {
  await saveDraft("merge-pdf", [], null, initial);
  now += 86_400_001;
  expect(await loadDraft("merge-pdf")).toBeNull();
});

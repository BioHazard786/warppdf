import "fake-indexeddb/auto";

import { beforeEach, expect, test } from "vitest";

import {
  clearInvoices,
  copyDoc,
  db,
  exportAll,
  importAll,
  interState,
  issue,
  newDoc,
  openDraft,
  saveDoc,
} from "./invoice-db";

beforeEach(clearInvoices);

test("issuing takes the next number, so abandoned drafts leave no gap", async () => {
  const a = await newDoc("invoice");
  const b = await newDoc("invoice");
  expect(a.number).toBe(b.number); // both preview the same next number
  const fy = a.number.split("/")[1];
  expect((await issue(b)).number).toBe(`INV/${fy}/0001`);
  await db.docs.delete(a.id);
  expect((await issue(await newDoc("invoice"))).number).toBe(`INV/${fy}/0002`);
  // Quotations count on their own.
  expect((await issue(await newDoc("quotation"))).number).toBe(`QTN/${fy}/0001`);
});

test("a typed number is kept, and issuing twice does not renumber", async () => {
  const d = await newDoc("invoice");
  const mine = await issue({ ...d, number: "A-7", auto: false });
  expect(mine.number).toBe("A-7");
  const again = await issue(await issue(await newDoc("invoice")));
  expect(again.number.endsWith("/0001")).toBe(true);
});

test("autosave keeps the doc and makes its seller the default", async () => {
  const d = await newDoc("invoice");
  await saveDoc({ ...d, notes: "hello", seller: { ...d.seller, name: "Acme" } });
  expect((await db.docs.get(d.id))?.notes).toBe("hello");
  expect((await newDoc("invoice")).seller.name).toBe("Acme");
});

test("issue remembers clients and items once", async () => {
  const d = await newDoc("invoice");
  const line = { ...d.lines[0], description: "Design", rate: 5000_00 };
  await issue({ ...d, client: { ...d.client, name: "Beta" }, lines: [line, line] });
  await issue({ ...(await newDoc("invoice")), client: { ...d.client, name: "Beta", phone: "9" } });
  expect(await db.clients.toArray()).toMatchObject([{ name: "Beta", phone: "9" }]);
  expect(await db.items.toArray()).toMatchObject([{ description: "Design", rate: 5000_00 }]);
});

test("quotation to invoice, credit note refs its invoice", async () => {
  const q = await issue({ ...(await newDoc("quotation")), notes: "n" });
  const inv = await copyDoc(q, "invoice");
  expect(inv).toMatchObject({ type: "invoice", status: "draft", notes: "n", ref: "" });
  expect(inv.number.startsWith("INV/")).toBe(true);
  expect((await copyDoc(inv, "credit-note")).ref).toBe(inv.number);
});

test("inter-state from seller state vs place of supply or client GSTIN", async () => {
  const d = await newDoc("invoice");
  const seller = { ...d.seller, gstin: "27AAPFU0939F1ZV" };
  expect(interState({ ...d, seller })).toBe(false); // no destination yet
  expect(interState({ ...d, seller, client: { ...d.client, gstin: "29AAPFU0939F1ZV" } })).toBe(
    true,
  );
  expect(
    interState({ ...d, seller, placeOfSupply: "27", client: { ...d.client, gstin: "29X" } }),
  ).toBe(false);
});

test("backup round trip", async () => {
  const d = await issue(await newDoc("invoice"));
  const blob = await exportAll();
  await clearInvoices();
  expect(await importAll(new File([await blob.text()], "b.json"))).toBe(1);
  expect((await db.docs.get(d.id))?.number).toBe(d.number);
  await expect(importAll(new File(["{}"], "x.json"))).rejects.toThrow("Not a Warppdf");
});

test("opening a draft twice at once makes one draft", async () => {
  const [a, b] = await Promise.all([openDraft("invoice"), openDraft("invoice")]);
  expect(a.id).toBe(b.id);
  expect(await db.docs.count()).toBe(1);
  expect((await openDraft("quotation")).type).toBe("quotation");
});

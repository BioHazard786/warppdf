import { Dexie, type EntityTable } from "dexie";

import { type Line, type Series, nextNumber, stateOf } from "./gst";

export const DOC_TYPES = {
  invoice: { title: "Tax Invoice", prefix: "INV", due: "Due date" },
  quotation: { title: "Quotation", prefix: "QTN", due: "Valid until" },
  proforma: { title: "Proforma Invoice", prefix: "PRO", due: "Valid until" },
  "credit-note": { title: "Credit Note", prefix: "CN", due: "" },
  challan: { title: "Delivery Challan", prefix: "DC", due: "" },
} as const;
export type DocType = keyof typeof DOC_TYPES;

export type Party = {
  name: string;
  gstin: string;
  address: string;
  /** GST state code, "27" for Maharashtra. */
  state: string;
  email: string;
  phone: string;
};
export type Seller = Party & {
  pan: string;
  bank: string;
  upi: string;
  terms: string;
  /** Data URLs, so they go into the PDF and the JSON backup as they are. */
  logo: string;
  signature: string;
};
export type Client = Party & { id: number };
export type Item = Omit<Line, "qty" | "discount"> & { id: number };

export type Doc = {
  id: string;
  type: DocType;
  number: string;
  /** True until the user types a number: an issued draft then takes the next free one. */
  auto: boolean;
  date: string;
  due: string;
  /** Credit note: the invoice it corrects. */
  ref: string;
  seller: Seller;
  client: Party;
  placeOfSupply: string;
  reverseCharge: boolean;
  roundOff: boolean;
  lines: Line[];
  notes: string;
  status: "draft" | "issued" | "paid";
  accent: string;
  updatedAt: number;
};
type Profile = { key: "me"; seller: Seller; series: Partial<Record<DocType, Series>> };

export const db = new Dexie("warppdf-invoices") as Dexie & {
  profile: EntityTable<Profile, "key">;
  clients: EntityTable<Client, "id">;
  items: EntityTable<Item, "id">;
  docs: EntityTable<Doc, "id">;
};
db.version(1).stores({
  profile: "key",
  clients: "++id, &name",
  items: "++id, &description",
  docs: "id, updatedAt",
});

export const emptyParty = (): Party => ({
  name: "",
  gstin: "",
  address: "",
  state: "",
  email: "",
  phone: "",
});
const emptySeller = (): Seller => ({
  ...emptyParty(),
  pan: "",
  bank: "",
  upi: "",
  terms: "",
  logo: "",
  signature: "",
});
export const emptyLine = (): Line => ({
  description: "",
  hsn: "",
  qty: 1,
  unit: "nos",
  rate: 0,
  discount: 0,
  gst: 18,
});

export const today = () => new Date().toLocaleDateString("sv"); // YYYY-MM-DD in local time

const getProfile = async (): Promise<Profile> =>
  (await db.profile.get("me")) ?? { key: "me", seller: emptySeller(), series: {} };

/** The business details last used, for documents made outside the editor. */
export const sellerProfile = async () => (await getProfile()).seller;

const seriesOf = (p: Profile, type: DocType): Series =>
  p.series[type] ?? { prefix: DOC_TYPES[type].prefix, fy: "", last: 0 };

/** A new draft with the seller from the profile and the number it would get if issued now. */
export async function newDoc(type: DocType, from?: Partial<Doc>): Promise<Doc> {
  const p = await getProfile();
  const date = today();
  const doc: Doc = {
    date,
    due: "",
    ref: "",
    seller: p.seller,
    client: emptyParty(),
    placeOfSupply: "",
    reverseCharge: false,
    roundOff: true,
    lines: [emptyLine()],
    notes: "",
    accent: "#18181b",
    ...from,
    id: crypto.randomUUID(),
    type,
    auto: true,
    number: nextNumber(seriesOf(p, type), date).number,
    status: "draft",
    updatedAt: Date.now(),
  };
  await db.docs.put(doc);
  void navigator.storage?.persist?.();
  return doc;
}

/** The newest draft of this kind, or a new one. One transaction, so two callers at once get the same draft. */
export const openDraft = (type: DocType) =>
  db.transaction("rw", db.docs, db.profile, async () => {
    const draft = await db.docs
      .orderBy("updatedAt")
      .reverse()
      .filter((d) => d.status === "draft" && d.type === type)
      .first();
    return draft ?? newDoc(type);
  });

/** Autosave: the doc, and its seller as the default for the next one. */
export async function saveDoc(doc: Doc) {
  await db.transaction("rw", db.docs, db.profile, async () => {
    await db.docs.put({ ...doc, updatedAt: Date.now() });
    const p = await getProfile();
    await db.profile.put({ ...p, seller: doc.seller });
  });
}

/**
 * Issuing takes the next number of the series, so drafts that were thrown away leave no gaps.
 * Also remembers its client and items for autocomplete.
 */
export function issue(doc: Doc): Promise<Doc> {
  return db.transaction("rw", db.docs, db.profile, db.clients, db.items, async () => {
    let issued = { ...doc, updatedAt: Date.now() };
    if (doc.status === "draft") {
      const p = await getProfile();
      issued.status = "issued";
      if (doc.auto) {
        const next = nextNumber(seriesOf(p, doc.type), doc.date);
        issued = { ...issued, number: next.number, auto: false };
        await db.profile.put({
          ...p,
          seller: doc.seller,
          series: { ...p.series, [doc.type]: next.series },
        });
      }
    }
    await db.docs.put(issued);
    if (doc.client.name.trim()) {
      const found = await db.clients.where({ name: doc.client.name }).first();
      await db.clients.put({ ...doc.client, ...(found && { id: found.id }) } as Client);
    }
    for (const { qty: _q, discount: _d, ...item } of doc.lines) {
      if (!item.description.trim()) continue;
      const found = await db.items.where({ description: item.description }).first();
      await db.items.put({ ...item, ...(found && { id: found.id }) } as Item);
    }
    return issued;
  });
}

/** Same lines and client, new draft: duplicate, or turn a quotation into an invoice. */
export function copyDoc(doc: Doc, type: DocType = doc.type) {
  const { id: _id, number: _n, status: _s, date: _d, updatedAt: _u, ...rest } = doc;
  return newDoc(type, { ...rest, ref: type === "credit-note" ? doc.number : "" });
}

/** Seller GSTIN state vs place of supply; with no place of supply, the client's GSTIN decides. */
export function interState(doc: Doc) {
  const from = doc.seller.state || stateOf(doc.seller.gstin);
  const to = doc.placeOfSupply || doc.client.state || stateOf(doc.client.gstin);
  return Boolean(from && to && from !== to);
}

export async function exportAll() {
  const [profile, clients, items, docs] = await Promise.all([
    db.profile.toArray(),
    db.clients.toArray(),
    db.items.toArray(),
    db.docs.toArray(),
  ]);
  return new Blob(
    [JSON.stringify({ app: "warppdf-invoices", version: 1, profile, clients, items, docs })],
    {
      type: "application/json",
    },
  );
}

/** Merges a backup in: rows with the same key are replaced. */
export async function importAll(file: File) {
  const data = JSON.parse(await file.text());
  if (data?.app !== "warppdf-invoices" || !Array.isArray(data.docs))
    throw new Error("Not a Warppdf invoice backup.");
  await db.transaction("rw", db.profile, db.clients, db.items, db.docs, async () => {
    await db.profile.bulkPut(data.profile ?? []);
    await db.clients.bulkPut(data.clients ?? []);
    await db.items.bulkPut(data.items ?? []);
    await db.docs.bulkPut(data.docs);
  });
  return data.docs.length as number;
}

export const clearInvoices = () =>
  db.transaction("rw", db.profile, db.clients, db.items, db.docs, () =>
    Promise.all([db.profile.clear(), db.clients.clear(), db.items.clear(), db.docs.clear()]),
  );

import { csvRecords, toCsv } from "./csv";
import { STATES, stateOf, toPaise, validGstin } from "./gst";
import { type Doc, type Seller, emptyParty } from "./invoice-db";

export const COLUMNS = [
  "invoice_no",
  "date",
  "client_name",
  "client_gstin",
  "client_state",
  "client_address",
  "description",
  "hsn",
  "qty",
  "unit",
  "rate",
  "gst_rate",
  "discount",
] as const;

export const TEMPLATE = toCsv([
  [...COLUMNS],
  [
    "INV-001",
    "2026-12-21",
    "Beta Traders",
    "29AAGCB7383J1Z4",
    "",
    "4 Brigade Rd, Bengaluru",
    "Website design",
    "998314",
    "1",
    "nos",
    "45000",
    "18",
    "",
  ],
  [
    "INV-001",
    "2026-12-21",
    "Beta Traders",
    "29AAGCB7383J1Z4",
    "",
    "4 Brigade Rd, Bengaluru",
    "Hosting, 12 months",
    "998315",
    "1",
    "nos",
    "6000",
    "18",
    "",
  ],
  [
    "INV-002",
    "21/12/2026",
    "Gamma Stores",
    "",
    "27",
    "Pune",
    "Consulting",
    "998311",
    "10",
    "hrs",
    "1500",
    "18",
    "10",
  ],
]);

/** YYYY-MM-DD, or DD/MM/YYYY and DD-MM-YYYY as Indian spreadsheets write them. */
export function isoDate(s: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
}

export type RowError = { row: number; message: string };

/** Rows with the same invoice_no become one invoice. `row` counts like a spreadsheet: the header is row 1. */
export function docsFromCsv(text: string, seller: Seller, accent = "#18181b") {
  const records = csvRecords(text);
  const errors: RowError[] = [];
  const missing = COLUMNS.filter(
    (c) =>
      !["client_state", "client_address", "unit", "discount", "client_gstin", "hsn"].includes(c),
  ).filter((c) => records.length && !(c in records[0]));
  if (!records.length) errors.push({ row: 1, message: "The file has no rows under its header." });
  if (missing.length) errors.push({ row: 1, message: `Missing columns: ${missing.join(", ")}.` });
  if (errors.length) return { docs: [] as Doc[], errors };

  const byNumber = new Map<string, Doc>();
  records.forEach((r, i) => {
    const row = i + 2;
    const fail = (message: string) => errors.push({ row, message });
    const number = r.invoice_no;
    const date = isoDate(r.date);
    const rate = toPaise(r.rate);
    const qty = Number(r.qty || 1);
    const gst = Number(r.gst_rate || 0);
    const gstin = r.client_gstin.toUpperCase();
    const state = r.client_state ? r.client_state.padStart(2, "0") : stateOf(gstin);
    if (!number) return fail("invoice_no is empty.");
    if (!date) return fail(`date "${r.date}" is not a date like 2026-12-21 or 21/12/2026.`);
    if (!r.description) return fail("description is empty.");
    if (!Number.isFinite(rate) || rate < 0) return fail(`rate "${r.rate}" is not an amount.`);
    if (!Number.isFinite(qty) || qty <= 0) return fail(`qty "${r.qty}" is not a quantity.`);
    if (!Number.isFinite(gst) || gst < 0 || gst > 100)
      return fail(`gst_rate "${r.gst_rate}" is not a percent.`);
    if (gstin && !validGstin(gstin)) return fail(`client_gstin "${gstin}" is not a valid GSTIN.`);
    if (r.client_state && !(state in STATES))
      return fail(`client_state "${r.client_state}" is not a GST state code like 27.`);

    let doc = byNumber.get(number);
    if (!doc) {
      doc = {
        id: crypto.randomUUID(),
        type: "invoice",
        number,
        auto: false,
        date,
        due: "",
        ref: "",
        seller,
        client: {
          ...emptyParty(),
          name: r.client_name,
          gstin,
          state,
          address: r.client_address ?? "",
        },
        placeOfSupply: "",
        reverseCharge: false,
        roundOff: true,
        lines: [],
        notes: "",
        status: "draft",
        accent,
        updatedAt: Date.now(),
      };
      byNumber.set(number, doc);
    }
    doc.lines.push({
      description: r.description,
      hsn: r.hsn ?? "",
      qty,
      unit: r.unit || "nos",
      rate,
      discount: Math.min(100, Number(r.discount) || 0),
      gst,
    });
  });
  return { docs: [...byNumber.values()], errors };
}

import { expect, test } from "vitest";

import { TEMPLATE, docsFromCsv, isoDate } from "./bulk";
import { totals } from "./gst";
import type { Seller } from "./invoice-db";

const seller = { name: "Acme", gstin: "27AAPFU0939F1ZV", state: "27" } as Seller;

test("the template parses into two invoices with no errors", () => {
  const { docs, errors } = docsFromCsv(TEMPLATE, seller);
  expect(errors).toEqual([]);
  expect(docs.map((d) => [d.number, d.date, d.lines.length, d.client.state])).toEqual([
    ["INV-001", "2026-12-21", 2, "29"],
    ["INV-002", "2026-12-21", 1, "27"],
  ]);
  expect(docs[1].lines[0]).toMatchObject({
    qty: 10,
    unit: "hrs",
    rate: 1500_00,
    discount: 10,
    gst: 18,
  });
  expect(totals(docs[0].lines, true).igst).toBe(51000_00 * 0.18);
});

test("bad rows are reported with spreadsheet row numbers and skipped", () => {
  const csv =
    "invoice_no,date,client_name,description,qty,rate,gst_rate,client_gstin\n" +
    "A,2026-01-01,X,Thing,1,100,18,\n" +
    "B,tomorrow,X,Thing,1,100,18,\n" +
    "C,2026-01-01,X,Thing,1,abc,18,\n" +
    "D,2026-01-01,X,Thing,1,100,18,27AAPFU0939F1ZW\n";
  const { docs, errors } = docsFromCsv(csv, seller);
  expect(docs.map((d) => d.number)).toEqual(["A"]);
  expect(errors.map((e) => e.row)).toEqual([3, 4, 5]);
});

test("missing columns and empty files", () => {
  expect(docsFromCsv("invoice_no,date\nA,2026-01-01", seller).errors[0].message).toMatch(
    /Missing columns: client_name/,
  );
  expect(docsFromCsv("", seller).errors[0].message).toMatch(/no rows/);
});

test("dates", () => {
  expect(isoDate("2026-12-21")).toBe("2026-12-21");
  expect(isoDate("1/4/2027")).toBe("2027-04-01");
  expect(isoDate("21.12.2026")).toBe("2026-12-21");
  expect(isoDate("Dec 21")).toBe("");
});

import { expect, test } from "vitest";

import { parseCsv, csvRecords, toCsv } from "./csv";
import { calc, fy, inWords, money, nextNumber, stateOf, toPaise, totals, validGstin } from "./gst";

const line = (rate: number, gst: number, qty = 1, discount = 0, hsn = "9983") => ({
  description: "x",
  hsn,
  qty,
  unit: "nos",
  rate,
  discount,
  gst,
});

test("GSTIN check digit", () => {
  expect(validGstin("27AAPFU0939F1ZV")).toBe(true);
  expect(validGstin("27AAPFU0939F1ZW")).toBe(false); // wrong check digit
  expect(validGstin("99AAPFU0939F1ZV")).toBe(false); // no such state
  expect(validGstin("27aapfu0939f1zv")).toBe(false);
  expect(stateOf("27AAPFU0939F1ZV")).toBe("27");
  expect(stateOf("")).toBe("");
});

test("same state splits into CGST and SGST, other state is IGST", () => {
  const intra = totals([line(100_00, 18, 2), line(50_00, 5)], false, false);
  expect(intra.taxable).toBe(250_00);
  expect(intra.cgst).toBe(18_00 + 1_25);
  expect(intra.sgst).toBe(intra.cgst);
  expect(intra.igst).toBe(0);
  expect(intra.total).toBe(250_00 + 2 * 19_25);

  const inter = totals([line(100_00, 18, 2), line(50_00, 5)], true, false);
  expect(inter.igst).toBe(36_00 + 2_50);
  expect(inter.cgst + inter.sgst).toBe(0);
});

test("discount, paise rounding and round-off", () => {
  const t = totals([line(333, 18, 3, 10)], false);
  // 3 × 3.33 × 0.9 = 8.991 → 8.99; 9% of 8.99 = 0.809 → 0.81 each
  expect(t.taxable).toBe(899);
  expect(t.cgst).toBe(81);
  expect(t.total).toBe(1100);
  expect(t.roundOff).toBe(1100 - (899 + 162));
});

test("HSN summary groups by code and rate", () => {
  const t = totals([line(100_00, 18), line(100_00, 18), line(100_00, 5, 1, 0, "1001")], true);
  expect(t.hsn).toEqual([
    { hsn: "9983", gst: 18, taxable: 200_00, cgst: 0, sgst: 0, igst: 36_00 },
    { hsn: "1001", gst: 5, taxable: 100_00, cgst: 0, sgst: 0, igst: 5_00 },
  ]);
});

test("calculator adds and removes GST", () => {
  expect(calc(1000_00, 18, false)).toEqual({
    base: 1000_00,
    tax: 180_00,
    cgst: 90_00,
    sgst: 90_00,
    total: 1180_00,
  });
  expect(calc(1180_00, 18, true)).toEqual({
    base: 1000_00,
    tax: 180_00,
    cgst: 90_00,
    sgst: 90_00,
    total: 1180_00,
  });
  const odd = calc(1_01, 18, true);
  expect(odd.base + odd.tax).toBe(1_01);
  expect(odd.cgst + odd.sgst).toBe(odd.tax);
});

test("amount in words, Indian system", () => {
  expect(inWords(1_23_45_678_90)).toBe(
    "Rupees One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight and Ninety Paise Only",
  );
  expect(inWords(0)).toBe("Rupees Zero Only");
  expect(inWords(100_00)).toBe("Rupees One Hundred Only");
  expect(inWords(-5_05)).toBe("Minus Rupees Five and Five Paise Only");
  expect(inWords(250_00_00_000_00)) // ₹250 crore
    .toBe("Rupees Two Hundred Fifty Crore Only");
});

test("financial year numbering restarts on 1 April", () => {
  expect(fy("2026-12-21")).toBe("2026-27");
  expect(fy("2027-03-31")).toBe("2026-27");
  expect(fy("2027-04-01")).toBe("2027-28");
  expect(fy("1999-06-01")).toBe("1999-00");
  const a = nextNumber({ prefix: "INV", fy: "2026-27", last: 41 }, "2027-03-31");
  expect(a.number).toBe("INV/2026-27/0042");
  const b = nextNumber(a.series, "2027-04-01");
  expect(b.number).toBe("INV/2027-28/0001");
});

test("money", () => {
  expect(money(1_23_456_78)).toBe("1,23,456.78");
  expect(toPaise("1,234.5")).toBe(1234_50);
  expect(toPaise("abc")).toBeNaN();
});

test("CSV quotes, commas, CRLF, BOM and round trip", () => {
  const text = '\uFEFFa,b,c\r\n"x, y","say ""hi""","line\nbreak"\r\n\r\n1,,3';
  expect(parseCsv(text)).toEqual([
    ["a", "b", "c"],
    ["x, y", 'say "hi"', "line\nbreak"],
    ["1", "", "3"],
  ]);
  expect(parseCsv(toCsv(parseCsv(text)))).toEqual(parseCsv(text));
  expect(csvRecords(" Name ,QTY\nfoo, 2 ")).toEqual([{ name: "foo", qty: "2" }]);
});

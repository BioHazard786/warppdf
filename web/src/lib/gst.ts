// Money is in paise (integers) everywhere, so totals never pick up float drift.

/** GST state codes, as the first two digits of a GSTIN. */
export const STATES: Record<string, string> = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
  "96": "Other Country",
  "97": "Other Territory",
};

export const RATES = [0, 5, 12, 18, 28];

const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** Format and the mod-36 check digit. */
export function validGstin(gstin: string): boolean {
  if (!GSTIN.test(gstin) || !(gstin.slice(0, 2) in STATES)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const p = CHARS.indexOf(gstin[i]) * (i % 2 ? 2 : 1);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return CHARS[(36 - (sum % 36)) % 36] === gstin[14];
}

export const stateOf = (gstin: string) => (gstin.slice(0, 2) in STATES ? gstin.slice(0, 2) : "");

export type Line = {
  description: string;
  hsn: string;
  qty: number;
  unit: string;
  /** Paise per unit, before tax. */
  rate: number;
  /** Percent off this line. */
  discount: number;
  /** GST percent. */
  gst: number;
};

export type Totals = {
  lines: { taxable: number; cgst: number; sgst: number; igst: number }[];
  hsn: { hsn: string; gst: number; taxable: number; cgst: number; sgst: number; igst: number }[];
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  roundOff: number;
  total: number;
};

/** Same state: CGST and SGST at half the rate each. Different state: IGST. */
export function totals(lines: Line[], interState: boolean, roundOff = true): Totals {
  const rows = lines.map((l) => {
    const taxable = Math.round(l.qty * l.rate * (1 - l.discount / 100));
    const half = interState ? 0 : Math.round((taxable * l.gst) / 200);
    const igst = interState ? Math.round((taxable * l.gst) / 100) : 0;
    return { taxable, cgst: half, sgst: half, igst };
  });
  const hsn = new Map<string, Totals["hsn"][number]>();
  rows.forEach((r, i) => {
    const key = `${lines[i].hsn}|${lines[i].gst}`;
    const h = hsn.get(key) ?? {
      hsn: lines[i].hsn,
      gst: lines[i].gst,
      taxable: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
    };
    h.taxable += r.taxable;
    h.cgst += r.cgst;
    h.sgst += r.sgst;
    h.igst += r.igst;
    hsn.set(key, h);
  });
  const sum = (k: "taxable" | "cgst" | "sgst" | "igst") => rows.reduce((n, r) => n + r[k], 0);
  const exact = sum("taxable") + sum("cgst") + sum("sgst") + sum("igst");
  const total = roundOff ? Math.round(exact / 100) * 100 : exact;
  return {
    lines: rows,
    hsn: [...hsn.values()],
    taxable: sum("taxable"),
    cgst: sum("cgst"),
    sgst: sum("sgst"),
    igst: sum("igst"),
    roundOff: total - exact,
    total,
  };
}

/** For the calculator: `inclusive` means `amount` already has GST in it. */
export function calc(amount: number, rate: number, inclusive: boolean) {
  const base = inclusive ? Math.round((amount * 100) / (100 + rate)) : amount;
  const tax = inclusive ? amount - base : Math.round((amount * rate) / 100);
  const half = Math.round(tax / 2);
  return { base, tax, cgst: half, sgst: tax - half, total: base + tax };
}

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

const join = (...parts: string[]) => parts.filter(Boolean).join(" ");
const two = (n: number) => (n < 20 ? ONES[n] : join(TENS[Math.floor(n / 10)], ONES[n % 10]));
function words(n: number): string {
  if (n >= 1e7) return join(words(Math.floor(n / 1e7)), "Crore", words(n % 1e7));
  if (n >= 1e5) return join(two(Math.floor(n / 1e5)), "Lakh", words(n % 1e5));
  if (n >= 1e3) return join(two(Math.floor(n / 1e3)), "Thousand", words(n % 1e3));
  if (n >= 100) return join(ONES[Math.floor(n / 100)], "Hundred", words(n % 100));
  return two(n);
}

/** Indian system: lakh and crore. */
export function inWords(paise: number): string {
  const rupees = Math.floor(Math.abs(paise) / 100);
  const p = Math.abs(paise) % 100;
  return join(
    paise < 0 ? "Minus" : "",
    "Rupees",
    words(rupees) || "Zero",
    p ? `and ${two(p)} Paise` : "",
    "Only",
  );
}

/** Financial year, April to March: 2026-12-21 → "2026-27". */
export function fy(date: string): string {
  const [y, m] = date.split("-").map(Number);
  const start = m >= 4 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

export type Series = { prefix: string; fy: string; last: number };

/** The next number in a series; the count restarts with each financial year. */
export function nextNumber(series: Series, date: string): { number: string; series: Series } {
  const year = fy(date);
  const last = series.fy === year ? series.last + 1 : 1;
  return {
    number: `${series.prefix}/${year}/${String(last).padStart(4, "0")}`,
    series: { ...series, fy: year, last },
  };
}

const INR = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** 12345678 → "1,23,456.78", no currency sign (fonts without ₹ stay safe). */
export const money = (paise: number) => INR.format(paise / 100);
/** "1,234.5" → 123450; NaN for anything that isn't a number. */
export const toPaise = (s: string) => Math.round(Number(s.replaceAll(",", "").trim()) * 100);

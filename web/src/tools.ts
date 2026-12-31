import {
  IconArrowsJoin,
  IconArrowsSplit,
  IconCalculator,
  IconFileInvoice,
  IconFileSpreadsheet,
  IconFileDollar,
  IconDropletHalf2,
  IconEraser,
  IconFileMinus,
  IconFileText,
  IconFileZip,
  IconLayoutGrid,
  IconListNumbers,
  IconLock,
  IconLockOpen,
  IconPhoto,
  IconPhotoUp,
  IconReplace,
  IconRotateClockwise,
  IconStack2,
  IconTool,
} from "@tabler/icons-react";

// Sidebar, home page and command menu order; tints are the family's series colours.
export const GROUPS = [
  { name: "Organize", tint: "text-chart-1" },
  { name: "Convert", tint: "text-chart-2" },
  { name: "Edit", tint: "text-chart-3" },
  { name: "Secure", tint: "text-chart-4" },
  { name: "Invoice", tint: "text-chart-5" },
] as const;

// `key` is the second key of its G-sequence: G then M opens Merge PDF.
export const tools = [
  {
    slug: "merge-pdf",
    key: "M",
    group: "Organize",
    icon: IconArrowsJoin,
    name: "Merge PDF",
    tagline: "Combine several PDFs into one, in the order you choose.",
  },
  {
    slug: "split-pdf",
    key: "S",
    group: "Organize",
    icon: IconArrowsSplit,
    name: "Split PDF",
    tagline: "Pull pages out of a PDF, or save every page as its own file.",
  },
  {
    slug: "organize-pdf",
    key: "O",
    group: "Organize",
    icon: IconLayoutGrid,
    name: "Organize PDF",
    tagline: "Reorder, rotate and delete pages while looking at them.",
  },
  {
    slug: "rotate-pdf",
    key: "R",
    group: "Organize",
    icon: IconRotateClockwise,
    name: "Rotate PDF",
    tagline: "Turn all pages, or just the ones that came out sideways.",
  },
  {
    slug: "remove-pages",
    key: "V",
    group: "Organize",
    icon: IconFileMinus,
    name: "Remove pages",
    tagline: "Delete the pages you don't want and keep the rest.",
  },
  {
    slug: "replace-pages",
    key: "L",
    group: "Organize",
    icon: IconReplace,
    name: "Replace pages",
    tagline: "Swap pages of a PDF for pages from another one.",
  },
  {
    slug: "compress-pdf",
    key: "C",
    group: "Convert",
    icon: IconFileZip,
    name: "Compress PDF",
    tagline: "Make a PDF smaller by re-encoding its images and packing its structure.",
  },
  {
    slug: "pdf-to-jpg",
    key: "J",
    group: "Convert",
    icon: IconPhoto,
    name: "PDF to JPG",
    tagline: "Turn PDF pages into JPG or PNG images.",
  },
  {
    slug: "jpg-to-pdf",
    key: "I",
    group: "Convert",
    icon: IconPhotoUp,
    name: "JPG to PDF",
    tagline: "Put photos and scans into a single PDF. Location data is stripped on the way.",
  },
  {
    slug: "pdf-to-text",
    key: "T",
    group: "Convert",
    icon: IconFileText,
    name: "PDF to text",
    tagline: "Save the text of a PDF as a plain .txt file. Scans have no text to save.",
  },
  {
    slug: "protect-pdf",
    key: "P",
    group: "Secure",
    icon: IconLock,
    name: "Protect PDF",
    tagline: "Lock a PDF with a password, using AES-256 encryption.",
  },
  {
    slug: "unlock-pdf",
    key: "U",
    group: "Secure",
    icon: IconLockOpen,
    name: "Unlock PDF",
    tagline: "Remove the password from a PDF you can already open.",
  },
  {
    slug: "remove-metadata",
    key: "X",
    group: "Secure",
    icon: IconEraser,
    name: "Remove metadata",
    tagline: "Strip the author, title, app and dates from a PDF's document properties.",
  },
  {
    slug: "watermark-pdf",
    key: "W",
    group: "Edit",
    icon: IconDropletHalf2,
    name: "Watermark PDF",
    tagline: "Stamp text like DRAFT or CONFIDENTIAL across every page.",
  },
  {
    slug: "add-page-numbers",
    key: "N",
    group: "Edit",
    icon: IconListNumbers,
    name: "Add page numbers",
    tagline: "Number the pages of a PDF, in the corner or centered.",
  },
  {
    slug: "flatten-pdf",
    key: "F",
    group: "Edit",
    icon: IconStack2,
    name: "Flatten PDF",
    tagline: "Bake form fields and annotations into the pages, so they can't be edited.",
  },
  {
    slug: "repair-pdf",
    key: "E",
    group: "Edit",
    icon: IconTool,
    name: "Repair PDF",
    tagline: "Rebuild a damaged PDF that won't open properly.",
  },
] as const;

export type Slug = (typeof tools)[number]["slug"];

// Kept out of `tools`: these make documents instead of taking files, so the file tools' lookups skip them.
export const invoiceTools = [
  {
    slug: "gst-invoice",
    key: "A",
    group: "Invoice",
    icon: IconFileInvoice,
    name: "GST invoice maker",
    tagline:
      "Make GST invoices, proforma invoices, credit notes and delivery challans. Saved on this device as you type.",
  },
  {
    slug: "quotation",
    key: "Q",
    group: "Invoice",
    icon: IconFileDollar,
    name: "Quotation maker",
    tagline: "Send a quotation with GST, then turn it into an invoice in one click.",
  },
  {
    slug: "gst-calculator",
    key: "K",
    group: "Invoice",
    icon: IconCalculator,
    name: "GST calculator",
    tagline: "Add GST to a price or take it out, with the CGST, SGST and IGST split.",
  },
  {
    slug: "bulk-invoices",
    key: "B",
    group: "Invoice",
    icon: IconFileSpreadsheet,
    name: "Bulk invoices",
    tagline: "Turn a CSV from Excel or Sheets into one GST invoice PDF per row group, zipped.",
  },
] as const;

export type InvoiceSlug = (typeof invoiceTools)[number]["slug"];

export const allTools = [...tools, ...invoiceTools];

export const toolsIn = (group: (typeof GROUPS)[number]["name"]) =>
  allTools.filter((t) => t.group === group);

import type { InvoiceSlug } from "@/tools";

import { BulkInvoices } from "./bulk";
import { GstCalculator } from "./calculator";
import { InvoiceEditor } from "./editor";

export function InvoiceTool({ slug }: { slug: InvoiceSlug }) {
  switch (slug) {
    case "gst-invoice":
      return <InvoiceEditor type="invoice" />;
    case "quotation":
      return <InvoiceEditor type="quotation" />;
    case "gst-calculator":
      return <GstCalculator />;
    case "bulk-invoices":
      return <BulkInvoices />;
  }
}

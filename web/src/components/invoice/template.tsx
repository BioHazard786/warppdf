import { KeyValue } from "@/components/pdf/key-value/key-value";
import { PdfQRCode } from "@/components/pdf/qrcode/qrcode";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/pdf/table/table";
import { PdfcnThemeProvider } from "@/components/pdf/theme-provider";
import { type Totals, STATES, inWords, money, stateOf, totals } from "@/lib/gst";
import { DOC_TYPES, type Doc, interState } from "@/lib/invoice-db";
import { professionalTheme } from "@/lib/pdf-themes/professional";
import { Image, Text, View } from "@/lib/pdf-primitives";
import type { PdfcnTheme } from "@/types/pdf-themes";

// The app's own font: the preview uses it from CSS, render.ts registers the same name with takumi.
export const FONT = "Geist Variable";

const themeFor = (accent: string): PdfcnTheme => ({
  ...professionalTheme,
  colors: { ...professionalTheme.colors, primary: accent },
  typography: {
    body: { ...professionalTheme.typography.body, fontFamily: FONT, fontSize: 8.5 },
    heading: { ...professionalTheme.typography.heading, fontFamily: FONT },
  },
});

const muted = { color: "#71717a", fontSize: 7.5 };
const label = {
  color: "#71717a",
  fontSize: 6.5,
  fontWeight: 600,
  letterSpacing: 0.6,
  textTransform: "uppercase",
};
const row = { flexDirection: "row", gap: 16 };
const col = { display: "flex", flexDirection: "column", gap: 1.5 };
const stateName = (code: string) => (code ? `${STATES[code] ?? ""} (${code})` : "");

/** The invoice as one A4 column. Text set in points; the primitives convert to CSS px. */
export function InvoiceDocument({
  doc,
  t = totals(doc.lines, interState(doc), doc.roundOff),
}: {
  doc: Doc;
  t?: Totals;
}) {
  const meta = DOC_TYPES[doc.type];
  const igst = interState(doc);
  const { seller, client } = doc;
  const pos = doc.placeOfSupply || client.state || stateOf(client.gstin);
  const upi =
    seller.upi && t.total > 0 && (doc.type === "invoice" || doc.type === "proforma")
      ? `upi://pay?pa=${encodeURIComponent(seller.upi)}&pn=${encodeURIComponent(seller.name)}&am=${(t.total / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent(doc.number)}`
      : "";
  return (
    <PdfcnThemeProvider theme={themeFor(doc.accent)}>
      <View style={{ fontFamily: FONT, fontSize: 8.5, color: "#18181b", gap: 14, lineHeight: 1.4 }}>
        {/* Seller and document */}
        <View style={{ ...row, justifyContent: "space-between", alignItems: "flex-start" }}>
          <View style={{ ...row, gap: 10, flex: 1 }}>
            {seller.logo && (
              <Image
                src={seller.logo}
                style={{ maxWidth: 70, maxHeight: 50, objectFit: "contain" }}
              />
            )}
            <View style={{ ...col, flex: 1 }}>
              <Text style={{ fontSize: 13, fontWeight: 700 }}>
                {seller.name || "Your business"}
              </Text>
              {seller.address && (
                <Text style={{ ...muted, whiteSpace: "pre-line" }}>{seller.address}</Text>
              )}
              {seller.gstin && <Text style={{ fontSize: 7.5 }}>GSTIN {seller.gstin}</Text>}
              {seller.pan && <Text style={muted}>PAN {seller.pan}</Text>}
              {(seller.phone || seller.email) && (
                <Text style={muted}>
                  {[seller.phone, seller.email].filter(Boolean).join("  ·  ")}
                </Text>
              )}
            </View>
          </View>
          <View style={{ ...col, alignItems: "flex-end" }}>
            <Text style={{ fontSize: 15, fontWeight: 700, color: doc.accent, letterSpacing: 0.4 }}>
              {meta.title.toUpperCase()}
            </Text>
            {doc.type === "invoice" && <Text style={muted}>Original for recipient</Text>}
            <Text style={{ fontSize: 10, fontWeight: 600 }}>{doc.number}</Text>
            <Text style={muted}>Date {doc.date}</Text>
            {meta.due && doc.due && (
              <Text style={muted}>
                {meta.due} {doc.due}
              </Text>
            )}
            {doc.ref && <Text style={muted}>Against {doc.ref}</Text>}
          </View>
        </View>

        {/* Buyer */}
        <View style={{ ...row, borderTopWidth: 0.75, borderTopColor: "#e4e4e7", paddingTop: 10 }}>
          <View style={{ ...col, flex: 1 }}>
            <Text style={label}>{doc.type === "challan" ? "Deliver to" : "Bill to"}</Text>
            <Text style={{ fontSize: 10, fontWeight: 600 }}>{client.name || "—"}</Text>
            {client.address && (
              <Text style={{ ...muted, whiteSpace: "pre-line" }}>{client.address}</Text>
            )}
            {client.gstin && <Text style={{ fontSize: 7.5 }}>GSTIN {client.gstin}</Text>}
            {(client.phone || client.email) && (
              <Text style={muted}>
                {[client.phone, client.email].filter(Boolean).join("  ·  ")}
              </Text>
            )}
          </View>
          <View style={{ width: 170 }}>
            <KeyValue
              size="sm"
              items={[
                { key: "Place of supply", value: stateName(pos) || "—" },
                { key: "Reverse charge", value: doc.reverseCharge ? "Yes" : "No" },
              ]}
            />
          </View>
        </View>

        {/* Lines */}
        <Table variant="compact">
          <TableHeader>
            <TableRow header>
              <TableCell width={16}>#</TableCell>
              <TableCell>Item</TableCell>
              <TableCell width={50}>HSN/SAC</TableCell>
              <TableCell width={42} align="right">
                Qty
              </TableCell>
              <TableCell width={58} align="right">
                Rate
              </TableCell>
              <TableCell width={62} align="right">
                Taxable
              </TableCell>
              <TableCell width={32} align="right">
                GST
              </TableCell>
              <TableCell width={66} align="right">
                Amount
              </TableCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {doc.lines.map((l, i) => {
              const r = t.lines[i];
              return (
                // eslint-disable-next-line react/no-array-index-key -- lines have no id and only change in place
                <TableRow key={i}>
                  <TableCell width={16}>{`${i + 1}`}</TableCell>
                  <TableCell>
                    {l.discount ? `${l.description}  (−${l.discount}%)` : l.description}
                  </TableCell>
                  <TableCell width={50}>{l.hsn}</TableCell>
                  <TableCell width={42} align="right">
                    {`${l.qty} ${l.unit}`.trim()}
                  </TableCell>
                  <TableCell width={58} align="right">
                    {money(l.rate)}
                  </TableCell>
                  <TableCell width={62} align="right">
                    {money(r.taxable)}
                  </TableCell>
                  <TableCell width={32} align="right">{`${l.gst}%`}</TableCell>
                  <TableCell width={66} align="right">
                    {money(r.taxable + r.cgst + r.sgst + r.igst)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>

        {/* Words and totals */}
        <View style={{ ...row, alignItems: "flex-start", breakInside: "avoid" }}>
          <View style={{ ...col, flex: 1, gap: 3 }}>
            <Text style={label}>Amount in words</Text>
            <Text style={{ fontWeight: 500 }}>{inWords(t.total)}</Text>
          </View>
          <View style={{ width: 200 }}>
            <KeyValue
              size="sm"
              divided
              dividerThickness={0.5}
              items={[
                { key: "Taxable value", value: money(t.taxable) },
                ...(igst
                  ? [{ key: "IGST", value: money(t.igst) }]
                  : [
                      { key: "CGST", value: money(t.cgst) },
                      { key: "SGST", value: money(t.sgst) },
                    ]),
                ...(t.roundOff ? [{ key: "Round off", value: money(t.roundOff) }] : []),
                {
                  key: "Total",
                  value: `₹ ${money(t.total)}`,
                  keyStyle: { fontWeight: 700, fontSize: 10 },
                  valueStyle: { fontWeight: 700, fontSize: 11, color: doc.accent },
                },
              ]}
            />
          </View>
        </View>

        {/* HSN summary */}
        {t.hsn.length > 0 && (
          <View style={{ breakInside: "avoid", gap: 4 }}>
            <Text style={label}>Tax summary by HSN/SAC</Text>
            <Table variant="compact">
              <TableHeader>
                <TableRow header>
                  <TableCell>HSN/SAC</TableCell>
                  <TableCell width={40} align="right">
                    Rate
                  </TableCell>
                  <TableCell width={80} align="right">
                    Taxable
                  </TableCell>
                  {igst ? (
                    <TableCell width={80} align="right">
                      IGST
                    </TableCell>
                  ) : (
                    <TableCell width={80} align="right">
                      CGST + SGST
                    </TableCell>
                  )}
                  <TableCell width={80} align="right">
                    Total tax
                  </TableCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {t.hsn.map((h) => (
                  <TableRow key={`${h.hsn}|${h.gst}`}>
                    <TableCell>{h.hsn || "—"}</TableCell>
                    <TableCell width={40} align="right">{`${h.gst}%`}</TableCell>
                    <TableCell width={80} align="right">
                      {money(h.taxable)}
                    </TableCell>
                    <TableCell width={80} align="right">
                      {igst ? money(h.igst) : `${money(h.cgst)} + ${money(h.sgst)}`}
                    </TableCell>
                    <TableCell width={80} align="right">
                      {money(h.cgst + h.sgst + h.igst)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </View>
        )}

        {/* Payment, terms, signature */}
        <View
          style={{
            ...row,
            alignItems: "flex-end",
            breakInside: "avoid",
            borderTopWidth: 0.75,
            borderTopColor: "#e4e4e7",
            paddingTop: 10,
          }}
        >
          <View style={{ ...col, flex: 1, gap: 6 }}>
            {seller.bank && (
              <View style={col}>
                <Text style={label}>Bank details</Text>
                <Text style={{ ...muted, whiteSpace: "pre-line" }}>{seller.bank}</Text>
              </View>
            )}
            {(doc.notes || seller.terms) && (
              <View style={col}>
                <Text style={label}>Notes and terms</Text>
                <Text style={{ ...muted, whiteSpace: "pre-line" }}>
                  {[doc.notes, seller.terms].filter(Boolean).join("\n")}
                </Text>
              </View>
            )}
          </View>
          {upi && (
            <PdfQRCode value={upi} size={64} margin={1} caption={`Pay by UPI · ${seller.upi}`} />
          )}
          <View style={{ ...col, alignItems: "flex-end", width: 150 }}>
            <Text style={{ fontSize: 7.5 }}>For {seller.name || "your business"}</Text>
            {seller.signature ? (
              <Image
                src={seller.signature}
                style={{ maxWidth: 120, height: 40, objectFit: "contain" }}
              />
            ) : (
              <View style={{ height: 40 }} />
            )}
            <Text style={muted}>Authorised signatory</Text>
          </View>
        </View>
      </View>
    </PdfcnThemeProvider>
  );
}

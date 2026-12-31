import { IconAlertTriangle, IconDownload, IconFileSpreadsheet, IconX } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Dropzone } from "@/components/dropzone";
import { download } from "@/components/tool-page/files";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { type RowError, COLUMNS, TEMPLATE, docsFromCsv } from "@/lib/bulk";
import { money, totals } from "@/lib/gst";
import { type Doc, type Seller, interState, issue, sellerProfile } from "@/lib/invoice-db";

import { renderInvoice, warmUp } from "./render";

const SHOWN_ERRORS = 6;

export function BulkInvoices() {
  const [seller, setSeller] = useState<Seller | null>(null);
  const [source, setSource] = useState("");
  const [docs, setDocs] = useState<Doc[]>([]);
  const [errors, setErrors] = useState<RowError[]>([]);
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void warmUp();
    void sellerProfile().then(setSeller);
  }, []);

  const read = async (files: File[]) => {
    const file = files[0];
    if (!file || !seller) return;
    const parsed = docsFromCsv(await file.text(), seller);
    setSource(file.name);
    setDocs(parsed.docs);
    setErrors(parsed.errors);
    setDone(null);
    setError("");
  };
  const reset = () => {
    setSource("");
    setDocs([]);
    setErrors([]);
    setDone(null);
  };

  const make = async () => {
    setDone(0);
    setError("");
    try {
      const out: File[] = [];
      for (const doc of docs) {
        // Saved like any issued invoice, so they show up in the invoice maker's documents.
        out.push(await renderInvoice(await issue(doc)));
        setDone(out.length);
      }
      await download(out, source.replace(/\.csv$/i, "") || "invoices");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setDone(null);
    }
  };

  const running = done !== null && done < docs.length;
  const sum = docs.reduce((n, d) => n + totals(d.lines, interState(d), d.roundOff).total, 0);
  const template = () =>
    download([new File([TEMPLATE], "invoices-template.csv", { type: "text/csv" })], "template");

  return (
    <div className="flex flex-col gap-6">
      {seller && !seller.name && (
        <Alert>
          <IconAlertTriangle />
          <AlertTitle>Add your business details first</AlertTitle>
          <AlertDescription>
            Every invoice uses the name, GSTIN and address you save in the{" "}
            <Link to="/$tool" params={{ tool: "gst-invoice" }}>
              GST invoice maker
            </Link>
            .
          </AlertDescription>
        </Alert>
      )}

      {!source ? (
        <>
          <Dropzone
            onFiles={read}
            accept=".csv,text/csv"
            multiple={false}
            title="Drop a CSV, or click to choose one"
            hints={["one row per item", "same invoice_no, same invoice", "Excel: Save As CSV"]}
          />
          <Card size="sm">
            <CardHeader>
              <CardTitle>Not sure about the format?</CardTitle>
              <CardDescription>
                Start from the template: one row per item, and rows that share an invoice_no become
                one invoice. Dates as 2026-12-21 or 21/12/2026, rates in rupees before GST.
              </CardDescription>
              <CardAction>
                <Button variant="outline" size="sm" onClick={template}>
                  <IconDownload data-icon="inline-start" />
                  Template
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent>
              <p className="font-mono text-xs leading-relaxed text-muted-foreground">
                {COLUMNS.join(", ")}
              </p>
            </CardContent>
          </Card>
        </>
      ) : (
        <>
          {errors.length > 0 && (
            <Alert variant="destructive">
              <IconAlertTriangle />
              <AlertTitle>
                {errors.length} {errors.length === 1 ? "row was" : "rows were"} left out
              </AlertTitle>
              <AlertDescription>
                <ul className="mt-1 flex flex-col gap-0.5">
                  {errors.slice(0, SHOWN_ERRORS).map((e) => (
                    <li key={`${e.row}${e.message}`}>
                      <span className="font-mono">Row {e.row}:</span> {e.message}
                    </li>
                  ))}
                  {errors.length > SHOWN_ERRORS && (
                    <li>…and {errors.length - SHOWN_ERRORS} more.</li>
                  )}
                </ul>
                Fix them in the file and drop it again.
              </AlertDescription>
            </Alert>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <IconFileSpreadsheet className="size-4 text-muted-foreground" />
                {source}
              </CardTitle>
              <CardDescription>
                {docs.length} {docs.length === 1 ? "invoice" : "invoices"} ready
              </CardDescription>
              <CardAction className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={reset} disabled={running}>
                  <IconX data-icon="inline-start" />
                  Other file
                </Button>
                <Button
                  size="sm"
                  onClick={() => void make()}
                  disabled={running || !docs.length || !seller?.name}
                >
                  {running ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <IconDownload data-icon="inline-start" />
                  )}
                  {running
                    ? `${done} of ${docs.length}`
                    : docs.length === 1
                      ? "Download PDF"
                      : `Download ${docs.length} PDFs`}
                </Button>
              </CardAction>
            </CardHeader>
            {docs.length > 0 && (
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Number</TableHead>
                      <TableHead>Client</TableHead>
                      <TableHead className="text-right">Items</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {docs.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell className="font-mono">{d.number}</TableCell>
                        <TableCell className="max-w-60 truncate">{d.client.name}</TableCell>
                        <TableCell className="text-right tabular-nums">{d.lines.length}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          ₹{money(totals(d.lines, interState(d), d.roundOff).total)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={3}>Total</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        ₹{money(sum)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </CardContent>
            )}
          </Card>
          {error && (
            <Alert variant="destructive">
              <IconAlertTriangle />
              <AlertTitle>The PDFs could not be made</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </>
      )}
    </div>
  );
}

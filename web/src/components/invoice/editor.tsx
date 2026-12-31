import {
  IconBuildingStore,
  IconChevronDown,
  IconCircleCheck,
  IconDownload,
  IconEye,
  IconFiles,
  IconPlus,
} from "@tabler/icons-react";
import { useFormatForDisplay, useHotkey } from "@tanstack/react-hotkeys";
import { useLiveQuery } from "dexie-react-hooks";
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { ContinueMenu } from "@/components/tool-page/continue-menu";
import { download } from "@/components/tool-page/files";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { STATES, stateOf, totals } from "@/lib/gst";
import { cn } from "@/lib/utils";
import {
  DOC_TYPES,
  type Doc,
  type DocType,
  type Party,
  db,
  interState,
  issue,
  newDoc,
  openDraft,
  saveDoc,
} from "@/lib/invoice-db";

import { BusinessSheet, gstinError } from "./business";
import { AreaField, Labelled, StateField, Suggest, TextField } from "./fields";
import { ItemsTable } from "./items";
import { DocumentsSheet } from "./list";
import { fileName, renderInvoice, warmUp } from "./render";
import { InvoiceDocument } from "./template";

const TYPES = (Object.keys(DOC_TYPES) as DocType[]).map((value) => ({
  value,
  label: DOC_TYPES[value].title,
}));
const STATUS = { draft: "outline", issued: "secondary", paid: "default" } as const;

export function InvoiceEditor({ type }: { type: DocType }) {
  const [doc, setDoc] = useState<Doc | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [made, setMade] = useState<File | null>(null);
  const [sheet, setSheet] = useState<"business" | "documents" | "preview" | null>(null);
  const pending = useRef<Doc | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const items = useLiveQuery(() => db.items.toArray());
  const clients = useLiveQuery(() => db.clients.toArray());
  const format = useFormatForDisplay();

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const d = pending.current;
    if (!d) return;
    pending.current = null;
    await saveDoc(d);
    setSaving(false);
  }, []);

  // Opens the newest draft of this kind, or starts one; and warms up the renderer meanwhile.
  useEffect(() => {
    void warmUp();
    void openDraft(type).then(setDoc);
  }, [type]);

  // Autosave: shortly after typing stops, when the tab is hidden, and when leaving the page.
  useEffect(() => {
    const hidden = () => document.visibilityState === "hidden" && void flush();
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", flush);
      void flush();
    };
  }, [flush]);

  const edit = (patch: Partial<Doc>) => {
    if (!doc) return;
    const next = { ...doc, ...patch };
    setDoc(next);
    setMade(null);
    setSaving(true);
    pending.current = next;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 400);
  };
  const open = async (d: Doc) => {
    await flush();
    setDoc(d);
    setMade(null);
    setError("");
  };

  const make = async () => {
    if (!doc || busy) return;
    setBusy(true);
    setError("");
    try {
      await flush();
      const issued = await issue(doc);
      const file = await renderInvoice(issued);
      setDoc(issued);
      setMade(file);
      void download([file], fileName(issued));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  useHotkey("Mod+Enter", () => void make(), { meta: { name: "Download document" } });

  if (!doc) return <Spinner className="mx-auto" />;
  const meta = DOC_TYPES[doc.type];
  const inter = interState(doc);
  const t = totals(doc.lines, inter, doc.roundOff);
  const { seller, client } = doc;
  const from = seller.state || stateOf(seller.gstin);
  const setClient = (p: Partial<Party>) => edit({ client: { ...client, ...p } });
  const preview = <InvoiceDocument doc={doc} t={t} />;

  return (
    <div data-wide className="flex flex-col gap-6">
      {/* Toolbar */}
      <div className="sticky top-14 z-10 -mx-4 flex flex-wrap items-center gap-2 border-b bg-background/90 px-4 py-3 backdrop-blur sm:-mx-8 sm:px-8 md:top-0">
        <Select
          items={TYPES}
          value={doc.type}
          onValueChange={(v) => v && edit({ type: v as DocType })}
          disabled={doc.status !== "draft"}
        >
          <SelectTrigger size="sm" aria-label="Document type" className="min-w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TYPES.map((it) => (
              <SelectItem key={it.value} value={it.value}>
                {it.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Badge variant={STATUS[doc.status]} className="capitalize">
          {doc.status}
        </Badge>
        <span
          className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex"
          aria-live="polite"
        >
          {saving ? (
            <>
              <Spinner className="size-3" /> Saving
            </>
          ) : (
            <>
              <IconCircleCheck className="size-3.5" /> Saved on this device
            </>
          )}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setSheet("documents")}>
            <IconFiles data-icon="inline-start" />
            <span className="max-sm:sr-only">Documents</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={async () => {
              await flush();
              void open(await newDoc(doc.type, { accent: doc.accent }));
            }}
          >
            <IconPlus data-icon="inline-start" />
            <span className="max-sm:sr-only">New</span>
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setSheet("preview")}>
            <IconEye data-icon="inline-start" />
            <span className="max-sm:sr-only">Preview</span>
          </Button>
          {made && <ContinueMenu files={[made]} size="sm" />}
          <Button size="sm" onClick={() => void make()} disabled={busy}>
            {busy ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <IconDownload data-icon="inline-start" />
            )}
            Download PDF
            <KbdGroup className="ml-1 hidden opacity-70 sm:inline-flex">
              {format("Mod+Enter")
                .split("+")
                .map((k) => (
                  <Kbd key={k} className="bg-primary-foreground/15 text-primary-foreground">
                    {k}
                  </Kbd>
                ))}
            </KbdGroup>
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* From */}
          <Item variant="outline" className="rounded-xl">
            <ItemMedia variant={seller.logo ? "image" : "icon"}>
              {seller.logo ? (
                <img src={seller.logo} alt="" className="object-contain!" />
              ) : (
                <IconBuildingStore />
              )}
            </ItemMedia>
            <ItemContent>
              <ItemTitle>{seller.name || "Your business"}</ItemTitle>
              <ItemDescription>
                {seller.name
                  ? [seller.gstin && `GSTIN ${seller.gstin}`, STATES[seller.state]]
                      .filter(Boolean)
                      .join(" · ") || "Add your GSTIN and address"
                  : "Add your name, GSTIN and address once. Every document uses them."}
              </ItemDescription>
            </ItemContent>
            <ItemActions>
              <Button
                size="sm"
                variant={seller.name ? "outline" : "default"}
                onClick={() => setSheet("business")}
              >
                {seller.name ? "Edit" : "Add details"}
              </Button>
            </ItemActions>
          </Item>

          {/* Bill to */}
          <Card>
            <CardHeader>
              <CardTitle>{doc.type === "challan" ? "Deliver to" : "Bill to"}</CardTitle>
              <CardAction>
                <Badge variant={from ? "secondary" : "outline"}>
                  {!from
                    ? "Add your state for the tax split"
                    : inter
                      ? "IGST · other state"
                      : "CGST + SGST · same state"}
                </Badge>
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Labelled
                label="Client"
                hint={clients?.length ? "Pick a saved client to fill in the rest." : undefined}
              >
                {(id) => (
                  <Suggest
                    id={id}
                    placeholder="Business or person"
                    autoComplete="off"
                    value={client.name}
                    onValue={(name) => setClient({ name })}
                    items={clients}
                    label={(c) => c.name}
                    detail={(c) => c.gstin}
                    onPick={({ id: _id, ...party }) => setClient(party)}
                  />
                )}
              </Labelled>
              <TextField
                label="GSTIN"
                className="[&_input]:font-mono"
                placeholder="Optional"
                maxLength={15}
                error={gstinError(client.gstin)}
                value={client.gstin}
                onValue={(v) => {
                  const gstin = v.toUpperCase().trim();
                  setClient({ gstin, state: stateOf(gstin) || client.state });
                }}
              />
              <AreaField
                label="Address"
                className="sm:col-span-2"
                value={client.address}
                onValue={(address) => setClient({ address })}
              />
              <StateField
                label="State"
                value={client.state}
                onValue={(state) => setClient({ state })}
              />
              <TextField
                label="Phone"
                type="tel"
                placeholder="Optional"
                value={client.phone}
                onValue={(phone) => setClient({ phone })}
              />
              <More label="Email, place of supply, reverse charge">
                <TextField
                  label="Email"
                  type="email"
                  value={client.email}
                  onValue={(email) => setClient({ email })}
                />
                <StateField
                  label="Place of supply"
                  empty="Same as the client's state"
                  value={doc.placeOfSupply}
                  onValue={(placeOfSupply) => edit({ placeOfSupply })}
                />
                <Toggle
                  label="Reverse charge"
                  checked={doc.reverseCharge}
                  onChange={(reverseCharge) => edit({ reverseCharge })}
                />
              </More>
            </CardContent>
          </Card>

          {/* Items */}
          <Card>
            <CardHeader>
              <CardTitle>Items</CardTitle>
              <CardAction className="text-xs text-muted-foreground">
                {doc.lines.length} {doc.lines.length === 1 ? "item" : "items"}
              </CardAction>
            </CardHeader>
            <CardContent>
              <ItemsTable
                lines={doc.lines}
                t={t}
                interState={inter}
                items={items}
                onChange={(lines) => edit({ lines })}
              />
            </CardContent>
          </Card>

          {/* Details */}
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3">
              <TextField
                label="Number"
                className="[&_input]:font-mono"
                value={doc.number}
                hint={doc.auto ? "Next free number, set on download." : undefined}
                onValue={(number) => edit({ number, auto: false })}
              />
              <TextField
                label="Date"
                type="date"
                value={doc.date}
                onValue={(date) => edit({ date })}
              />
              {meta.due && (
                <TextField
                  label={meta.due}
                  type="date"
                  value={doc.due}
                  onValue={(due) => edit({ due })}
                />
              )}
              {doc.type === "credit-note" && (
                <TextField
                  label="Against invoice"
                  className="[&_input]:font-mono"
                  value={doc.ref}
                  onValue={(ref) => edit({ ref })}
                />
              )}
              <AreaField
                label="Note"
                placeholder="Thank you for your business."
                className="sm:col-span-3"
                value={doc.notes}
                onValue={(notes) => edit({ notes })}
              />
              <Toggle
                label="Round off the total to the nearest rupee"
                checked={doc.roundOff}
                onChange={(roundOff) => edit({ roundOff })}
                className="sm:col-span-3"
              />
            </CardContent>
          </Card>
        </div>

        <aside className="sticky top-20 hidden min-w-0 xl:block" aria-label="Preview">
          <Paper onClick={() => setSheet("preview")}>{preview}</Paper>
        </aside>
      </div>

      <BusinessSheet
        open={sheet === "business"}
        onOpenChange={(o) => setSheet(o ? "business" : null)}
        seller={seller}
        accent={doc.accent}
        onSeller={(p) => edit({ seller: { ...seller, ...p } })}
        onAccent={(accent) => edit({ accent })}
      />
      <DocumentsSheet
        open={sheet === "documents"}
        onOpenChange={(o) => setSheet(o ? "documents" : null)}
        current={doc.id}
        onOpen={open}
      />
      <Sheet open={sheet === "preview"} onOpenChange={(o) => setSheet(o ? "preview" : null)}>
        <SheetContent side="bottom" className="h-[90svh] gap-0">
          <SheetHeader className="border-b">
            <SheetTitle>Preview</SheetTitle>
          </SheetHeader>
          <div className="overflow-y-auto p-4">
            <Paper>{preview}</Paper>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

/** Rarely needed fields, folded away until asked for. */
function More({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Collapsible className="sm:col-span-2">
      <CollapsibleTrigger
        render={<Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground" />}
      >
        {label}
        <IconChevronDown
          data-icon="inline-end"
          className="transition-transform in-data-panel-open:rotate-180"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="grid gap-4 pt-3 sm:grid-cols-2">{children}</CollapsibleContent>
    </Collapsible>
  );
}

function Toggle({
  label,
  checked,
  onChange,
  className,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  className?: string;
}) {
  return (
    <Field orientation="horizontal" className={className ?? "self-end"}>
      <Switch checked={checked} onCheckedChange={onChange} />
      <FieldLabel className="font-normal">{label}</FieldLabel>
    </Field>
  );
}

const A4 = 794; // CSS px across an A4 page

/** A white A4 sheet scaled to its column, so the preview matches the PDF in any theme. */
function Paper({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  useLayoutEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / A4));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="rounded-xl bg-muted/60 p-3 ring-1 ring-foreground/5">
      <div
        ref={ref}
        className={cn(
          "overflow-hidden rounded-sm bg-white shadow-md ring-1 ring-black/5",
          onClick && "cursor-zoom-in",
        )}
        onClick={onClick}
        title={onClick ? "Open a larger preview" : undefined}
      >
        <div style={{ width: A4, minHeight: 1123, padding: 64, zoom: scale, color: "#18181b" }}>
          {children}
        </div>
      </div>
    </div>
  );
}

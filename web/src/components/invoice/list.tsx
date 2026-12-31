import { IconDots, IconFileInvoice, IconSearch } from "@tabler/icons-react";
import { useLiveQuery } from "dexie-react-hooks";
import { useRef, useState } from "react";

import { download } from "@/components/tool-page/files";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { money, totals } from "@/lib/gst";
import {
  DOC_TYPES,
  type Doc,
  type DocType,
  clearInvoices,
  copyDoc,
  db,
  exportAll,
  importAll,
  interState,
} from "@/lib/invoice-db";
import { cn } from "@/lib/utils";

const STATUS = { draft: "outline", issued: "secondary", paid: "default" } as const;

export function DocumentsSheet({
  open,
  onOpenChange,
  current,
  onOpen,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  current: string;
  onOpen: (doc: Doc) => void;
}) {
  const docs = useLiveQuery(() => db.docs.orderBy("updatedAt").reverse().toArray());
  const [query, setQuery] = useState("");
  const [type, setType] = useState<DocType | "">("");
  const [message, setMessage] = useState("");
  const restore = useRef<HTMLInputElement>(null);
  const q = query.trim().toLowerCase();
  const shown = docs?.filter(
    (d) =>
      (!type || d.type === type) &&
      (!q || `${d.number} ${d.client.name} ${d.client.gstin}`.toLowerCase().includes(q)),
  );
  const go = (d: Doc) => {
    onOpen(d);
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 sm:max-w-md data-[side=right]:sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle>Documents</SheetTitle>
          <SheetDescription>
            {docs?.length ?? 0} saved on this device. Back them up to move them elsewhere.
          </SheetDescription>
          <div className="mt-3 flex gap-2">
            <InputGroup>
              <InputGroupAddon>
                <IconSearch />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                placeholder="Number, client or GSTIN"
                aria-label="Search documents"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </InputGroup>
            <NativeSelect
              aria-label="Document type"
              value={type}
              onChange={(e) => setType(e.target.value as DocType | "")}
            >
              <NativeSelectOption value="">All</NativeSelectOption>
              {(Object.keys(DOC_TYPES) as DocType[]).map((k) => (
                <NativeSelectOption key={k} value={k}>
                  {DOC_TYPES[k].title}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-2">
          {shown?.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <IconFileInvoice />
                </EmptyMedia>
                <EmptyTitle>{q || type ? "Nothing matches" : "No documents yet"}</EmptyTitle>
                <EmptyDescription>
                  {q || type ? "Try another search." : "Documents show up here as you make them."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <ul className="flex flex-col gap-0.5">
              {shown?.map((d) => (
                <li
                  key={d.id}
                  className={cn(
                    "group flex items-center gap-1 rounded-lg pr-1 hover:bg-muted/60",
                    d.id === current && "bg-muted",
                  )}
                >
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-lg px-3 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    aria-current={d.id === current || undefined}
                    onClick={() => go(d)}
                  >
                    <span className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">
                        {d.client.name || "No client yet"}
                      </span>
                      <span className="font-mono text-sm tabular-nums">
                        ₹{money(totals(d.lines, interState(d), d.roundOff).total)}
                      </span>
                    </span>
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="truncate font-mono">
                        {d.status === "draft" && d.auto ? DOC_TYPES[d.type].title : d.number}
                      </span>
                      <span>·</span>
                      <span className="shrink-0">{d.date}</span>
                      <Badge variant={STATUS[d.status]} className="ml-auto capitalize">
                        {d.status}
                      </Badge>
                    </span>
                  </button>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Actions for ${d.number}`}
                        />
                      }
                    >
                      <IconDots />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      {d.status === "issued" && d.type === "invoice" && (
                        <DropdownMenuItem
                          onClick={() =>
                            db.docs.update(d.id, { status: "paid", updatedAt: Date.now() })
                          }
                        >
                          Mark as paid
                        </DropdownMenuItem>
                      )}
                      {d.status === "paid" && (
                        <DropdownMenuItem
                          onClick={() =>
                            db.docs.update(d.id, { status: "issued", updatedAt: Date.now() })
                          }
                        >
                          Mark as unpaid
                        </DropdownMenuItem>
                      )}
                      {(d.type === "quotation" || d.type === "proforma") && (
                        <DropdownMenuItem onClick={async () => go(await copyDoc(d, "invoice"))}>
                          Turn into invoice
                        </DropdownMenuItem>
                      )}
                      {d.type === "invoice" && d.status !== "draft" && (
                        <DropdownMenuItem onClick={async () => go(await copyDoc(d, "credit-note"))}>
                          Make credit note
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem onClick={async () => go(await copyDoc(d))}>
                        Duplicate
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        variant="destructive"
                        disabled={d.id === current}
                        onClick={() => confirm(`Delete ${d.number}?`) && db.docs.delete(d.id)}
                      >
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              ))}
            </ul>
          )}
        </div>

        <SheetFooter className="flex-row items-center border-t">
          {message ? (
            <p role="status" className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
              {message}
            </p>
          ) : (
            <span className="flex-1" />
          )}
          <input
            ref={restore}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                setMessage(`Restored ${await importAll(file)} documents.`);
              } catch (err) {
                setMessage(err instanceof Error ? err.message : "That file could not be read.");
              }
            }}
          />
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
              Backup
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="top" className="w-56">
              <DropdownMenuItem
                onClick={async () =>
                  download(
                    [
                      new File(
                        [await exportAll()],
                        `warppdf-invoices-${new Date().toLocaleDateString("sv")}.json`,
                      ),
                    ],
                    "backup",
                  )
                }
              >
                Download a backup
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => restore.current?.click()}>
                Restore from a backup…
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={async () => {
                  if (
                    !confirm(
                      "Delete every document, client, item and your business details from this device? Download a backup first if you need them.",
                    )
                  )
                    return;
                  await clearInvoices();
                  location.reload();
                }}
              >
                Delete everything
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

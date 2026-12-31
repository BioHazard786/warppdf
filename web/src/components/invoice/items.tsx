import { IconArrowDown, IconArrowUp, IconDots, IconPlus, IconTrash } from "@tabler/icons-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { type Line, RATES, type Totals, money } from "@/lib/gst";
import { type Item, emptyLine } from "@/lib/invoice-db";
import { cn } from "@/lib/utils";

import { Suggest, TextField } from "./fields";

// Spreadsheet-like: a soft fill marks each cell, the border shows on hover and focus only.
const CELL =
  "h-8 border-transparent bg-muted/50 shadow-none hover:border-input focus-visible:bg-transparent dark:bg-input/20";

export function ItemsTable({
  lines,
  t,
  interState,
  items,
  onChange,
}: {
  lines: Line[];
  t: Totals;
  interState: boolean;
  items: Item[] | undefined;
  onChange: (lines: Line[]) => void;
}) {
  const set = (i: number, p: Partial<Line>) =>
    onChange(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const move = (i: number, to: number) => {
    const next = [...lines];
    next.splice(to, 0, ...next.splice(i, 1));
    onChange(next);
  };
  const rates = (gst: number) => [...new Set([...RATES, 3, gst])].sort((a, b) => a - b);

  return (
    <div className="flex flex-col gap-4">
      <Table className="min-w-[38rem] table-fixed">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-auto">Item</TableHead>
            <TableHead className="w-24">HSN/SAC</TableHead>
            <TableHead className="w-16 text-right">Qty</TableHead>
            <TableHead className="w-24 text-right">Rate ₹</TableHead>
            <TableHead className="w-20">GST</TableHead>
            <TableHead className="w-24 text-right">Amount</TableHead>
            <TableHead className="w-9">
              <span className="sr-only">More</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lines.map((l, i) => {
            const r = t.lines[i];
            const n = i + 1;
            return (
              // eslint-disable-next-line react/no-array-index-key -- lines have no id; inputs are controlled, so moving one moves its values
              <TableRow key={i} className="hover:bg-transparent">
                <TableCell className="p-1">
                  <Suggest
                    aria-label={`Item ${n}`}
                    placeholder="What you're selling"
                    className={CELL}
                    value={l.description}
                    onValue={(description) => set(i, { description })}
                    items={items}
                    label={(it) => it.description}
                    detail={(it) => `₹${money(it.rate)}`}
                    onPick={(it) =>
                      set(i, { hsn: it.hsn, unit: it.unit, rate: it.rate, gst: it.gst })
                    }
                  />
                </TableCell>
                <TableCell className="p-1">
                  <Input
                    aria-label={`HSN or SAC of item ${n}`}
                    inputMode="numeric"
                    className={cn(CELL, "font-mono")}
                    value={l.hsn}
                    onChange={(e) => set(i, { hsn: e.target.value.trim() })}
                  />
                </TableCell>
                <TableCell className="p-1">
                  <Input
                    aria-label={`Quantity of item ${n}`}
                    type="number"
                    min={0}
                    step="any"
                    className={cn(CELL, "text-right tabular-nums")}
                    value={l.qty}
                    onChange={(e) => set(i, { qty: Number(e.target.value) || 0 })}
                  />
                </TableCell>
                <TableCell className="p-1">
                  <Input
                    aria-label={`Rate of item ${n}, before GST`}
                    type="number"
                    min={0}
                    step="0.01"
                    className={cn(CELL, "text-right tabular-nums")}
                    value={l.rate / 100}
                    onChange={(e) =>
                      set(i, { rate: Math.round(Number(e.target.value) * 100) || 0 })
                    }
                  />
                </TableCell>
                <TableCell className="p-1">
                  <NativeSelect
                    aria-label={`GST rate of item ${n}`}
                    className="w-full [&_select]:border-transparent [&_select]:bg-muted/50 [&_select]:hover:border-input dark:[&_select]:bg-input/20"
                    value={l.gst}
                    onChange={(e) => set(i, { gst: Number(e.target.value) })}
                  >
                    {rates(l.gst).map((g) => (
                      <NativeSelectOption key={g} value={g}>
                        {g}%
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </TableCell>
                <TableCell className="px-2 text-right font-mono tabular-nums">
                  {money(r.taxable + r.cgst + r.sgst + r.igst)}
                  {l.discount > 0 && (
                    <span className="block text-xs text-muted-foreground">−{l.discount}%</span>
                  )}
                </TableCell>
                <TableCell className="p-1">
                  <Popover>
                    <PopoverTrigger
                      render={
                        <Button variant="ghost" size="icon-sm" aria-label={`More for item ${n}`} />
                      }
                    >
                      <IconDots />
                    </PopoverTrigger>
                    <PopoverContent align="end" className="w-64">
                      <div className="grid grid-cols-2 gap-3">
                        <TextField
                          label="Unit"
                          value={l.unit}
                          placeholder="nos"
                          onValue={(unit) => set(i, { unit })}
                        />
                        <TextField
                          label="Discount %"
                          type="number"
                          min={0}
                          max={100}
                          step="any"
                          value={l.discount}
                          onValue={(v) => set(i, { discount: Math.min(100, Number(v) || 0) })}
                        />
                      </div>
                      <div className="flex gap-1 border-t pt-3">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={i === 0}
                          onClick={() => move(i, i - 1)}
                        >
                          <IconArrowUp data-icon="inline-start" />
                          Up
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={i === lines.length - 1}
                          onClick={() => move(i, i + 1)}
                        >
                          <IconArrowDown data-icon="inline-start" />
                          Down
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="ml-auto text-destructive"
                          disabled={lines.length === 1}
                          onClick={() => onChange(lines.filter((_, j) => j !== i))}
                        >
                          <IconTrash data-icon="inline-start" />
                          Remove
                        </Button>
                      </div>
                    </PopoverContent>
                  </Popover>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <div className="flex flex-col-reverse gap-4 sm:flex-row sm:items-start sm:justify-between">
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() => onChange([...lines, emptyLine()])}
        >
          <IconPlus data-icon="inline-start" />
          Add item
        </Button>
        <dl className="grid w-full grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm sm:w-72">
          <dt className="text-muted-foreground">Taxable value</dt>
          <dd className="text-right font-mono tabular-nums">{money(t.taxable)}</dd>
          {interState ? (
            <>
              <dt className="text-muted-foreground">IGST</dt>
              <dd className="text-right font-mono tabular-nums">{money(t.igst)}</dd>
            </>
          ) : (
            <>
              <dt className="text-muted-foreground">CGST</dt>
              <dd className="text-right font-mono tabular-nums">{money(t.cgst)}</dd>
              <dt className="text-muted-foreground">SGST</dt>
              <dd className="text-right font-mono tabular-nums">{money(t.sgst)}</dd>
            </>
          )}
          {t.roundOff !== 0 && (
            <>
              <dt className="text-muted-foreground">Round off</dt>
              <dd className="text-right font-mono tabular-nums">{money(t.roundOff)}</dd>
            </>
          )}
          <dt className="mt-1 border-t pt-2 font-medium">Total</dt>
          <dd className="mt-1 border-t pt-2 text-right font-mono text-base font-semibold tabular-nums">
            ₹{money(t.total)}
          </dd>
        </dl>
      </div>
    </div>
  );
}

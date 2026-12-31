import { IconCheck, IconCopy } from "@tabler/icons-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { RATES, calc, inWords, money, toPaise } from "@/lib/gst";

const SEGMENT = "flex-1 text-muted-foreground hover:text-foreground data-pressed:text-foreground";
const CHIPS = [...RATES, 3].sort((a, b) => a - b);

export function GstCalculator() {
  const [amount, setAmount] = useState("1000");
  const [rate, setRate] = useState(18);
  const [inclusive, setInclusive] = useState(false);
  const [inter, setInter] = useState(false);
  const id = useId();
  const paise = toPaise(amount);
  const r = Number.isFinite(paise) && paise >= 0 ? calc(paise, rate, inclusive) : null;

  const rows: [string, number][] = r
    ? [
        ["Amount before GST", r.base],
        ...(inter
          ? ([[`IGST ${rate}%`, r.tax]] as [string, number][])
          : ([
              [`CGST ${rate / 2}%`, r.cgst],
              [`SGST ${rate / 2}%`, r.sgst],
            ] as [string, number][])),
        ["Total GST", r.tax],
      ]
    : [];

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Card>
        <CardContent>
          <FieldGroup>
            <Field data-invalid={r ? undefined : true}>
              <FieldLabel htmlFor={`${id}-amount`}>Amount</FieldLabel>
              <InputGroup className="h-12">
                <InputGroupAddon>
                  <InputGroupText className="text-lg">₹</InputGroupText>
                </InputGroupAddon>
                <InputGroupInput
                  id={`${id}-amount`}
                  inputMode="decimal"
                  autoFocus
                  className="font-mono text-xl! tabular-nums"
                  aria-invalid={r ? undefined : true}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </InputGroup>
              {!r && <FieldError>Type an amount, like 1250 or 1,250.50.</FieldError>}
            </Field>
            <Segments
              label="This amount"
              value={inclusive ? "in" : "ex"}
              onChange={(v) => setInclusive(v === "in")}
              items={[
                ["ex", "is before GST"],
                ["in", "includes GST"],
              ]}
            />
            <Field>
              <FieldLabel id={`${id}-rate`}>GST rate</FieldLabel>
              <div className="flex gap-2">
                <ToggleGroup
                  variant="outline"
                  spacing={0}
                  className="flex-1"
                  aria-labelledby={`${id}-rate`}
                  value={CHIPS.includes(rate) ? [String(rate)] : []}
                  onValueChange={(v: string[]) => v[0] && setRate(Number(v[0]))}
                >
                  {CHIPS.map((n) => (
                    <ToggleGroupItem key={n} value={String(n)} className={`${SEGMENT} font-mono`}>
                      {n}%
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                <InputGroup className="w-24">
                  <InputGroupInput
                    aria-label="Other GST rate"
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    placeholder="Other"
                    className="font-mono"
                    value={CHIPS.includes(rate) ? "" : rate}
                    onChange={(e) => setRate(Math.min(100, Number(e.target.value) || 0))}
                  />
                  <InputGroupAddon align="inline-end">%</InputGroupAddon>
                </InputGroup>
              </div>
            </Field>
            <Segments
              label="Supply"
              value={inter ? "inter" : "intra"}
              onChange={(v) => setInter(v === "inter")}
              items={[
                ["intra", "Same state"],
                ["inter", "Other state"],
              ]}
            />
          </FieldGroup>
        </CardContent>
      </Card>

      <Card aria-live="polite">
        <CardHeader>
          <CardDescription>{inclusive ? "Amount before GST" : "Amount with GST"}</CardDescription>
          <CardTitle className="font-mono text-3xl tabular-nums">
            {r ? `₹${money(inclusive ? r.base : r.total)}` : "—"}
          </CardTitle>
          {r && <CardDescription>{inWords(inclusive ? r.base : r.total)}</CardDescription>}
        </CardHeader>
        {r && (
          <CardContent>
            <dl className="divide-y rounded-lg border">
              {[...rows, ["Amount with GST", r.total] as [string, number]].map(([k, v]) => (
                <div key={k} className="flex items-center gap-3 py-1.5 pr-1.5 pl-3">
                  <dt className="flex-1 text-sm text-muted-foreground">{k}</dt>
                  <dd className="font-mono text-sm tabular-nums">₹{money(v)}</dd>
                  <Copy label={k} value={(v / 100).toFixed(2)} />
                </div>
              ))}
            </dl>
          </CardContent>
        )}
      </Card>
    </div>
  );
}

function Copy({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false);
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Copy ${label}`}
            onClick={async () => {
              await navigator.clipboard.writeText(value);
              setDone(true);
              setTimeout(() => setDone(false), 1200);
            }}
          />
        }
      >
        {done ? <IconCheck /> : <IconCopy />}
      </TooltipTrigger>
      <TooltipContent>{done ? "Copied" : "Copy"}</TooltipContent>
    </Tooltip>
  );
}

function Segments({
  label,
  value,
  onChange,
  items,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  items: [string, string][];
}) {
  const id = useId();
  return (
    <Field>
      <FieldLabel id={id}>{label}</FieldLabel>
      <ToggleGroup
        variant="outline"
        spacing={0}
        className="w-full"
        aria-labelledby={id}
        value={[value]}
        onValueChange={(v: string[]) => v[0] && onChange(v[0])}
      >
        {items.map(([v, text]) => (
          <ToggleGroupItem key={v} value={v} className={SEGMENT}>
            {text}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Field>
  );
}

import { IconPhoto, IconX } from "@tabler/icons-react";
import { type ComponentProps, type ReactNode, useId, useState } from "react";

import {
  Autocomplete,
  AutocompleteContent,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
} from "@/components/ui/autocomplete";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { STATES } from "@/lib/gst";
import { cn } from "@/lib/utils";

const STATE_LIST = Object.entries(STATES).sort();

/** Label, control, then a hint or an error. `children` gets the control's id. */
export function Labelled({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <Field className={cn("gap-1.5", className)} data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children(id)}
      {error ? (
        <FieldError>{error}</FieldError>
      ) : (
        hint && <FieldDescription>{hint}</FieldDescription>
      )}
    </Field>
  );
}

export function TextField({
  label,
  hint,
  error,
  className,
  onValue,
  ...props
}: { label: string; hint?: ReactNode; error?: string; onValue: (v: string) => void } & Omit<
  ComponentProps<"input">,
  "onChange"
>) {
  return (
    <Labelled label={label} hint={hint} error={error} className={className}>
      {(id) => (
        <Input
          id={id}
          aria-invalid={error ? true : undefined}
          onChange={(e) => onValue(e.target.value)}
          {...props}
        />
      )}
    </Labelled>
  );
}

export function AreaField({
  label,
  hint,
  className,
  onValue,
  ...props
}: { label: string; hint?: ReactNode; onValue: (v: string) => void } & Omit<
  ComponentProps<"textarea">,
  "onChange"
>) {
  return (
    <Labelled label={label} hint={hint} className={className}>
      {(id) => (
        <Textarea
          id={id}
          rows={2}
          className="min-h-0 resize-none"
          onChange={(e) => onValue(e.target.value)}
          {...props}
        />
      )}
    </Labelled>
  );
}

export function StateSelect({
  value,
  onValue,
  empty = "Choose a state",
  ...props
}: {
  value: string;
  onValue: (code: string) => void;
  empty?: string;
} & Omit<ComponentProps<typeof NativeSelect>, "value" | "onChange">) {
  return (
    <NativeSelect
      className="w-full"
      value={value}
      onChange={(e) => onValue(e.target.value)}
      {...props}
    >
      <NativeSelectOption value="">{empty}</NativeSelectOption>
      {STATE_LIST.map(([code, name]) => (
        <NativeSelectOption key={code} value={code}>
          {name} ({code})
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

export function StateField({
  label,
  className,
  ...props
}: { label: string; className?: string } & ComponentProps<typeof StateSelect>) {
  return (
    <Labelled label={label} className={className}>
      {(id) => <StateSelect id={id} {...props} />}
    </Labelled>
  );
}

/** Free text, with saved entries offered as you type; picking one calls `onPick`. */
export function Suggest<T extends { id: number }>({
  value,
  onValue,
  items,
  label,
  detail,
  onPick,
  ...props
}: {
  value: string;
  onValue: (v: string) => void;
  items: T[] | undefined;
  label: (item: T) => string;
  detail?: (item: T) => string;
  onPick: (item: T) => void;
} & Omit<ComponentProps<typeof AutocompleteInput>, "value" | "onChange">) {
  const [open, setOpen] = useState(false);
  // Open only with something to offer: an open popup hides the rest of the page from screen readers.
  const q = value.trim().toLowerCase();
  const offers = (items ?? []).some((it) => {
    const l = label(it).toLowerCase();
    return l.includes(q) && l !== q;
  });
  return (
    <Autocomplete
      open={open && offers}
      onOpenChange={setOpen}
      items={items ?? []}
      value={value}
      itemToStringValue={label}
      onValueChange={(v) => {
        onValue(v);
        const found = items?.find((it) => label(it) === v);
        if (found) onPick(found);
      }}
    >
      <AutocompleteInput {...props} />
      <AutocompleteContent>
        <AutocompleteList>
          {(item: T) => (
            <AutocompleteItem key={item.id} value={item}>
              <span className="truncate">{label(item)}</span>
              {detail && (
                <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
                  {detail(item)}
                </span>
              )}
            </AutocompleteItem>
          )}
        </AutocompleteList>
      </AutocompleteContent>
    </Autocomplete>
  );
}

/** Image as a data URL: it goes into the PDF and the JSON backup as it is. */
export function ImageField({
  label,
  value,
  onValue,
}: {
  label: string;
  value: string;
  onValue: (v: string) => void;
}) {
  return (
    <Labelled label={label} hint="PNG or JPG, up to 1 MB.">
      {(id) => (
        <div className="flex items-center gap-3">
          <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted/40">
            {value ? (
              <img src={value} alt="" className="size-full object-contain p-1" />
            ) : (
              <IconPhoto className="size-5 text-muted-foreground" />
            )}
          </div>
          <Button variant="outline" size="sm" nativeButton={false} render={<label htmlFor={id} />}>
            {value ? "Replace" : "Upload"}
          </Button>
          <input
            id={id}
            type="file"
            accept="image/png,image/jpeg"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              if (file.size > 1024 ** 2)
                return alert("That image is over 1 MB. Pick a smaller one.");
              const reader = new FileReader();
              reader.onload = () => onValue(String(reader.result));
              reader.readAsDataURL(file);
            }}
          />
          {value && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onValue("")}
              aria-label={`Remove ${label}`}
            >
              <IconX />
            </Button>
          )}
        </div>
      )}
    </Labelled>
  );
}

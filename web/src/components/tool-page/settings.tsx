import { IconFiles, IconHash, IconTypography, type TablerIcon } from "@tabler/icons-react";
import { type ComponentProps, type ReactNode, useId } from "react";

import { type Form, mismatch } from "./form";
import { PasswordInput } from "@/components/password-input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import type { Slug } from "@/tools";

// Muted until picked, like the segmented controls on warpdrop and warpstash.
const SEGMENT =
  "font-mono text-xs text-muted-foreground hover:text-foreground data-pressed:text-foreground";

/** One setting: what it does, with its control underneath, sized for the side panel. */
function Row({
  label,
  hint,
  error,
  htmlFor,
  labelId,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  htmlFor?: string;
  labelId?: string;
  children: ReactNode;
}) {
  return (
    <Item variant="outline">
      <ItemContent className="min-w-48">
        <ItemTitle>
          <label htmlFor={htmlFor} id={labelId}>
            {label}
          </label>
        </ItemTitle>
        {hint && <ItemDescription>{hint}</ItemDescription>}
        {error && (
          <ItemDescription className="text-destructive" role="alert">
            {error}
          </ItemDescription>
        )}
      </ItemContent>
      <ItemActions className="w-full min-w-0">{children}</ItemActions>
    </Item>
  );
}

function Choice({
  label,
  hint,
  value,
  onChange,
  items,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  items: [value: string, label: string][];
}) {
  const id = useId();
  return (
    <Row label={label} hint={hint} labelId={id}>
      <ToggleGroup
        variant="outline"
        spacing={0}
        value={[value]}
        onValueChange={(v: string[]) => v[0] && onChange(v[0])}
        aria-labelledby={id}
        className="w-full"
      >
        {items.map(([v, text]) => (
          <ToggleGroupItem key={v} value={v} className={cn(SEGMENT, "flex-1")}>
            {text}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Row>
  );
}

function Text({
  label,
  hint,
  error,
  icon: Icon,
  type,
  ...props
}: { label: string; hint?: string; error?: string; icon?: TablerIcon } & ComponentProps<
  typeof InputGroupInput
>) {
  const invalid = error ? true : undefined;
  return (
    <Row label={label} hint={hint} error={error} htmlFor={props.id}>
      {type === "password" ? (
        <PasswordInput aria-invalid={invalid} {...props} />
      ) : (
        <InputGroup>
          {Icon && (
            <InputGroupAddon>
              <Icon />
            </InputGroupAddon>
          )}
          <InputGroupInput type={type} aria-invalid={invalid} className="font-mono" {...props} />
        </InputGroup>
      )}
    </Row>
  );
}

const POSITIONS = [
  ["top-left", "Top left"],
  ["top-center", "Top center"],
  ["top-right", "Top right"],
  ["bottom-left", "Bottom left"],
  ["bottom-center", "Bottom center"],
  ["bottom-right", "Bottom right"],
] as const;

/** Where the number goes, picked on a little page rather than from six words. */
function Position({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <Row label="Position" hint={POSITIONS.find(([v]) => v === value)?.[1]} labelId={id}>
      <ToggleGroup
        spacing={1}
        value={[value]}
        onValueChange={(v: string[]) => v[0] && onChange(v[0])}
        aria-labelledby={id}
        className="grid h-28 w-20 grid-cols-3 content-between rounded-md border bg-background p-1 shadow-xs"
      >
        {POSITIONS.map(([v, text]) => (
          <ToggleGroupItem
            key={v}
            value={v}
            size="sm"
            aria-label={text}
            className={cn(
              SEGMENT,
              "h-5 min-w-0 px-0 text-[10px] data-pressed:bg-foreground data-pressed:text-background",
            )}
          >
            1
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Row>
  );
}

const HINTS = {
  each: { one: "The pages you pick, as one PDF.", each: "Every page as its own PDF." },
  level: {
    light: "Images stay sharp, up to 2600 px.",
    balanced: "Good for sharing, images up to 1800 px.",
    strong: "Smallest file, images up to 1200 px.",
  },
  format: { jpeg: "Smaller files, fine for photos.", png: "Lossless, best for text and line art." },
  dpi: {
    "72": "Small, for quick previews.",
    "150": "Sharp on screens.",
    "300": "Print quality, large files.",
  },
  size: {
    fit: "Each page takes its image's size.",
    a4: "Images are scaled to fit; wide ones get a landscape page.",
    letter: "Images are scaled to fit; wide ones get a landscape page.",
  },
  angle: { diagonal: "Corner to corner across each page.", straight: "Level across each page." },
  total: { no: "Just the page number.", yes: "The number and the page count." },
} as Record<string, Record<string, string>>;

export function fields(slug: Slug, f: Form, set: (patch: Partial<Form>) => void): ReactNode {
  const ranges = (
    <Text
      id="ranges"
      label="Pages"
      icon={IconFiles}
      placeholder="all"
      hint="For example 1-3, 5, 8-, or click pages in the preview. Empty means every page."
      value={f.ranges}
      onChange={(e) => set({ ranges: e.target.value })}
    />
  );
  switch (slug) {
    case "remove-pages":
      return (
        <Text
          id="ranges"
          label="Pages to remove"
          icon={IconFiles}
          placeholder="2, 5-7"
          hint="For example 2, 5-7, 10-, or click pages in the preview. Every other page is kept."
          value={f.ranges}
          onChange={(e) => set({ ranges: e.target.value })}
        />
      );
    case "replace-pages":
      return (
        <>
          <Text
            id="ranges"
            label="Pages to replace"
            icon={IconFiles}
            placeholder="2, 5-7"
            hint="For example 2, 5-7, 10-, or click pages in the preview."
            value={f.ranges}
            onChange={(e) => set({ ranges: e.target.value })}
          />
          <Text
            id="source"
            label="Pages to put in"
            icon={IconFiles}
            placeholder="all"
            hint="From the second PDF, one for each page replaced, in order. Empty means every page."
            value={f.source}
            onChange={(e) => set({ source: e.target.value })}
          />
        </>
      );
    case "split-pdf":
      return (
        <>
          {ranges}
          <Choice
            label="Save as"
            hint={HINTS.each![f.each]}
            value={f.each}
            onChange={(each) => set({ each })}
            items={[
              ["one", "one PDF"],
              ["each", "per page"],
            ]}
          />
        </>
      );
    case "rotate-pdf":
      return (
        <>
          <Choice
            label="Turn"
            hint="Every chosen page turns the same way."
            value={f.turns}
            onChange={(turns) => set({ turns })}
            items={[
              ["3", "90° left"],
              ["1", "90° right"],
              ["2", "180°"],
            ]}
          />
          {ranges}
        </>
      );
    case "compress-pdf":
      return (
        <Choice
          label="Compression"
          hint={HINTS.level![f.level]}
          value={f.level}
          onChange={(level) => set({ level })}
          items={[
            ["light", "light"],
            ["balanced", "balanced"],
            ["strong", "strong"],
          ]}
        />
      );
    case "pdf-to-jpg":
      return (
        <>
          <Choice
            label="Format"
            hint={HINTS.format![f.format]}
            value={f.format}
            onChange={(format) => set({ format })}
            items={[
              ["jpeg", "JPG"],
              ["png", "PNG"],
            ]}
          />
          <Choice
            label="Resolution"
            hint={HINTS.dpi![f.dpi]}
            value={f.dpi}
            onChange={(dpi) => set({ dpi })}
            items={[
              ["72", "72 dpi"],
              ["150", "150 dpi"],
              ["300", "300 dpi"],
            ]}
          />
          {ranges}
        </>
      );
    case "jpg-to-pdf":
      return (
        <Choice
          label="Page size"
          hint={HINTS.size![f.size]}
          value={f.size}
          onChange={(size) => set({ size })}
          items={[
            ["fit", "image"],
            ["a4", "A4"],
            ["letter", "Letter"],
          ]}
        />
      );
    case "protect-pdf":
      return (
        <>
          <Text
            id="password"
            label="Password"
            type="password"
            autoComplete="new-password"
            hint="There is no way to recover it, so keep it somewhere safe."
            value={f.password}
            onChange={(e) => set({ password: e.target.value })}
          />
          <Text
            id="confirm"
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            hint="Type it again, to rule out a typo."
            error={mismatch(f) ? "The passwords don't match." : undefined}
            value={f.confirm}
            onChange={(e) => set({ confirm: e.target.value })}
          />
        </>
      );
    case "unlock-pdf":
      return (
        <Text
          id="password"
          label="Password"
          type="password"
          autoComplete="off"
          hint="The one you type to open it."
          value={f.password}
          onChange={(e) => set({ password: e.target.value })}
        />
      );
    case "watermark-pdf":
      return (
        <>
          <Text
            id="text"
            label="Text"
            icon={IconTypography}
            hint="Latin letters, numbers and punctuation."
            value={f.text}
            onChange={(e) => set({ text: e.target.value })}
          />
          <Choice
            label="Direction"
            hint={HINTS.angle![f.angle]}
            value={f.angle}
            onChange={(angle) => set({ angle })}
            items={[
              ["diagonal", "diagonal"],
              ["straight", "straight"],
            ]}
          />
          <Row label="Opacity" hint="How strongly it shows over the page." labelId="opacity-label">
            <div className="flex w-full items-center gap-3">
              <Slider
                aria-labelledby="opacity-label"
                min={5}
                max={100}
                step={5}
                value={[Number(f.opacity)]}
                onValueChange={(v) => set({ opacity: String(Array.isArray(v) ? v[0] : v) })}
              />
              <span className="w-9 shrink-0 text-right font-mono text-xs text-muted-foreground tabular-nums">
                {f.opacity}%
              </span>
            </div>
          </Row>
        </>
      );
    case "add-page-numbers":
      return (
        <>
          <Position value={f.position} onChange={(position) => set({ position })} />
          <Choice
            label="Style"
            hint={HINTS.total![f.total]}
            value={f.total}
            onChange={(total) => set({ total })}
            items={[
              ["no", "1"],
              ["yes", "1 / 12"],
            ]}
          />
          <Text
            id="start"
            label="First number"
            icon={IconHash}
            hint="Where counting starts."
            type="number"
            min={0}
            value={f.start}
            onChange={(e) => set({ start: e.target.value })}
          />
        </>
      );
    default:
      return null;
  }
}

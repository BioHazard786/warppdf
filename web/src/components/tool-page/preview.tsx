import {
  IconChevronLeft,
  IconChevronRight,
  IconLock,
  IconPlus,
  IconZoomIn,
} from "@tabler/icons-react";
import { type ReactNode, useState } from "react";

import type { Item } from "./files";
import type { Form } from "./form";
import { GRID } from "@/components/page-grid";
import { Section } from "@/components/section";
import { Paper, Thumb, useThumbnails } from "@/components/thumbs";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { parseRanges, toRanges } from "@/engine/ranges";
import { cn } from "@/lib/utils";
import type { Slug } from "@/tools";

/** Dashed stand-in for the previews while there is nothing to show yet. */
function Blank({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="flex min-h-56 flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center text-sm text-balance text-muted-foreground [&_svg]:size-4"
    >
      {children}
    </div>
  );
}

export const Waiting = ({ item }: { item: Item }) => (
  <Blank>
    {item.status === "checking" ? (
      <>
        <Spinner /> Checking the file…
      </>
    ) : (
      <>
        <IconLock /> Unlock the file to see its pages.
      </>
    )}
  </Blank>
);

// Picking pages reads best as a grid; tools that change every page get big pages to read them by.
const RANGED: Slug[] = ["split-pdf", "rotate-pdf", "pdf-to-jpg", "remove-pages", "replace-pages"];
export const BIG: Slug[] = [
  "pdf-to-text",
  "flatten-pdf",
  "repair-pdf",
  "remove-metadata",
  "watermark-pdf",
  "add-page-numbers",
  "compress-pdf",
  "protect-pdf",
  "unlock-pdf",
];
const FIRST = 5; // big pages drawn up front; the rest on request
const INK = { fontFamily: "Helvetica, Arial, sans-serif" };

/** One page drawn large, showing its thumbnail until then. */
function Large({
  item,
  index,
  ...props
}: {
  item: Item;
  index: number;
  src: string;
  turns: number;
}) {
  const { urls } = useThumbnails(item.file, item.password, { start: index, limit: 1, size: 1600 });
  return (
    // Kept under the screen's height, so a tall page leaves room for the buttons.
    <div className="mx-auto w-full max-w-[65svh]">
      <Thumb {...props} src={urls?.[0] ?? props.src} alt={`Page ${index + 1}`} />
    </div>
  );
}

/** The file's pages, showing what the options will do: picked pages, turns, the stamp. */
export function PagePreview({
  title = "Preview",
  item,
  slug,
  form,
  disabled,
  onRanges,
}: {
  title?: string;
  item: Item;
  slug: Slug;
  form: Form;
  disabled: boolean;
  /** Clicking pages rewrites the Pages field. */
  onRanges: (ranges: string) => void;
}) {
  const big = BIG.includes(slug);
  // Both take the picked pages out; Replace pages puts others in their place.
  const verb = slug === "replace-pages" ? "replace" : "remove";
  const remove = slug === "remove-pages" || slug === "replace-pages";
  const [limit, setLimit] = useState(FIRST);
  const [zoom, setZoom] = useState<number | null>(null);
  const thumbs = useThumbnails(
    item.status === "ok" ? item.file : undefined,
    item.password,
    big ? { limit, size: 1200 } : {},
  );
  const { urls, count = 0 } = thumbs;
  // The pages the Pages field names; none while what is typed doesn't read as pages yet.
  let typed: Set<number> | undefined;
  if (urls && RANGED.includes(slug))
    try {
      // Empty means every page, except in Remove and Replace pages, where it means none go.
      typed = new Set(remove && !form.ranges.trim() ? [] : parseRanges(form.ranges, count));
    } catch {
      // a range still being typed; the run explains what is wrong with it
    }
  // Lit pages are the ones the tool works on; in Remove and Replace pages, the ones that stay.
  const lit = (i: number) => !typed || typed.has(i) !== remove;
  const pick = (i: number) => {
    const next = new Set(typed ?? (remove ? [] : [...Array(count).keys()]));
    if (!next.delete(i)) next.add(i);
    // An empty field means every page, so the last page can't be left out this way.
    if (!remove && !next.size) return;
    onRanges(!remove && next.size === count ? "" : toRanges(next));
  };
  const turns = (i: number) => (slug === "rotate-pdf" && lit(i) ? Number(form.turns) : 0);
  const text = form.text.trim();
  const start = Number(form.start);
  const [edge, side] = form.position.split("-");

  // What the engine will stamp, at its size: see watermark() and pageNumbers() in engine/pdfium.ts.
  const overlay = (i: number) =>
    slug === "watermark-pdf" && text
      ? (w: number, h: number) => {
          const diagonal = form.angle === "diagonal";
          const run = diagonal ? Math.hypot(w, h) : w;
          // Helvetica guessed at 0.6 em a letter.
          const size = Math.min((run * 0.7) / (text.length * 0.6), h * 0.3);
          const angle = diagonal ? (Math.atan2(h, w) * 180) / Math.PI : 0;
          return (
            <text
              x={w / 2}
              y={h / 2}
              fontSize={size}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#808080"
              fillOpacity={Number(form.opacity) / 100}
              transform={`rotate(${-angle} ${w / 2} ${h / 2})`}
              style={INK}
            >
              {text}
            </text>
          );
        }
      : slug === "add-page-numbers"
        ? (w: number, h: number) => (
            <text
              x={side === "left" ? 28 : side === "right" ? w - 28 : w / 2}
              y={edge === "top" ? 28 + 8 : h - 28}
              fontSize={11}
              textAnchor={side === "left" ? "start" : side === "right" ? "end" : "middle"}
              style={INK}
            >
              {start + i}
              {form.total === "yes" && ` / ${start + count - 1}`}
            </text>
          )
        : undefined;

  const loadingMore = !!urls && urls.length < Math.min(limit, count);
  const aside =
    urls &&
    (urls.length < count
      ? `showing ${urls.length} of ${count} pages`
      : `${count} page${count === 1 ? "" : "s"}`);

  return (
    <Section title={title} aside={aside}>
      {item.status !== "ok" ? (
        <Waiting item={item} />
      ) : thumbs.error ? (
        <Blank>
          {slug === "unlock-pdf" ? (
            <>
              <IconLock /> Its pages show once it is unlocked.
            </>
          ) : slug === "repair-pdf" ? (
            "It's too damaged to preview. Repair may still work."
          ) : (
            thumbs.error
          )}
        </Blank>
      ) : !urls ? (
        <Blank>
          <Spinner /> Drawing page previews…
          {thumbs.total > 0 && (
            <span className="font-mono text-xs tabular-nums">
              {thumbs.done} / {thumbs.total}
            </span>
          )}
        </Blank>
      ) : big ? (
        <>
          <ol className="flex flex-col gap-6">
            {urls.map((url, i) => (
              <li key={i} className="flex flex-col gap-2">
                <div className="overflow-hidden rounded-md border shadow-sm">
                  <Paper
                    src={url}
                    alt={`Preview of page ${i + 1}`}
                    points={thumbs.points?.[i]}
                    overlay={overlay(i)}
                  />
                </div>
                <span className="text-center font-mono text-xs text-muted-foreground tabular-nums">
                  {i + 1} / {count}
                </span>
              </li>
            ))}
          </ol>
          {(urls.length < count || loadingMore) && (
            <Button
              type="button"
              variant="outline"
              className="self-center font-mono"
              disabled={loadingMore}
              onClick={() => setLimit(urls.length + 10)}
            >
              {loadingMore ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <IconPlus data-icon="inline-start" />
              )}
              {loadingMore ? "drawing…" : `show ${Math.min(10, count - urls.length)} more`}
            </Button>
          )}
        </>
      ) : (
        <>
          <ul className={GRID}>
            {urls.map((url, i) => {
              const on = lit(i);
              return (
                <li key={i} className="relative min-w-0">
                  <button
                    type="button"
                    disabled={disabled}
                    aria-pressed={remove ? !on : on}
                    aria-label={`${remove ? verb : "Include"} page ${i + 1}`}
                    onClick={() => pick(i)}
                    className={cn(
                      "flex w-full min-w-0 flex-col gap-1.5 rounded-xl border bg-card p-2 transition-[opacity,border-color] outline-none hover:border-ring focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none",
                      !on && "opacity-40",
                    )}
                  >
                    <Thumb src={url} alt="" turns={turns(i)} />
                    <span className="text-center font-mono text-xs text-muted-foreground tabular-nums">
                      {i + 1}
                      {remove && !on && ` · ${verb}d`}
                    </span>
                  </button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon-xs"
                    className="absolute top-3 right-3 shadow-sm"
                    aria-label={`View page ${i + 1} larger`}
                    onClick={() => setZoom(i)}
                  >
                    <IconZoomIn />
                  </Button>
                </li>
              );
            })}
          </ul>
          {!disabled && (
            <p className="text-xs text-muted-foreground">
              {remove
                ? `Click the pages to ${verb}, or type them in Options.`
                : "Click a page to leave it out, or type the pages in Options."}
            </p>
          )}
          {zoom !== null && (
            <Dialog open onOpenChange={(open) => !open && setZoom(null)}>
              <DialogContent
                className="sm:max-w-2xl"
                onKeyDown={(e) => {
                  if (e.key === "ArrowLeft" && zoom > 0) setZoom(zoom - 1);
                  if (e.key === "ArrowRight" && zoom < urls.length - 1) setZoom(zoom + 1);
                }}
              >
                <DialogTitle className="font-mono tabular-nums">
                  Page {zoom + 1} / {count}
                  {remove && !lit(zoom) && ` · ${verb}d`}
                </DialogTitle>
                <Large key={zoom} item={item} index={zoom} src={urls[zoom]!} turns={turns(zoom)} />
                <div className="flex items-center justify-between gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    disabled={zoom === 0}
                    onClick={() => setZoom(zoom - 1)}
                    aria-label="Previous page"
                  >
                    <IconChevronLeft />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="font-mono"
                    disabled={disabled}
                    onClick={() => pick(zoom)}
                  >
                    {remove
                      ? lit(zoom)
                        ? `${verb} this page`
                        : "keep this page"
                      : lit(zoom)
                        ? "leave this page out"
                        : "include this page"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    disabled={zoom === urls.length - 1}
                    onClick={() => setZoom(zoom + 1)}
                    aria-label="Next page"
                  >
                    <IconChevronRight />
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </>
      )}
    </Section>
  );
}

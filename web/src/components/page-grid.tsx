import { IconArrowLeft, IconArrowRight, IconRotateClockwise, IconTrash } from "@tabler/icons-react";
import { useEffect } from "react";

import { Thumb, move, useSortable, useThumbnails } from "@/components/thumbs";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export type PageItem = { index: number; rotate: number };

// Shared by every tile grid: the tile lifts while dragged, the drop target gets a ring.
export const TILE =
  "flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-2 transition-[opacity,box-shadow] data-dragging:opacity-40 data-over:ring-2 data-over:ring-ring [&[draggable=true]]:cursor-grab [&[draggable=true]]:active:cursor-grabbing";
export const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4";

/** Page thumbnails that can be dragged, or moved with the buttons on touch and keyboard. */
export function PageGrid({
  file,
  password,
  pages,
  onChange,
  onError,
  disabled,
}: {
  file: File;
  password: string;
  pages: PageItem[] | null;
  onChange: (pages: PageItem[]) => void;
  onError: (message: string) => void;
  disabled: boolean;
}) {
  const thumbs = useThumbnails(file, password);
  const sortable = useSortable(pages ?? [], onChange, disabled);

  useEffect(() => {
    if (thumbs.urls) onChange(thumbs.urls.map((_, index) => ({ index, rotate: 0 })));
    if (thumbs.error) onError(thumbs.error);
  }, [thumbs.urls, thumbs.error, onChange, onError]);

  if (!pages || !thumbs.urls)
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
        <Spinner /> Drawing page previews…{" "}
        {thumbs.total > 0 && (
          <span className="font-mono text-xs tabular-nums">
            {thumbs.done} / {thumbs.total}
          </span>
        )}
      </p>
    );

  return (
    <ul className={GRID}>
      {pages.map((page, position) => {
        const label = `page ${page.index + 1}`;
        return (
          <li key={page.index} {...sortable(position)} className={TILE}>
            <Thumb src={thumbs.urls![page.index]} alt={`Preview of ${label}`} turns={page.rotate} />
            <div className="flex items-center justify-between">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={disabled || position === 0}
                onClick={() => onChange(move(pages, position, position - 1))}
                aria-label={`Move ${label} earlier`}
              >
                <IconArrowLeft />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={disabled}
                onClick={() =>
                  onChange(pages.map((p) => (p === page ? { ...p, rotate: p.rotate + 1 } : p)))
                }
                aria-label={`Rotate ${label}`}
              >
                <IconRotateClockwise />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={disabled || pages.length === 1}
                onClick={() => onChange(pages.filter((p) => p !== page))}
                aria-label={`Delete ${label}`}
              >
                <IconTrash />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={disabled || position === pages.length - 1}
                onClick={() => onChange(move(pages, position, position + 1))}
                aria-label={`Move ${label} later`}
              >
                <IconArrowRight />
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

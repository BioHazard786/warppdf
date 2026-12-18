import { type DragEvent, type ReactNode, useEffect, useState } from "react";

import { runJob } from "@/engine/client";
import { cn } from "@/lib/utils";

export function move<T>(items: T[], from: number, to: number): T[] {
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** Drag to reorder: spread `props(position)` on each item. Buttons stay the way for touch and keyboard. */
export function useSortable<T>(items: T[], onChange: (items: T[]) => void, disabled: boolean) {
  const [from, setFrom] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const reset = () => {
    setFrom(null);
    setOver(null);
  };
  return (position: number) => ({
    draggable: !disabled,
    "data-dragging": from === position || undefined,
    "data-over": (from !== null && from !== position && over === position) || undefined,
    onDragStart: (e: DragEvent) => {
      setFrom(position);
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", ""); // Firefox starts no drag without data
    },
    onDragEnd: reset,
    onDragOver: (e: DragEvent) => {
      if (from === null) return;
      e.preventDefault();
      setOver(position);
    },
    onDrop: (e: DragEvent) => {
      if (from === null) return;
      e.preventDefault(); // tells the window's file drop handler this one is taken
      if (from !== position) onChange(move(items, from, position));
      reset();
    },
  });
}

// One thumbnail job at a time: each loads the PDF engine and the whole file into its own worker.
let queue: Promise<unknown> = Promise.resolve();

type Thumbs = {
  urls?: string[];
  /** Each page's longer side in points, to draw overlays at their true size. */
  points?: number[];
  count?: number;
  error?: string;
  done: number;
  total: number;
};

/** JPEG previews of `limit` pages from page `start`, `size` px on the long side, as blob URLs revoked when no longer shown. */
export function useThumbnails(
  file: File | undefined,
  password: string,
  { start, limit, size }: { start?: number; limit?: number; size?: number } = {},
): Thumbs {
  const [state, setState] = useState<Thumbs>({ done: 0, total: 0 });
  useEffect(() => {
    if (!file) return;
    const abort = new AbortController();
    let urls: string[] = [];
    setState((s) => ({ ...s, done: 0, total: 0 })); // keeps the pages shown so far while more render
    const job = queue.then(() =>
      runJob(
        { op: "thumbnails", start, limit, size, files: [file], passwords: [password] },
        abort.signal,
        (done, total) => setState((s) => ({ ...s, done, total })),
      ),
    );
    queue = job.catch(() => {});
    job.then(
      (outputs) => {
        if (abort.signal.aborted) return;
        urls = outputs.map((o) =>
          URL.createObjectURL(new Blob([o.bytes as BlobPart], { type: "image/jpeg" })),
        );
        setState({
          urls,
          points: outputs.map((o) => o.page!.points),
          count: outputs[0]?.page!.count,
          done: urls.length,
          total: urls.length,
        });
      },
      (error: Error) => {
        if (!abort.signal.aborted) setState({ error: error.message, done: 0, total: 0 });
      },
    );
    return () => {
      abort.abort();
      // Revoked a beat late, so the old pages stay on screen until the new ones replace them.
      setTimeout(() => urls.forEach(URL.revokeObjectURL), 60_000);
    };
  }, [file, password, start, limit, size]);
  return state;
}

/**
 * A page image at its own aspect ratio, turned by quarter turns. `overlay` draws on top in PDF
 * points (the long side is `points`, A4's 842 when unknown), so it can mirror what the engine stamps.
 */
export function Paper({
  src,
  alt,
  points = 842,
  turns = 0,
  fit,
  overlay,
  onError,
}: {
  src: string;
  alt: string;
  points?: number;
  turns?: number;
  /** Fit inside a square box, rather than taking the full width. */
  fit?: boolean;
  overlay?: (width: number, height: number) => ReactNode;
  onError?: () => void;
}) {
  const [size, setSize] = useState<[number, number]>();
  const k = size ? points / Math.max(...size) : 1;
  return (
    <div
      className={cn(
        "relative min-h-0 min-w-0 transition-transform",
        !size
          ? fit
            ? "size-full"
            : "aspect-[1/1.414] w-full"
          : !fit || size[0] > size[1]
            ? "w-full"
            : "h-full",
        size && "bg-white shadow-sm",
      )}
      style={{ aspectRatio: size && `${size[0]} / ${size[1]}`, rotate: `${turns * 90}deg` }}
    >
      <img
        src={src}
        alt={alt}
        draggable={false}
        onLoad={(e) => setSize([e.currentTarget.naturalWidth, e.currentTarget.naturalHeight])}
        onError={onError}
        className="absolute inset-0 size-full object-contain"
      />
      {size && overlay && (
        <svg
          aria-hidden
          viewBox={`0 0 ${size[0] * k} ${size[1] * k}`}
          className="absolute inset-0 size-full! overflow-hidden"
        >
          {overlay(size[0] * k, size[1] * k)}
        </svg>
      )}
    </div>
  );
}

/** A page (or image) fitted into a square tile. */
export function Thumb({
  src,
  fallback,
  ...props
}: Omit<Parameters<typeof Paper>[0], "src" | "fit"> & { src?: string; fallback?: ReactNode }) {
  const [broken, setBroken] = useState(false); // e.g. HEIC, which most browsers can't decode
  return (
    <div className="grid aspect-square grid-cols-1 grid-rows-1 place-items-center overflow-hidden rounded-lg bg-muted p-2 text-muted-foreground [&_svg]:size-6">
      {!src || broken ? (
        fallback
      ) : (
        <Paper src={src} fit onError={() => setBroken(true)} {...props} />
      )}
    </div>
  );
}

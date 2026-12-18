import { IconArrowUp } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

/** Dashed drop target; the whole thing is a <label> so it works with keyboard and screen readers too. */
export function Dropzone({
  onFiles,
  accept,
  multiple,
  title,
  hints,
}: {
  onFiles: (files: File[]) => void;
  accept: string;
  multiple: boolean;
  title: string;
  /** Short facts shown as key caps under the title, as on warpdrop. */
  hints: string[];
}) {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  // The page is prerendered: files picked before React hydrated fired a change event nobody heard.
  useEffect(() => {
    const files = [...(input.current?.files ?? [])];
    if (!files.length) return;
    input.current!.value = "";
    onFiles(files);
  }, []);
  return (
    <label
      data-over={over || undefined}
      className={cn(
        "group/drop relative flex min-h-56 cursor-pointer rounded-2xl border-2 border-dashed border-input transition-colors",
        "hover:border-ring hover:bg-muted/40 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50",
        "data-over:border-foreground data-over:bg-muted/60",
      )}
      onDragEnter={(e) => {
        e.preventDefault();
        depth.current++;
        setOver(true);
      }}
      onDragLeave={() => {
        if (--depth.current <= 0) setOver(false);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        depth.current = 0;
        setOver(false);
        const files = [...e.dataTransfer.files];
        if (files.length) onFiles(files);
      }}
    >
      <Empty>
        <EmptyHeader>
          <EmptyMedia
            variant="icon"
            className="size-11 rounded-xl transition-transform group-hover/drop:-translate-y-0.5 group-data-over/drop:-translate-y-1 group-data-over/drop:bg-foreground group-data-over/drop:text-background"
          >
            <IconArrowUp className="size-5" />
          </EmptyMedia>
          <EmptyTitle className="text-base">{over ? "Release to add" : title}</EmptyTitle>
          <EmptyDescription>or click to browse</EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex-row flex-wrap justify-center font-mono text-xs text-muted-foreground">
          {hints.map((h) => (
            <Kbd key={h}>{h}</Kbd>
          ))}
        </EmptyContent>
      </Empty>
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple={multiple}
        className="sr-only"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ""; // allow picking the same file again later
          if (files.length) onFiles(files);
        }}
      />
    </label>
  );
}

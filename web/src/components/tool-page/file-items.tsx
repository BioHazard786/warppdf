import {
  IconAlertCircle,
  IconArrowLeft,
  IconArrowRight,
  IconDownload,
  IconFileTypePdf,
  IconFileTypeTxt,
  IconPhoto,
  IconLock,
  IconRefresh,
  IconX,
} from "@tabler/icons-react";
import { type ComponentProps, type ReactNode, useState } from "react";

import { type Item, type State, kindOf, useObjectUrl } from "./files";
import { TILE } from "@/components/page-grid";
import { PasswordInput } from "@/components/password-input";
import { Thumb, useThumbnails } from "@/components/thumbs";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from "@/components/ui/attachment";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { Spinner } from "@/components/ui/spinner";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";

export function PasswordPrompt({
  item,
  note,
  stacked,
  onSubmit,
}: {
  item: Item;
  note: string;
  stacked?: boolean;
  onSubmit: (password: string) => void;
}) {
  const [value, setValue] = useState("");
  const busy = item.status === "checking";
  const submit = () => value && !busy && onSubmit(value);
  return (
    <div className="flex basis-full flex-col gap-1.5 border-t pt-2.5">
      <ButtonGroup className="w-full" orientation={stacked ? "vertical" : "horizontal"}>
        <PasswordInput
          autoComplete="off"
          autoFocus
          aria-label={`Password for ${item.file.name}`}
          aria-invalid={item.error ? true : undefined}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          // Enter here unlocks this file; it must not submit the outer tool form.
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
        />
        <Button type="button" variant="outline" disabled={!value || busy} onClick={submit}>
          {busy && <Spinner data-icon="inline-start" />}
          Unlock
        </Button>
      </ButtonGroup>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

/** The one input of a single-file tool: it also carries the job's progress and error, as in warpstash. */
export function FileRow({
  item,
  state,
  progress,
  prompt,
  onRetry,
  onRemove,
}: {
  item: Item;
  state: State;
  progress: string;
  prompt: ReactNode;
  /** Absent while the job can't be run again. */
  onRetry?: () => void;
  onRemove: () => void;
}) {
  const { file, status } = item;
  let look: "idle" | "processing" | "done" | "error" = "idle";
  let description = `PDF · ${formatBytes(file.size)}${item.password ? " · unlocked" : ""}`;
  let icon: ReactNode = null;
  if (status === "checking") {
    [look, description, icon] = ["processing", "checking…", <Spinner />];
  } else if (status === "locked") {
    [look, description, icon] = ["error", item.error ?? "password protected", <IconLock />];
  } else if (state.phase === "running") {
    [look, description, icon] = ["processing", progress, <Spinner />];
  } else if (state.phase === "done") {
    look = "done";
  } else if (state.phase === "failed") {
    [look, description, icon] = ["error", `failed · ${state.error}`, <IconAlertCircle />];
  }
  return (
    <Attachment state={look} className="w-full" title={file.name}>
      <Media file={file} image={false} icon={icon} />
      <AttachmentContent>
        <AttachmentTitle>{file.name}</AttachmentTitle>
        <AttachmentDescription
          className={cn("font-mono tabular-nums", look === "error" && "whitespace-normal")}
          role={look === "error" ? "alert" : undefined}
        >
          {description}
        </AttachmentDescription>
      </AttachmentContent>
      <AttachmentActions className="gap-1">
        {onRetry && (
          <AttachmentAction type="button" aria-label="Try again" onClick={onRetry}>
            <IconRefresh />
          </AttachmentAction>
        )}
        <AttachmentAction
          type="button"
          aria-label={state.phase === "running" ? "Cancel" : `Remove ${file.name}`}
          onClick={onRemove}
        >
          <IconX />
        </AttachmentAction>
      </AttachmentActions>
      {prompt}
    </Attachment>
  );
}

/** A file of a many-file tool: drag it, or use the arrows, to set the order. */
export function FileTile({
  item,
  index,
  count,
  image,
  running,
  prompt,
  onMove,
  onRemove,
  ...props
}: {
  item: Item;
  index: number;
  count: number;
  image: boolean;
  running: boolean;
  prompt: ReactNode;
  onMove: (to: number) => void;
  onRemove: () => void;
} & ComponentProps<"li">) {
  const { file, status } = item;
  const error = status === "locked";
  return (
    <li {...props} className={TILE}>
      <FileThumb item={item} image={image} />
      <div className="min-w-0 px-0.5">
        <p className="truncate text-sm font-medium" title={file.name}>
          {file.name}
        </p>
        <p
          className={cn(
            "truncate font-mono text-xs text-muted-foreground tabular-nums",
            error && "whitespace-normal text-destructive",
          )}
          role={error ? "alert" : undefined}
        >
          {status === "checking"
            ? "checking…"
            : error
              ? (item.error ?? "password protected")
              : `${kindOf(file)} · ${formatBytes(file.size)}${item.password ? " · unlocked" : ""}`}
        </p>
      </div>
      {!running && (
        <div className="flex items-center justify-between">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={index === 0}
            onClick={() => onMove(index - 1)}
            aria-label={`Move ${file.name} earlier`}
          >
            <IconArrowLeft />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onRemove}
            aria-label={`Remove ${file.name}`}
          >
            <IconX />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={index === count - 1}
            onClick={() => onMove(index + 1)}
            aria-label={`Move ${file.name} later`}
          >
            <IconArrowRight />
          </Button>
        </div>
      )}
      {prompt}
    </li>
  );
}

export function OutRow({
  file,
  description,
  onDownload,
}: {
  file: File;
  description: string;
  onDownload: () => void;
}) {
  return (
    <Attachment className="w-full" title={file.name}>
      <Media file={file} image={false} icon={null} />
      <AttachmentContent>
        <AttachmentTitle>{file.name}</AttachmentTitle>
        <AttachmentDescription className="font-mono tabular-nums">
          {description}
        </AttachmentDescription>
      </AttachmentContent>
      <AttachmentActions>
        <AttachmentAction type="button" aria-label={`Download ${file.name}`} onClick={onDownload}>
          <IconDownload />
        </AttachmentAction>
      </AttachmentActions>
    </Attachment>
  );
}

/** A tile's picture: the image itself, or the PDF's first page once it can be opened. */
function FileThumb({ item, image }: { item: Item; image: boolean }) {
  const url = useObjectUrl(image ? item.file : undefined);
  const ok = item.status === "ok";
  const thumbs = useThumbnails(!image && ok ? item.file : undefined, item.password, { limit: 1 });
  const src = image ? url : thumbs.urls?.[0];
  const fallback =
    item.status === "locked" ? (
      <IconLock className="text-destructive" />
    ) : !ok || (!image && !thumbs.urls && !thumbs.error) ? (
      <Spinner />
    ) : image ? (
      <IconPhoto />
    ) : (
      <IconFileTypePdf />
    );
  return <Thumb src={ok ? src : undefined} alt="" fallback={fallback} />;
}

/** One of many image results, with its own download. */
export function OutTile({ file, onDownload }: { file: File; onDownload: () => void }) {
  const url = useObjectUrl(file);
  return (
    <li className={TILE}>
      <Thumb src={url} alt="" fallback={<IconPhoto />} />
      <div className="flex min-w-0 items-center gap-1 pl-0.5">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium" title={file.name}>
            {file.name}
          </p>
          <p className="font-mono text-xs text-muted-foreground tabular-nums">
            {formatBytes(file.size)}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Download ${file.name}`}
          onClick={onDownload}
        >
          <IconDownload />
        </Button>
      </div>
    </li>
  );
}

function Media({ file, image, icon }: { file: File; image: boolean; icon: ReactNode }) {
  const url = useObjectUrl(image ? file : undefined);
  const [broken, setBroken] = useState(false); // e.g. HEIC, which most browsers can't decode
  if (icon) return <AttachmentMedia>{icon}</AttachmentMedia>;
  if (url && !broken)
    return (
      <AttachmentMedia variant="image">
        <img src={url} alt="" onError={() => setBroken(true)} />
      </AttachmentMedia>
    );
  return (
    <AttachmentMedia>
      {image ? (
        <IconPhoto />
      ) : file.type === "text/plain" ? (
        <IconFileTypeTxt />
      ) : (
        <IconFileTypePdf />
      )}
    </AttachmentMedia>
  );
}

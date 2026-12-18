import { IconDownload, IconTrash } from "@tabler/icons-react";
import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { type ReactNode, useState } from "react";

import { Section } from "@/components/section";
import { ContinueMenu } from "@/components/tool-page/continue-menu";
import { download } from "@/components/tool-page/files";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Switch } from "@/components/ui/switch";
import { MAX_BYTES, clearAll, db, keep, setKeep, useKeep } from "@/lib/db";
import { formatBytes } from "@/lib/format";
import { tools } from "@/tools";

export const Route = createFileRoute("/history")({
  head: () => ({ meta: [{ title: "History · Warppdf" }] }),
  component: History,
});

const date = (ms: number) =>
  new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

function History() {
  const kept = useKeep();
  const [error, setError] = useState("");
  const [ask, setAsk] = useState<{ title: string; action: () => Promise<unknown> } | null>(null);
  const data = useLiveQuery(async () => {
    if (!keep()) return null;
    const [inputs, runs] = await Promise.all([
      db.inputs.orderBy("savedAt").reverse().toArray(),
      db.runs.orderBy("savedAt").reverse().toArray(),
    ]);
    // Results opened in a tool are listed once, under Results.
    return { inputs: inputs.flatMap(({ file, ...i }) => (file ? [{ ...i, file }] : [])), runs };
  }, [kept]);

  const attempt = (action: () => Promise<unknown>) => {
    setError("");
    action().catch((e: unknown) => {
      console.warn(e);
      setError("That didn't work. This browser may be blocking storage.");
    });
  };
  const inputs = data?.inputs ?? [];
  const runs = data?.runs ?? [];
  const size = [...inputs, ...runs].reduce((n, e) => n + e.size, 0);
  const any = inputs.length + runs.length > 0;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-10">
      <header className="flex flex-col gap-2">
        <h1 className="font-serif text-2xl tracking-tight sm:text-3xl">History</h1>
        <p className="text-sm leading-relaxed text-pretty text-muted-foreground">
          Files you used and results you made, to open or download again. They stay in this browser.
        </p>
      </header>

      <div className="flex flex-col gap-3">
        <Item variant="outline">
          <ItemContent>
            <ItemTitle id="keep-label">Keep files on this device</ItemTitle>
            <ItemDescription className="line-clamp-none" id="keep-help">
              Up to 50 files and 50 results, 1 GB in total; the oldest go first. Anyone who can use
              this browser can open them, and results made from a locked PDF are kept without its
              password.
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <Switch
              checked={kept}
              aria-labelledby="keep-label"
              aria-describedby="keep-help"
              onCheckedChange={(on) => {
                if (on || !any) attempt(() => setKeep(on));
                else
                  setAsk({
                    title: "Turn off and delete everything kept?",
                    action: () => setKeep(false),
                  });
              }}
            />
          </ItemActions>
        </Item>
        {error && (
          <p className="text-xs text-destructive" role="alert">
            {error}
          </p>
        )}
        {kept && data && (
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-xs text-muted-foreground tabular-nums">
              {count(inputs.length, "file")} · {count(runs.length, "result")} · {formatBytes(size)}{" "}
              of {formatBytes(MAX_BYTES)}
            </p>
            {any && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAsk({ title: "Delete everything kept?", action: clearAll })}
              >
                Clear all
              </Button>
            )}
          </div>
        )}
      </div>

      {kept && data && (
        <>
          <Section title="Results">
            {runs.length ? (
              <ItemGroup className="gap-2">
                {runs.map((run) => {
                  const tool = tools.find((t) => t.slug === run.tool);
                  const name = run.files.length === 1 ? run.files[0]!.name : tool?.name;
                  return (
                    <Row
                      key={run.id}
                      icon={tool && <tool.icon />}
                      title={name ?? run.tool}
                      description={[
                        tool?.name,
                        count(run.files.length, "file"),
                        formatBytes(run.size),
                        date(run.savedAt),
                      ]}
                      files={run.files}
                      onDownload={() => attempt(() => download(run.files, run.tool))}
                      onDelete={() => attempt(() => db.runs.delete(run.id))}
                    />
                  );
                })}
              </ItemGroup>
            ) : (
              <p className="text-sm text-muted-foreground">Results will show up here.</p>
            )}
          </Section>
          <Section title="Files">
            {inputs.length ? (
              <ItemGroup className="gap-2">
                {inputs.map((input) => (
                  <Row
                    key={input.id}
                    title={input.file.name}
                    description={[formatBytes(input.size), date(input.savedAt)]}
                    files={[input.file]}
                    onDelete={() => attempt(() => db.inputs.delete(input.id))}
                  />
                ))}
              </ItemGroup>
            ) : (
              <p className="text-sm text-muted-foreground">
                Files you add to a tool will show up here.
              </p>
            )}
          </Section>
        </>
      )}

      <Dialog open={ask !== null} onOpenChange={(open) => !open && setAsk(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{ask?.title}</DialogTitle>
            <DialogDescription>
              The files and results kept in this browser will be deleted. This can't be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAsk(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (ask) attempt(ask.action);
                setAsk(null);
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Row({
  icon,
  title,
  description,
  files,
  onDownload,
  onDelete,
}: {
  icon?: ReactNode;
  title: string;
  description: (string | undefined)[];
  files: File[];
  onDownload?: () => void;
  onDelete: () => void;
}) {
  return (
    <Item variant="outline" role="listitem">
      {icon && <ItemMedia variant="icon">{icon}</ItemMedia>}
      <ItemContent className="min-w-32">
        <ItemTitle className="break-all" title={title}>
          {title}
        </ItemTitle>
        <ItemDescription className="font-mono text-xs tabular-nums">
          {description.filter(Boolean).join(" · ")}
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        <ContinueMenu files={files} label="Open in" size="sm" />
        {onDownload && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Download ${title}`}
            onClick={onDownload}
          >
            <IconDownload />
          </Button>
        )}
        <Button variant="ghost" size="icon-sm" aria-label={`Delete ${title}`} onClick={onDelete}>
          <IconTrash />
        </Button>
      </ItemActions>
    </Item>
  );
}

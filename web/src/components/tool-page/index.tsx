import { IconArrowLeft, IconDownload, IconPlus } from "@tabler/icons-react";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";

import { ContinueMenu } from "./continue-menu";
import { FileRow, FileTile, OutRow, OutTile, PasswordPrompt } from "./file-items";
import { type Item, type State, SHOWN, TYPES, download, fits, kindOf, takeHandoff } from "./files";
import { ACTIONS, type Form, initial, options } from "./form";
import { BIG, PagePreview, Waiting } from "./preview";
import { RecentFiles } from "./recent";
import { fields } from "./settings";
import { Dropzone } from "@/components/dropzone";
import { GRID, type PageItem, PageGrid } from "@/components/page-grid";
import { Section } from "@/components/section";
import { move, useSortable } from "@/components/thumbs";
import { Button } from "@/components/ui/button";
import { ItemGroup } from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import { runJob } from "@/engine/client";
import { Locked } from "@/engine/types";
import { dropDraft, loadDraft, saveDraft, saveInputs, saveRun, useKeep } from "@/lib/db";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Slug } from "@/tools";

export function ToolPage({ slug }: { slug: Slug }) {
  const images = slug === "jpg-to-pdf";
  const many = images || slug === "merge-pdf";
  // Replace pages: files[0] is the PDF to change, files[1] the one its new pages come from.
  const pair = slug === "replace-pages";
  // Unlock PDF takes the password in its options, and images can't be encrypted.
  const probes = !images && slug !== "unlock-pdf";
  const [files, setFiles] = useState<Item[]>([]);
  const [form, setForm] = useState(initial);
  const [pages, setPages] = useState<PageItem[] | null>(null);
  const [state, setState] = useState<State>({ phase: "idle" });
  const [keepError, setKeepError] = useState("");
  const kept = useKeep();
  // A draft's page order, held until the thumbnails have loaded and PageGrid reports its pages.
  const restoredPages = useRef<PageItem[] | null>(null);
  const mounted = useRef(false);
  const nextId = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const running = state.phase === "running";
  const sortable = useSortable(files, change, running);

  const onError = useCallback((error: string) => setState({ phase: "failed", error }), []);
  // Changing the pages after a run makes its result stale.
  const onPages = useCallback((next: PageItem[]) => {
    const saved = restoredPages.current;
    restoredPages.current = null;
    setPages(saved?.length && saved.every((p) => p.index < next.length) ? saved : next);
    setState((s) => (s.phase === "done" ? { phase: "idle" } : s));
  }, []);

  const update = (id: number, patch: Partial<Item>) =>
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));

  // Keeping a copy is extra: a full disk must not stop the tool itself.
  const couldNotKeep = (e: unknown) => {
    console.warn(e);
    setKeepError("Couldn't keep a copy on this device. Storage may be full or blocked.");
  };

  async function check(item: Item) {
    try {
      await runJob(
        { op: "probe", files: [item.file], passwords: [item.password] },
        new AbortController().signal,
        () => {},
      );
      update(item.id, { status: "ok", error: undefined });
    } catch (e) {
      // Anything but a lock (a damaged file, say) is reported by the real job, with a better message.
      update(
        item.id,
        e instanceof Locked
          ? { status: "locked", error: item.password ? e.message : undefined }
          : { status: "ok" },
      );
    }
  }

  function add(added: File[]) {
    // `accept` only filters the picker; dropped files arrive unfiltered.
    const ok = added.filter((f) => fits(f, images));
    restoredPages.current = null;
    setKeepError("");
    const items = (many ? ok : ok.slice(0, pair && !files.length ? 2 : 1)).map((file): Item => ({
      id: nextId.current++,
      file,
      status: probes ? "checking" : "ok",
      password: "",
    }));
    if (items.length) {
      setFiles((prev) =>
        many ? [...prev, ...items] : pair ? [...prev.slice(0, 1), ...items] : items,
      );
      setPages(null);
      saveInputs(items.map((i) => i.file)).then(
        (ids) => ids.forEach((storedId, i) => update(items[i]!.id, { storedId })),
        couldNotKeep,
      );
    }
    setState({
      phase: "idle",
      notice:
        ok.length < added.length
          ? images
            ? "Only images can be added here."
            : "Only PDF files can be added here."
          : undefined,
    });
    // One at a time: each probe reads its whole file into a worker.
    if (probes) void items.reduce((p, item) => p.then(() => check(item)), Promise.resolve());
  }

  // Files sent here from another tool or from History win over an unfinished draft.
  const onMount = useEffectEvent(async () => {
    const sent = takeHandoff();
    if (sent) return add(sent);
    const draft = await loadDraft(slug).catch(() => null);
    if (!draft || nextId.current > 0) return; // the visitor was faster than the database
    // With one of a pair gone, the other could come back in the wrong role.
    if (draft.files.length && !(pair && draft.missing)) {
      add(draft.files);
      restoredPages.current = draft.pages;
      setForm({ ...initial, ...draft.form });
    }
    if (draft.missing)
      setState({
        phase: "idle",
        notice: "Some files from last time are no longer kept on this device. Add them again.",
      });
  });
  useEffect(() => {
    if (mounted.current) return;
    mounted.current = true;
    void onMount();
  }, []);

  useEffect(() => {
    if (!kept || !files.length) return;
    const ids = files.flatMap((f) => (f.storedId === undefined ? [] : [f.storedId]));
    if (ids.length !== files.length) return;
    const timer = setTimeout(
      () => void saveDraft(slug, ids, pages ?? restoredPages.current, form).catch(console.warn),
      500,
    );
    return () => clearTimeout(timer);
  }, [kept, slug, files, pages, form]);

  const forgetDraft = () => void dropDraft(slug).catch(console.warn);
  function save(out: File[]) {
    forgetDraft();
    void download(out, slug);
  }

  function unlock(item: Item, password: string) {
    const next = { ...item, password, status: "checking" as const, error: undefined };
    update(item.id, next);
    void check(next);
  }

  // Dropping a file anywhere adds it, instead of the browser leaving the page to open it.
  const onWindowDrop = useEffectEvent((e: DragEvent) => {
    if (e.defaultPrevented) return; // the dropzone or a page tile took it
    e.preventDefault();
    if (!running && e.dataTransfer?.files.length) add([...e.dataTransfer.files]);
  });
  useEffect(() => {
    const over = (e: DragEvent) => e.preventDefault();
    const drop = (e: DragEvent) => onWindowDrop(e);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, []);

  function change(next: Item[]) {
    restoredPages.current = null;
    if (!next.length) forgetDraft();
    setFiles(next);
    setPages(null);
    setState({ phase: "idle" });
  }

  async function start() {
    const abort = new AbortController();
    setState({ phase: "running", done: 0, total: 0, abort });
    try {
      const outputs = await runJob(
        {
          ...options(slug, form, pages),
          files: files.map((f) => f.file),
          passwords: files.map((f) => f.password),
        },
        abort.signal,
        (done, total) => setState({ phase: "running", done, total, abort }),
      );
      const results = outputs.map(
        (o) =>
          new File([o.bytes as BlobPart], o.name, {
            type: TYPES[o.name.split(".").pop()!] ?? "",
          }),
      );
      setState({ phase: "done", outputs: results });
      saveRun(slug, results).catch(couldNotKeep);
    } catch (e) {
      if (e instanceof Locked && files[e.file]) {
        update(files[e.file]!.id, { status: "locked", error: e.message });
        setState({ phase: "idle" });
        return;
      }
      setState(
        abort.signal.aborted ? { phase: "idle" } : { phase: "failed", error: (e as Error).message },
      );
    }
  }

  const message = (state.phase === "idle" && state.notice) || keepError;
  const notice = message && (
    <p className="text-xs text-destructive" role="alert">
      {message}
    </p>
  );

  if (files.length === 0)
    return (
      <div className="flex flex-col gap-3">
        <Dropzone
          onFiles={add}
          multiple={many}
          accept={images ? "image/*" : "application/pdf,.pdf"}
          title={
            images
              ? "Drop images here"
              : many
                ? "Drop PDFs here"
                : pair
                  ? "Drop the PDF to change here"
                  : "Drop a PDF here"
          }
          hints={
            images
              ? ["JPG · PNG · WebP · GIF", "many at once"]
              : many
                ? ["PDF", "many at once", "any size"]
                : slug === "unlock-pdf"
                  ? ["one PDF", "password protected"]
                  : ["one PDF", "any size", "locked ones too"]
          }
        />
        {notice}
        <RecentFiles images={images} many={many} onPick={add} />
      </div>
    );

  const single = files[0]!;
  const inputSize = files.reduce((n, f) => n + f.file.size, 0);
  const unlocked = files.every((f) => f.status === "ok");
  const ready =
    unlocked &&
    (slug !== "merge-pdf" || files.length > 1) &&
    (slug !== "organize-pdf" || pages !== null) &&
    (!pair || files.length === 2) &&
    ((slug !== "remove-pages" && !pair) || form.ranges.trim() !== "") &&
    // A typo here would lock the copy for good, so both fields must agree before it runs.
    (slug !== "protect-pdf" || (form.password !== "" && form.password === form.confirm));

  const outputs = state.phase === "done" ? state.outputs : null;
  const outSize = outputs?.reduce((n, o) => n + o.size, 0) ?? 0;
  const imageOut = outputs?.[0]?.type.startsWith("image/") ?? false;
  const describe = (file: File) =>
    slug !== "compress-pdf"
      ? `${kindOf(file)} · ${formatBytes(file.size)}`
      : outSize < inputSize
        ? `${formatBytes(inputSize)} → ${formatBytes(outSize)} · −${Math.max(1, Math.round((1 - outSize / inputSize) * 100))}%`
        : "already as small as it gets";
  const progress =
    state.phase === "running" && state.total > 0
      ? `${Math.floor((state.done / state.total) * 100)}% · ${state.done} / ${state.total}`
      : "working…";
  const prompt = (item: Item, stacked?: boolean) =>
    (item.status === "locked" || (item.status === "checking" && item.password)) && (
      <PasswordPrompt
        item={item}
        stacked={stacked}
        note={slug === "protect-pdf" ? "" : "The result is saved without it."}
        onSubmit={(password) => unlock(item, password)}
      />
    );

  const outRow = (file: File, i: number) => (
    <OutRow key={i} file={file} description={describe(file)} onDownload={() => save([file])} />
  );

  const hint =
    state.phase === "failed" && many ? (
      <span className="text-destructive" role="alert">
        {state.error}
      </span>
    ) : !unlocked ? (
      files.some((f) => f.status === "locked") ? (
        many ? (
          "Unlock the marked files first."
        ) : (
          "Unlock the file first."
        )
      ) : (
        "Checking the file…"
      )
    ) : slug === "merge-pdf" && files.length === 1 ? (
      "Add at least one more PDF to merge."
    ) : slug === "remove-pages" && !form.ranges.trim() ? (
      "Pick the pages to remove first."
    ) : pair && files.length === 1 ? (
      "Add the PDF the new pages come from."
    ) : pair && !form.ranges.trim() ? (
      "Pick the pages to replace first."
    ) : running && many ? (
      <span className="font-mono tabular-nums">{progress}</span>
    ) : null;

  const set = (patch: Partial<Form>) => {
    setForm({ ...form, ...patch });
    if (state.phase !== "running") setState({ phase: "idle" });
  };
  const settings = fields(slug, form, set);

  const workspace =
    outputs && outputs.length > 1 ? (
      // Many results (split per page, page images) take the big side; the panel keeps the download.
      <Section title="Result" aside={`${outputs.length} · ${formatBytes(outSize)}`}>
        {imageOut ? (
          <ul className={GRID}>
            {outputs.slice(0, SHOWN).map((file, i) => (
              <OutTile key={i} file={file} onDownload={() => save([file])} />
            ))}
          </ul>
        ) : (
          <div className="flex flex-col gap-2">{outputs.slice(0, SHOWN).map(outRow)}</div>
        )}
        {outputs.length > SHOWN && (
          <p className="font-mono text-xs text-muted-foreground">
            and {outputs.length - SHOWN} more, in the zip
          </p>
        )}
      </Section>
    ) : many ? (
      <Section
        title={images ? "Images" : "Files"}
        aside={
          <>
            {files.length} · {formatBytes(inputSize)}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="font-mono"
              disabled={running}
              onClick={() => input.current?.click()}
            >
              <IconPlus data-icon="inline-start" /> add more
            </Button>
          </>
        }
      >
        <ul className={GRID}>
          {files.map((item, i) => (
            <FileTile
              key={item.id}
              {...sortable(i)}
              item={item}
              index={i}
              count={files.length}
              image={images}
              running={running}
              prompt={prompt(item, true)}
              onMove={(to) => change(move(files, i, to))}
              onRemove={() => change(files.filter((f) => f.id !== item.id))}
            />
          ))}
        </ul>
        {files.length > 1 && !running && (
          <p className="text-xs text-muted-foreground">Drag to reorder, or use the arrows.</p>
        )}
      </Section>
    ) : slug === "organize-pdf" ? (
      <Section title="Pages" aside={pages && `${pages.length}`}>
        {single.status === "ok" ? (
          <PageGrid
            file={single.file}
            password={single.password}
            pages={pages}
            disabled={running}
            onError={onError}
            onChange={onPages}
          />
        ) : (
          <Waiting item={single} />
        )}
      </Section>
    ) : (
      <>
        <PagePreview
          title={pair ? "Pages to replace" : undefined}
          item={single}
          slug={slug}
          form={form}
          disabled={running}
          onRanges={(ranges) => set({ ranges })}
        />
        {files[1] && (
          // Picking the pages to put in works just like picking the ones to split off.
          <PagePreview
            key={files[1].id}
            title="Pages to put in"
            item={files[1]}
            slug="split-pdf"
            form={{ ...form, ranges: form.source }}
            disabled={running}
            onRanges={(source) => set({ source })}
          />
        )}
      </>
    );

  return (
    // Side by side once the form is wide enough: what you work on, then a panel with the settings.
    <div className="@container">
      <form
        className="grid items-start gap-8 @2xl:grid-cols-[minmax(0,1fr)_20rem]"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && !running) void start();
        }}
      >
        <div className="flex min-w-0 flex-col gap-3">
          {workspace}
          {notice}
          <input
            ref={input}
            type="file"
            multiple={many}
            hidden
            accept={images ? "image/*" : "application/pdf,.pdf"}
            onChange={(e) => {
              add([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
        </div>

        {/* Scrolls inside when taller than the screen, so the action button never sits out of reach.
            With a page viewer it comes first on phones, or the button would sit under every page. */}
        <aside
          className={cn(
            "flex min-w-0 flex-col gap-8 @2xl:sticky @2xl:top-6 @2xl:-m-1 @2xl:max-h-[calc(100svh-7rem)] @2xl:overflow-y-auto @2xl:p-1",
            BIG.includes(slug) && "@max-2xl:order-first",
          )}
        >
          {!many && (
            <Section title="File">
              <FileRow
                item={single}
                state={state}
                progress={progress}
                prompt={prompt(single)}
                onRetry={state.phase === "failed" && ready ? () => void start() : undefined}
                onRemove={() => (state.phase === "running" ? state.abort.abort() : change([]))}
              />
            </Section>
          )}
          {pair && (
            <Section title="New pages from">
              {files[1] ? (
                <FileRow
                  item={files[1]}
                  // The first row reports a failure; once is enough.
                  state={state.phase === "failed" ? { phase: "idle" } : state}
                  progress={progress}
                  prompt={prompt(files[1])}
                  onRemove={() =>
                    state.phase === "running" ? state.abort.abort() : change([single])
                  }
                />
              ) : (
                <Button type="button" variant="outline" onClick={() => input.current?.click()}>
                  <IconPlus data-icon="inline-start" /> Choose a PDF
                </Button>
              )}
            </Section>
          )}

          {outputs ? (
            <Section title="Result" aside={`${outputs.length} · ${formatBytes(outSize)}`}>
              {/* Many results are listed on the left; here they come as one zip. */}
              {outputs.length === 1 ? (
                outRow(outputs[0]!, 0)
              ) : (
                <Button type="button" onClick={() => save(outputs)}>
                  <IconDownload data-icon="inline-start" />
                  Download all (.zip)
                </Button>
              )}
              <ContinueMenu files={outputs} exclude={slug} />
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant="outline" onClick={() => setState({ phase: "idle" })}>
                  <IconArrowLeft data-icon="inline-start" />
                  Edit again
                </Button>
                <Button type="button" variant="outline" onClick={() => change([])}>
                  Start over
                </Button>
              </div>
            </Section>
          ) : (
            <div className="flex flex-col gap-3">
              {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
              <Button type="submit" disabled={!ready || running}>
                {running && <Spinner data-icon="inline-start" />}
                {ACTIONS[slug]}
              </Button>
              {state.phase === "running" && (
                <Button type="button" variant="outline" onClick={() => state.abort.abort()}>
                  Cancel
                </Button>
              )}
            </div>
          )}

          {settings && !outputs && (
            <Section title="Options">
              <fieldset disabled={running} className="min-w-0">
                <ItemGroup className="gap-2">{settings}</ItemGroup>
              </fieldset>
            </Section>
          )}
        </aside>
      </form>
    </div>
  );
}

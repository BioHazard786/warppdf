import { IconFileTypePdf } from "@tabler/icons-react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Logo } from "@/components/logo";
import { Section } from "@/components/section";
import { ContinueMenu } from "@/components/tool-page/continue-menu";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { GROUPS, toolsIn } from "@/tools";

const title = "All tools · Warppdf";
const description =
  "Merge, split, compress, convert and protect PDFs on your own device. No upload, no account, open source and self-hostable.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
    ],
  }),
  component: Home,
});

// File Handling API: Chromium only, and only in the installed app.
declare global {
  interface Window {
    launchQueue?: {
      setConsumer(consumer: (params: { files: readonly FileSystemFileHandle[] }) => void): void;
    };
  }
}

function Home() {
  // PDFs opened with the installed app arrive here (file_handlers in manifest.webmanifest).
  const [opened, setOpened] = useState<File[]>([]);
  useEffect(() => {
    window.launchQueue?.setConsumer(({ files }) => {
      if (files.length) void Promise.all(files.map((f) => f.getFile())).then(setOpened);
    });
  }, []);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-10">
      <section className="flex flex-col gap-5">
        <Logo />
        <div className="flex flex-col gap-2">
          <h1 className="font-serif text-2xl tracking-tight text-balance sm:text-3xl">
            PDF tools that never see your PDFs.
          </h1>
          <p className="text-sm leading-relaxed text-pretty text-muted-foreground">
            Everything runs in this tab. No upload, no account, no file limit but your device's
            memory.
          </p>
        </div>
      </section>
      {opened.length > 0 && (
        <Item variant="outline">
          <ItemMedia variant="icon">
            <IconFileTypePdf />
          </ItemMedia>
          <ItemContent className="min-w-0">
            <ItemTitle className="break-all">
              {opened.length === 1 ? opened[0]!.name : `${opened.length} PDFs`}
            </ItemTitle>
            <ItemDescription>
              Pick a tool to open {opened.length === 1 ? "it" : "them"} in.
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <ContinueMenu files={opened} label="Open in" size="sm" />
          </ItemActions>
        </Item>
      )}
      {GROUPS.map((g) => (
        <Section key={g.name} title={g.name} aside={toolsIn(g.name).length}>
          {/* Quiet rows rather than cards: the G-key shortcut is the only extra. */}
          <div className="-mx-3 flex flex-col">
            {toolsIn(g.name).map((tool) => (
              <Item
                key={tool.slug}
                size="sm"
                render={<Link to="/$tool" params={{ tool: tool.slug }} />}
              >
                <ItemMedia variant="icon">
                  <tool.icon className={g.tint} aria-hidden />
                </ItemMedia>
                <ItemContent className="min-w-0 sm:flex-row sm:items-baseline sm:gap-4">
                  <ItemTitle className="shrink-0 sm:w-36">{tool.name}</ItemTitle>
                  <ItemDescription className="line-clamp-1">{tool.tagline}</ItemDescription>
                </ItemContent>
                <ItemActions className="hidden sm:flex">
                  <KbdGroup>
                    <Kbd>G</Kbd>
                    <Kbd>{tool.key}</Kbd>
                  </KbdGroup>
                </ItemActions>
              </Item>
            ))}
          </div>
        </Section>
      ))}
    </div>
  );
}

import {
  IconBrightness,
  IconHistory,
  IconInfoCircle,
  IconLayoutDashboard,
  IconLayoutSidebar,
  IconSearch,
} from "@tabler/icons-react";
import { useFormatForDisplay, useHotkey, useHotkeys } from "@tanstack/react-hotkeys";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { toggleTheme } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { useSidebar } from "@/components/ui/sidebar";
import { GROUPS, allTools, toolsIn } from "@/tools";

/** ⌘K palette plus G-sequence navigation (G then M = Merge PDF). Lives in the app shell. */
export function CommandMenu() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { toggleSidebar } = useSidebar();
  const format = useFormatForDisplay();
  const goTool = (tool: string) => navigate({ to: "/$tool", params: { tool } });

  useHotkey("Mod+K", () => setOpen((o) => !o), {
    meta: { name: "Command menu" },
    requireReset: true,
  });
  useHotkeys([
    {
      hotkey: ["G", "H"] as const,
      callback: () => navigate({ to: "/" }),
      options: { meta: { name: "Go to all tools" } },
    },
    ...allTools.map((t) => ({
      hotkey: ["G", t.key] as const,
      callback: () => goTool(t.slug),
      options: { meta: { name: `Go to ${t.name}` } },
    })),
  ]);

  const run = (action: () => unknown) => {
    setOpen(false);
    action();
  };

  return (
    <>
      <Button
        aria-keyshortcuts="Control+K Meta+K"
        className="min-w-0 flex-1 justify-start gap-2 text-muted-foreground sm:w-64 sm:flex-none"
        onClick={() => setOpen(true)}
        size="sm"
        variant="outline"
      >
        <IconSearch data-icon="inline-start" />
        <span className="truncate">Search or jump to…</span>
        <KbdGroup className="ml-auto hidden sm:inline-flex">
          {format("Mod+K", { parts: true }).map((k) => (
            <Kbd key={k}>{k}</Kbd>
          ))}
        </KbdGroup>
      </Button>
      <CommandDialog onOpenChange={setOpen} open={open}>
        <Command>
          <CommandInput placeholder="Search tools and actions…" />
          <CommandList>
            <CommandEmpty>Nothing matches.</CommandEmpty>
            <CommandGroup heading="Go to">
              <CommandItem
                value="go all tools home"
                onSelect={() => run(() => navigate({ to: "/" }))}
              >
                <IconLayoutDashboard />
                All tools
                <CommandShortcut>{format(["G", "H"])}</CommandShortcut>
              </CommandItem>
              <CommandItem
                value="go history recent files results"
                onSelect={() => run(() => navigate({ to: "/history" }))}
              >
                <IconHistory />
                History
              </CommandItem>
              <CommandItem value="go about" onSelect={() => run(() => navigate({ to: "/about" }))}>
                <IconInfoCircle />
                About
              </CommandItem>
            </CommandGroup>
            {GROUPS.map((g) => (
              <CommandGroup heading={g.name} key={g.name}>
                {toolsIn(g.name).map((t) => (
                  <CommandItem
                    key={t.slug}
                    // The tagline lets "password" find Protect and Unlock, "images" find the converters.
                    keywords={[t.tagline]}
                    onSelect={() => run(() => goTool(t.slug))}
                    value={`go ${t.name}`}
                  >
                    <t.icon className={g.tint} />
                    {t.name}
                    <CommandShortcut>{format(["G", t.key])}</CommandShortcut>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
            <CommandSeparator />
            <CommandGroup heading="Actions">
              <CommandItem onSelect={() => run(toggleTheme)}>
                <IconBrightness />
                Toggle theme
                <CommandShortcut>D</CommandShortcut>
              </CommandItem>
              <CommandItem onSelect={() => run(toggleSidebar)}>
                <IconLayoutSidebar />
                Toggle sidebar
                <CommandShortcut>{format("Mod+B")}</CommandShortcut>
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}

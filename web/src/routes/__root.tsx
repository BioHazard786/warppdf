import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRoute,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { IconInfoCircle } from "@tabler/icons-react";
import { HotkeysProvider, detectPlatform } from "@tanstack/react-hotkeys";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { type ReactNode, useEffect } from "react";

import { AppSidebar } from "@/components/app-sidebar";
import { CommandMenu } from "@/components/command-menu";
import { GithubLink } from "@/components/github-link";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

import appCss from "../index.css?url";

declare const __BUILD_ID__: string;

function registerServiceWorker() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker
    .register(`/sw.js?v=${__BUILD_ID__}`)
    .then(() => navigator.serviceWorker.ready)
    .then((registration) => {
      const loaded = performance.getEntriesByType("resource").map((entry) => entry.name);
      registration.active?.postMessage([location.href, ...loaded]);
    })
    .catch(console.warn);
}

// The server renders shortcut labels (⌘K or Ctrl K) for the visitor's own platform, so hydration matches.
const userAgent = createIsomorphicFn()
  .server(() => getRequestHeader("user-agent"))
  .client(() => navigator.userAgent);

function Root() {
  const platform = Route.useLoaderData();
  useEffect(registerServiceWorker, []);
  return (
    <HotkeysProvider defaultOptions={{ platform }}>
      <TooltipProvider>
        <SidebarProvider>
          <AppSidebar />
          {/* The panel keeps its height and scrolls inside, so all four corners stay rounded. */}
          <SidebarInset className="min-w-0 md:h-[calc(100svh-1rem)] md:overflow-hidden print:h-auto print:overflow-visible">
            <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/90 px-4 backdrop-blur print:hidden">
              <SidebarTrigger />
              <Separator orientation="vertical" className="mr-1 h-4 self-center!" />
              <CommandMenu />
              <div className="ml-auto flex items-center gap-1">
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Link
                        to="/about"
                        aria-label="About WarpPDF"
                        className={buttonVariants({ size: "icon-sm", variant: "ghost" })}
                      />
                    }
                  >
                    <IconInfoCircle />
                  </TooltipTrigger>
                  <TooltipContent>About</TooltipContent>
                </Tooltip>
                <GithubLink />
                <ThemeToggle />
              </div>
            </header>
            <div
              className="flex-1 md:overflow-y-auto print:overflow-visible"
              data-scroll-restoration-id="app"
            >
              {/* Pages that need the room (the invoice editor) mark themselves with data-wide. */}
              <main className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 pt-10 pb-16 has-data-wide:max-w-7xl sm:px-8">
                <Outlet />
              </main>
            </div>
          </SidebarInset>
        </SidebarProvider>
      </TooltipProvider>
    </HotkeysProvider>
  );
}

function StatusView({
  code,
  title,
  children,
}: {
  code: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <Empty className="flex-none border-2 border-dashed py-12">
      <EmptyHeader>
        <span aria-hidden className="font-pixel text-6xl leading-none">
          {code}
        </span>
        <EmptyTitle className="font-serif text-xl">{title}</EmptyTitle>
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link to="/" className={buttonVariants({ variant: "outline" })}>
          See all tools
        </Link>
      </EmptyContent>
    </Empty>
  );
}

const NotFound = () => (
  <StatusView code={404} title="Page not found">
    That page does not exist, or it moved.
  </StatusView>
);

const ErrorView = ({ error }: ErrorComponentProps) => (
  <StatusView code={500} title="Something broke">
    {error instanceof Error ? error.message : "Try again in a moment."}
  </StatusView>
);

function Document({ children }: { children: ReactNode }) {
  return (
    // theme.js adds the theme class before React hydrates.
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Here, not in head(): it keeps one meta per name. theme.js and toggleTheme override them. */}
        <meta
          name="theme-color"
          media="(prefers-color-scheme: light)"
          content="#ffffff"
          suppressHydrationWarning
        />
        <meta
          name="theme-color"
          media="(prefers-color-scheme: dark)"
          content="#0a0a0a"
          suppressHydrationWarning
        />
        <script src="/theme.js" />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
  }),
  loader: () => detectPlatform(userAgent()),
  component: Root,
  errorComponent: ErrorView,
  notFoundComponent: NotFound,
  shellComponent: Document,
});

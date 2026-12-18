import { IconBrightness } from "@tabler/icons-react";
import { useHotkey } from "@tanstack/react-hotkeys";

import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

// public/theme.js sets the class before first paint; this only flips it.
export function toggleTheme() {
  const dark = document.documentElement.classList.toggle("dark");
  document.documentElement.classList.toggle("light", !dark);
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'))
    meta.content = dark ? "#0a0a0a" : "#ffffff";
  try {
    localStorage.setItem("theme", dark ? "dark" : "light");
  } catch {
    // Storage can be blocked; the toggle still works for this page view.
  }
}

/** Light/dark switch. D toggles it from anywhere outside a text field. */
export function ThemeToggle() {
  useHotkey("D", toggleTheme, { meta: { name: "Toggle theme" }, requireReset: true });
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={toggleTheme}
            aria-keyshortcuts="d"
            aria-label="Switch between light and dark theme"
          />
        }
      >
        <IconBrightness />
      </TooltipTrigger>
      <TooltipContent>
        Toggle theme <Kbd>D</Kbd>
      </TooltipContent>
    </Tooltip>
  );
}

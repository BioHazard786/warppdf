import { useEffect, useState } from "react";

// "ANSI Shadow" glyphs, the family wordmark face.
const GLYPHS: Record<string, string[]> = {
  W: ["██╗    ██╗", "██║    ██║", "██║ █╗ ██║", "██║███╗██║", "╚███╔███╔╝", " ╚══╝╚══╝ "],
  A: [" █████╗ ", "██╔══██╗", "███████║", "██╔══██║", "██║  ██║", "╚═╝  ╚═╝"],
  R: ["██████╗ ", "██╔══██╗", "██████╔╝", "██╔══██╗", "██║  ██║", "╚═╝  ╚═╝"],
  P: ["██████╗ ", "██╔══██╗", "██████╔╝", "██╔═══╝ ", "██║     ", "╚═╝     "],
  D: ["██████╗ ", "██╔══██╗", "██║  ██║", "██║  ██║", "██████╔╝", "╚═════╝ "],
  F: ["███████╗", "██╔════╝", "█████╗  ", "██╔══╝  ", "██║     ", "╚═╝     "],
};

const SHADOW = Array.from({ length: 6 }, (_, r) =>
  [..."WARPPDF"].map((c) => GLYPHS[c]![r]).join(""),
).join("\n");
const SOLID = SHADOW.replace(/[^█\n]/g, " ");

/** Typewriter-reveal ASCII wordmark, as on the other warp tools: the server renders the outline, the client types the solid layer in. */
export function Logo() {
  const [text, setText] = useState("");

  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ms = reduced ? 0 : 450;
    let raf = 0;
    const timer = setTimeout(
      () => {
        const t0 = performance.now();
        const tick = (now: number) => {
          const t = ms ? Math.min((now - t0) / ms, 1) : 1;
          setText(SOLID.slice(0, Math.floor((1 - (1 - t) ** 3) * SOLID.length)));
          if (t < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      reduced ? 0 : 100,
    );
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, []);

  const typing = text.length > 0 && text.length < SOLID.length;
  return (
    <div className="relative max-w-full overflow-hidden" role="img" aria-label="WarpPDF">
      <pre aria-hidden className="ascii-wordmark invisible">
        {SHADOW}
      </pre>
      <pre aria-hidden className="ascii-wordmark absolute top-0 left-0 text-muted-foreground">
        {SHADOW}
      </pre>
      <pre aria-hidden className="ascii-wordmark absolute top-0 left-0 text-foreground">
        {text}
        {typing && (
          <span className="ml-px inline-block h-lh w-2 animate-pulse bg-muted-foreground/80 align-middle" />
        )}
      </pre>
    </div>
  );
}

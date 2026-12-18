/** "1-3, 5, 8-" -> zero-based page indices, in the order written. An empty string means every page. */
export function parseRanges(input: string, count: number): number[] {
  const text = input.trim();
  if (!text) return Array.from({ length: count }, (_, i) => i);
  const out: number[] = [];
  for (const part of text.split(",")) {
    const m = /^\s*(\d+)\s*(?:(-)\s*(\d+)?)?\s*$/.exec(part);
    if (!m) throw new Error(`"${part.trim()}" isn't a page or a range. Try 1-3, 5, 8-`);
    const from = Number(m[1]);
    const to = m[3] ? Number(m[3]) : m[2] ? count : from;
    if (from < 1 || to > count || from > to)
      throw new Error(
        `"${part.trim()}" is outside this PDF, which has ${count} page${count === 1 ? "" : "s"}.`,
      );
    for (let p = from; p <= to; p++) out.push(p - 1);
  }
  return out;
}

/** Zero-based page indices -> "1-3, 5", for parseRanges to read back. */
export function toRanges(indices: Iterable<number>): string {
  const parts: string[] = [];
  const sorted = [...new Set(indices)].sort((a, b) => a - b);
  for (let i = 0; i < sorted.length; i++) {
    const from = sorted[i]!;
    while (sorted[i + 1] === sorted[i]! + 1) i++;
    parts.push(from === sorted[i] ? `${from + 1}` : `${from + 1}-${sorted[i]! + 1}`);
  }
  return parts.join(", ");
}

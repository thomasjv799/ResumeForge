const long = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function day(value: string): string {
  return long.format(new Date(value));
}

/** Splits two lines into the words they share and the words that changed. */
export function changes(before: string, after: string): { text: string; kind: "same" | "gone" | "new" }[] {
  const a = before.split(/(\s+)/), b = after.split(/(\s+)/);
  const common = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      common[i][j] = a[i] === b[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
  const parts: { text: string; kind: "same" | "gone" | "new" }[] = [];
  const add = (text: string, kind: "same" | "gone" | "new") => {
    const last = parts.at(-1);
    if (last?.kind === kind) last.text += text;
    else parts.push({ text, kind });
  };
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { add(a[i], "same"); i++; j++; }
    else if (j >= b.length || (i < a.length && common[i + 1][j] >= common[i][j + 1])) add(a[i++], "gone");
    else add(b[j++], "new");
  }
  return parts;
}

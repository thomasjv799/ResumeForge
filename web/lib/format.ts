const options = { day: "numeric", month: "short", year: "numeric" } as const;
const local = new Intl.DateTimeFormat("en-GB", options);
const utc = new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" });

/** A plain date such as 2026-12-22 is always that day. For a moment in time, use <When>. */
export function day(value: string, here = false): string {
  return (here ? local : utc).format(new Date(value));
}

/** Limits start again within a day, so the time is enough. */
export function resetTime(value: string, here = false): string {
  const time = new Date(value).toLocaleTimeString(here ? [] : "en-GB", { hour: "numeric", minute: "2-digit", ...(here ? {} : { timeZone: "UTC" }) });
  return here ? time : `${time} UTC`;
}

/** Splits two lines into the words they share and the words that changed. */
export function changes(before: string, after: string): { text: string; kind: "same" | "gone" | "new" }[] {
  const words = (line: string) => line.split(/(\s+|[,.;:()])/).filter(Boolean);
  const a = words(before), b = words(after);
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

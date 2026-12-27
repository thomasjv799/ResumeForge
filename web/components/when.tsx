"use client";
import { useSyncExternalStore } from "react";
import { day, resetTime } from "@/lib/format";

/** Times are shown in the reader's own time zone. The server doesn't know it, so they're set once the page opens. */
const useHere = () => useSyncExternalStore(() => () => {}, () => true, () => false);

/** The date something happened. */
export function When({ at }: { at: string }) {
  return <time dateTime={at}>{day(at, useHere())}</time>;
}

/** The time of day the limits start again. */
export function ResetTime({ at }: { at: string }) {
  return <time dateTime={at}>{resetTime(at, useHere())}</time>;
}

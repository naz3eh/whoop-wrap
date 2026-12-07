"use client";

import type { ProgressMap } from "@/lib/wrap/build";
import { fmtInt } from "@/lib/copy/format";
import { Button } from "./Button";

const LABELS = { cycle: "cycles", recovery: "recovery", sleep: "sleep", workout: "workouts" } as const;

export type BodyStatus = "waiting" | "found" | "none";

interface Props {
  progress: ProgressMap;
  done: Record<keyof ProgressMap, boolean>;
  teaser: string | null;
  /** The single body-measurement request: waiting, found, or none on file. */
  body?: BodyStatus;
  /** A temporary status line, such as a rate-limit wait. */
  note?: string | null;
  error?: { message: string; action: string; onAction: () => void } | null;
}

/** The "building your year" screen: real per-resource progress and one real stat as a teaser. */
export function BuildProgress({ progress, done, teaser, body = "waiting", note, error }: Props) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 px-6 py-12 pt-[calc(env(safe-area-inset-top)+48px)]">
      <div className="flex w-full max-w-sm flex-col gap-2">
        <h1 className="font-display text-5xl leading-none text-accent">building your year</h1>
        <p className="text-base text-bone/80">Reading one page at a time. Nothing is stored.</p>
      </div>
      <ul className="flex w-full max-w-sm flex-col gap-3" aria-live="polite">
        {(Object.keys(LABELS) as (keyof typeof LABELS)[]).map((r) => (
          <li key={r} className="flex items-center justify-between rounded-2xl bg-panel px-4 py-3">
            <span className="text-base font-bold text-bone">{LABELS[r]}</span>
            <span className="tabular-nums text-base text-bone/80">
              {fmtInt(progress[r].records)} {done[r] ? <span className="text-accent">done</span> : <span>reading</span>}
            </span>
          </li>
        ))}
        <li className="flex items-center justify-between rounded-2xl bg-panel px-4 py-3">
          <span className="text-base font-bold text-bone">body measurement</span>
          <span className="text-base text-bone/80">
            {body === "waiting" ? <span>reading</span> : body === "found" ? <span className="text-accent">1 record, done</span> : <span>none on file, done</span>}
          </span>
        </li>
      </ul>
      <div className="story-skeleton skeleton w-full max-w-[150px] rounded-2xl lg:max-w-[220px]" style={{ aspectRatio: "9 / 16" }} aria-hidden />
      <p className="min-h-6 max-w-sm text-center text-lg text-bone">{teaser ?? " "}</p>
      {note && !error ? <p className="max-w-sm text-center text-base text-bone/80">{note}</p> : null}
      {error ? (
        <div role="alert" className="flex max-w-sm flex-col items-center gap-3 text-center">
          <p className="text-base text-bone">{error.message}</p>
          <Button variant="primary" onClick={error.onAction}>
            {error.action}
          </Button>
        </div>
      ) : null}
    </main>
  );
}

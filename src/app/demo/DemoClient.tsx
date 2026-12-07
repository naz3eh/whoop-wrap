"use client";

import { useEffect, useState } from "react";
import { BuildProgress, type BodyStatus } from "@/components/BuildProgress";
import { StoryViewer } from "@/components/StoryViewer";
import { ToastProvider } from "@/components/Toast";
import { fmtInt } from "@/lib/copy/format";
import { DEMO_AS_OF, generateSyntheticYear, syntheticBody, type DemoPersona } from "@/lib/demo/generate";
import { demoPageSource } from "@/lib/demo/pageSource";
import { isDemoPersona } from "@/lib/demo/stats";
import type { WrapStats } from "@/lib/stats";
import { buildWrap, emptyProgress, type ProgressMap } from "@/lib/wrap/build";

const NOT_DONE = { cycle: false, recovery: false, sleep: false, workout: false };

/** Demo mode: a synthetic year through the same pagination, stats, copy and card code as /wrap. */
export function DemoClient() {
  const [stats, setStats] = useState<WrapStats | null>(null);
  const [progress, setProgress] = useState<ProgressMap>(emptyProgress);
  const [done, setDone] = useState(NOT_DONE);
  const [teaser, setTeaser] = useState<string | null>(null);
  const [body, setBody] = useState<BodyStatus>("waiting");

  useEffect(() => {
    let live = true;
    const p = new URLSearchParams(window.location.search).get("p");
    const persona: DemoPersona = isDemoPersona(p) ? p : "steady";
    const raw = generateSyntheticYear({ persona, asOf: DEMO_AS_OF });
    const totals = { cycle: raw.cycle.length, recovery: raw.recovery.length, sleep: raw.sleep.length, workout: raw.workout.length };
    buildWrap({
      fetchPage: demoPageSource(raw, { delayMs: 40 }),
      firstName: raw.firstName,
      fetchBody: async () => syntheticBody(persona),
      onBody: (found) => live && setBody(found ? "found" : "none"),
      asOf: DEMO_AS_OF,
      onProgress: (pr) => {
        if (!live) return;
        setProgress((m) => ({ ...m, [pr.resource]: pr }));
        if (pr.resource === "workout") setTeaser(`${fmtInt(pr.records)} workouts found so far`);
        if (pr.records >= totals[pr.resource]) setDone((d) => ({ ...d, [pr.resource]: true }));
      },
    }).then((s) => {
      if (live) setTimeout(() => setStats(s), 250);
    });
    return () => {
      live = false;
    };
  }, []);

  return <ToastProvider>{stats ? <StoryViewer stats={stats} /> : <BuildProgress progress={progress} done={done} teaser={teaser} body={body} />}</ToastProvider>;
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BuildProgress, type BodyStatus } from "@/components/BuildProgress";
import { BodyToggle } from "@/components/BodyToggle";
import { StoryViewer } from "@/components/StoryViewer";
import { ToastProvider } from "@/components/Toast";
import { APP_NAME } from "@/config/brand";
import { fmtInt } from "@/lib/copy/format";
import { WrapStatsSchema, type BodyMeasurement, type WrapStats } from "@/lib/stats";
import { buildWrap, emptyProgress, type ProgressMap } from "@/lib/wrap/build";
import { proxyBody, proxyPageSource, SessionExpiredError } from "@/lib/wrap/proxy-source";

const STORAGE_KEY = "yw_stats";
const NOT_DONE = { cycle: false, recovery: false, sleep: false, workout: false };

type Phase = { kind: "checking" } | { kind: "building" } | { kind: "ready"; stats: WrapStats } | { kind: "expired" } | { kind: "failed" };

function storedStats(): WrapStats | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = WrapStatsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function WrapClient({ signedIn, firstName }: { signedIn: boolean; firstName: string | null }) {
  const [phase, setPhase] = useState<Phase>({ kind: "checking" });
  const [progress, setProgress] = useState<ProgressMap>(emptyProgress);
  const [done, setDone] = useState(NOT_DONE);
  const [note, setNote] = useState<string | null>(null);
  const run = useRef(0);
  const abort = useRef<AbortController | null>(null);
  // Height and weight stay in memory for the private toggle only. They are not in the stats.
  const [body, setBody] = useState<BodyMeasurement | null>(null);
  const [bodyStatus, setBodyStatus] = useState<BodyStatus>("waiting");

  const build = useCallback(() => {
    const id = ++run.current;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setPhase({ kind: "building" });
    setProgress(emptyProgress());
    setDone(NOT_DONE);
    setNote(null);
    setBodyStatus("waiting");
    const live = () => run.current === id;
    const fetchPage = proxyPageSource({
      signal: controller.signal,
      onWait: (s) => live() && setNote(`WHOOP asked for a short pause. Carrying on in ${s} seconds.`),
      onResume: () => live() && setNote(null),
    });
    buildWrap({
      fetchPage: async (resource, token) => {
        const page = await fetchPage(resource, token);
        if (live() && !page.next_token) setDone((d) => ({ ...d, [resource]: true }));
        return page;
      },
      firstName,
      fetchBody: async () => {
        const b = await proxyBody({ signal: controller.signal });
        if (live()) setBody(b);
        return b;
      },
      onBody: (found) => live() && setBodyStatus(found ? "found" : "none"),
      asOf: new Date().toISOString(),
      onProgress: (p) => live() && setProgress((m) => ({ ...m, [p.resource]: p })),
    })
      .then((stats) => {
        if (!live()) return;
        // Only the computed stats are kept, in this tab's session storage. Raw records are dropped.
        try {
          sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
        } catch {
          // Storage can be full or blocked; the wrap still works for this visit.
        }
        setPhase({ kind: "ready", stats });
      })
      .catch((e) => {
        if (!live()) return;
        setPhase({ kind: e instanceof SessionExpiredError ? "expired" : "failed" });
      });
  }, [firstName]);

  useEffect(() => {
    const stats = storedStats();
    // A one-off read of browser storage on mount decides the first screen.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (stats) setPhase({ kind: "ready", stats });
    else if (!signedIn) setPhase({ kind: "expired" });
    else build();
    return () => {
      // Cancels an unfinished build (unmount, or the dev-mode double mount) so no requests are wasted.
      run.current += 1;
      abort.current?.abort();
    };
  }, [signedIn, build]);

  const disconnect = useCallback(async () => {
    let revoked = false;
    try {
      const res = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
      revoked = res.ok && ((await res.json()) as { revoked?: boolean }).revoked === true;
    } catch {
      revoked = false;
    }
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // nothing stored
    }
    window.location.replace(revoked ? "/?status=disconnected" : "/?status=disconnected_local");
  }, []);

  if (phase.kind === "ready") {
    return (
      <ToastProvider>
        <StoryViewer stats={phase.stats} onDisconnect={disconnect} extra={<BodyToggle initial={body} load={() => proxyBody()} />} />
      </ToastProvider>
    );
  }

  if (phase.kind === "expired") {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-5 px-6 text-center">
        <h1 className="font-display text-5xl leading-none text-accent">your WHOOP session ended</h1>
        <p className="max-w-sm text-base text-bone/85">Connect again and {APP_NAME} will read your year from the start. Nothing from last time was kept.</p>
        <a href="/api/auth/login" className="inline-flex min-h-14 items-center justify-center rounded-full bg-accent px-6 text-lg font-bold text-ink">
          Sign in with WHOOP
        </a>
      </main>
    );
  }

  const records = Object.values(progress).reduce((a, p) => a + p.records, 0);
  return (
    <BuildProgress
      progress={progress}
      done={done}
      body={bodyStatus}
      teaser={records > 0 ? `${fmtInt(progress.workout.records)} workouts found so far` : null}
      note={note}
      error={
        phase.kind === "failed"
          ? { message: "WHOOP didn't answer after a few tries. Your data is safe; nothing was saved. Try again in a minute.", action: "Try again", onAction: build }
          : null
      }
    />
  );
}


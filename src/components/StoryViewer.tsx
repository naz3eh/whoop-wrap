"use client";

import { Download, LogOut, Pause, Play, RotateCcw, Share2, Archive, Copy, ExternalLink } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { groundHex } from "@/cards/deck/meta";
import { DECK_COPY, type DeckId } from "@/lib/copy/deck";
import type { WrapStats } from "@/lib/stats";
import { captionDraft, cardFileName, deckIds, downloadBlob, fetchCard, shareBlob, wideIds, xIntentUrl, zipAllCards, zipFileName } from "@/lib/wrap/cards-client";
import { Button, type ButtonState } from "./Button";
import { useToast } from "./Toast";
import { useCardImages } from "./useCardImages";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

const DURATION = 6000;
const HOLD_MS = 220;
const SWIPE_PX = 50;

interface Props {
  stats: WrapStats;
  /** Shown on /wrap only. */
  onDisconnect?: () => Promise<void>;
  /** A private control under the viewer (the body-measurement toggle on /wrap). */
  extra?: React.ReactNode;
}

export function StoryViewer({ stats, onDisconnect, extra }: Props) {
  // The person's own deck: cards their data cannot support are not in it, so the numbering and
  // the progress bars always match what is shown.
  const ids = useMemo(() => deckIds(stats), [stats]);
  const copy = useMemo(() => Object.fromEntries(ids.map((cid) => [cid, DECK_COPY[cid](stats)])) as Record<DeckId, ReturnType<(typeof DECK_COPY)[DeckId]>>, [ids, stats]);
  const xCount = useMemo(() => wideIds(stats).length, [stats]);
  const [index, setIndex] = useState(0);
  const [ended, setEnded] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [progress, setProgress] = useState(0);
  const reduced = usePrefersReducedMotion();
  const { images, retry } = useCardImages(stats, index);
  const toast = useToast();
  const id = ids[index];
  const current = images[id];
  const ready = current?.status === "ready";
  const paused = userPaused || held || hidden;

  const go = useCallback((i: number) => {
    setProgress(0);
    if (i < 0) {
      setIndex(0);
      return;
    }
    if (i >= ids.length) {
      setEnded(true);
      return;
    }
    setEnded(false);
    setIndex(i);
  }, [ids.length]);

  // Auto-advance every 6 seconds while the card is loaded and nothing pauses it.
  // prefers-reduced-motion turns auto-advance off.
  useEffect(() => {
    if (ended || paused || reduced || !ready) return;
    let raf = 0;
    let last = performance.now();
    let acc = progress * DURATION;
    const tick = (t: number) => {
      acc += t - last;
      last = t;
      if (acc >= DURATION) {
        go(index + 1);
        return;
      }
      setProgress(acc / DURATION);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // progress is read once when the timer (re)starts, so pause and resume keep their place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended, paused, reduced, ready, index, go]);

  useEffect(() => {
    const onVis = () => setHidden(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // The page behind the viewer never scrolls.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const onKey = useCallback(
    (e: globalThis.KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["TEXTAREA", "INPUT"].includes(target.tagName)) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        go(ended ? ids.length : index + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        go(ended ? ids.length - 1 : index - 1);
      }
    },
    [ended, index, go, ids.length],
  );
  // One listener, on the window: a second one on the viewer would move two cards per key press.
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onKey]);

  // Tap zones (left third back, the rest forward), press and hold to pause, swipe.
  const down = useRef<{ x: number; y: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const holding = useRef(false);
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    holding.current = false;
    down.current = {
      x: e.clientX,
      y: e.clientY,
      timer: setTimeout(() => {
        holding.current = true;
        setHeld(true);
      }, HOLD_MS),
    };
  };
  const endPointer = (e: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const d = down.current;
    down.current = null;
    if (!d) return;
    clearTimeout(d.timer);
    if (holding.current) {
      holding.current = false;
      setHeld(false);
      return;
    }
    if (cancelled) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) {
      go(dx < 0 ? index + 1 : index - 1);
      return;
    }
    if (Math.abs(dx) > 12 || Math.abs(dy) > 12) return;
    const rect = e.currentTarget.getBoundingClientRect();
    go(e.clientX - rect.left < rect.width / 3 ? index - 1 : index + 1);
  };

  // Actions
  const [dl, setDl] = useState<ButtonState>("idle");
  const [sh, setSh] = useState<ButtonState>("idle");
  const [zip, setZip] = useState<ButtonState>("idle");
  const [zipLabel, setZipLabel] = useState("Preparing");
  const [disc, setDisc] = useState<ButtonState>("idle");
  const flash = (set: (s: ButtonState) => void) => {
    set("done");
    setTimeout(() => set("idle"), 2000);
  };

  const blobFor = useCallback(
    async (cid: DeckId) => {
      const img = images[cid];
      return img?.status === "ready" ? img.blob : fetchCard(cid, "story", stats);
    },
    [images, stats],
  );

  const download = async (cid: DeckId) => {
    setDl("busy");
    try {
      downloadBlob(await blobFor(cid), cardFileName(stats, cid, "story"));
      toast("Saved");
      flash(setDl);
    } catch {
      setDl("idle");
      toast("That card did not download. Try again.");
    }
  };

  const share = async (cid: DeckId) => {
    setSh("busy");
    try {
      const blob = await blobFor(cid);
      const name = cardFileName(stats, cid, "story");
      const result = await shareBlob(blob, name, copy[cid].alt);
      if (result === "unsupported") {
        downloadBlob(blob, name);
        toast("Sharing isn't available here, so the image was saved instead");
        flash(setSh);
      } else if (result === "shared") {
        toast("Shared");
        flash(setSh);
      } else setSh("idle");
    } catch {
      setSh("idle");
      toast("That card did not share. Try again.");
    }
  };

  const downloadAll = async () => {
    setZip("busy");
    setZipLabel("Preparing");
    try {
      const blob = await zipAllCards(
        stats,
        (cid) => {
          const img = images[cid];
          return img?.status === "ready" ? img.blob : undefined;
        },
        (done, total) => setZipLabel(`${done} of ${total}`),
      );
      downloadBlob(blob, zipFileName(stats));
      toast(`Saved all ${ids.length + xCount} images`);
      flash(setZip);
    } catch {
      setZip("idle");
      toast("The zip did not finish. Try again.");
    }
  };

  const disconnect = async () => {
    if (!onDisconnect) return;
    setDisc("busy");
    await onDisconnect();
  };

  const [caption, setCaption] = useState(() => captionDraft(stats));
  const copyCaption = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      toast("Copied");
    } catch {
      toast("Copy did not work here. Select the text and copy it.");
    }
  };

  const ground = groundHex(id);

  return (
    <main className="flex h-dvh flex-col items-center justify-center gap-3 overflow-hidden px-3 pt-[calc(env(safe-area-inset-top)+8px)] pb-[calc(env(safe-area-inset-bottom)+8px)] overscroll-none">
      <div className="story-frame relative overflow-hidden rounded-2xl" style={{ backgroundColor: ended ? "#3d1e4a" : ground }}>
        {/* Segmented progress bars */}
        <div className="absolute inset-x-3 top-3 z-20 flex gap-1" aria-hidden>
          {ids.map((cid, i) => (
            <div key={cid} className="h-1 flex-1 overflow-hidden rounded-full bg-white/35">
              <div className="h-full rounded-full bg-white" style={{ width: `${ended || i < index ? 100 : i === index ? (reduced ? 100 : progress * 100) : 0}%` }} />
            </div>
          ))}
        </div>

        {ended ? (
          <EndScreen
            onReplay={() => go(0)}
            onDownloadAll={downloadAll}
            zipState={zip}
            zipLabel={zipLabel}
            onShareSummary={() => share("summary")}
            storyCount={ids.length}
            xCount={xCount}
            shareState={sh}
            caption={caption}
            setCaption={setCaption}
            onCopy={copyCaption}
          />
        ) : (
          <div
            className="absolute inset-0 touch-pinch-zoom select-none"
            onPointerDown={onPointerDown}
            onPointerUp={(e) => endPointer(e, false)}
            onPointerCancel={(e) => endPointer(e, true)}
            onPointerLeave={(e) => down.current && endPointer(e, true)}
            onContextMenu={(e) => e.preventDefault()}
            role="group"
            aria-roledescription="story"
            aria-label={`Card ${index + 1} of ${ids.length}`}
          >
            {current?.status === "ready" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={id} src={current.url} alt={copy[id].alt} draggable={false} className="card-in absolute inset-0 h-full w-full" />
            ) : current?.status === "error" ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-night p-8 text-center">
                <p className="text-lg text-bone">This card did not load. Your connection may have dropped.</p>
                <Button
                  variant="primary"
                  onPointerDown={(e) => e.stopPropagation()}
                  onPointerUp={(e) => e.stopPropagation()}
                  onClick={() => retry(id)}
                >
                  Try again
                </Button>
              </div>
            ) : (
              <div className="skeleton absolute inset-0" aria-label="Loading card" />
            )}
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="flex w-full max-w-[calc((100dvh-140px)*9/16)] min-w-[300px] flex-col gap-2">
        {!ended ? (
          <div className="flex items-center justify-between gap-2">
            <Button aria-label="Previous card" className="px-3" onClick={() => go(index - 1)} disabled={index === 0}>
              <span aria-hidden>&larr;</span>
            </Button>
            <Button icon={<Download size={18} aria-hidden />} state={dl} busyLabel="Saving" doneLabel="Saved" onClick={() => download(id)} aria-label={`Download card ${index + 1}`}>
              Download
            </Button>
            <Button variant="primary" icon={<Share2 size={18} aria-hidden />} state={sh} busyLabel="Sharing" doneLabel="Done" onClick={() => share(id)} aria-label={`Share card ${index + 1}`}>
              Share
            </Button>
            <Button
              aria-label={userPaused ? "Play" : "Pause"}
              aria-pressed={userPaused}
              className="px-3"
              onClick={() => setUserPaused((p) => !p)}
              icon={userPaused ? <Play size={18} aria-hidden /> : <Pause size={18} aria-hidden />}
            >
              <span className="sr-only">{userPaused ? "Play" : "Pause"}</span>
            </Button>
            <Button aria-label="Next card" className="px-3" onClick={() => go(index + 1)}>
              <span aria-hidden>&rarr;</span>
            </Button>
          </div>
        ) : null}
        <div className="flex items-center justify-center gap-2">
          {/* The paused state sits with the controls, never on the card itself. */}
          <span aria-live="polite" className={paused && !hidden && !ended ? "rounded-full bg-panel px-3 py-1 text-sm font-bold text-bone" : "sr-only"}>
            {paused && !hidden && !ended ? "Paused" : ""}
          </span>
          {!ended ? (
            <Button variant="ghost" icon={<Archive size={16} aria-hidden />} state={zip} busyLabel={zipLabel} doneLabel="Saved" onClick={downloadAll}>
              Download all
            </Button>
          ) : null}
          {onDisconnect ? (
            <Button variant="ghost" icon={<LogOut size={16} aria-hidden />} state={disc} busyLabel="Disconnecting" onClick={disconnect}>
              Disconnect
            </Button>
          ) : null}
        </div>
        {extra}
      </div>
    </main>
  );
}

function EndScreen(props: {
  onReplay: () => void;
  onDownloadAll: () => void;
  zipState: ButtonState;
  zipLabel: string;
  onShareSummary: () => void;
  shareState: ButtonState;
  caption: string;
  setCaption: (s: string) => void;
  onCopy: () => void;
  storyCount: number;
  xCount: number;
}) {
  return (
    <div className="card-in absolute inset-0 flex flex-col justify-center gap-5 overflow-y-auto p-6 pt-10 text-bone">
      <h2 className="font-display text-5xl leading-none text-accent">that&apos;s the lot.</h2>
      <p className="text-base text-bone/80">
        {props.storyCount} story cards and {props.xCount} wide versions for X, yours to keep. Share the summary, save them all, or watch again.
      </p>
      <div className="flex flex-col gap-2">
        <Button variant="primary" icon={<Archive size={18} aria-hidden />} state={props.zipState} busyLabel={props.zipLabel} doneLabel="Saved" onClick={props.onDownloadAll}>
          Download all
        </Button>
        <Button icon={<Share2 size={18} aria-hidden />} state={props.shareState} busyLabel="Sharing" doneLabel="Done" onClick={props.onShareSummary}>
          Share summary
        </Button>
        <Button icon={<RotateCcw size={18} aria-hidden />} onClick={props.onReplay}>
          Replay
        </Button>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="caption" className="text-sm font-bold text-bone/80">
          Caption draft, edit it however you like
        </label>
        <textarea
          id="caption"
          value={props.caption}
          onChange={(e) => props.setCaption(e.target.value)}
          rows={3}
          className="w-full resize-none rounded-xl bg-panel p-3 text-base text-bone"
        />
        <div className="flex gap-2">
          <Button icon={<Copy size={16} aria-hidden />} onClick={props.onCopy}>
            Copy
          </Button>
          <a
            href={xIntentUrl(props.caption)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-panel px-4 text-base font-bold text-bone hover:bg-panel-hi"
          >
            <ExternalLink size={16} aria-hidden />
            Open X
          </a>
        </div>
        <p className="text-sm text-bone/70">Opens a draft post on X. Nothing is posted until you press Post there.</p>
      </div>
    </div>
  );
}

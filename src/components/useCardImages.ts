"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CARD_IDS, type CardId } from "@/lib/copy/build";
import type { WrapStats } from "@/lib/stats";
import { fetchCard } from "@/lib/wrap/cards-client";

export type CardImage = { status: "loading" } | { status: "ready"; url: string; blob: Blob } | { status: "error" };

const CONCURRENCY = 3;

type Setter = (fn: (m: Partial<Record<CardId, CardImage>>) => Partial<Record<CardId, CardImage>>) => void;

/** Loads cards with a fixed concurrency, nearest to the current card first. */
class CardLoader {
  started = new Set<CardId>();
  urls: string[] = [];
  active = 0;
  current = 0;
  disposed = false;

  constructor(
    private stats: WrapStats,
    private set: Setter,
  ) {}

  private distance(i: number) {
    return i >= this.current ? i - this.current : 100 + this.current - i;
  }

  pump() {
    while (!this.disposed && this.active < CONCURRENCY) {
      const next = [...CARD_IDS.keys()].sort((a, b) => this.distance(a) - this.distance(b)).find((i) => !this.started.has(CARD_IDS[i]));
      if (next === undefined) return;
      this.load(CARD_IDS[next]);
    }
  }

  private load(id: CardId) {
    this.started.add(id);
    this.active += 1;
    this.set((m) => ({ ...m, [id]: { status: "loading" } }));
    fetchCard(id, "story", this.stats)
      .then(async (blob) => {
        const url = URL.createObjectURL(blob);
        this.urls.push(url);
        const img = new Image();
        img.src = url;
        // Decode before showing, so the viewer never flashes a half-loaded card.
        await img.decode().catch(() => undefined);
        if (!this.disposed) this.set((m) => ({ ...m, [id]: { status: "ready", url, blob } }));
      })
      .catch(() => {
        if (!this.disposed) this.set((m) => ({ ...m, [id]: { status: "error" } }));
      })
      .finally(() => {
        this.active -= 1;
        this.pump();
      });
  }

  retry(id: CardId) {
    this.started.delete(id);
    this.pump();
  }

  dispose() {
    this.disposed = true;
    this.urls.forEach((u) => URL.revokeObjectURL(u));
  }
}

/**
 * Fetches all 11 story PNGs with a concurrency of 3, nearest to the current card first, and
 * decodes each one before it is marked ready.
 */
export function useCardImages(stats: WrapStats, current: number) {
  const [images, setImages] = useState<Partial<Record<CardId, CardImage>>>({});
  const loader = useRef<CardLoader | null>(null);

  useEffect(() => {
    const l = new CardLoader(stats, setImages);
    loader.current = l;
    l.pump();
    return () => l.dispose();
  }, [stats]);

  useEffect(() => {
    if (!loader.current) return;
    loader.current.current = current;
    loader.current.pump();
  }, [current]);

  const retry = useCallback((id: CardId) => loader.current?.retry(id), []);
  return { images, retry };
}

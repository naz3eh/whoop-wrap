import { strToU8, zipSync } from "fflate";
import { APP_NAME } from "@/config/brand";
import { sportNameLower } from "@/art/categories";
import { isWideCard, type WideId } from "@/cards/deck/meta";
import { buildDeck, summaryCopy, type DeckId } from "@/lib/copy/deck";
import { fmtInt } from "@/lib/copy/format";
import type { WrapStats } from "@/lib/stats";

// Browser helpers for the card images. Every PNG comes from POST /api/card/[id] with the
// person's own stats, so what they see is exactly what they download.

export type CardSizeName = "story" | "x" | "og";

/** The person's story cards, in deck order. */
export const deckIds = (stats: WrapStats): DeckId[] => buildDeck(stats).map((d) => d.id);

/** The cards of the deck that also exist at the X size, in deck order. */
export const wideIds = (stats: WrapStats): WideId[] => deckIds(stats).filter(isWideCard);

export class CardError extends Error {
  constructor(public status: number) {
    super(`card request failed with ${status}`);
  }
}

export async function fetchCard(id: DeckId, size: CardSizeName, stats: WrapStats, signal?: AbortSignal): Promise<Blob> {
  const res = await fetch(`/api/card/${id}?size=${size}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(stats),
    signal,
    cache: "no-store",
  });
  if (!res.ok) throw new CardError(res.status);
  return res.blob();
}

const slug = APP_NAME.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Numbered by the card's place in its own set: the deck for story, the wide cards for X and OG. */
export function cardFileName(stats: WrapStats, id: DeckId, size: CardSizeName): string {
  const list: readonly string[] = size === "story" ? deckIds(stats) : wideIds(stats);
  const n = String(list.indexOf(id) + 1).padStart(2, "0");
  return `${slug}-${stats.meta.year}-${size === "story" ? "" : `${size}-`}${n}-${id}.png`;
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export type ShareResult = "shared" | "cancelled" | "unsupported";

/** Shares the PNG with the Web Share API where the browser can share files. */
export async function shareBlob(blob: Blob, name: string, title: string): Promise<ShareResult> {
  const file = new File([blob], name, { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (!nav.share || !nav.canShare || !nav.canShare({ files: [file] })) return "unsupported";
  try {
    await nav.share({ files: [file], title });
    return "shared";
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
    return "unsupported";
  }
}

/** A zip of every story PNG in the deck and the X PNGs of the wide cards, built in the browser. */
export async function zipAllCards(stats: WrapStats, have: (id: DeckId) => Blob | undefined, onStep?: (done: number, total: number) => void): Promise<Blob> {
  const story = deckIds(stats);
  const x = wideIds(stats);
  const jobs: { id: DeckId; size: CardSizeName }[] = [...story.map((id) => ({ id, size: "story" as const })), ...x.map((id) => ({ id, size: "x" as const }))];
  const files: Record<string, Uint8Array> = {};
  let done = 0;
  const queue = [...jobs];
  const worker = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const blob = (job.size === "story" ? have(job.id) : undefined) ?? (await fetchCard(job.id, job.size, stats));
      files[cardFileName(stats, job.id, job.size)] = new Uint8Array(await blob.arrayBuffer());
      done += 1;
      onStep?.(done, jobs.length);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  files["README.txt"] = strToU8(`${APP_NAME} ${stats.meta.year}\n${story.length} story cards (1080x1920) and ${x.length} X cards (1200x675).\n`);
  // PNGs are already compressed, so store them as they are.
  const zipped = zipSync(files, { level: 0 });
  return new Blob([zipped as BlobPart], { type: "application/zip" });
}

export function zipFileName(stats: WrapStats): string {
  return `${slug}-${stats.meta.year}.zip`;
}

/**
 * An editable, lowercase caption draft. Its numbers are the summary card's own headline, so the
 * caption and the deck can never disagree.
 */
export function captionDraft(stats: WrapStats): string {
  const head = summaryCopy(stats).head.trim();
  const fav = stats.training.favourite.bySessions;
  const numbers = head || `${fmtInt(stats.meta.daysCovered)} days tracked`;
  // "mostly" only when the favourite is over half of the sessions.
  const share = fav && stats.training.totals.sessions > 0 ? fav.sessions / stats.training.totals.sessions : 0;
  const tail = fav ? (share > 0.5 ? ` mostly ${sportNameLower(fav.name)}.` : ` more ${sportNameLower(fav.name)} than anything else.`) : "";
  return `my ${stats.meta.year}, wrapped: ${numbers}.${tail}`;
}

/** X's documented post web intent (docs.x.com, read 2026-12-05). The person presses Post. */
export function xIntentUrl(text: string): string {
  return `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
}

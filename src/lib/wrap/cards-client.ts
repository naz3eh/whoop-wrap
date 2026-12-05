import { strToU8, zipSync } from "fflate";
import { APP_NAME } from "@/config/brand";
import { buildCopy, CARD_IDS, X_CARD_IDS, type CardId, type XCardId } from "@/lib/copy/build";
import { fmtInt, fmtSignedPct } from "@/lib/copy/format";
import type { WrapStats } from "@/lib/stats";

// Browser helpers for the card images. Every PNG comes from POST /api/card/[id] with the
// person's own stats, so what they see is exactly what they download.

export type CardSizeName = "story" | "x";

export class CardError extends Error {
  constructor(public status: number) {
    super(`card request failed with ${status}`);
  }
}

export async function fetchCard(id: CardId, size: CardSizeName, stats: WrapStats, signal?: AbortSignal): Promise<Blob> {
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

export function cardFileName(stats: WrapStats, id: CardId, size: CardSizeName): string {
  const list: readonly string[] = size === "story" ? CARD_IDS : X_CARD_IDS;
  const n = String(list.indexOf(id) + 1).padStart(2, "0");
  return `${slug}-${stats.meta.year}-${size === "story" ? "" : "x-"}${n}-${id}.png`;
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

/** A zip of the 11 story PNGs and the 6 X PNGs, built in the browser. */
export async function zipAllCards(stats: WrapStats, have: (id: CardId) => Blob | undefined, onStep?: (done: number, total: number) => void): Promise<Blob> {
  const jobs: { id: CardId; size: CardSizeName }[] = [
    ...CARD_IDS.map((id) => ({ id, size: "story" as const })),
    ...X_CARD_IDS.map((id: XCardId) => ({ id, size: "x" as const })),
  ];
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
  files["README.txt"] = strToU8(`${APP_NAME} ${stats.meta.year}\n11 story cards (1080x1920) and 6 X cards (1200x675).\n`);
  // PNGs are already compressed, so store them as they are.
  const zipped = zipSync(files, { level: 0 });
  return new Blob([zipped as BlobPart], { type: "application/zip" });
}

export function zipFileName(stats: WrapStats): string {
  return `${slug}-${stats.meta.year}.zip`;
}

/** An editable, lowercase caption draft with real numbers from the stats. */
export function captionDraft(stats: WrapStats): string {
  const s = stats.summary;
  const parts: string[] = [];
  if (s.hoursSlept > 0) parts.push(`${fmtInt(s.hoursSlept)} hours asleep`);
  if (s.greenDays > 0) parts.push(`${fmtInt(s.greenDays)} green days`);
  if (s.workouts > 0) parts.push(`${fmtInt(s.workouts)} workouts`);
  else if (s.hrvChangePercent !== null) parts.push(`hrv ${fmtSignedPct(s.hrvChangePercent)}`);
  const persona = buildCopy(stats).persona.hero.toLowerCase();
  const numbers = parts.slice(0, 3).join(", ");
  return `my ${stats.meta.year}, wrapped: ${numbers || `${fmtInt(s.daysCovered)} days tracked`}. apparently i'm ${persona.startsWith("the ") ? persona : `the ${persona}`}.`;
}

/** X's documented post web intent (docs.x.com, read 2026-12-05). The person presses Post. */
export function xIntentUrl(text: string): string {
  return `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
}

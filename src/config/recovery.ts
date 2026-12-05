// Recovery colour bands.
//
// ASSUMPTION: WHOOP shows recovery as red, yellow and green, but no WHOOP page this build could
// read states the cut-offs. Checked on 2026-12-05: the developer docs recovery page
// (https://developer.whoop.com/docs/developing/user-data/recovery) gives no thresholds, the Locker
// article returned HTTP 403, and support.whoop.com articles render only with JavaScript.
// These bands are the prompt's fallback (0 to 33 red, 34 to 66 yellow, 67 to 100 green).
// No threshold number is printed on any card or in the UI.

export type RecoveryBand = "red" | "yellow" | "green";

export const RECOVERY_BANDS_ARE_ASSUMED = true;

export const RECOVERY_BANDS = {
  redMax: 33,
  yellowMax: 66,
} as const;

export function recoveryBand(score: number): RecoveryBand {
  const s = Math.round(score);
  if (s <= RECOVERY_BANDS.redMax) return "red";
  if (s <= RECOVERY_BANDS.yellowMax) return "yellow";
  return "green";
}

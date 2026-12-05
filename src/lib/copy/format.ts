// Number formatting for cards. Locale independent so renders are identical everywhere.

function group(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** 12,345 */
export function fmtInt(n: number): string {
  const r = Math.round(n);
  const s = group(String(Math.abs(r)));
  return r < 0 ? `-${s}` : s;
}

/** One decimal with separators: 2,624.1 */
export function fmt1(n: number): string {
  const r = Math.round(n * 10) / 10;
  const [i, d = "0"] = Math.abs(r).toFixed(1).split(".");
  return `${r < 0 ? "-" : ""}${group(i)}.${d}`;
}

/** 2.47M, 327k, 4.2k, 950 */
export function fmtCompact(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (a >= 1e6) return `${sign}${trim((a / 1e6).toFixed(2))}M`;
  if (a >= 1e5) return `${sign}${Math.round(a / 1e3)}k`;
  if (a >= 1e3) return `${sign}${trim((a / 1e3).toFixed(1))}k`;
  return `${sign}${Math.round(a)}`;
}

function trim(s: string): string {
  return s.replace(/\.?0+$/, "");
}

/** Ratio with a multiplication sign, as on the reference cards: 12×, 4.7×, 0.53× */
export function fmtRatio(r: number): string {
  if (r >= 10) return `${fmtInt(r)}\u00d7`;
  if (r >= 1) return `${trim(r.toFixed(1))}\u00d7`;
  return `${trim(r.toFixed(2))}\u00d7`;
}

/** Signed whole percent with an ASCII hyphen: +11%, -6%, 0% */
export function fmtSignedPct(p: number): string {
  const r = Math.round(p);
  if (r > 0) return `+${r}%`;
  if (r < 0) return `-${Math.abs(r)}%`;
  return "0%";
}

export function plural(n: number, one: string, many: string): string {
  return `${fmtInt(n)} ${Math.round(n) === 1 ? one : many}`;
}

/** 23:30 from minutes after midnight. */
export function clock(minuteOfDay: number): string {
  const m = ((Math.round(minuteOfDay) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

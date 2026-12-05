// Small numeric helpers that never return NaN or Infinity: empty input gives null.

export function finite(n: number | null | undefined): number | null {
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

export function mean(xs: readonly number[]): number | null {
  if (xs.length === 0) return null;
  let s = 0;
  for (const x of xs) s += x;
  return finite(s / xs.length);
}

export function sum(xs: readonly number[]): number {
  let s = 0;
  for (const x of xs) s += x;
  return s;
}

export function median(xs: readonly number[]): number | null {
  if (xs.length === 0) return null;
  const a = [...xs].sort((x, y) => x - y);
  const mid = Math.floor(a.length / 2);
  return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
}

export function ratio(a: number | null, b: number | null): number | null {
  if (a === null || b === null || b === 0) return null;
  return finite(a / b);
}

export function clamp01(x: number | null): number {
  if (x === null || !Number.isFinite(x)) return 0;
  return Math.min(1, Math.max(0, x));
}

export function round(x: number, digits = 0): number {
  const f = 10 ** digits;
  return Math.round(x * f) / f;
}

/** Index of the largest value (earliest wins ties), considering only allowed indexes. */
export function argMax(values: readonly (number | null)[], allowed?: (i: number) => boolean): number | null {
  let best: number | null = null;
  values.forEach((v, i) => {
    if (v === null || (allowed && !allowed(i))) return;
    if (best === null || v > (values[best] as number)) best = i;
  });
  return best;
}

export function argMin(values: readonly (number | null)[], allowed?: (i: number) => boolean): number | null {
  let best: number | null = null;
  values.forEach((v, i) => {
    if (v === null || (allowed && !allowed(i))) return;
    if (best === null || v < (values[best] as number)) best = i;
  });
  return best;
}

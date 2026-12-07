import { sportNameLower } from "@/art/categories";
import type { WrapStats } from "@/lib/stats/schema";
import { NAME_FALLBACK } from "@/lib/stats/name";
import { daysBetween, MONTH_LONG, MONTH_SHORT, WEEKDAY_LONG } from "@/lib/stats/time";
import { clock, fmt1, fmtCompact, fmtInt, plural } from "./format";

// The training-first deck: which cards a person gets, in what order and layout, and the copy for
// each card. Deterministic templates only. No model ever writes or sees this text.

export const DECK_IDS = [
  "favourite",
  "load",
  "lifting",
  "hardest",
  "week",
  "distance",
  "climb",
  "steps",
  "zones",
  "recovery",
  "sleep",
  "nights",
  "sleepneed",
  "hrv",
  "heart",
  "vitals",
  "summary",
  "strainday",
] as const;
export type DeckId = (typeof DECK_IDS)[number];

export const LAYOUTS = ["poster", "ledger", "split", "dial", "bleed"] as const;
export type LayoutId = (typeof LAYOUTS)[number];

export const PREFERRED_LAYOUT: Record<DeckId, LayoutId> = {
  favourite: "poster",
  load: "ledger",
  lifting: "split",
  hardest: "dial",
  week: "bleed",
  distance: "poster",
  climb: "ledger",
  steps: "split",
  zones: "ledger",
  recovery: "bleed",
  sleep: "split",
  nights: "ledger",
  sleepneed: "split",
  hrv: "poster",
  heart: "dial",
  vitals: "bleed",
  summary: "ledger",
  strainday: "dial",
};

const MIN_DAYS = 14;

/** Whether a card has enough data to be shown (section 7 of the brief). */
export function cardAvailable(id: DeckId, s: WrapStats): boolean {
  const t = s.training;
  switch (id) {
    case "favourite":
    case "load":
      return t.totals.sessions >= 1;
    case "lifting":
      return t.lifting.has;
    case "hardest":
    case "zones":
      return t.hardest !== null;
    case "week":
      return t.weeks.length >= 4;
    case "distance":
      return s.distance.has;
    case "climb":
      return s.climb.has;
    case "steps":
      return s.steps.has;
    case "recovery":
      return s.recovery.scoredDays >= MIN_DAYS;
    case "sleep":
      return s.sleep.nights >= MIN_DAYS;
    case "nights":
      return s.nights.has;
    case "sleepneed":
      return s.sleepNeed.has && (s.sleepNeed.avgTotalNeedMinutes ?? 0) > 0;
    case "hrv":
      return s.hrv.days >= MIN_DAYS;
    case "heart":
      return s.heart.has;
    case "vitals":
      return s.vitals.has;
    case "summary":
      return s.strain.scoredDays + s.sleep.nights + s.recovery.scoredDays + t.totals.sessions > 0;
    case "strainday":
      return t.hardest === null && s.strain.scoredDays >= 1;
  }
}

const WITH_TRAINING: DeckId[] = ["favourite", "load", "lifting", "hardest", "week", "distance", "climb", "steps", "zones", "recovery", "sleep", "nights", "sleepneed", "hrv", "heart", "vitals", "summary"];
const WITHOUT_TRAINING: DeckId[] = ["strainday", "recovery", "sleep", "nights", "sleepneed", "hrv", "heart", "vitals", "steps", "summary"];

export interface DeckCard {
  id: DeckId;
  layout: LayoutId;
}

/**
 * The person's deck: the kept cards in order, each with a layout. A card keeps its preferred
 * layout unless the previous card used it; then it takes the next layout in the cycle that
 * differs from the previous one.
 */
export function buildDeck(s: WrapStats): DeckCard[] {
  const order = s.training.hardest === null ? WITHOUT_TRAINING : WITH_TRAINING;
  const out: DeckCard[] = [];
  for (const id of order) {
    if (!cardAvailable(id, s)) continue;
    const prev = out[out.length - 1]?.layout;
    let layout = PREFERRED_LAYOUT[id];
    if (layout === prev) {
      const start = LAYOUTS.indexOf(layout);
      for (let i = 1; i <= LAYOUTS.length; i++) {
        const next = LAYOUTS[(start + i) % LAYOUTS.length];
        if (next !== prev) {
          layout = next;
          break;
        }
      }
    }
    out.push({ id, layout });
  }
  return out;
}

export interface Item {
  value: string;
  label: string;
}

export interface DeckCopy {
  hero: string;
  heroUnit: string;
  /** Lowercase headline that adds facts the hero does not contain. */
  head: string;
  /** At most three stats. */
  strip: Item[];
  /** Ledger rows, three to five, used instead of a strip. */
  rows: Item[];
  /** Text drawn inside the chart, by the chart's own keys. Every number here counts. */
  chart: Record<string, string>;
  /** Axis ticks (month letters, clock times). Scale marks, not stats: left out of the number check. */
  axis: string[];
  /** Summary only: up to six stats in a three-column grid. */
  grid?: Item[];
  /** Fill of the plain ring when this card lands on the dial layout, 0 to 1. */
  ring?: number | null;
  foot: string | null;
  alt: string;
}

/** Number tokens of a string, so "1,234" and "1234" match. Digits glued to a letter (Z4) are labels, not numbers. */
/** A label of a series that may share values with its siblings ("Z1 8m" and "Z5 8m"). */
export const isSeriesLabel = (text: string) => /^Z\d /.test(text);

/** A stat in a text: its number and its unit ("" when the number stands alone). */
export interface StatToken {
  n: string;
  unit: string;
}

const UNIT_ALIASES: Record<string, string> = { hour: "h", hours: "h", h: "h", min: "min", minute: "min", minutes: "min", m: "m", metre: "m", metres: "m", km: "km" };
/** Words that are the unit of the number before them. Anything else leaves the number bare. */
const UNIT_WORDS = new Set(["%", "°c", "ms", "bpm", "kcal", "k", "day", "night", "session", "workout", "nap", "step", "week", "time", "cycle", "disturbance", "breath", "score", "year", "sport"]);

function unitOf(raw: string | undefined): string {
  if (!raw) return "";
  const w = raw.toLowerCase();
  if (UNIT_ALIASES[w]) return UNIT_ALIASES[w];
  if (UNIT_WORDS.has(w)) return w;
  const single = w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w;
  return UNIT_WORDS.has(single) ? single : "";
}

/**
 * The stats a text states: each number with its unit, so "67%" and "67 ms" are two stats while
 * "247 h" and "247 hours" are one. Dates ("nov 9") and scales ("out of 21") are not stats.
 */
export function statTokens(text: string): StatToken[] {
  // "out of 21" names a scale, not a stat.
  text = text.replace(/\bout of \d+\b/gi, "");
  text = text.replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\u00a0]+\d{1,2}\b/gi, "$1");
  return [...text.matchAll(/(?<![A-Za-z\d.,])(\d[\d,]*(?:\.\d+)?)(?:[\s\u00a0]?(%|°C|[A-Za-z]+))?/g)].map((m) => ({
    n: m[1].replace(/,/g, "").replace(/\.0+$/, ""),
    unit: unitOf(m[2]),
  }));
}

/** Two tokens are the same stat when the numbers match and the units match, or either is bare. */
export const sameStat = (a: StatToken, b: StatToken) => a.n === b.n && (a.unit === b.unit || a.unit === "" || b.unit === "");

export function numberTokens(text: string): string[] {
  // A day of the month after its month name ("aug 25", "nov 9") is a date, not a stat.
  text = text.replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\u00a0]+\d{1,2}\b/gi, "$1");
  return [...text.matchAll(/(?<![A-Za-z\d.,])\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, "").replace(/\.0+$/, ""));
}

/** Every text element of a card, in drawing priority order. */
export function copyElements(c: DeckCopy): string[] {
  return [
    c.hero,
    c.heroUnit,
    c.head,
    ...Object.values(c.chart),
    ...c.strip.flatMap((i) => [i.value, i.label]),
    ...c.rows.flatMap((i) => [i.label, i.value]),
    ...(c.grid ?? []).flatMap((i) => [i.value, i.label]),
    ...(c.foot ? [c.foot] : []),
  ].filter((t) => t.length > 0);
}

/**
 * Keeps every number on a card unique. Text is offered in drawing priority order: the hero first,
 * then headline parts, chart labels and finally the strip slots, each of which may list fallback
 * candidates. Anything that would repeat a number already on the card is left out.
 */
export class NumberLedger {
  // Stats already on the card. A repeat is the same stat (number and unit), not the same digits.
  private used: StatToken[] = [];

  private fits(texts: string[]) {
    const tokens = texts.flatMap(statTokens);
    const clash = (a: StatToken, i: number) => tokens.some((b, j) => j !== i && sameStat(a, b)) || this.used.some((u) => sameStat(a, u));
    return !tokens.some(clash);
  }

  private take(texts: string[]) {
    this.used.push(...texts.flatMap(statTokens));
  }

  /** Text that must appear. */
  fixed(text: string): string {
    this.take([text]);
    return text;
  }

  /**
   * Labels of one series (the zones of a bar: "Z1 8m", "Z5 8m"). Each is kept when its numbers are
   * new to the rest of the card; two members of the series may share a value.
   */
  series(texts: (string | null)[]): (string | null)[] {
    const before = [...this.used];
    const out = texts.map((t) => (t !== null && statTokens(t).every((a) => !before.some((u) => sameStat(a, u))) ? t : null));
    this.take(out.filter((t): t is string => t !== null));
    return out;
  }

  /** Text that appears only when its numbers are new to the card. */
  optional(text: string): string | null {
    if (!this.fits([text])) return null;
    this.take([text]);
    return text;
  }

  /** Joins the parts that keep numbers unique. The first part always stays. */
  parts(parts: (string | null)[], sep: string): string {
    const kept: string[] = [];
    for (const p of parts) {
      if (p === null) continue;
      if (kept.length === 0 || this.fits([p])) {
        this.take([p]);
        kept.push(p);
      }
    }
    return kept.join(sep);
  }

  /** One candidate per slot; a slot whose candidates all repeat a number is dropped. */
  slots(slots: Item[][]): Item[] {
    const out: Item[] = [];
    for (const candidates of slots) {
      const pick = candidates.find((c) => this.fits([c.value, c.label]));
      if (!pick) continue;
      this.take([pick.value, pick.label]);
      out.push(pick);
    }
    return out;
  }
}


const lower = (s: string) => s.toLowerCase();
/** No-break space: keeps a number on the same line as its unit. */
const NB = " ";
const hours = (min: number) => (min >= 6000 ? fmtInt(min / 60) : fmt1(min / 60));
const pct = (x: number) => `${fmtInt(x * 100)}%`;
/** The number a formatted value shows, so differences use what the reader sees. */
const shown = (text: string) => Number(text.replace(/,/g, ""));
/** "up 6 ms", "down 3 bpm", or "unchanged" when it rounds to zero. */
const change = (n: number, unit: string) => (Math.round(n) === 0 ? "unchanged" : `${n > 0 ? "up" : "down"} ${fmtInt(Math.abs(n))}\u00a0${unit}`);
const dateShort = (date: string) => `${lower(MONTH_SHORT[Number(date.slice(5, 7)) - 1])}${NB}${Number(date.slice(8, 10))}`;
const weekdayShort = (i: number) => WEEKDAY_LONG[i].slice(0, 3);
const monthName = (i: number) => lower(MONTH_LONG[i]);
/** "a 1.6 hour gap", "an 8.1 hour gap". */
const article = (n: string) => (/^(8|11|18)(\D|$)/.test(n) ? "an" : "a");
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null);
const median = (xs: number[]) => {
  if (!xs.length) return null;
  const v = [...xs].sort((a, b) => a - b);
  return v[Math.floor(v.length / 2)];
};

type Draft = Omit<DeckCopy, "alt" | "axis" | "rows" | "chart" | "foot"> & Partial<Pick<DeckCopy, "rows" | "chart" | "foot" | "axis">>;

function finish(d: Draft): DeckCopy {
  const c: Omit<DeckCopy, "alt"> = { rows: [], chart: {}, foot: null, axis: [], ...d };
  const alt = [c.head, `${c.hero} ${c.heroUnit}`, ...c.strip.map((i) => `${i.value} ${i.label}`), ...c.rows.map((i) => `${i.label} ${i.value}`), ...(c.grid ?? []).map((i) => `${i.label} ${i.value}`), c.foot ?? ""]
    .filter(Boolean)
    .join(". ")
    .replace(/\s+/g, " ")
    .trim();
  return { ...c, alt };
}

/** Keyed chart labels; a label whose numbers are already on the card falls back to its plain form. */
function chartLabels(L: NumberLedger, entries: [string, string | null, string?][]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, text, plain] of entries) {
    if (text === null) continue;
    const kept = L.optional(text) ?? (plain !== undefined ? L.optional(plain) : null);
    if (kept !== null && kept !== "") out[key] = kept;
  }
  return out;
}

export function favouriteCopy(s: WrapStats): DeckCopy {
  const t = s.training;
  const fav = t.favourite.bySessions!;
  const L = new NumberLedger();
  const total = t.totals.minutes;
  const hero = L.fixed(fav.name.toUpperCase());
  const heroUnit = L.fixed(plural(fav.sessions, "session", "sessions"));
  const other = t.favourite.byMinutes;
  const head =
    t.favourite.agree || !other
      ? L.parts([`${hours(fav.minutes)}${NB}hours of it`, total > 0 ? `${pct(fav.minutes / total)} of your training time` : null], ", ")
      : L.parts([`${hours(fav.minutes)}${NB}hours of it`, `${sportNameLower(other.name)} took more time: ${hours(other.minutes)}${NB}hours`], ". ");
  // Each of the top five gets its name under its own segment, with its count when that number is new.
  const top = t.sports.slice(0, 5);
  const chart = chartLabels(L, top.flatMap((sp, i): [string, string | null, string?][] => [[`name${i}`, sp.name], [`count${i}`, i === 0 ? null : fmtInt(sp.sessions)]]));
  const wd = t.favourite.topWeekday;
  const strip = L.slots([
    [{ value: `${fmtInt(fav.minutes / fav.sessions)} min`, label: "an average session" }, ...(fav.avgStrain !== null ? [{ value: fmt1(fav.avgStrain), label: "average strain" }] : [])],
    // Days with training are on the next card (load), so they are not repeated here.
    [...(wd ? [{ value: fmtInt(wd.count), label: `sessions on ${WEEKDAY_LONG[wd.weekday]}s` }] : []), { value: fmtInt(fav.kcal), label: `kcal of ${sportNameLower(fav.name)}` }],
  ]);
  return finish({ hero, heroUnit, head, strip, chart });
}

export function loadCopy(s: WrapStats): DeckCopy {
  const t = s.training;
  const L = new NumberLedger();
  const lift = t.categories.find((c) => c.category === "lift")?.minutes ?? 0;
  const hero = L.fixed(hours(t.totals.minutes));
  const heroUnit = L.fixed("hours of training");
  const head = L.parts([plural(t.totals.sessions, "session", "sessions"), `on ${plural(t.totals.activeDays, "day", "days")}`], " ");
  // A group with a single sport in it is named after that sport ("walking"); otherwise the group.
  const groupName = (cat: string) => {
    const inGroup = t.sports.filter((sp) => sp.category === cat && sp.sessions > 0);
    return inGroup.length === 1 ? sportNameLower(inGroup[0].name) : CATEGORY_WORD[cat];
  };
  const chart = chartLabels(L, t.categories.map((c, i): [string, string] => [`cat${i}`, groupName(c.category)]));
  // Sessions over the calendar weeks from the first day with data to the end of the window, so
  // a year that started in June is not divided by the days with records only.
  const spanDays = s.meta.dataStart ? daysBetween(s.meta.dataStart, s.meta.windowEnd) + 1 : s.meta.daysCovered;
  const rows = L.slots([
    // Strength hours are the next card's number (lifting), so this card gives the rest of the
    // total: the hero minus the lifting hero as printed, so the two cards add up.
    [{ value: `${lift > 0 ? restHours(hero, hours(lift)) : hero} h`, label: lift > 0 ? "of cardio and sport" : "of cardio and sport, no strength sessions" }],
    [{ value: fmtInt(t.totals.kcal), label: "kcal in workouts" }],
    ...(t.totals.cycleKcal !== null ? [[{ value: fmtInt(t.totals.cycleKcal), label: "kcal across all your days" }]] : []),
    [{ value: fmt1(t.totals.sessions / Math.max(1, spanDays / 7)), label: "sessions a week" }],
  ]);
  return finish({ hero, heroUnit, head, strip: [], rows, chart, ring: total(lift, t.totals.minutes) });
}

/** Total minus part, from the two numbers as printed, at the precision of the finer one. */
/**
 * How the largest part of a whole is described. "most of it" is only said when the part is over
 * half; otherwise the part is named with its share ("Z2 the biggest at 26%").
 */
export function leadPhrase(name: string, share: number): string {
  return share > 0.5 ? `most of it ${name}` : `${name} the biggest at ${pct(share)}`;
}

/** A zone's time as its label shows it: hours with one decimal from an hour up, minutes below. */
export function zoneTime(min: number): { text: string; hours: number } {
  if (min >= 60) {
    const text = hours(min);
    return { text: `${text}h`, hours: shown(text) };
  }
  const text = fmtInt(min);
  return { text: `${text}m`, hours: shown(text) / 60 };
}

function restHours(total: string, part: string) {
  const d = Math.max(...[total, part].map((x) => (x.includes(".") ? 1 : 0)));
  const r = shown(total) - shown(part);
  return d ? fmt1(r) : fmtInt(r);
}

const total = (part: number, whole: number) => (whole > 0 ? part / whole : null);

export const CATEGORY_WORD: Record<string, string> = {
  lift: "strength",
  // Running, walking, hiking and the rest: "running" would misname a year of walks.
  run: "on foot",
  ride: "cycling",
  water: "water",
  mind: "mobility",
  combat: "combat",
  racket: "racket",
  ball: "team sport",
  conditioning: "conditioning",
  other: "other",
};

export function liftingCopy(s: WrapStats): DeckCopy {
  const l = s.training.lifting;
  const L = new NumberLedger();
  const hero = L.fixed(hours(l.minutes));
  const heroUnit = L.fixed("hours in strength sessions");
  const head = L.parts(
    [plural(l.sessions, "session", "sessions"), l.avgSessionMinutes !== null ? `${fmtInt(l.avgSessionMinutes)}${NB}min each` : null, l.shareOfMinutes !== null ? `${pct(l.shareOfMinutes)} of your training time` : null],
    ", ",
  );
  const busiest = l.weekly.reduce<(typeof l.weekly)[number] | null>((b, w) => (!b || w.minutes > b.minutes ? w : b), null);
  const strip = L.slots([
    ...(l.avgStrain !== null ? [[{ value: fmt1(l.avgStrain), label: "average strain" }]] : []),
    [{ value: `${fmtInt(l.hardMinutes)} min`, label: "in Z4 and Z5" }],
    ...(busiest ? [[{ value: dateShort(busiest.weekStart).toUpperCase(), label: "the busiest week" }]] : []),
  ]);
  return finish({ hero, heroUnit, head, strip, ring: l.shareOfMinutes });
}

export function hardestCopy(s: WrapStats): DeckCopy {
  const h = s.training.hardest!;
  const L = new NumberLedger();
  const hero = L.fixed(fmt1(h.strain));
  const heroUnit = L.fixed("strain, out of 21");
  const head = L.parts([`${sportNameLower(h.name)} on ${weekdayShort(h.weekday)}, ${dateShort(h.date)}`, plural(h.minutes, "minute", "minutes").replace(" ", NB), `max ${fmtInt(h.maxHr)}${NB}bpm`], ", ");
  const avg = s.training.totals.avgStrain;
  // Zones with the most minutes claim their numbers first.
  const zoneOrder = h.zoneMinutes.map((m, z) => ({ m, z })).sort((a, b) => b.m - a.m);
  const chart = chartLabels(L, [["avg", avg !== null ? `your average ${fmt1(avg)}` : null]]);
  // Every zone gets its minutes; a zone under half a minute shows 0.
  const zl = L.series(zoneOrder.map(({ m, z }) => `Z${z} ${fmtInt(m)}m`));
  zoneOrder.forEach(({ z }, i) => {
    if (zl[i]) chart[`z${z}`] = zl[i]!;
  });
  // The sum of the Z4 and Z5 labels as they read ("Z4 13m" and "Z5 8m" make 21), not of the raw minutes.
  const hard = Math.round(h.zoneMinutes[4]) + Math.round(h.zoneMinutes[5]);
  const strip = L.slots([
    [{ value: fmtInt(h.avgHr), label: "avg bpm" }],
    [{ value: fmtInt(h.kcal), label: "kcal" }],
    [...(h.maxHrShare !== null ? [{ value: pct(h.maxHrShare), label: "of your max" }] : []), { value: `${fmtInt(hard)} min`, label: "in Z4 and Z5" }],
  ]);
  const foot = h.percentRecorded < 90 ? L.optional(`${fmtInt(h.percentRecorded)} percent of this session's heart rate was recorded`) : null;
  return finish({ hero, heroUnit, head, strip, chart, foot, ring: h.strain / 21 });
}

export function weekCopy(s: WrapStats): DeckCopy {
  const t = s.training;
  const bw = t.busiestWeek!;
  const L = new NumberLedger();
  const hero = L.fixed(fmt1(bw.minutes / 60));
  const heroUnit = L.fixed("hours in your busiest week");
  const head = L.parts([`${plural(bw.sessions, "session", "sessions")} in the week of ${dateShort(bw.weekStart)}`], "");
  const bm = t.busiestMonth;
  const avg = mean(t.weeks.map((w) => w.minutes));
  const strip = L.slots([
    ...(bm ? [[{ value: `${hours(bm.minutes)} h`, label: `in ${monthName(bm.month)}, the top month` }]] : []),
    ...(avg !== null ? [[{ value: `${fmt1(avg / 60)} h`, label: "in a normal week" }]] : []),
    [{ value: fmtInt(t.weeks.length), label: "weeks with a session" }],
  ]);
  return finish({ hero, heroUnit, head, strip });
}

export function distanceCopy(s: WrapStats): DeckCopy {
  const d = s.distance;
  const L = new NumberLedger();
  const hero = L.fixed(fmt1(d.totalMeter / 1000));
  const heroUnit = L.fixed("km covered");
  const lead = d.sports[0];
  const head = L.parts([plural(d.sessionCount, "session", "sessions") + " with distance", lead && d.totalMeter > 0 ? leadPhrase(sportNameLower(lead.name), lead.meter / d.totalMeter) : null], ", ");
  const chart = chartLabels(L, d.sports.slice(0, 3).map((sp, i): [string, string, string] => [`sport${i}`, `${sportNameLower(sp.name)} ${fmt1(sp.meter / 1000)}${NB}km`, sportNameLower(sp.name)]));
  const sessions = s.training.totals.sessions;
  const strip = L.slots([
    ...(d.longest ? [[{ value: `${fmt1(d.longest.meter / 1000)} km`, label: `${sportNameLower(d.longest.name)} on ${dateShort(d.longest.date)}, the longest` }]] : []),
    ...(sessions > 0 ? [[{ value: pct(Math.min(1, d.sessionCount / sessions)), label: "of sessions had distance" }]] : []),
  ]);
  return finish({ hero, heroUnit, head, strip, chart });
}

export function climbCopy(s: WrapStats): DeckCopy {
  const c = s.climb;
  const L = new NumberLedger();
  const hero = L.fixed(fmtInt(c.totalGainMeter));
  const heroUnit = L.fixed("metres climbed");
  const head = L.parts([plural(c.sessionCount, "session", "sessions") + " with altitude"], "");
  const week = c.weekly.reduce<(typeof c.weekly)[number] | null>((b, w) => (!b || w.gainMeter > b.gainMeter ? w : b), null);
  const big = c.biggest;
  const rows = L.slots([
    ...(big
      ? [
          [
            { value: `${fmtInt(big.gainMeter)} m`, label: `biggest climb, ${sportNameLower(big.name)} on ${dateShort(big.date)}` },
          ],
        ]
      : []),
    ...(week ? [[{ value: `${fmtInt(week.gainMeter)} m`, label: `top week, ${dateShort(week.weekStart)}` }]] : []),
    ...(c.sessionCount > 0 ? [[{ value: `${fmtInt(c.totalGainMeter / c.sessionCount)} m`, label: "average per session" }]] : []),
  ]);
  return finish({ hero, heroUnit, head, strip: [], rows });
}

export function stepsCopy(s: WrapStats): DeckCopy {
  const st = s.steps;
  const L = new NumberLedger();
  const hero = L.fixed(fmtCompact(st.total));
  const heroUnit = L.fixed("steps");
  const head = L.parts([`${plural(st.daysWithCount, "day", "days")} counted`, st.dailyAverage !== null ? `${fmtInt(st.dailyAverage)} a day on average` : null], ", ");
  const peakMonth = st.monthly.reduce((b, m) => (m.total > b.total ? m : b), st.monthly[0]);
  const chart = chartLabels(L, [["peak", peakMonth.total > 0 ? `${monthName(peakMonth.month)} ${fmtCompact(peakMonth.total)}` : null, monthName(peakMonth.month)]]);
  const strip = L.slots([...(st.peakDay ? [[{ value: fmtInt(st.peakDay.count), label: `on ${dateShort(st.peakDay.date)}, the top day` }]] : [])]);
  const foot = st.daysWithCount < s.meta.daysCovered ? "shown only for days that have a step count" : null;
  return finish({ hero, heroUnit, head, strip, chart, foot, ring: s.meta.daysCovered > 0 ? st.daysWithCount / s.meta.daysCovered : null });
}

export function zonesCopy(s: WrapStats): DeckCopy {
  const z = s.training.zones;
  const L = new NumberLedger();
  // The hero is the sum of the Z4 and Z5 labels as they read, so the card adds up.
  const hero = L.fixed(fmt1(zoneTime(z.minutes[4]).hours + zoneTime(z.minutes[5]).hours));
  const heroUnit = L.fixed("hours in Z4 and Z5");
  const peak = z.peakZone !== null && z.totalMinutes > 0 ? leadPhrase(`Z${z.peakZone}`, z.minutes[z.peakZone] / z.totalMinutes) : null;
  const head = L.parts([`${hours(z.totalMinutes)}${NB}workout hours counted`, peak ? (peak.startsWith("most") ? peak.replace("most of it ", "most of it in ") : peak) : null], ", ");
  const order = z.minutes.map((m, i) => ({ m, i })).sort((a, b) => b.m - a.m);
  const zl = L.series(order.map(({ m, i }) => `Z${i} ${zoneTime(m).text}`));
  const chart: Record<string, string> = {};
  order.forEach(({ i }, k) => {
    if (zl[k]) chart[`z${i}`] = zl[k]!;
  });
  const up = z.totalMinutes > 0 ? (z.minutes[3] + z.minutes[4] + z.minutes[5]) / z.totalMinutes : null;
  const rows = L.slots([
    ...(up !== null ? [[{ value: pct(up), label: "of workout time in Z3 and up" }]] : []),
    [{ value: fmtInt(z.workouts), label: "workouts with heart-rate zones" }],
    [{ value: `${fmtInt(z.minutes[5])} min`, label: "in Z5, the top zone" }],
  ]);
  return finish({ hero, heroUnit, head, strip: [], rows, chart, ring: up });
}

export function recoveryCopy(s: WrapStats): DeckCopy {
  const r = s.recovery;
  const L = new NumberLedger();
  const hero = L.fixed(`${fmtInt(r.avg ?? 0)}%`);
  const heroUnit = L.fixed("average recovery");
  const head = L.parts([`${fmtInt(r.counts.green)} green`, `${fmtInt(r.counts.yellow)} amber`, `${fmtInt(r.counts.red)} red days`], ", ");
  const extremes = r.scoredDays >= 30;
  const green = s.streaks.green.length;
  const strip = L.slots(
    extremes
      ? [
          ...(r.highMonth !== null ? [[{ value: `${fmtInt(r.monthlyAvg[r.highMonth]!)}%`, label: `in ${monthName(r.highMonth)}, the top month` }]] : []),
          ...(r.lowMonth !== null ? [[{ value: `${fmtInt(r.monthlyAvg[r.lowMonth]!)}%`, label: `in ${monthName(r.lowMonth)}, the lowest` }]] : []),
          ...(green > 0 ? [[{ value: fmtInt(green), label: "green days in a row" }]] : []),
        ]
      : [[{ value: fmtInt(r.scoredDays), label: "days with a recovery score" }]],
  );
  return finish({ hero, heroUnit, head, strip, ring: r.avg !== null ? r.avg / 100 : null });
}

export function sleepCopy(s: WrapStats): DeckCopy {
  const sl = s.sleep;
  const L = new NumberLedger();
  const hero = L.fixed(fmt1(sl.avgHoursPerNight ?? 0));
  const heroUnit = L.fixed("hours asleep a night");
  const wake = median(sl.bands.map((b) => b.wake));
  const head = L.parts(
    [
      sl.avgPerformance !== null ? `${fmtInt(sl.avgPerformance)}% sleep performance` : `${plural(sl.nights, "night", "nights")} tracked`,
      sl.medianOnsetMinute !== null ? `usually asleep around ${clock(sl.medianOnsetMinute)}` : null,
      wake !== null ? `up around ${clock(wake)}` : null,
    ],
    ", ",
  );
  const strip = L.slots([
    ...(sl.avgConsistency !== null ? [[{ value: `${fmtInt(sl.avgConsistency)}%`, label: "sleep consistency" }]] : []),
    [{ value: fmtInt(sl.nights), label: "nights tracked" }],
    [{ value: fmtInt(sl.totalHours), label: "hours asleep in all" }],
  ]);
  const notes: string[] = [];
  if ((sl.noDataAvgMinutes ?? 0) >= 5) {
    const n = L.optional(`about ${fmtInt(sl.noDataAvgMinutes!)} minutes a night had no sleep signal`);
    if (n) notes.push(n);
  }
  const first = sl.bands[0]?.date;
  if (first && first > s.meta.windowStart && Number(first.slice(5, 7)) > Number(s.meta.windowStart.slice(5, 7)) + 1) notes.push(`nights shown from ${dateShort(first)}`);
  return finish({ hero, heroUnit, head, strip, foot: notes.length ? notes.join(". ") : null, ring: sl.avgPerformance !== null ? sl.avgPerformance / 100 : null });
}

export function nightsCopy(s: WrapStats): DeckCopy {
  const n = s.nights;
  const L = new NumberLedger();
  const eff = n.efficiencyNights >= 14 && n.avgEfficiency !== null;
  const inBed = n.avgInBedMinutes ?? 0;
  const hero = L.fixed(eff ? `${fmtInt(n.avgEfficiency!)}%` : fmt1(inBed / 60));
  const heroUnit = L.fixed(eff ? "sleep efficiency" : "hours in bed a night");
  const head = L.parts([eff ? `${fmt1(inBed / 60)}${NB}hours in bed a night` : null, n.avgAwakeMinutes !== null ? `${fmtInt(n.avgAwakeMinutes)}${NB}min of it awake` : null].filter((x): x is string => x !== null), ", ");
  const sh = n.stageShare;
  const chart = chartLabels(L, sh ? [["rem", "rem"], ["sws", "deep"], ["light", "light"]] : []);
  const rows = L.slots([
    ...(n.avgCycles !== null ? [[{ value: fmt1(n.avgCycles), label: "sleep cycles a night" }]] : []),
    ...(n.avgDisturbances !== null ? [[{ value: fmt1(n.avgDisturbances), label: "disturbances a night" }]] : []),
    ...(sh ? [[{ value: `${fmtInt(sh.rem * 100)} / ${fmtInt(sh.sws * 100)} / ${fmtInt(sh.light * 100)}`, label: "percent rem, deep and light" }]] : []),
    ...(n.respiratoryNights >= 14 && n.avgRespiratoryRate !== null ? [[{ value: fmt1(n.avgRespiratoryRate), label: "breaths a minute, on average" }]] : []),
  ]);
  return finish({ hero, heroUnit, head, strip: [], rows, chart, ring: eff ? n.avgEfficiency! / 100 : null });
}

export function sleepNeedCopy(s: WrapStats): DeckCopy {
  const n = s.sleepNeed;
  const L = new NumberLedger();
  const need = n.avgTotalNeedMinutes ?? 0;
  const base = n.avgBaselineMinutes ?? 0;
  const debt = n.avgDebtMinutes ?? 0;
  const strain = n.avgStrainNeedMinutes ?? 0;
  const nap = n.avgNapReliefMinutes ?? 0;
  const hero = L.fixed(fmt1(need / 60));
  const heroUnit = L.fixed("hours of sleep needed a night");
  const slept = n.avgAsleepMinutes;
  let head: string;
  if (slept === null) head = L.parts([`across ${plural(n.nights, "night", "nights")}`], "");
  else {
    // The gap is the difference of the two numbers as printed, so the card adds up.
    const s1 = fmt1(slept / 60);
    const gap = shown(hero) - shown(s1);
    const g = fmt1(Math.abs(gap));
    if (g === "0.0") head = L.parts([`slept ${s1}, about what was needed`], "");
    else if (gap > 0) head = L.parts([`slept ${s1}, ${article(g)} ${g} hour gap ${n.shortNights * 2 > n.nights ? "most nights" : "on average"}`], "");
    else head = L.parts([`slept ${s1}, ${g} hours more than needed on average`], "");
  }
  const chart = chartLabels(L, [
    ["baseline", `${fmt1(base / 60)}${NB}h baseline`, "baseline"],
    ["debt", Math.round(debt) >= 1 ? `+${fmtInt(debt)}${NB}min sleep debt` : null, "sleep debt"],
    ["strain", Math.round(strain) >= 1 ? `+${fmtInt(strain)}${NB}min strain` : null, "recent strain"],
    ["nap", Math.round(nap) >= 1 ? `naps cut ${fmtInt(nap)}${NB}min` : null, "naps"],
    ["total", "your need"],
    ["slept", slept !== null ? "what you slept" : null],
  ]);
  const relief = n.avgReliefAfterNapMinutes;
  const strip = L.slots([
    [...(n.napCount > 0 ? [{ value: fmtInt(n.napCount), label: `naps, ${hours(n.napMinutes)} hours` }] : []), { value: fmtInt(n.nights), label: "nights counted" }],
    ...(relief !== null && Math.round(relief) >= 1 ? [[{ value: `${fmtInt(relief)} min`, label: "less need the night after a nap" }]] : []),
    [{ value: fmtInt(n.shortNights), label: "nights under the need" }],
  ]);
  return finish({ hero, heroUnit, head, strip, chart, ring: slept !== null && need > 0 ? slept / need : null });
}

export function hrvCopy(s: WrapStats): DeckCopy {
  const h = s.hrv;
  const L = new NumberLedger();
  const hero = L.fixed(fmtInt(h.avg ?? 0));
  const heroUnit = L.fixed("ms, your average HRV");
  const full = h.monthlyMean.flatMap((v, i) => (v !== null && s.meta.monthStatus[i] === "full" ? [i] : []));
  const from = full.length >= 2 ? full[0] : null;
  const to = full.length >= 2 ? full[full.length - 1] : null;
  const rhr = s.restingHr;
  const head = L.parts(
    [
      from !== null && to !== null ? `HRV ${change(Math.round(h.monthlyMean[to]!) - Math.round(h.monthlyMean[from]!), "ms")} from ${monthName(from)} to ${monthName(to)}` : `across ${plural(h.days, "day", "days")}`,
      rhr.startMonth !== null && rhr.endMonth !== null ? `resting heart rate ${change(Math.round(rhr.monthlyMean[rhr.endMonth]!) - Math.round(rhr.monthlyMean[rhr.startMonth]!), "bpm")}` : null,
    ],
    ", ",
  );
  const strip = L.slots([
    ...(h.highMonth !== null ? [[{ value: `${fmtInt(h.monthlyMean[h.highMonth]!)} ms`, label: `in ${monthName(h.highMonth)}, the top month` }]] : []),
    ...(h.peak ? [[{ value: `${fmtInt(h.peak.value)} ms`, label: `on ${dateShort(h.peak.date)}, the top day` }]] : []),
    ...(h.lowMonth !== null ? [[{ value: `${fmtInt(h.monthlyMean[h.lowMonth]!)} ms`, label: `in ${monthName(h.lowMonth)}, the lowest` }]] : []),
  ]);
  return finish({ hero, heroUnit, head, strip });
}

/** The year's highest heart rate, from a workout or a whole day. */
export function heartPeak(s: WrapStats): number {
  return Math.max(s.heart.peakCycleMaxHr ?? 0, s.heart.peakWorkoutMaxHr ?? 0);
}

export function heartCopy(s: WrapStats): DeckCopy {
  const he = s.heart;
  const L = new NumberLedger();
  const peak = heartPeak(s);
  const hero = L.fixed(fmtInt(peak));
  const heroUnit = L.fixed("bpm, the year's highest");
  const body = he.bodyMaxHr;
  const head = L.parts(
    [he.avgCycleHr !== null ? `${fmtInt(he.avgCycleHr)}${NB}bpm on an average day` : null, body ? `${pct(peak / body)} of your max at the peak` : he.avgRestingHr !== null ? `${fmtInt(he.avgRestingHr)}${NB}bpm resting` : null].filter((x): x is string => x !== null),
    ", ",
  );
  const chart = chartLabels(L, [["rest", he.avgRestingHr !== null ? "resting" : null], ["day", he.avgCycleHr !== null ? "a normal day" : null], ["peak", "peak"]]);
  const strip = L.slots([
    ...(body ? [[{ value: fmtInt(body), label: "your max heart rate" }]] : []),
    ...(he.avgWorkoutMaxHr !== null ? [[{ value: fmtInt(he.avgWorkoutMaxHr), label: "average workout max" }]] : []),
    ...(he.avgRestingHr !== null ? [[{ value: fmtInt(he.avgRestingHr), label: "resting bpm on average" }]] : []),
  ]);
  return finish({ hero, heroUnit, head, strip, chart, ring: body ? peak / body : null });
}

/** Which vital leads the card: the one with more nights, among those that meet the minimum. */
export function vitalsLead(s: WrapStats): "spo2" | "skin" {
  const v = s.vitals;
  const spo2 = v.spo2Nights >= 14 && v.avgSpo2 !== null;
  const skin = v.skinNights >= 14 && v.avgSkinTempC !== null;
  return spo2 && (!skin || v.spo2Nights >= v.skinNights) ? "spo2" : "skin";
}

export function vitalsCopy(s: WrapStats): DeckCopy {
  const v = s.vitals;
  const L = new NumberLedger();
  const lead = vitalsLead(s);
  const spo2 = v.spo2Nights >= 14 && v.avgSpo2 !== null;
  const skin = v.skinNights >= 14 && v.avgSkinTempC !== null;
  const hero = L.fixed(lead === "spo2" ? `${fmt1(v.avgSpo2!)}%` : `${fmt1(v.avgSkinTempC!)}°C`);
  const heroUnit = L.fixed(lead === "spo2" ? "average SpO2" : "average skin temperature");
  const head =
    lead === "spo2" && skin
      ? L.parts([`skin temperature averaged ${fmt1(v.avgSkinTempC!)}°C`], "")
      : lead === "skin" && spo2
        ? L.parts([`SpO2 averaged ${fmt1(v.avgSpo2!)}%`], "")
        : L.parts([`across ${plural(lead === "spo2" ? v.spo2Nights : v.skinNights, "night", "nights")}`], "");
  const strip = L.slots([
    ...(v.spo2Nights > 0 ? [[{ value: fmtInt(v.spo2Nights), label: "nights with SpO2" }]] : []),
    ...(v.skinNights > 0 ? [[{ value: fmtInt(v.skinNights), label: "nights with skin temperature" }]] : []),
  ]);
  return finish({ hero, heroUnit, head, strip });
}

export function summaryCopy(s: WrapStats): DeckCopy {
  const t = s.training;
  const L = new NumberLedger();
  const name = s.meta.firstName.trim();
  const hero = L.fixed(name && name !== NAME_FALLBACK ? name : "your year");
  // The year itself is in the header, so the unit does not repeat it.
  const heroUnit = L.fixed(`${plural(s.meta.daysCovered, "day", "days")} logged this year`);
  const head = [
    s.sleep.nights > 0 ? `${plural(s.sleep.nights, "night", "nights")} slept` : null,
    s.recovery.scoredDays > 0 ? `${fmtInt(s.recovery.scoredDays)} recovery scores` : null,
    t.totals.sessions > 0 ? plural(t.totals.sessions, "workout", "workouts") : null,
    // Fallbacks for a short year, where the counts above match the days logged.
    s.recovery.counts.green > 0 ? `${fmtInt(s.recovery.counts.green)} green days` : null,
    s.sleep.totalHours > 0 ? `${fmtInt(s.sleep.totalHours)} hours asleep` : null,
    s.strain.avg !== null ? `${fmt1(s.strain.avg)} average day strain` : null,
  ]
    .reduce<string[]>((kept, p) => {
      // At most three parts; a part is offered to the ledger only while there is room for it.
      const ok = p !== null && kept.length < 3 ? L.optional(p) : null;
      return ok ? [...kept, ok] : kept;
    }, [])
    .join(", ");
  const fav = t.favourite.bySessions;
  const last: Item[] = [
    ...(t.hardest ? [{ value: fmt1(t.hardest.strain), label: "strain, the hardest session" }] : []),
    ...(s.distance.has ? [{ value: `${fmt1(s.distance.totalMeter / 1000)} km`, label: "covered" }] : []),
    ...(s.steps.has ? [{ value: fmtCompact(s.steps.total), label: "steps" }] : []),
  ];
  const grid = L.slots([
    ...(t.totals.sessions > 0 ? [[{ value: `${hours(t.totals.minutes)} h`, label: "of training" }]] : []),
    ...(fav ? [[{ value: fav.name.toUpperCase(), label: "favourite" }]] : []),
    ...(s.recovery.avg !== null ? [[{ value: `${fmtInt(s.recovery.avg)}%`, label: "average recovery" }]] : []),
    ...(s.sleep.avgHoursPerNight !== null ? [[{ value: `${fmt1(s.sleep.avgHoursPerNight)} h`, label: "asleep a night" }]] : []),
    ...(s.hrv.avg !== null ? [[{ value: `${fmtInt(s.hrv.avg)} ms`, label: "average HRV" }]] : []),
    ...(last.length ? [last] : []),
  ]);
  const chart = chartLabels(L, [["green", "green"], ["amber", "amber"], ["red", "red days"]]);
  return finish({ hero, heroUnit, head, strip: [], grid, chart });
}

/** Fallback for a year with no scored workout: the hardest day by day strain. */
export function strainDayCopy(s: WrapStats): DeckCopy {
  const p = s.strain.peak!;
  const L = new NumberLedger();
  const hero = L.fixed(fmt1(p.strain));
  const heroUnit = L.fixed("day strain, out of 21");
  const head = L.parts([`${dateShort(p.date)}: no logged workout, all-day strain`], "");
  const avg = s.strain.avg;
  const chart = chartLabels(L, [["avg", avg !== null ? `a normal day ${fmt1(avg)}` : null]]);
  const strip = L.slots([[{ value: fmtInt(p.kcal), label: "kcal that day" }], [{ value: fmtInt(p.avgHr), label: "avg bpm" }], [{ value: fmtInt(p.maxHr), label: "max bpm" }]]);
  return finish({ hero, heroUnit, head, strip, chart, ring: p.strain / 21 });
}

export type CopyBuilder = (s: WrapStats) => DeckCopy;

export const DECK_COPY: Record<DeckId, CopyBuilder> = {
  favourite: favouriteCopy,
  load: loadCopy,
  lifting: liftingCopy,
  hardest: hardestCopy,
  week: weekCopy,
  distance: distanceCopy,
  climb: climbCopy,
  steps: stepsCopy,
  zones: zonesCopy,
  recovery: recoveryCopy,
  sleep: sleepCopy,
  nights: nightsCopy,
  sleepneed: sleepNeedCopy,
  hrv: hrvCopy,
  heart: heartCopy,
  vitals: vitalsCopy,
  summary: summaryCopy,
  strainday: strainDayCopy,
};

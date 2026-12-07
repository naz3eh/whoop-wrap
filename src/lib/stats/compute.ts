import { recoveryBand } from "@/config/recovery";
import type { Cycle, RawWhoopYear, Sleep, Workout } from "@/lib/whoop/schemas";
import { sanitizeFirstName } from "./name";
import { computeExtras, type BodyMeasurement } from "./training";
import { argMax, argMin, finite, mean, median, ratio, sum } from "./math";
import type { MonthStatus, WrapStats } from "./schema";
import {
  addDays,
  dayOfMonth,
  daysBetween,
  lastDayOfMonth,
  localDate,
  localMinuteOfDay,
  monthIndex,
  offsetLabel,
  toMs,
  weekdayIndex,
} from "./time";

/** Fewer recovery scores than this and the year counts as low data. */
const MIN_RECOVERY_DAYS = 30;

export interface ComputeOptions {
  /** ISO instant that stands for "now". Open cycles end here. */
  asOf: string;
  year: number;
  /** Checks that a character exists in both card fonts. */
  hasGlyph?: (ch: string) => boolean;
  /** The single body-measurement record, or null when it could not be read. */
  body?: BodyMeasurement | null;
}

interface DayWorkout {
  sport: string;
  minutes: number;
}

interface Day {
  date: string;
  strain: number | null;
  kilojoule: number | null;
  avgHr: number | null;
  maxHr: number | null;
  recovery: number | null;
  hrv: number | null;
  restingHr: number | null;
  asleepMin: number | null;
  light: number;
  deep: number;
  rem: number;
  performance: number | null;
  consistency: number | null;
  onsetMin: number | null;
  /** Local minute of day when the main sleep ended. */
  wakeMin: number | null;
  mainSleepMin: number;
  naps: number;
  napMin: number;
  workouts: DayWorkout[];
}

const KJ_PER_KCAL = 4.184;
const MS_PER_MIN = 60_000;

/** `functional_fitness` and `functional-fitness` both become `Functional Fitness`. */
export function sportDisplayName(name: string): string {
  return name
    .replace(/[_-]+/g, " ")
    .trim()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(" ")
    .slice(0, 40);
}

function emptyDay(date: string): Day {
  return {
    date,
    strain: null,
    kilojoule: null,
    avgHr: null,
    maxHr: null,
    recovery: null,
    hrv: null,
    restingHr: null,
    asleepMin: null,
    light: 0,
    deep: 0,
    rem: 0,
    performance: null,
    consistency: null,
    onsetMin: null,
    wakeMin: null,
    mainSleepMin: 0,
    naps: 0,
    napMin: 0,
    workouts: [],
  };
}

function asleepParts(s: Sleep) {
  const st = s.score!.stage_summary;
  const light = st.total_light_sleep_time_milli / MS_PER_MIN;
  const deep = st.total_slow_wave_sleep_time_milli / MS_PER_MIN;
  const rem = st.total_rem_sleep_time_milli / MS_PER_MIN;
  return { light, deep, rem, total: light + deep + rem };
}

interface CycleSpan {
  id: number;
  start: number;
  end: number;
  offset: string;
  day: string;
}

/**
 * Day model: the day of a cycle is the local calendar date (in the cycle's own offset) of the
 * midpoint between its start and end. An open cycle ends at `asOf`. When two cycles land on the
 * same day, the longer one is the day's primary cycle and supplies strain, recovery and sleep.
 */
export function cycleDay(c: Pick<Cycle, "start" | "end" | "timezone_offset">, asOfMs: number): string {
  const s = toMs(c.start);
  const e = c.end ? toMs(c.end) : Math.max(asOfMs, s);
  return localDate((s + e) / 2, c.timezone_offset);
}

function buildDays(raw: RawWhoopYear, asOfMs: number, windowStart: string, windowEnd: string) {
  const inWindow = (d: string) => d >= windowStart && d <= windowEnd;
  const spans: CycleSpan[] = raw.cycle.map((c) => {
    const start = toMs(c.start);
    const end = c.end ? toMs(c.end) : Math.max(asOfMs, start);
    return { id: c.id, start, end, offset: c.timezone_offset, day: cycleDay(c, asOfMs) };
  });
  const spanById = new Map(spans.map((s) => [s.id, s]));
  const days = new Map<string, Day>();
  const primary = new Set<number>();
  const cycleById = new Map(raw.cycle.map((c) => [c.id, c]));

  // Longest cycle first, so it claims its day.
  for (const span of [...spans].sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start)) {
    if (!inWindow(span.day) || days.has(span.day)) continue;
    primary.add(span.id);
    const day = emptyDay(span.day);
    const c = cycleById.get(span.id)!;
    if (c.score_state === "SCORED" && c.score) {
      day.strain = finite(c.score.strain);
      day.kilojoule = finite(c.score.kilojoule);
      day.avgHr = finite(c.score.average_heart_rate);
      day.maxHr = finite(c.score.max_heart_rate);
    }
    days.set(span.day, day);
  }

  for (const r of raw.recovery) {
    if (r.score_state !== "SCORED" || !r.score || r.score.user_calibrating) continue;
    if (!primary.has(r.cycle_id)) continue;
    const day = days.get(spanById.get(r.cycle_id)!.day)!;
    day.recovery = finite(r.score.recovery_score);
    day.hrv = finite(r.score.hrv_rmssd_milli);
    day.restingHr = finite(r.score.resting_heart_rate);
  }

  const dayForSleep = (s: Sleep): Day | null => {
    const span = spanById.get(s.cycle_id);
    if (span) {
      if (!s.nap && !primary.has(span.id)) return null;
      return days.get(span.day) ?? null;
    }
    // Cycle not fetched (edge of the window): fall back to the local date of waking.
    const d = localDate(toMs(s.end), s.timezone_offset);
    if (!inWindow(d)) return null;
    if (!days.has(d)) days.set(d, emptyDay(d));
    return days.get(d)!;
  };

  for (const s of raw.sleep) {
    if (s.score_state !== "SCORED" || !s.score) continue;
    const day = dayForSleep(s);
    if (!day) continue;
    const p = asleepParts(s);
    if (s.nap) {
      day.naps += 1;
      day.napMin += p.total;
      continue;
    }
    day.asleepMin = (day.asleepMin ?? 0) + p.total;
    day.light += p.light;
    day.deep += p.deep;
    day.rem += p.rem;
    const startMs = toMs(s.start);
    const onset = localMinuteOfDay(startMs, s.timezone_offset);
    if (p.total >= day.mainSleepMin) {
      day.mainSleepMin = p.total;
      day.performance = finite(s.score.sleep_performance_percentage ?? null);
      day.consistency = finite(s.score.sleep_consistency_percentage ?? null);
      day.onsetMin = onset;
      day.wakeMin = localMinuteOfDay(toMs(s.end), s.timezone_offset);
    }
  }

  const sortedSpans = [...spans].sort((a, b) => a.start - b.start);
  const findSpan = (ms: number) => {
    let lo = 0;
    let hi = sortedSpans.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const s = sortedSpans[mid];
      if (ms < s.start) hi = mid - 1;
      else if (ms >= s.end) lo = mid + 1;
      else return s;
    }
    return null;
  };

  for (const w of raw.workout) {
    if (w.score_state !== "SCORED" || !w.score) continue;
    const startMs = toMs(w.start);
    const span = findSpan(startMs);
    const date = span ? span.day : localDate(startMs, w.timezone_offset);
    if (!inWindow(date)) continue;
    if (!days.has(date)) days.set(date, emptyDay(date));
    days.get(date)!.workouts.push(toDayWorkout(w));
  }

  return [...days.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

function toDayWorkout(w: Workout): DayWorkout {
  return {
    sport: sportDisplayName(w.sport_name),
    minutes: Math.max(0, (toMs(w.end) - toMs(w.start)) / MS_PER_MIN),
  };
}

function monthStatuses(year: number, dataStart: string | null, windowEnd: string): MonthStatus[] {
  const endMonth = monthIndex(windowEnd);
  const endIsMonthEnd = windowEnd === lastDayOfMonth(year, endMonth);
  return Array.from({ length: 12 }, (_, m): MonthStatus => {
    if (!dataStart || m > endMonth) return "empty";
    const startMonth = monthIndex(dataStart);
    if (m < startMonth) return "empty";
    if (m === startMonth && dayOfMonth(dataStart) > 1) return "partial";
    if (m === endMonth && !endIsMonthEnd) return "partial";
    return "full";
  });
}

function monthly(days: Day[], pick: (d: Day) => number | null): (number | null)[] {
  const buckets: number[][] = Array.from({ length: 12 }, () => []);
  for (const d of days) {
    const v = pick(d);
    if (v !== null) buckets[monthIndex(d.date)].push(v);
  }
  return buckets.map((b) => mean(b));
}

/** Lowest and highest complete month, or nulls when there is no real contrast. */
export function lowHigh(values: (number | null)[], status: MonthStatus[]) {
  const full = (i: number) => status[i] === "full";
  const candidates = values.filter((v, i) => v !== null && full(i));
  if (candidates.length < 2) return { lowMonth: null, highMonth: null };
  const lowMonth = argMin(values, full);
  const highMonth = argMax(values, full);
  if (lowMonth === null || highMonth === null || values[lowMonth] === values[highMonth]) {
    return { lowMonth: null, highMonth: null };
  }
  return { lowMonth, highMonth };
}

interface Run {
  length: number;
  start: string | null;
  end: string | null;
}

/** Longest run of consecutive calendar days that pass the test. Earliest run wins ties. */
export function longestRun(dates: string[], test: (date: string) => boolean): Run {
  let best: Run = { length: 0, start: null, end: null };
  let curStart: string | null = null;
  let curLen = 0;
  for (const d of dates) {
    if (test(d)) {
      if (curLen === 0) curStart = d;
      curLen += 1;
      if (curLen > best.length) best = { length: curLen, start: curStart, end: d };
    } else {
      curLen = 0;
    }
  }
  return best;
}

function calendar(start: string, end: string): string[] {
  const n = daysBetween(start, end);
  if (n < 0) return [];
  return Array.from({ length: n + 1 }, (_, i) => addDays(start, i));
}

function hrvChange(values: number[]): number | null {
  const n = values.length;
  if (n < 2) return null;
  const k = n >= 56 ? 28 : Math.floor(n / 2);
  const early = mean(values.slice(0, k));
  const late = mean(values.slice(n - k));
  if (early === null || late === null || early === 0) return null;
  return finite(Math.round(((late - early) / early) * 100));
}

export function computeWrap(raw: RawWhoopYear, opts: ComputeOptions): WrapStats {
  const asOfMs = toMs(opts.asOf);
  const year = opts.year;
  const asOfDate = new Date(asOfMs).toISOString().slice(0, 10);
  const windowStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  const windowEnd = asOfDate < yearEnd ? asOfDate : yearEnd;

  const days = windowEnd >= windowStart ? buildDays(raw, asOfMs, windowStart, windowEnd) : [];
  const byDate = new Map(days.map((d) => [d.date, d]));
  const dataStart = days[0]?.date ?? null;
  const status = monthStatuses(year, dataStart, windowEnd);

  // Offset label: the most common offset among cycles in the window (earliest wins ties).
  const offsetCounts = new Map<string, number>();
  for (const c of raw.cycle) {
    const d = cycleDay(c, asOfMs);
    if (d < windowStart || d > windowEnd) continue;
    const label = offsetLabel(c.timezone_offset);
    offsetCounts.set(label, (offsetCounts.get(label) ?? 0) + 1);
  }
  let topOffset = "UTC";
  let topCount = 0;
  for (const [label, n] of offsetCounts) if (n > topCount) [topOffset, topCount] = [label, n];

  // Sleep
  const sleepDays = days.filter((d) => d.asleepMin !== null);
  const asleep = sleepDays.map((d) => d.asleepMin as number);
  const totalAsleep = sum(asleep);
  const stageTotal = sum(sleepDays.map((d) => d.light + d.deep + d.rem));
  const monthlyAvgHours = monthly(days, (d) => (d.asleepMin === null ? null : d.asleepMin / 60));
  const onsetAfterNoon = sleepDays.filter((d) => d.onsetMin !== null).map((d) => ((d.onsetMin as number) - 720 + 1440) % 1440);
  const medianAfterNoon = median(onsetAfterNoon);
  const sleep: WrapStats["sleep"] = {
    nights: sleepDays.length,
    totalHours: totalAsleep / 60,
    avgHoursPerNight: mean(asleep.map((m) => m / 60)),
    monthlyAvgHours,
    stageShare:
      stageTotal > 0
        ? {
            rem: sum(sleepDays.map((d) => d.rem)) / stageTotal,
            deep: sum(sleepDays.map((d) => d.deep)) / stageTotal,
            light: sum(sleepDays.map((d) => d.light)) / stageTotal,
          }
        : null,
    avgPerformance: mean(days.filter((d) => d.performance !== null).map((d) => d.performance as number)),
    avgConsistency: mean(days.filter((d) => d.consistency !== null).map((d) => d.consistency as number)),
    naps: sum(days.map((d) => d.naps)),
    napMinutes: sum(days.map((d) => d.napMin)),
    medianOnsetMinute: medianAfterNoon === null ? null : (medianAfterNoon + 720) % 1440,
    noDataAvgMinutes: null,
    bands: sleepDays
      .filter((d) => d.onsetMin !== null && d.wakeMin !== null)
      .map((d) => ({ date: d.date, onset: Math.round(d.onsetMin as number) % 1440, wake: Math.round(d.wakeMin as number) % 1440 })),
    ...lowHigh(monthlyAvgHours, status),
  };

  // Recovery
  const recDays = days.filter((d) => d.recovery !== null);
  const recList = recDays.map((d) => ({ date: d.date, score: Math.round(d.recovery as number), band: recoveryBand(d.recovery as number) }));
  const counts = { red: 0, yellow: 0, green: 0 };
  for (const r of recList) counts[r.band] += 1;
  const monthlyRec = monthly(days, (d) => d.recovery);
  const weekdayBuckets: number[][] = Array.from({ length: 7 }, () => []);
  for (const d of recDays) weekdayBuckets[weekdayIndex(d.date)].push(d.recovery as number);
  const recovery: WrapStats["recovery"] = {
    days: recList,
    scoredDays: recList.length,
    counts,
    avg: mean(recDays.map((d) => d.recovery as number)),
    monthlyAvg: monthlyRec,
    weekdayAvg: weekdayBuckets.map((b) => mean(b)),
    ...lowHigh(monthlyRec, status),
  };

  // Strain
  const strainDays = days.filter((d) => d.strain !== null);
  const avgStrain = mean(strainDays.map((d) => d.strain as number));
  let peakDay: Day | null = null;
  for (const d of strainDays) if (!peakDay || (d.strain as number) > (peakDay.strain as number)) peakDay = d;
  const longest = peakDay?.workouts.reduce<DayWorkout | null>((a, w) => (!a || w.minutes > a.minutes ? w : a), null) ?? null;
  const strain: WrapStats["strain"] = {
    scoredDays: strainDays.length,
    avg: avgStrain,
    peak: peakDay
      ? {
          date: peakDay.date,
          strain: peakDay.strain as number,
          kcal: (peakDay.kilojoule ?? 0) / KJ_PER_KCAL,
          avgHr: peakDay.avgHr ?? 0,
          maxHr: peakDay.maxHr ?? 0,
          workoutCount: peakDay.workouts.length,
          longestSport: longest?.sport ?? null,
        }
      : null,
    ratio: peakDay ? ratio(peakDay.strain, avgStrain) : null,
  };

  // HRV
  const hrvDays = days.filter((d) => d.hrv !== null);
  const monthlyHrv = monthly(days, (d) => d.hrv);
  let hrvPeak: Day | null = null;
  for (const d of hrvDays) if (!hrvPeak || (d.hrv as number) > (hrvPeak.hrv as number)) hrvPeak = d;
  const bandBuckets: number[][] = Array.from({ length: 12 }, () => []);
  for (const d of hrvDays) bandBuckets[monthIndex(d.date)].push(d.hrv as number);
  const hrv: WrapStats["hrv"] = {
    days: hrvDays.length,
    avg: mean(hrvDays.map((d) => d.hrv as number)),
    monthlyMean: monthlyHrv,
    changePercent: hrvChange(hrvDays.map((d) => d.hrv as number)),
    firstMonth: hrvDays.length ? monthIndex(hrvDays[0].date) : null,
    peak: hrvPeak ? { date: hrvPeak.date, value: hrvPeak.hrv as number } : null,
    ...lowHigh(monthlyHrv, status),
    monthlyBand: bandBuckets.map((b) => (b.length ? { low: Math.min(...b), high: Math.max(...b) } : null)),
  };

  // Resting heart rate: year average and the change from the first to the last complete month.
  const monthlyRhr = monthly(days, (d) => d.restingHr);
  const fullWithRhr = monthlyRhr.flatMap((v, i) => (v !== null && status[i] === "full" ? [i] : []));
  const rhrStart = fullWithRhr.length >= 2 ? fullWithRhr[0] : null;
  const rhrEnd = fullWithRhr.length >= 2 ? fullWithRhr[fullWithRhr.length - 1] : null;
  const restingHr: WrapStats["restingHr"] = {
    avg: mean(days.filter((d) => d.restingHr !== null).map((d) => d.restingHr as number)),
    monthlyMean: monthlyRhr,
    startMonth: rhrStart,
    endMonth: rhrEnd,
    change: rhrStart !== null && rhrEnd !== null ? finite((monthlyRhr[rhrEnd] as number) - (monthlyRhr[rhrStart] as number)) : null,
  };

  // Workout days, for the run of training days.
  // Streaks: a missing day breaks a run.
  const cal = dataStart ? calendar(dataStart, windowEnd) : [];
  const green = longestRun(cal, (d) => {
    const r = byDate.get(d)?.recovery;
    return r != null && recoveryBand(r) === "green";
  });
  const greenScores =
    green.start && green.end
      ? calendar(green.start, green.end)
          .slice(-30)
          .map((d) => ({ date: d, score: Math.round(byDate.get(d)!.recovery as number) }))
      : [];
  const streaks: WrapStats["streaks"] = {
    green: { ...green, scores: greenScores },
    sleep7: longestRun(cal, (d) => (byDate.get(d)?.asleepMin ?? 0) >= 420),
    workout: longestRun(cal, (d) => (byDate.get(d)?.workouts.length ?? 0) > 0),
    greenDays: counts.green,
  };

  // Under a month of recovery scores the deck reads as a short year.
  const lowData = recovery.scoredDays < MIN_RECOVERY_DAYS;

  const cycleDayById = new Map<number, string>();
  for (const c of raw.cycle) {
    const d = cycleDay(c, asOfMs);
    if (d >= windowStart && d <= windowEnd) cycleDayById.set(c.id, d);
  }
  const extras = computeExtras(raw, { windowStart, windowEnd, monthStatus: status, cycleDayById, body: opts.body ?? null });
  sleep.noDataAvgMinutes = extras.noDataAvgMinutes;

  return {
    meta: {
      firstName: sanitizeFirstName(raw.firstName, opts.hasGlyph),
      year,
      windowStart,
      windowEnd,
      daysCovered: days.length,
      dataStart,
      offsetLabel: topOffset,
      monthStatus: status,
      lowData,
    },
    sleep,
    recovery,
    strain,
    hrv,
    streaks,
    training: extras.training,
    distance: extras.distance,
    climb: extras.climb,
    steps: extras.steps,
    nights: extras.nights,
    sleepNeed: extras.sleepNeed,
    heart: extras.heart,
    vitals: extras.vitals,
    restingHr,
  };
}

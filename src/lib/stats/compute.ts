import { COMPARISONS, type ComparisonConstant } from "@/config/comparisons";
import { PERSONA_THRESHOLDS as T, PERSONA_TYPES, type PersonaId, type PersonaType } from "@/config/persona";
import { recoveryBand } from "@/config/recovery";
import type { Cycle, RawWhoopYear, Sleep, Workout } from "@/lib/whoop/schemas";
import { sanitizeFirstName } from "./name";
import { argMax, argMin, clamp01, finite, mean, median, ratio, round, sum } from "./math";
import type { MonthStatus, WrapStats } from "./schema";
import {
  addDays,
  dayOfMonth,
  daysBetween,
  isWeekend,
  lastDayOfMonth,
  localDate,
  localMinuteOfDay,
  monthIndex,
  offsetLabel,
  toMs,
  weekdayIndex,
} from "./time";

export interface ComputeOptions {
  /** ISO instant that stands for "now". Open cycles end here. */
  asOf: string;
  year: number;
  /** Checks that a character exists in both card fonts. */
  hasGlyph?: (ch: string) => boolean;
}

interface DayWorkout {
  sport: string;
  minutes: number;
  kcal: number;
  distanceKm: number | null;
  zones: number[] | null;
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
  const sc = w.score!;
  const z = sc.zone_durations;
  return {
    sport: sportDisplayName(w.sport_name),
    minutes: Math.max(0, (toMs(w.end) - toMs(w.start)) / MS_PER_MIN),
    kcal: finite(sc.kilojoule / KJ_PER_KCAL) ?? 0,
    distanceKm: typeof sc.distance_meter === "number" ? finite(sc.distance_meter / 1000) : null,
    zones: z
      ? [z.zone_zero_milli, z.zone_one_milli, z.zone_two_milli, z.zone_three_milli, z.zone_four_milli, z.zone_five_milli].map(
          (v) => v / MS_PER_MIN,
        )
      : null,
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

function pickComparison(totalKm: number, totalHours: number, list: ComparisonConstant[]): WrapStats["comparisons"] {
  const closest = (you: number, items: ComparisonConstant[], toUnit: (c: ComparisonConstant) => number) => {
    let best: { c: ComparisonConstant; r: number } | null = null;
    for (const c of items) {
      const them = toUnit(c);
      if (them <= 0) continue;
      const r = you / them;
      if (!best || Math.abs(Math.log(r)) < Math.abs(Math.log(best.r))) best = { c, r };
    }
    return best;
  };
  if (totalKm >= 50) {
    const pick = closest(totalKm, list.filter((c) => c.kind === "route"), (c) => c.value);
    if (pick) {
      return { kind: "route", id: pick.c.id, label: pick.c.label, you: totalKm, them: pick.c.value, unit: "km", ratio: pick.r };
    }
  }
  if (totalHours > 0) {
    const pick = closest(totalHours, list.filter((c) => c.kind === "film"), (c) => c.value / 60);
    if (pick) {
      return { kind: "film", id: pick.c.id, label: pick.c.label, you: totalHours, them: pick.c.value / 60, unit: "h", ratio: pick.r };
    }
    return { kind: "days", id: "full-days", label: "full days", you: totalHours / 24, them: 1, unit: "days", ratio: totalHours / 24 };
  }
  return null;
}

export function scorePersona(inputs: WrapStats["persona"]["inputs"]): Record<PersonaType, number> {
  const c = (x: number | null) => clamp01(x);
  const rm = T.recoveryMachine;
  const gr = T.grinder;
  const v = (x: number | null, f: (n: number) => number) => (x === null ? null : f(x));
  return {
    "recovery-machine":
      0.5 * c(v(inputs.avgRecovery, (x) => (x - rm.recoveryFloor) / rm.recoverySpan)) +
      0.5 * c(v(inputs.greenShare, (x) => (x - rm.greenFloor) / rm.greenSpan)),
    grinder:
      c(v(inputs.avgDayStrain, (x) => (x - gr.strainFloor) / gr.strainSpan)) *
      (inputs.avgRecovery !== null && inputs.avgRecovery < gr.lowRecoveryBelow ? 1 : gr.damping),
    metronome: c(v(inputs.avgSleepConsistency, (x) => (x - T.metronome.consistencyFloor) / T.metronome.consistencySpan)),
    "night-owl": c(v(inputs.medianOnsetHoursAfterNoon, (x) => (x - T.nightOwl.onsetFloor) / T.nightOwl.onsetSpan)),
    "weekend-warrior": c(v(inputs.weekendWorkoutShare, (x) => (x - T.weekendWarrior.baseline) / T.weekendWarrior.span)),
    "comeback-kid": c(v(inputs.hrvChangePercent, (x) => x / T.comebackKid.hrvSpanPercent)),
  };
}

export function pickPersona(scores: Record<PersonaType, number>, recoveryDays: number): PersonaId {
  if (recoveryDays < T.minRecoveryDays) return "fresh-start";
  let best: PersonaType = PERSONA_TYPES[0];
  for (const t of PERSONA_TYPES) if (scores[t] > scores[best]) best = t;
  return best;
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
  const hrv: WrapStats["hrv"] = {
    days: hrvDays.length,
    avg: mean(hrvDays.map((d) => d.hrv as number)),
    monthlyMean: monthlyHrv,
    changePercent: hrvChange(hrvDays.map((d) => d.hrv as number)),
    firstMonth: hrvDays.length ? monthIndex(hrvDays[0].date) : null,
    peak: hrvPeak ? { date: hrvPeak.date, value: hrvPeak.hrv as number } : null,
    ...lowHigh(monthlyHrv, status),
  };

  // Workouts
  const allWorkouts = days.flatMap((d) => d.workouts.map((w) => ({ ...w, date: d.date })));
  const sportMap = new Map<string, { name: string; sessions: number; minutes: number }>();
  for (const w of allWorkouts) {
    const s = sportMap.get(w.sport) ?? { name: w.sport, sessions: 0, minutes: 0 };
    s.sessions += 1;
    s.minutes += w.minutes;
    sportMap.set(w.sport, s);
  }
  const bySport = [...sportMap.values()]
    .sort((a, b) => b.minutes - a.minutes || b.sessions - a.sessions || a.name.localeCompare(b.name))
    .slice(0, 5);
  const byMonth = Array.from({ length: 12 }, () => 0);
  const byWeekday = Array.from({ length: 7 }, () => 0);
  const monthlyDistanceKm = Array.from({ length: 12 }, () => 0);
  let weekend = 0;
  for (const w of allWorkouts) {
    byMonth[monthIndex(w.date)] += 1;
    byWeekday[weekdayIndex(w.date)] += 1;
    if (isWeekend(w.date)) weekend += 1;
    if (w.distanceKm !== null) monthlyDistanceKm[monthIndex(w.date)] += w.distanceKm;
  }
  const distanceKm = sum(monthlyDistanceKm);
  const workouts: WrapStats["workouts"] = {
    count: allWorkouts.length,
    totalMinutes: sum(allWorkouts.map((w) => w.minutes)),
    bySport,
    byMonth,
    byWeekday,
    ...lowHigh(
      byMonth.map((n, i) => (status[i] === "empty" ? null : n)),
      status,
    ),
    weekendShare: allWorkouts.length ? weekend / allWorkouts.length : null,
    distanceKm,
    monthlyDistanceKm,
    kcal: sum(allWorkouts.map((w) => w.kcal)),
    activeDays: days.filter((d) => d.workouts.length > 0).length,
  };

  // Zones
  const zoned = allWorkouts.filter((w) => w.zones !== null);
  const zoneMinutes = [0, 1, 2, 3, 4, 5].map((i) => sum(zoned.map((w) => (w.zones as number[])[i])));
  const zoneTotal = sum(zoneMinutes);
  const zones: WrapStats["zones"] = {
    minutes: zoneMinutes,
    hardMinutes: zoneMinutes[4] + zoneMinutes[5],
    totalMinutes: zoneTotal,
    peakZone: zoneTotal > 0 ? argMax(zoneMinutes) : null,
    workoutsWithZones: zoned.length,
  };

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

  // Persona
  const inputs: WrapStats["persona"]["inputs"] = {
    avgRecovery: recovery.avg,
    greenShare: recovery.scoredDays ? counts.green / recovery.scoredDays : null,
    avgDayStrain: avgStrain,
    avgSleepConsistency: sleep.avgConsistency,
    medianOnsetHoursAfterNoon: medianAfterNoon === null ? null : medianAfterNoon / 60,
    weekendWorkoutShare: workouts.weekendShare,
    hrvChangePercent: hrv.changePercent,
  };
  const scores = scorePersona(inputs);
  const persona: WrapStats["persona"] = {
    id: pickPersona(scores, recovery.scoredDays),
    scores: Object.fromEntries(PERSONA_TYPES.map((t) => [t, round(scores[t], 4)])) as Record<PersonaType, number>,
    inputs,
  };

  const lowData = recovery.scoredDays < T.minRecoveryDays;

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
    workouts,
    zones,
    streaks,
    persona,
    comparisons: pickComparison(distanceKm, sleep.totalHours, COMPARISONS),
    summary: {
      hoursSlept: sleep.totalHours,
      greenDays: counts.green,
      hrvChangePercent: hrv.changePercent,
      workouts: workouts.count,
      peakStrain: strain.peak?.strain ?? null,
      greenStreak: green.length,
      recoveryDays: recovery.scoredDays,
      daysCovered: days.length,
    },
  };
}

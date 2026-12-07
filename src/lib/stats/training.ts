import { categoryOf, isCounted, sportKey, sportName, SPORT_CATEGORIES, type SportCategory } from "@/art/categories";
import type { Cycle, RawWhoopYear, Recovery, Sleep, Workout } from "@/lib/whoop/schemas";
import { finite, mean, sum } from "./math";
import type { MonthStatus, WrapStats } from "./schema";
import { addDays, localDate, monthIndex, toMs, weekdayIndex } from "./time";

// Additive year statistics from the member v2 fields that the original cards did not use:
// training by sport and category, distance, climb, steps, sleep quality, sleep need, heart rate
// and the two recovery vitals. Pure: no I/O, no clock, no randomness. Records that are not
// SCORED are skipped, calibrating recoveries are skipped, and a missing optional field is left
// out of that metric instead of being counted as zero.

export interface BodyMeasurement {
  heightMeter: number;
  weightKilogram: number;
  maxHeartRate: number;
}

const KJ_PER_KCAL = 4.184;
const MS_PER_MIN = 60_000;

/** Minimum-data rules from the deck spec, kept next to the stats they gate. */
export const MIN_DATA = {
  distanceSessions: 5,
  distanceMeter: 10_000,
  climbSessions: 5,
  climbMeter: 100,
  stepDays: 30,
  nights: 14,
  heartCycles: 14,
  vitalsNights: 14,
} as const;

export interface ExtraContext {
  windowStart: string;
  windowEnd: string;
  monthStatus: MonthStatus[];
  /** Local date of each cycle under the day model, by cycle id. */
  cycleDayById: Map<number, string>;
  body: BodyMeasurement | null;
}

/** Monday of the week that contains the date. */
export function weekStart(date: string): string {
  return addDays(date, -weekdayIndex(date));
}

interface CountedWorkout {
  key: string;
  name: string;
  category: SportCategory;
  date: string;
  startMs: number;
  minutes: number;
  strain: number;
  avgHr: number;
  maxHr: number;
  kcal: number;
  percentRecorded: number;
  zones: number[] | null;
  distance: number | null;
  gain: number | null;
  change: number | null;
}

function toCounted(w: Workout): CountedWorkout {
  const sc = w.score!;
  const key = sportKey(w.sport_name);
  const z = sc.zone_durations;
  const startMs = toMs(w.start);
  const opt = (v: number | null | undefined) => (typeof v === "number" ? finite(v) : null);
  return {
    key,
    name: sportName(key),
    category: categoryOf(key),
    date: localDate(startMs, w.timezone_offset),
    startMs,
    minutes: Math.max(0, (toMs(w.end) - startMs) / MS_PER_MIN),
    strain: finite(sc.strain) ?? 0,
    avgHr: finite(sc.average_heart_rate) ?? 0,
    maxHr: finite(sc.max_heart_rate) ?? 0,
    kcal: (finite(sc.kilojoule) ?? 0) / KJ_PER_KCAL,
    percentRecorded: finite(sc.percent_recorded) ?? 0,
    zones: z
      ? [z.zone_zero_milli, z.zone_one_milli, z.zone_two_milli, z.zone_three_milli, z.zone_four_milli, z.zone_five_milli].map((v) => v / MS_PER_MIN)
      : null,
    distance: opt(sc.distance_meter),
    gain: opt(sc.altitude_gain_meter),
    change: opt(sc.altitude_change_meter),
  };
}

const hard = (w: CountedWorkout) => (w.zones ? w.zones[4] + w.zones[5] : 0);
const sumOrNull = (xs: number[]) => (xs.length ? sum(xs) : null);

type SportEntry = WrapStats["training"]["sports"][number];

function sportEntries(ws: CountedWorkout[]): SportEntry[] {
  const groups = new Map<string, CountedWorkout[]>();
  for (const w of ws) groups.set(w.key, [...(groups.get(w.key) ?? []), w]);
  return [...groups.entries()]
    .map(([key, list]) => ({
      key,
      name: list[0].name,
      category: list[0].category,
      sessions: list.length,
      minutes: sum(list.map((w) => w.minutes)),
      avgStrain: mean(list.map((w) => w.strain)),
      kcal: sum(list.map((w) => w.kcal)),
      hardMinutes: sum(list.map(hard)),
      distanceMeter: sumOrNull(list.flatMap((w) => (w.distance === null ? [] : [w.distance]))),
      gainMeter: sumOrNull(list.flatMap((w) => (w.gain === null ? [] : [w.gain]))),
    }))
    .sort((a, b) => b.sessions - a.sessions || b.minutes - a.minutes || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

function weeklySum(ws: CountedWorkout[], pick: (w: CountedWorkout) => number) {
  const m = new Map<string, number>();
  for (const w of ws) m.set(weekStart(w.date), (m.get(weekStart(w.date)) ?? 0) + pick(w));
  return [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

function training(all: CountedWorkout[], counted: CountedWorkout[], cycles: Cycle[], ctx: ExtraContext): WrapStats["training"] {
  const sports = sportEntries(counted);
  const bySessions = sports[0] ?? null;
  let byMinutes: SportEntry | null = null;
  for (const s of sports) {
    if (!byMinutes || s.minutes > byMinutes.minutes || (s.minutes === byMinutes.minutes && s.sessions > byMinutes.sessions)) byMinutes = s;
  }
  let topWeekday: { weekday: number; count: number } | null = null;
  if (bySessions) {
    const counts = Array.from({ length: 7 }, () => 0);
    for (const w of counted) if (w.key === bySessions.key) counts[weekdayIndex(w.date)] += 1;
    const best = counts.reduce((b, n, i) => (n > counts[b] ? i : b), 0);
    topWeekday = { weekday: best, count: counts[best] };
  }

  const scoredCycleKj = cycles.filter((c) => c.score_state === "SCORED" && c.score && ctx.cycleDayById.has(c.id)).map((c) => finite(c.score!.kilojoule) ?? 0);
  const totalMinutes = sum(counted.map((w) => w.minutes));
  const totals: WrapStats["training"]["totals"] = {
    sessions: counted.length,
    minutes: totalMinutes,
    activeDays: new Set(counted.map((w) => w.date)).size,
    kcal: sum(counted.map((w) => w.kcal)),
    avgSessionMinutes: mean(counted.map((w) => w.minutes)),
    avgStrain: mean(counted.map((w) => w.strain)),
    cycleKcal: scoredCycleKj.length ? sum(scoredCycleKj) / KJ_PER_KCAL : null,
    recordedAverage: mean(all.map((w) => w.percentRecorded)),
  };

  // Heart-rate zones over the same counted workouts as every other training number.
  const zoned = counted.filter((w) => w.zones !== null);
  const zoneMinutes = [0, 1, 2, 3, 4, 5].map((i) => sum(zoned.map((w) => w.zones![i])));
  const zoneTotal = sum(zoneMinutes);
  const zones: WrapStats["training"]["zones"] = {
    minutes: zoneMinutes,
    totalMinutes: zoneTotal,
    hardMinutes: zoneMinutes[4] + zoneMinutes[5],
    peakZone: zoneTotal > 0 ? zoneMinutes.indexOf(Math.max(...zoneMinutes)) : null,
    workouts: zoned.length,
  };

  const categories = SPORT_CATEGORIES.map((category) => {
    const list = counted.filter((w) => w.category === category);
    return { category, minutes: sum(list.map((w) => w.minutes)), sessions: list.length };
  })
    .filter((c) => c.sessions > 0)
    .sort((a, b) => b.minutes - a.minutes || b.sessions - a.sessions);

  const lift = counted.filter((w) => w.category === "lift");
  const lifting: WrapStats["training"]["lifting"] = {
    has: lift.length > 0,
    sessions: lift.length,
    minutes: sum(lift.map((w) => w.minutes)),
    avgSessionMinutes: mean(lift.map((w) => w.minutes)),
    avgStrain: mean(lift.map((w) => w.strain)),
    hardMinutes: sum(lift.map(hard)),
    shareOfMinutes: totalMinutes > 0 ? sum(lift.map((w) => w.minutes)) / totalMinutes : null,
    bySport: sportEntries(lift).map((s) => ({ key: s.key, name: s.name, sessions: s.sessions, minutes: s.minutes })),
    weekly: weeklySum(lift, (w) => w.minutes).map(([ws, minutes]) => ({ weekStart: ws, minutes })),
  };

  // Hardest: any scored workout, counted or not, picked from sessions with at least 90 percent of
  // their heart rate recorded; with none of those, from all of them. Ties go to the earlier start.
  const wellRecorded = all.filter((w) => w.percentRecorded >= 90);
  let top: CountedWorkout | null = null;
  for (const w of wellRecorded.length ? wellRecorded : all) if (!top || w.strain > top.strain || (w.strain === top.strain && w.startMs < top.startMs)) top = w;
  const bodyMax = ctx.body?.maxHeartRate ?? null;
  const hardest: WrapStats["training"]["hardest"] = top
    ? {
        date: top.date,
        weekday: weekdayIndex(top.date),
        key: top.key,
        name: top.name,
        category: top.category,
        strain: top.strain,
        minutes: top.minutes,
        avgHr: top.avgHr,
        maxHr: top.maxHr,
        kcal: top.kcal,
        percentRecorded: top.percentRecorded,
        zoneMinutes: top.zones ?? [0, 0, 0, 0, 0, 0],
        maxHrShare: bodyMax ? finite(top.maxHr / bodyMax) : null,
      }
    : null;

  const weekMap = new Map<string, CountedWorkout[]>();
  for (const w of counted) weekMap.set(weekStart(w.date), [...(weekMap.get(weekStart(w.date)) ?? []), w]);
  const weeks = [...weekMap.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([ws, list]) => {
      const byCat = SPORT_CATEGORIES.map((c) => ({ c, m: sum(list.filter((w) => w.category === c).map((w) => w.minutes)) }));
      const topCat = byCat.reduce((b, x) => (x.m > b.m ? x : b), byCat[0]);
      return { weekStart: ws, sessions: list.length, minutes: sum(list.map((w) => w.minutes)), strainSum: sum(list.map((w) => w.strain)), topCategory: topCat.c };
    });
  let busiestWeek: (typeof weeks)[number] | null = null;
  for (const w of weeks) if (!busiestWeek || w.minutes > busiestWeek.minutes) busiestWeek = w;

  const monthMinutes = Array.from({ length: 12 }, () => 0);
  const monthSessions = Array.from({ length: 12 }, () => 0);
  for (const w of counted) {
    monthMinutes[monthIndex(w.date)] += w.minutes;
    monthSessions[monthIndex(w.date)] += 1;
  }
  let busiestMonth: WrapStats["training"]["busiestMonth"] = null;
  for (let m = 0; m < 12; m++) {
    if (ctx.monthStatus[m] !== "full" || monthSessions[m] === 0) continue;
    if (!busiestMonth || monthMinutes[m] > busiestMonth.minutes) busiestMonth = { month: m, minutes: monthMinutes[m], sessions: monthSessions[m] };
  }

  return {
    sports,
    favourite: {
      bySessions,
      byMinutes,
      agree: !!bySessions && !!byMinutes && bySessions.key === byMinutes.key,
      runnerUp: sports[1] ?? null,
      topWeekday,
    },
    totals,
    zones,
    categories,
    lifting,
    hardest,
    weeks,
    busiestWeek,
    busiestMonth,
  };
}

function distance(counted: CountedWorkout[]): WrapStats["distance"] {
  const ws = counted.filter((w) => w.distance !== null);
  const totalMeter = sum(ws.map((w) => w.distance as number));
  const groups = new Map<string, { key: string; name: string; meter: number; sessions: number }>();
  for (const w of ws) {
    const g = groups.get(w.key) ?? { key: w.key, name: w.name, meter: 0, sessions: 0 };
    g.meter += w.distance as number;
    g.sessions += 1;
    groups.set(w.key, g);
  }
  let longest: CountedWorkout | null = null;
  for (const w of ws) if (!longest || (w.distance as number) > (longest.distance as number)) longest = w;
  return {
    has: ws.length >= MIN_DATA.distanceSessions && totalMeter >= MIN_DATA.distanceMeter,
    totalMeter,
    sessionCount: ws.length,
    sports: [...groups.values()].sort((a, b) => b.meter - a.meter || (a.key < b.key ? -1 : 1)),
    longest: longest ? { date: longest.date, key: longest.key, name: longest.name, meter: longest.distance as number } : null,
    weekly: weeklySum(ws, (w) => w.distance as number).map(([weekStart, meter]) => ({ weekStart, meter })),
  };
}

function climb(counted: CountedWorkout[]): WrapStats["climb"] {
  const ws = counted.filter((w) => w.gain !== null);
  const total = sum(ws.map((w) => w.gain as number));
  let biggest: CountedWorkout | null = null;
  for (const w of ws) if (!biggest || (w.gain as number) > (biggest.gain as number)) biggest = w;
  return {
    has: ws.length >= MIN_DATA.climbSessions && total >= MIN_DATA.climbMeter,
    totalGainMeter: total,
    sessionCount: ws.length,
    // Net change is a detail of the single biggest climb only.
    biggest: biggest ? { date: biggest.date, key: biggest.key, name: biggest.name, gainMeter: biggest.gain as number, changeMeter: biggest.change } : null,
    weekly: weeklySum(ws, (w) => w.gain as number).map(([weekStart, gainMeter]) => ({ weekStart, gainMeter })),
  };
}

function steps(cycles: Cycle[], ctx: ExtraContext): WrapStats["steps"] {
  const counted = cycles
    .filter((c) => typeof c.step_count === "number" && Number.isFinite(c.step_count) && ctx.cycleDayById.has(c.id))
    .map((c) => ({ date: ctx.cycleDayById.get(c.id) as string, count: c.step_count as number }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const monthly = Array.from({ length: 12 }, (_, month) => {
    const list = counted.filter((c) => monthIndex(c.date) === month);
    return { month, total: sum(list.map((c) => c.count)), daysWithCount: list.length, partial: ctx.monthStatus[month] !== "full" };
  });
  let peak: { date: string; count: number } | null = null;
  for (const c of counted) if (!peak || c.count > peak.count) peak = c;
  return {
    has: counted.length >= MIN_DATA.stepDays,
    total: sum(counted.map((c) => c.count)),
    daysWithCount: counted.length,
    dailyAverage: mean(counted.map((c) => c.count)),
    monthly,
    peakDay: peak,
  };
}

function scoredNights(sleeps: Sleep[], ctx: ExtraContext) {
  const inWindow = (s: Sleep) => {
    const d = localDate(toMs(s.end), s.timezone_offset);
    return d >= ctx.windowStart && d <= ctx.windowEnd;
  };
  const scored = sleeps.filter((s) => s.score_state === "SCORED" && s.score && inWindow(s));
  return { main: scored.filter((s) => !s.nap), naps: scored.filter((s) => s.nap) };
}

const optList = (xs: (number | null | undefined)[]) => xs.flatMap((v) => (typeof v === "number" && Number.isFinite(v) ? [v] : []));

function nights(main: Sleep[]): WrapStats["nights"] {
  const st = main.map((s) => s.score!.stage_summary);
  const eff = optList(main.map((s) => s.score!.sleep_efficiency_percentage));
  const resp = optList(main.map((s) => s.score!.respiratory_rate));
  const rem = sum(st.map((x) => x.total_rem_sleep_time_milli));
  const sws = sum(st.map((x) => x.total_slow_wave_sleep_time_milli));
  const light = sum(st.map((x) => x.total_light_sleep_time_milli));
  const asleep = rem + sws + light;
  return {
    has: main.length >= MIN_DATA.nights,
    count: main.length,
    avgEfficiency: mean(eff),
    efficiencyNights: eff.length,
    avgInBedMinutes: mean(st.map((x) => x.total_in_bed_time_milli / MS_PER_MIN)),
    avgAwakeMinutes: mean(st.map((x) => x.total_awake_time_milli / MS_PER_MIN)),
    avgCycles: mean(st.map((x) => x.sleep_cycle_count)),
    avgDisturbances: mean(st.map((x) => x.disturbance_count)),
    avgRespiratoryRate: mean(resp),
    respiratoryNights: resp.length,
    stageShare: asleep > 0 ? { rem: rem / asleep, sws: sws / asleep, light: light / asleep } : null,
  };
}

function sleepNeed(main: Sleep[], naps: Sleep[]): WrapStats["sleepNeed"] {
  const need = main.map((s) => s.score!.sleep_needed);
  const min = (ms: number) => ms / MS_PER_MIN;
  const baseline = mean(need.map((n) => min(n.baseline_milli)));
  const debt = mean(need.map((n) => min(n.need_from_sleep_debt_milli)));
  const strain = mean(need.map((n) => min(n.need_from_recent_strain_milli)));
  // The nap component is zero or negative: the need that recent naps removed.
  const napSigned = mean(need.map((n) => min(n.need_from_recent_nap_milli)));
  const napRelief = napSigned === null ? null : Math.abs(Math.min(0, napSigned));
  const total = mean(need.map((n) => min(n.baseline_milli + n.need_from_sleep_debt_milli + n.need_from_recent_strain_milli + n.need_from_recent_nap_milli)));
  const parts = [baseline, debt, strain, napRelief].map((v) => Math.max(0, v ?? 0));
  const whole = sum(parts);
  const asleep = main.map((s) => {
    const x = s.score!.stage_summary;
    return min(x.total_light_sleep_time_milli + x.total_slow_wave_sleep_time_milli + x.total_rem_sleep_time_milli);
  });
  const totals = need.map((n) => min(n.baseline_milli + n.need_from_sleep_debt_milli + n.need_from_recent_strain_milli + n.need_from_recent_nap_milli));
  const afterNap = need.map((n) => min(n.need_from_recent_nap_milli)).filter((v) => v < 0);
  return {
    has: main.length >= MIN_DATA.nights,
    nights: main.length,
    avgTotalNeedMinutes: total,
    avgBaselineMinutes: baseline,
    avgDebtMinutes: debt,
    avgStrainNeedMinutes: strain,
    avgNapReliefMinutes: napRelief,
    napCount: naps.length,
    napMinutes: sum(
      naps.map((s) => {
        const x = s.score!.stage_summary;
        return min(x.total_light_sleep_time_milli + x.total_slow_wave_sleep_time_milli + x.total_rem_sleep_time_milli);
      }),
    ),
    avgAsleepMinutes: mean(asleep),
    shortNights: asleep.filter((a, i) => a < totals[i]).length,
    napNights: afterNap.length,
    avgReliefAfterNapMinutes: afterNap.length ? Math.abs(mean(afterNap)!) : null,
    componentShare: whole > 0 ? { baseline: parts[0] / whole, debt: parts[1] / whole, strain: parts[2] / whole, nap: parts[3] / whole } : null,
  };
}

function usableRecoveries(recoveries: Recovery[], ctx: ExtraContext) {
  return recoveries
    .filter((r) => r.score_state === "SCORED" && r.score && !r.score.user_calibrating && ctx.cycleDayById.has(r.cycle_id))
    .map((r) => ({ date: ctx.cycleDayById.get(r.cycle_id) as string, score: r.score! }));
}

function heart(cycles: Cycle[], all: CountedWorkout[], recs: ReturnType<typeof usableRecoveries>, ctx: ExtraContext): WrapStats["heart"] {
  const scored = cycles.filter((c) => c.score_state === "SCORED" && c.score && ctx.cycleDayById.has(c.id)).map((c) => c.score!);
  const bodyMax = ctx.body?.maxHeartRate ?? null;
  const peakCycle = scored.length ? Math.max(...scored.map((s) => s.max_heart_rate)) : null;
  const peakWorkout = all.length ? Math.max(...all.map((w) => w.maxHr)) : null;
  const share = (v: number | null) => (v !== null && bodyMax ? finite(v / bodyMax) : null);
  return {
    has: scored.length >= MIN_DATA.heartCycles,
    cycles: scored.length,
    bodyMaxHr: bodyMax,
    avgCycleHr: mean(scored.map((s) => s.average_heart_rate)),
    peakCycleMaxHr: peakCycle,
    peakCycleMaxShare: share(peakCycle),
    avgWorkoutMaxHr: mean(all.map((w) => w.maxHr)),
    peakWorkoutMaxHr: peakWorkout,
    peakWorkoutMaxShare: share(peakWorkout),
    avgRestingHr: mean(recs.map((r) => r.score.resting_heart_rate)),
  };
}

function monthlyAvg(rows: { date: string; v: number }[]) {
  return Array.from({ length: 12 }, (_, month) => ({ month, avg: mean(rows.filter((r) => monthIndex(r.date) === month).map((r) => r.v)) }))
    .filter((m): m is { month: number; avg: number } => m.avg !== null);
}

function vitals(recs: ReturnType<typeof usableRecoveries>): WrapStats["vitals"] {
  const spo2 = recs.flatMap((r) => (typeof r.score.spo2_percentage === "number" ? [{ date: r.date, v: r.score.spo2_percentage }] : []));
  const skin = recs.flatMap((r) => (typeof r.score.skin_temp_celsius === "number" ? [{ date: r.date, v: r.score.skin_temp_celsius }] : []));
  return {
    has: spo2.length >= MIN_DATA.vitalsNights || skin.length >= MIN_DATA.vitalsNights,
    avgSpo2: mean(spo2.map((r) => r.v)),
    spo2Nights: spo2.length,
    monthlySpo2: monthlyAvg(spo2),
    avgSkinTempC: mean(skin.map((r) => r.v)),
    skinNights: skin.length,
    monthlySkinTemp: monthlyAvg(skin),
  };
}

export function computeExtras(raw: RawWhoopYear, ctx: ExtraContext) {
  const inWindow = (d: string) => d >= ctx.windowStart && d <= ctx.windowEnd;
  const all = raw.workout.filter((w) => w.score_state === "SCORED" && w.score).map(toCounted).filter((w) => inWindow(w.date));
  const counted = all.filter((w) => isCounted(w.key));
  const { main, naps } = scoredNights(raw.sleep, ctx);
  const recs = usableRecoveries(raw.recovery, ctx);
  const noData = main.map((s) => s.score!.stage_summary.total_no_data_time_milli / MS_PER_MIN);
  return {
    training: training(all, counted, raw.cycle, ctx),
    distance: distance(counted),
    climb: climb(counted),
    steps: steps(raw.cycle, ctx),
    nights: nights(main),
    sleepNeed: sleepNeed(main, naps),
    heart: heart(raw.cycle, all, recs, ctx),
    vitals: vitals(recs),
    noDataAvgMinutes: mean(noData),
  };
}

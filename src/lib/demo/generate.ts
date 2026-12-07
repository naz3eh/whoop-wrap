import type { BodyMeasurement } from "@/lib/stats/training";
import type { Cycle, RawWhoopYear, Recovery, ScoreState, Sleep, Workout } from "@/lib/whoop/schemas";

// Seeded synthetic WHOOP year. Every record matches the v2 shapes in docs/whoop-openapi.json.
// No Math.random and no Date.now: the same seed, persona and asOf always give the same year.

export const DEMO_AS_OF = "2026-12-05T18:00:00.000Z";
export const DEMO_PERSONAS = ["steady", "grinder", "sparse"] as const;
export type DemoPersona = (typeof DEMO_PERSONAS)[number];

/** mulberry32: a small, fast, seeded PRNG. Returns floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Sport {
  name: string;
  weight: number;
  /** km per minute, or null for sports with no distance. */
  pace: number | null;
  /** Scales the session's intensity, so yoga and walking stay easier than intervals. Default 1. */
  effort?: number;
}

export interface Knobs {
  firstName: string;
  seed: number;
  offset: string;
  /** Local date of the first night tracked. */
  startDate: string;
  recoveryMean: number;
  recoverySd: number;
  hrvBase: number;
  /** Fractional HRV change from the first to the last day. */
  hrvTrend: number;
  strainMean: number;
  strainSd: number;
  sleepHours: number;
  sleepSd: number;
  /** Local minutes after the evening's midnight; 1380 is 23:00, 1500 is 01:00. */
  onsetMinute: number;
  onsetJitter: number;
  consistency: number;
  workoutWeekday: number;
  workoutWeekend: number;
  sports: Sport[];
  napProb: number;
  greenStreak: { fromDay: number; length: number } | null;
  gapProb: number;
  unscorableProb: number;
  calibratingDays: number;
  noDistanceProb: number;
  travel: { fromDay: number; toDay: number; offset: string } | null;
  /** Centre of the nightly SpO2 percentage and skin temperature, so each persona has its own. */
  vitals: { spo2: number; skinC: number };
  /** Nap length (shortest and spread, minutes) and the share of it that WHOOP takes off the next night's need. */
  nap: { min: number; span: number; relief: number };
  // Knobs added for the training-first cards. Everything they drive draws from a second seeded
  // stream, so the records the first stream makes keep their values.
  /** Lowest REM and slow-wave share of a night; each night adds up to 6 points. */
  remShare: number;
  deepShare: number;
  /** Extra sessions (strength, sauna, meditation) as a share of the usual workout odds. */
  extraRate: number;
  extraSports: { name: string; weight: number; strain: number; minutes: number }[];
  /** Share of cycles before day 250 that carry a step count. */
  stepCoverage: number;
  /** Share of recoveries that keep their SpO2 and skin temperature. */
  vitalsCoverage: number;
  /** Share of distance sessions that keep the distance, and that also carry altitude. */
  distanceKeep: number;
  altitudeShare: number;
  /** Share of main sleeps that keep respiratory rate and the performance percentages. */
  respCoverage: number;
  perfCoverage: number;
  /** Average minutes a night with no sleep signal. */
  noDataMinutes: number;
  needBaselineHours: number;
  strainNeedScale: number;
  body: BodyMeasurement | null;
  /** percent_recorded for the hardest session (100 everywhere else). */
  hardestRecorded: number;
}

export const PERSONA_KNOBS: Record<DemoPersona, Knobs> = {
  steady: {
    nap: { min: 30, span: 50, relief: 0.6 },
    vitals: { spo2: 97.1, skinC: 33.6 },
    firstName: "Maya",
    seed: 20261,
    offset: "-05:00",
    startDate: "2025-12-29",
    recoveryMean: 66,
    recoverySd: 13,
    hrvBase: 58,
    hrvTrend: 0.14,
    strainMean: 10.8,
    strainSd: 2.4,
    sleepHours: 7.7,
    sleepSd: 0.45,
    onsetMinute: 1370,
    onsetJitter: 18,
    consistency: 88,
    workoutWeekday: 0.55,
    workoutWeekend: 0.5,
    sports: [
      { name: "running", weight: 4, pace: 0.17 },
      { name: "cycling", weight: 2, pace: 0.42 },
      { name: "yoga", weight: 2, pace: null, effort: 0.55 },
      { name: "weightlifting", weight: 2, pace: null },
      { name: "swimming", weight: 1, pace: 0.04 },
      { name: "walking", weight: 1, pace: 0.09, effort: 0.6 },
    ],
    napProb: 0.03,
    greenStreak: { fromDay: 205, length: 34 },
    gapProb: 0,
    unscorableProb: 0,
    calibratingDays: 0,
    noDistanceProb: 0,
    travel: null,
    remShare: 0.2,
    deepShare: 0.16,
    extraRate: 0.35,
    extraSports: [
      { name: "strength_trainer", weight: 4, strain: 9.5, minutes: 50 },
      { name: "functional_fitness", weight: 2, strain: 11, minutes: 45 },
      { name: "sauna", weight: 1, strain: 3, minutes: 20 },
      { name: "meditation", weight: 1, strain: 1.5, minutes: 15 },
    ],
    stepCoverage: 0.95,
    vitalsCoverage: 1,
    distanceKeep: 1,
    altitudeShare: 0.6,
    respCoverage: 1,
    perfCoverage: 1,
    noDataMinutes: 2,
    needBaselineHours: 7.8,
    strainNeedScale: 1,
    body: { heightMeter: 1.68, weightKilogram: 61.5, maxHeartRate: 193 },
    hardestRecorded: 100,
  },
  grinder: {
    nap: { min: 20, span: 40, relief: 0.5 },
    vitals: { spo2: 95.6, skinC: 32.8 },
    firstName: "Arjun",
    seed: 77031,
    offset: "+05:30",
    startDate: "2025-12-29",
    recoveryMean: 48,
    recoverySd: 17,
    hrvBase: 46,
    hrvTrend: -0.06,
    strainMean: 15.2,
    strainSd: 2.3,
    sleepHours: 6.4,
    sleepSd: 0.7,
    onsetMinute: 1420,
    onsetJitter: 40,
    consistency: 70,
    workoutWeekday: 0.92,
    workoutWeekend: 0.25,
    sports: [
      { name: "functional_fitness", weight: 4, pace: null },
      { name: "weightlifting", weight: 3, pace: null },
      { name: "running", weight: 3, pace: 0.19 },
      { name: "hiit", weight: 2, pace: null },
      { name: "rowing", weight: 1, pace: 0.21 },
      { name: "boxing", weight: 1, pace: null },
    ],
    napProb: 0.08,
    greenStreak: { fromDay: 120, length: 6 },
    gapProb: 0,
    unscorableProb: 0.01,
    calibratingDays: 0,
    noDistanceProb: 0.1,
    travel: null,
    remShare: 0.15,
    deepShare: 0.12,
    extraRate: 0.6,
    extraSports: [
      { name: "strength_trainer", weight: 5, strain: 12.5, minutes: 65 },
      { name: "weightlifting", weight: 2, strain: 12, minutes: 70 },
      { name: "sauna", weight: 2, strain: 3.5, minutes: 25 },
      { name: "meditation", weight: 1, strain: 1.5, minutes: 12 },
    ],
    stepCoverage: 0.9,
    vitalsCoverage: 1,
    distanceKeep: 1,
    altitudeShare: 0.45,
    respCoverage: 1,
    perfCoverage: 1,
    noDataMinutes: 4,
    needBaselineHours: 8.1,
    strainNeedScale: 1.8,
    body: { heightMeter: 1.8, weightKilogram: 82, maxHeartRate: 197 },
    hardestRecorded: 84,
  },
  sparse: {
    nap: { min: 15, span: 25, relief: 0.45 },
    vitals: { spo2: 96.3, skinC: 34.1 },
    firstName: "Sam",
    seed: 4242,
    offset: "Z",
    startDate: "2026-06-11",
    recoveryMean: 57,
    recoverySd: 18,
    hrvBase: 50,
    hrvTrend: 0.32,
    strainMean: 9,
    strainSd: 3.4,
    sleepHours: 6.9,
    sleepSd: 1.1,
    onsetMinute: 1485,
    onsetJitter: 55,
    consistency: 58,
    workoutWeekday: 0.18,
    workoutWeekend: 0.6,
    sports: [
      { name: "cycling", weight: 3, pace: 0.38 },
      { name: "tennis", weight: 2, pace: null },
      { name: "walking", weight: 2, pace: 0.08, effort: 0.6 },
      { name: "yoga", weight: 1, pace: null, effort: 0.55 },
    ],
    napProb: 0.12,
    greenStreak: { fromDay: 60, length: 9 },
    gapProb: 0.07,
    unscorableProb: 0.05,
    calibratingDays: 4,
    noDistanceProb: 0.35,
    travel: { fromDay: 95, toDay: 109, offset: "+01:00" },
    remShare: 0.24,
    deepShare: 0.1,
    extraRate: 0.15,
    extraSports: [{ name: "meditation", weight: 1, strain: 1.5, minutes: 15 }],
    stepCoverage: 0.1,
    vitalsCoverage: 0.05,
    distanceKeep: 0.15,
    altitudeShare: 0,
    respCoverage: 0.6,
    perfCoverage: 0.7,
    noDataMinutes: 9,
    needBaselineHours: 7.6,
    strainNeedScale: 0.8,
    body: null,
    hardestRecorded: 100,
  },
};

export interface GenerateOptions {
  seed?: number;
  persona: DemoPersona;
  asOf: string;
  /** Test-only knob overrides, used to force each persona type. */
  overrides?: Partial<Knobs>;
}

const MIN = 60_000;
const DAY = 86_400_000;

function offsetMin(offset: string): number {
  if (offset === "Z") return 0;
  const sign = offset[0] === "-" ? -1 : 1;
  return sign * (Number(offset.slice(1, 3)) * 60 + Number(offset.slice(4, 6)));
}

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

export function generateSyntheticYear(opts: GenerateOptions): RawWhoopYear {
  const k: Knobs = { ...PERSONA_KNOBS[opts.persona], ...opts.overrides };
  const rand = mulberry32(opts.seed ?? k.seed);
  // Second stream for the fields added in the training-first pass.
  const rand2 = mulberry32(((opts.seed ?? k.seed) ^ 0x5bd1e995) >>> 0);
  const gauss = () => {
    const u = Math.max(rand(), 1e-9);
    const v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
  const pick = <T,>(xs: T[], w: (x: T) => number) => {
    const total = xs.reduce((s, x) => s + w(x), 0);
    let r = rand() * total;
    for (const x of xs) {
      r -= w(x);
      if (r <= 0) return x;
    }
    return xs[xs.length - 1];
  };
  const uuid = () => {
    const hex = Array.from({ length: 32 }, () => Math.floor(rand() * 16).toString(16)).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${((parseInt(hex[16], 16) & 3) | 8).toString(16)}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  };
  const userId = 10_000 + (k.seed % 9_000);
  const stamp = (ms: number) => ({ user_id: userId, created_at: iso(ms + 30 * MIN), updated_at: iso(ms + 90 * MIN) });
  const state = (): ScoreState => (rand() < k.unscorableProb ? "UNSCORABLE" : "SCORED");

  const asOfMs = Date.parse(opts.asOf);
  const startLocalMidnight = Date.parse(`${k.startDate}T00:00:00.000Z`);
  const totalDays = Math.max(1, Math.round((asOfMs - startLocalMidnight) / DAY));

  // 1. Sleep onsets, one per night, skipping gap nights.
  interface Night {
    index: number;
    offset: string;
    onset: number;
    asleepMin: number;
  }
  const nights: Night[] = [];
  for (let i = 0; i < totalDays + 1; i++) {
    const offset = k.travel && i >= k.travel.fromDay && i <= k.travel.toDay ? k.travel.offset : k.offset;
    const localOnset = startLocalMidnight + i * DAY + (k.onsetMinute + gauss() * k.onsetJitter) * MIN;
    const onset = localOnset - offsetMin(offset) * MIN;
    if (onset >= asOfMs) break;
    if (i > 0 && rand() < k.gapProb) continue;
    const asleepMin = clamp((k.sleepHours + gauss() * k.sleepSd) * 60, 200, 660);
    nights.push({ index: i, offset, onset, asleepMin });
  }

  const cycles: Cycle[] = [];
  const recoveries: Recovery[] = [];
  const sleeps: Sleep[] = [];
  const workouts: Workout[] = [];
  const baseCycleId = 900_000 + (k.seed % 50_000) * 10;

  // Minutes napped since the last main sleep. WHOOP lowers the next night's need after a nap, so
  // only nights that follow a nap get a (negative) nap component.
  let napSince = 0;
  nights.forEach((night, n) => {
    const next = nights[n + 1];
    const cycleId = baseCycleId + n;
    const start = night.onset;
    const end = next ? next.onset : null;
    const open = end === null;
    const t = n / Math.max(1, nights.length - 1);
    const dayIdx = night.index + 1;

    // Cycle
    const cycleState: ScoreState = open ? "PENDING_SCORE" : state();
    const strain = clamp(k.strainMean + gauss() * k.strainSd, 2, 20.9);
    const cycle: Cycle = {
      id: cycleId,
      ...stamp(start),
      start: iso(start),
      ...(end !== null ? { end: iso(end) } : {}),
      timezone_offset: night.offset,
      score_state: cycleState,
      step_count: night.index > 250 ? Math.round(4000 + rand() * 9000) : null,
    };
    if (cycle.step_count === null && !open && rand2() < k.stepCoverage) cycle.step_count = Math.round(3500 + rand2() * 10500);
    if (cycleState === "SCORED") {
      cycle.score = {
        strain: Math.round(strain * 10000) / 10000,
        kilojoule: Math.round((6200 + strain * 420 + gauss() * 500) * 1000) / 1000,
        average_heart_rate: Math.round(58 + strain * 1.4 + gauss() * 3),
        max_heart_rate: Math.round(clamp(118 + strain * 3.4 + gauss() * 6, 100, 205)),
      };
    }
    cycles.push(cycle);

    // Main sleep
    const sleepId = uuid();
    const sleepState = state();
    const awake = 20 + rand() * 40;
    const asleep = night.asleepMin;
    const rem = asleep * (k.remShare + rand() * 0.06);
    const deep = asleep * (k.deepShare + rand() * 0.06);
    const light = asleep - rem - deep;
    const sleepEnd = night.onset + (asleep + awake) * MIN;
    const sleep: Sleep = {
      id: sleepId,
      cycle_id: cycleId,
      ...stamp(sleepEnd),
      start: iso(night.onset),
      end: iso(sleepEnd),
      timezone_offset: night.offset,
      nap: false,
      score_state: sleepState,
    };
    if (sleepState === "SCORED") {
      sleep.score = {
        stage_summary: {
          total_in_bed_time_milli: Math.round((asleep + awake) * MIN),
          total_awake_time_milli: Math.round(awake * MIN),
          total_no_data_time_milli: Math.round(rand2() * 2 * k.noDataMinutes * MIN),
          total_light_sleep_time_milli: Math.round(light * MIN),
          total_slow_wave_sleep_time_milli: Math.round(deep * MIN),
          total_rem_sleep_time_milli: Math.round(rem * MIN),
          sleep_cycle_count: Math.max(1, Math.round(asleep / 95)),
          disturbance_count: Math.round(4 + rand() * 12),
        },
        sleep_needed: {
          baseline_milli: Math.round(k.needBaselineHours * 60 * MIN),
          need_from_sleep_debt_milli: Math.round(rand() * 40 * MIN),
          need_from_recent_strain_milli: Math.round(rand() * 25 * k.strainNeedScale * MIN),
          // rand() is always >= 0: the draw is kept so every later value in the stream stays the same.
          need_from_recent_nap_milli: rand() >= 0 && napSince > 0 ? -Math.round(napSince * k.nap.relief * MIN) : 0,
        },
        respiratory_rate: Math.round((14.5 + gauss() * 0.8) * 100) / 100,
        sleep_performance_percentage: Math.round(clamp((asleep / (k.sleepHours * 60 + 30)) * 92 + gauss() * 4, 30, 100)),
        sleep_consistency_percentage: Math.round(clamp(k.consistency + gauss() * 7, 20, 100)),
        sleep_efficiency_percentage: Math.round((asleep / (asleep + awake)) * 10000) / 100,
      };
    }
    napSince = 0;
    if (sleep.score) {
      if (rand2() >= k.respCoverage) delete sleep.score.respiratory_rate;
      if (rand2() >= k.perfCoverage) {
        delete sleep.score.sleep_performance_percentage;
        delete sleep.score.sleep_consistency_percentage;
      }
    }
    sleeps.push(sleep);

    // Recovery
    const inStreak = k.greenStreak && dayIdx >= k.greenStreak.fromDay && dayIdx < k.greenStreak.fromDay + k.greenStreak.length;
    const season = Math.sin(t * Math.PI * 2) * 6;
    let score = clamp(k.recoveryMean + season + gauss() * k.recoverySd, 3, 99);
    if (inStreak) score = 70 + rand() * 26;
    // Keep a forced streak bounded so the next day does not extend it.
    if (k.greenStreak && dayIdx === k.greenStreak.fromDay + k.greenStreak.length) score = Math.min(score, 58);
    if (k.greenStreak && dayIdx === k.greenStreak.fromDay - 1) score = Math.min(score, 58);
    const recState = sleepState === "SCORED" ? state() : "UNSCORABLE";
    const recovery: Recovery = {
      cycle_id: cycleId,
      sleep_id: sleepId,
      ...stamp(sleepEnd),
      score_state: recState,
    };
    if (recState === "SCORED") {
      const hrv = k.hrvBase * (1 + k.hrvTrend * t) * (0.78 + (0.44 * score) / 100) + gauss() * 3;
      recovery.score = {
        user_calibrating: n < k.calibratingDays,
        recovery_score: Math.round(score),
        resting_heart_rate: Math.round(clamp(62 - score / 10 + gauss() * 2, 38, 90)),
        hrv_rmssd_milli: Math.round(clamp(hrv, 12, 200) * 1000) / 1000,
        ...(rand() < 0.8 ? { spo2_percentage: Math.round((k.vitals.spo2 - 1.5 + rand() * 3) * 100) / 100 } : {}),
        ...(rand() < 0.8 ? { skin_temp_celsius: Math.round((k.vitals.skinC + gauss() * 0.4) * 100) / 100 } : {}),
      };
    }
    if (recovery.score && rand2() >= k.vitalsCoverage) {
      delete recovery.score.spo2_percentage;
      delete recovery.score.skin_temp_celsius;
    }
    recoveries.push(recovery);

    // Workouts happen on the waking day of this cycle.
    const wakeDayLocal = startLocalMidnight + dayIdx * DAY;
    const weekday = new Date(wakeDayLocal).getUTCDay();
    const weekend = weekday === 0 || weekday === 6;
    const sessions = rand() < (weekend ? k.workoutWeekend : k.workoutWeekday) ? (rand() < 0.12 ? 2 : 1) : 0;
    for (let s = 0; s < sessions; s++) {
      const sport = pick(k.sports, (x) => x.weight);
      const localStart = wakeDayLocal + (s === 0 ? 7 * 60 + rand() * 90 : 17 * 60 + rand() * 120) * MIN;
      const wStart = localStart - offsetMin(night.offset) * MIN;
      const minutes = 25 + rand() * 70;
      const wEnd = wStart + minutes * MIN;
      if (wStart < start || (end !== null && wEnd >= end) || wEnd >= asOfMs) continue;
      const wState = state();
      const intensity = clamp((0.35 + rand() * 0.6 + (k.strainMean - 10) / 25) * (sport.effort ?? 1), 0.1, 1);
      const w: Workout = {
        id: uuid(),
        ...stamp(wEnd),
        start: iso(wStart),
        end: iso(wEnd),
        timezone_offset: night.offset,
        sport_name: sport.name,
        score_state: wState,
      };
      if (wState === "SCORED") {
        const weights = [0.6 - intensity * 0.5, 1.2 - intensity * 0.6, 1, 0.4 + intensity, intensity * 1.2, intensity * intensity * 0.8].map(
          (x) => Math.max(0.02, x),
        );
        const total = weights.reduce((a, b) => a + b, 0);
        const ms = weights.map((x) => Math.round((x / total) * minutes * MIN));
        const hasDistance = sport.pace !== null && rand() >= k.noDistanceProb;
        // Same draws in the same order as before; the second stream decides which fields stay.
        const dist = hasDistance ? Math.round((sport.pace as number) * minutes * (0.85 + rand() * 0.3) * 1_000_000) / 1000 : 0;
        const gain = hasDistance ? Math.round(rand() * 120 * 100) / 100 : 0;
        const change = hasDistance ? Math.round(gauss() * 5 * 100) / 100 : 0;
        const keepDistance = hasDistance && rand2() < k.distanceKeep;
        const keepAltitude = keepDistance && rand2() < k.altitudeShare;
        w.score = {
          strain: Math.round(clamp(5 + intensity * 12 + gauss(), 1, 20.5) * 10000) / 10000,
          average_heart_rate: Math.round(105 + intensity * 50),
          max_heart_rate: Math.round(140 + intensity * 50),
          kilojoule: Math.round(minutes * (22 + intensity * 40) * 1000) / 1000,
          percent_recorded: 100,
          ...(keepDistance ? { distance_meter: dist } : {}),
          ...(keepAltitude ? { altitude_gain_meter: gain, altitude_change_meter: change } : {}),
          zone_durations: {
            zone_zero_milli: ms[0],
            zone_one_milli: ms[1],
            zone_two_milli: ms[2],
            zone_three_milli: ms[3],
            zone_four_milli: ms[4],
            zone_five_milli: ms[5],
          },
        };
      }
      workouts.push(w);
    }

    // Naps
    if (!open && rand() < k.napProb) {
      const napStart = wakeDayLocal + (13 * 60 + rand() * 120) * MIN - offsetMin(night.offset) * MIN;
      const napMin = k.nap.min + rand() * k.nap.span;
      const napEnd = napStart + napMin * MIN;
      if (napStart > start && end !== null && napEnd < end) {
        napSince += napMin;
        sleeps.push({
          id: uuid(),
          cycle_id: cycleId,
          ...stamp(napEnd),
          start: iso(napStart),
          end: iso(napEnd),
          timezone_offset: night.offset,
          nap: true,
          score_state: "SCORED",
          score: {
            stage_summary: {
              total_in_bed_time_milli: Math.round((napMin + 4) * MIN),
              total_awake_time_milli: Math.round(4 * MIN),
              total_no_data_time_milli: 0,
              total_light_sleep_time_milli: Math.round(napMin * 0.7 * MIN),
              total_slow_wave_sleep_time_milli: Math.round(napMin * 0.2 * MIN),
              total_rem_sleep_time_milli: Math.round(napMin * 0.1 * MIN),
              sleep_cycle_count: 0,
              disturbance_count: 1,
            },
            sleep_needed: {
              baseline_milli: 0,
              need_from_sleep_debt_milli: 0,
              need_from_recent_strain_milli: 0,
              need_from_recent_nap_milli: 0,
            },
            respiratory_rate: 14.8,
            sleep_efficiency_percentage: 90,
          },
        });
      }
    }
  });

  // Extra sessions from the second stream: strength work and a few non-exercise activities
  // (sauna, meditation) that the training totals must leave out.
  nights.forEach((night, n) => {
    const next = nights[n + 1];
    if (!next) return;
    const wakeDayLocal = startLocalMidnight + (night.index + 1) * DAY;
    const weekday = new Date(wakeDayLocal).getUTCDay();
    const odds = (weekday === 0 || weekday === 6 ? k.workoutWeekend : k.workoutWeekday) * k.extraRate;
    const roll = rand2();
    const sportRoll = rand2();
    const jitter = rand2();
    if (roll >= odds || !k.extraSports.length) return;
    let r = sportRoll * k.extraSports.reduce((a, x) => a + x.weight, 0);
    const sport = k.extraSports.find((x) => (r -= x.weight) <= 0) ?? k.extraSports[k.extraSports.length - 1];
    const minutes = sport.minutes * (0.8 + jitter * 0.4);
    const wStart = wakeDayLocal + (11 * 60 + jitter * 50) * MIN - offsetMin(night.offset) * MIN;
    const wEnd = wStart + minutes * MIN;
    if (wStart <= night.onset || wEnd >= next.onset || wEnd >= asOfMs) return;
    const intensity = clamp(sport.strain / 18, 0.05, 1);
    const weights = [0.6 - intensity * 0.5, 1.2 - intensity * 0.6, 1, 0.4 + intensity, intensity * 1.2, intensity * intensity * 0.8].map((x) => Math.max(0.02, x));
    const total = weights.reduce((a, b) => a + b, 0);
    const ms = weights.map((x) => Math.round((x / total) * minutes * MIN));
    workouts.push({
      id: uuid(),
      ...stamp(wEnd),
      start: iso(wStart),
      end: iso(wEnd),
      timezone_offset: night.offset,
      sport_name: sport.name,
      score_state: "SCORED",
      score: {
        strain: Math.round(clamp(sport.strain + (jitter - 0.5) * 3, 0.5, 19) * 10000) / 10000,
        average_heart_rate: Math.round(90 + intensity * 55),
        max_heart_rate: Math.round(120 + intensity * 55),
        kilojoule: Math.round(minutes * (15 + intensity * 38) * 1000) / 1000,
        percent_recorded: 100,
        zone_durations: {
          zone_zero_milli: ms[0],
          zone_one_milli: ms[1],
          zone_two_milli: ms[2],
          zone_three_milli: ms[3],
          zone_four_milli: ms[4],
          zone_five_milli: ms[5],
        },
      },
    });
  });

  // The hardest session carries the persona's percent_recorded, so the honesty footnote shows.
  let hardest: Workout | null = null;
  for (const w of workouts) if (w.score && (!hardest || w.score.strain > hardest.score!.strain)) hardest = w;
  if (hardest?.score) hardest.score.percent_recorded = k.hardestRecorded;

  // Newest first, as the API returns them. Recovery sorts by the start of its sleep.
  const byStartDesc = <T extends { start: string }>(a: T, b: T) => (a.start < b.start ? 1 : a.start > b.start ? -1 : 0);
  const sleepStart = new Map(sleeps.map((s) => [s.id, s.start]));
  return {
    firstName: k.firstName,
    cycle: cycles.sort(byStartDesc),
    recovery: recoveries.sort((a, b) => ((sleepStart.get(a.sleep_id) ?? "") < (sleepStart.get(b.sleep_id) ?? "") ? 1 : -1)),
    sleep: sleeps.sort(byStartDesc),
    workout: workouts.sort(byStartDesc),
  };
}

/** The persona's body-measurement record, or null when the fake API answers 404. */
export function syntheticBody(persona: DemoPersona): BodyMeasurement | null {
  return PERSONA_KNOBS[persona].body;
}

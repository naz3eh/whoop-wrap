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
}

export const PERSONA_KNOBS: Record<DemoPersona, Knobs> = {
  steady: {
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
      { name: "yoga", weight: 2, pace: null },
      { name: "weightlifting", weight: 2, pace: null },
      { name: "swimming", weight: 1, pace: 0.04 },
      { name: "walking", weight: 1, pace: 0.09 },
    ],
    napProb: 0.03,
    greenStreak: { fromDay: 205, length: 34 },
    gapProb: 0,
    unscorableProb: 0,
    calibratingDays: 0,
    noDistanceProb: 0,
    travel: null,
  },
  grinder: {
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
  },
  sparse: {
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
      { name: "walking", weight: 2, pace: 0.08 },
      { name: "yoga", weight: 1, pace: null },
    ],
    napProb: 0.12,
    greenStreak: { fromDay: 60, length: 9 },
    gapProb: 0.07,
    unscorableProb: 0.05,
    calibratingDays: 4,
    noDistanceProb: 0.35,
    travel: { fromDay: 95, toDay: 109, offset: "+01:00" },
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
    const rem = asleep * (0.2 + rand() * 0.06);
    const deep = asleep * (0.16 + rand() * 0.06);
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
          total_no_data_time_milli: 0,
          total_light_sleep_time_milli: Math.round(light * MIN),
          total_slow_wave_sleep_time_milli: Math.round(deep * MIN),
          total_rem_sleep_time_milli: Math.round(rem * MIN),
          sleep_cycle_count: Math.max(1, Math.round(asleep / 95)),
          disturbance_count: Math.round(4 + rand() * 12),
        },
        sleep_needed: {
          baseline_milli: Math.round(7.8 * 60 * MIN),
          need_from_sleep_debt_milli: Math.round(rand() * 40 * MIN),
          need_from_recent_strain_milli: Math.round(rand() * 25 * MIN),
          need_from_recent_nap_milli: -Math.round(rand() * 10 * MIN),
        },
        respiratory_rate: Math.round((14.5 + gauss() * 0.8) * 100) / 100,
        sleep_performance_percentage: Math.round(clamp((asleep / (k.sleepHours * 60 + 30)) * 92 + gauss() * 4, 30, 100)),
        sleep_consistency_percentage: Math.round(clamp(k.consistency + gauss() * 7, 20, 100)),
        sleep_efficiency_percentage: Math.round((asleep / (asleep + awake)) * 10000) / 100,
      };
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
        ...(rand() < 0.8 ? { spo2_percentage: Math.round((95 + rand() * 3) * 100) / 100 } : {}),
        ...(rand() < 0.8 ? { skin_temp_celsius: Math.round((33.2 + gauss() * 0.4) * 100) / 100 } : {}),
      };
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
      const intensity = clamp(0.35 + rand() * 0.6 + (k.strainMean - 10) / 25, 0.1, 1);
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
        w.score = {
          strain: Math.round(clamp(5 + intensity * 12 + gauss(), 1, 20.5) * 10000) / 10000,
          average_heart_rate: Math.round(105 + intensity * 50),
          max_heart_rate: Math.round(140 + intensity * 50),
          kilojoule: Math.round(minutes * (22 + intensity * 40) * 1000) / 1000,
          percent_recorded: 100,
          ...(hasDistance
            ? {
                distance_meter: Math.round((sport.pace as number) * minutes * (0.85 + rand() * 0.3) * 1_000_000) / 1000,
                altitude_gain_meter: Math.round(rand() * 120 * 100) / 100,
                altitude_change_meter: Math.round(gauss() * 5 * 100) / 100,
              }
            : {}),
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
      const napMin = 18 + rand() * 50;
      const napEnd = napStart + napMin * MIN;
      if (napStart > start && end !== null && napEnd < end) {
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

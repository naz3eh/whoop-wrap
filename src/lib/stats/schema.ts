import { z } from "zod";
import { SPORT_CATEGORIES } from "@/art/categories";

// WrapStats carries only derived numbers. It is what the browser keeps in sessionStorage and
// what the card route accepts in a POST body. No raw WHOOP record ever appears in it.

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const num = z.number().finite();
const numOrNull = num.nullable();
const month = z.number().int().min(0).max(11).nullable();
const twelve = <T extends z.ZodType>(t: T) => z.array(t).length(12);
const seven = <T extends z.ZodType>(t: T) => z.array(t).length(7);
const band = z.enum(["red", "yellow", "green"]);
const run = z.object({ length: z.number().int().min(0), start: date.nullable(), end: date.nullable() });

const int = z.number().int().min(0);
const key = z.string().max(40);
const category = z.enum(SPORT_CATEGORIES);
const weekday = z.number().int().min(0).max(6);
const monthIdx = z.number().int().min(0).max(11);
const weeks = <T extends z.ZodRawShape>(shape: T) => z.array(z.object({ weekStart: date, ...shape })).max(60);
const monthlyAvg = z.array(z.object({ month: monthIdx, avg: num })).max(12);

const SportEntrySchema = z.object({
  key,
  name: key,
  category,
  sessions: int,
  minutes: num,
  avgStrain: numOrNull,
  kcal: num,
  /** Minutes in heart-rate zones 4 and 5. */
  hardMinutes: num,
  distanceMeter: numOrNull,
  gainMeter: numOrNull,
});

const WeekSchema = z.object({ weekStart: date, sessions: int, minutes: num, strainSum: num, topCategory: category });

// Additive objects from the training-first pass. None of them carries weight or height: the body
// measurement contributes only its max heart rate.
const ExtraSchemas = {
  training: z.object({
    sports: z.array(SportEntrySchema).max(80),
    favourite: z.object({
      bySessions: SportEntrySchema.nullable(),
      byMinutes: SportEntrySchema.nullable(),
      agree: z.boolean(),
      runnerUp: SportEntrySchema.nullable(),
      topWeekday: z.object({ weekday, count: int }).nullable(),
    }),
    totals: z.object({
      sessions: int,
      minutes: num,
      activeDays: int,
      kcal: num,
      avgSessionMinutes: numOrNull,
      avgStrain: numOrNull,
      cycleKcal: numOrNull,
      recordedAverage: numOrNull,
    }),
    /** Zone minutes of the counted workouts that have zone data (the same workouts as the totals). */
    zones: z.object({ minutes: z.array(num).length(6), totalMinutes: num, hardMinutes: num, peakZone: z.number().int().min(0).max(5).nullable(), workouts: int }),
    categories: z.array(z.object({ category, minutes: num, sessions: int })).max(10),
    lifting: z.object({
      has: z.boolean(),
      sessions: int,
      minutes: num,
      avgSessionMinutes: numOrNull,
      avgStrain: numOrNull,
      hardMinutes: num,
      shareOfMinutes: numOrNull,
      bySport: z.array(z.object({ key, name: key, sessions: int, minutes: num })).max(4),
      weekly: weeks({ minutes: num }),
    }),
    hardest: z
      .object({
        date,
        weekday,
        key,
        name: key,
        category,
        strain: num,
        minutes: num,
        avgHr: num,
        maxHr: num,
        kcal: num,
        percentRecorded: num,
        zoneMinutes: z.array(num).length(6),
        maxHrShare: numOrNull,
      })
      .nullable(),
    weeks: z.array(WeekSchema).max(60),
    busiestWeek: WeekSchema.nullable(),
    busiestMonth: z.object({ month: monthIdx, minutes: num, sessions: int }).nullable(),
  }),
  distance: z.object({
    has: z.boolean(),
    totalMeter: num,
    sessionCount: int,
    sports: z.array(z.object({ key, name: key, meter: num, sessions: int })).max(80),
    longest: z.object({ date, key, name: key, meter: num }).nullable(),
    weekly: weeks({ meter: num }),
  }),
  climb: z.object({
    has: z.boolean(),
    totalGainMeter: num,
    sessionCount: int,
    biggest: z.object({ date, key, name: key, gainMeter: num, changeMeter: numOrNull }).nullable(),
    weekly: weeks({ gainMeter: num }),
  }),
  steps: z.object({
    has: z.boolean(),
    total: num,
    daysWithCount: int,
    dailyAverage: numOrNull,
    monthly: z.array(z.object({ month: monthIdx, total: num, daysWithCount: int, partial: z.boolean() })).length(12),
    peakDay: z.object({ date, count: num }).nullable(),
  }),
  nights: z.object({
    has: z.boolean(),
    count: int,
    avgEfficiency: numOrNull,
    efficiencyNights: int,
    avgInBedMinutes: numOrNull,
    avgAwakeMinutes: numOrNull,
    avgCycles: numOrNull,
    avgDisturbances: numOrNull,
    avgRespiratoryRate: numOrNull,
    respiratoryNights: int,
    stageShare: z.object({ rem: num, sws: num, light: num }).nullable(),
  }),
  sleepNeed: z.object({
    has: z.boolean(),
    nights: int,
    avgTotalNeedMinutes: numOrNull,
    avgBaselineMinutes: numOrNull,
    avgDebtMinutes: numOrNull,
    avgStrainNeedMinutes: numOrNull,
    /** Minutes of need that naps removed, as a positive number. */
    avgNapReliefMinutes: numOrNull,
    napCount: int,
    napMinutes: num,
    /** Average minutes asleep on the same nights, and how many of them fell short of that night's need. */
    avgAsleepMinutes: numOrNull,
    shortNights: int,
    /** Nights whose need had a nap component, and the average minutes it removed on those nights. */
    napNights: int,
    avgReliefAfterNapMinutes: numOrNull,
    componentShare: z.object({ baseline: num, debt: num, strain: num, nap: num }).nullable(),
  }),
  heart: z.object({
    has: z.boolean(),
    cycles: int,
    bodyMaxHr: numOrNull,
    avgCycleHr: numOrNull,
    peakCycleMaxHr: numOrNull,
    peakCycleMaxShare: numOrNull,
    avgWorkoutMaxHr: numOrNull,
    peakWorkoutMaxHr: numOrNull,
    peakWorkoutMaxShare: numOrNull,
    avgRestingHr: numOrNull,
  }),
  vitals: z.object({
    has: z.boolean(),
    avgSpo2: numOrNull,
    spo2Nights: int,
    monthlySpo2: monthlyAvg,
    avgSkinTempC: numOrNull,
    skinNights: int,
    monthlySkinTemp: monthlyAvg,
  }),
  restingHr: z.object({
    avg: numOrNull,
    monthlyMean: twelve(numOrNull),
    /** First and last complete month with a value, and the change between them in bpm. */
    startMonth: month,
    endMonth: month,
    change: numOrNull,
  }),
};

export const MonthStatusSchema = z.enum(["full", "partial", "empty"]);

export const WrapStatsSchema = z.object({
  meta: z.object({
    firstName: z.string().max(20),
    year: z.number().int().min(2000).max(2100),
    windowStart: date,
    windowEnd: date,
    daysCovered: z.number().int().min(0),
    dataStart: date.nullable(),
    offsetLabel: z.string().max(12),
    monthStatus: twelve(MonthStatusSchema),
    lowData: z.boolean(),
  }),
  sleep: z.object({
    nights: z.number().int().min(0),
    totalHours: num,
    avgHoursPerNight: numOrNull,
    monthlyAvgHours: twelve(numOrNull),
    stageShare: z.object({ rem: num, deep: num, light: num }).nullable(),
    avgPerformance: numOrNull,
    avgConsistency: numOrNull,
    naps: z.number().int().min(0),
    napMinutes: num,
    medianOnsetMinute: numOrNull,
    /** Average minutes a night with no sleep signal, from scored main sleeps. */
    noDataAvgMinutes: numOrNull,
    /** Each night's main sleep: local minute of day it began and ended. Drawn as the sleep band. */
    bands: z
      .array(z.object({ date, onset: z.number().int().min(0).max(1439), wake: z.number().int().min(0).max(1439) }))
      .max(400),
    lowMonth: month,
    highMonth: month,
  }),
  recovery: z.object({
    days: z.array(z.object({ date, score: num, band })).max(400),
    scoredDays: z.number().int().min(0),
    counts: z.object({ red: z.number().int(), yellow: z.number().int(), green: z.number().int() }),
    avg: numOrNull,
    monthlyAvg: twelve(numOrNull),
    weekdayAvg: seven(numOrNull),
    lowMonth: month,
    highMonth: month,
  }),
  strain: z.object({
    scoredDays: z.number().int().min(0),
    avg: numOrNull,
    peak: z
      .object({
        date,
        strain: num,
        kcal: num,
        avgHr: num,
        maxHr: num,
        workoutCount: z.number().int().min(0),
        longestSport: z.string().max(40).nullable(),
      })
      .nullable(),
    ratio: numOrNull,
  }),
  hrv: z.object({
    days: z.number().int().min(0),
    avg: numOrNull,
    monthlyMean: twelve(numOrNull),
    changePercent: numOrNull,
    firstMonth: month,
    peak: z.object({ date, value: num }).nullable(),
    lowMonth: month,
    highMonth: month,
    /** Lowest and highest daily HRV of each month, for the shaded band. */
    monthlyBand: twelve(z.object({ low: num, high: num }).nullable()),
  }),
  streaks: z.object({
    green: run.extend({ scores: z.array(z.object({ date, score: num })).max(30) }),
    sleep7: run,
    workout: run,
    greenDays: z.number().int().min(0),
  }),
  ...ExtraSchemas,
});

export type WrapStats = z.infer<typeof WrapStatsSchema>;
export type MonthStatus = z.infer<typeof MonthStatusSchema>;

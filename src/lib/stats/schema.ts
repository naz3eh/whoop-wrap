import { z } from "zod";
import { PERSONA_TYPES } from "@/config/persona";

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
  }),
  workouts: z.object({
    count: z.number().int().min(0),
    totalMinutes: num,
    bySport: z.array(z.object({ name: z.string().max(40), sessions: z.number().int(), minutes: num })).max(5),
    byMonth: twelve(z.number().int().min(0)),
    byWeekday: seven(z.number().int().min(0)),
    lowMonth: month,
    highMonth: month,
    weekendShare: numOrNull,
    distanceKm: num,
    monthlyDistanceKm: twelve(num),
    kcal: num,
    activeDays: z.number().int().min(0),
  }),
  zones: z.object({
    minutes: z.array(num).length(6),
    hardMinutes: num,
    totalMinutes: num,
    peakZone: z.number().int().min(0).max(5).nullable(),
    workoutsWithZones: z.number().int().min(0),
  }),
  streaks: z.object({
    green: run.extend({ scores: z.array(z.object({ date, score: num })).max(30) }),
    sleep7: run,
    workout: run,
    greenDays: z.number().int().min(0),
  }),
  persona: z.object({
    id: z.enum([...PERSONA_TYPES, "fresh-start"]),
    scores: z.record(z.enum(PERSONA_TYPES), num),
    inputs: z.object({
      avgRecovery: numOrNull,
      greenShare: numOrNull,
      avgDayStrain: numOrNull,
      avgSleepConsistency: numOrNull,
      medianOnsetHoursAfterNoon: numOrNull,
      weekendWorkoutShare: numOrNull,
      hrvChangePercent: numOrNull,
    }),
  }),
  comparisons: z
    .object({
      kind: z.enum(["route", "film", "days"]),
      id: z.string().max(40),
      label: z.string().max(60),
      you: num,
      them: num,
      unit: z.enum(["km", "h", "days"]),
      ratio: num,
    })
    .nullable(),
  summary: z.object({
    hoursSlept: num,
    greenDays: z.number().int().min(0),
    hrvChangePercent: numOrNull,
    workouts: z.number().int().min(0),
    peakStrain: numOrNull,
    greenStreak: z.number().int().min(0),
    recoveryDays: z.number().int().min(0),
    daysCovered: z.number().int().min(0),
  }),
});

export type WrapStats = z.infer<typeof WrapStatsSchema>;
export type MonthStatus = z.infer<typeof MonthStatusSchema>;

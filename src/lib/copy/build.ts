import { PERSONA_NAMES, type PersonaId } from "@/config/persona";
import { lowHigh } from "@/lib/stats/compute";
import type { WrapStats } from "@/lib/stats/schema";
import { MONTH_LONG, MONTH_SHORT, WEEKDAY_LONG, shortDate, weekdayIndex } from "@/lib/stats/time";
import { clock, fmt1, fmtCompact, fmtInt, fmtRatio, fmtSignedPct, plural } from "./format";

// All card copy comes from these deterministic templates. No language model or other ML system
// ever sees user data.

export const CARD_IDS = [
  "sleep",
  "heatmap",
  "strain",
  "hrv",
  "sports",
  "zones",
  "streaks",
  "compare",
  "persona",
  "summary",
  "closing",
] as const;
export type CardId = (typeof CARD_IDS)[number];

export const X_CARD_IDS = ["sleep", "strain", "hrv", "streaks", "persona", "summary"] as const satisfies readonly CardId[];
export type XCardId = (typeof X_CARD_IDS)[number];

export interface CardCopy {
  /** Lowercase headline, at most 16 words. */
  head: string;
  /** Muted meta-row label. */
  label: string;
  /** Hero text (number or words) and its unit line. */
  hero: string;
  unit: string;
  /** Captions, left and right. */
  cl: string;
  cr: string;
  /** Label row. */
  la: string;
  lb: string;
  /** Timeline values. */
  va: string;
  vb: string;
  /** One to three detail lines. */
  det: string[];
  /** Extra rows used by some heroes (six numbers, persona pills). */
  items: { value: string; label: string }[];
  /** Alt text for the rendered image. */
  alt: string;
}

const pct = (x: number) => `${fmtInt(x)}%`;
const hours = (h: number) => fmt1(h);
/** Whole hours once the total is large, one decimal for small totals. */
/** "the Appalachian Trail" becomes "Appalachian Trail" for a bar label, as on the reference card. */
const barLabel = (l: string) => {
  const t = l.replace(/^(the|a) /, "");
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const bigHours = (h: number) => (h >= 100 ? fmtInt(h) : fmt1(h));
const mon = (m: number) => MONTH_SHORT[m];
const monLong = (m: number) => MONTH_LONG[m];

type Draft = Omit<CardCopy, "alt" | "items"> & { items?: CardCopy["items"] };

function finish(d: Draft): CardCopy {
  const det = d.det.filter((line) => line.length > 0).slice(0, 3);
  const unit = d.unit.trim();
  return {
    ...d,
    det,
    unit,
    items: d.items ?? [],
    alt: `${d.head}. ${d.hero}${unit ? ` ${unit}` : ""}`.replace(/\s+/g, " ").trim(),
  };
}

function sleepCard(s: WrapStats, extremes: boolean): CardCopy {
  const sl = s.sleep;
  if (sl.nights === 0) {
    return finish({
      head: "no scored sleep in this window yet",
      label: "sleep",
      hero: "0",
      unit: "hours slept.",
      cl: "every night counts the same",
      cr: "naps are kept separate",
      la: "Nights tracked",
      lb: "Average night",
      va: "0",
      vb: "0h",
      det: ["sleep shows up here once a night is scored"],
    });
  }
  const avg = sl.avgHoursPerNight ?? 0;
  const lh = extremes && sl.lowMonth !== null && sl.highMonth !== null;
  const share = sl.stageShare;
  return finish({
    head: `${bigHours(sl.totalHours)} hours asleep, one night at a time`,
    label: "sleep",
    hero: bigHours(sl.totalHours),
    unit: "hours slept.",
    cl: lh ? `short in ${monLong(sl.lowMonth!)}` : "every night counts the same",
    cr: lh ? `longest by ${monLong(sl.highMonth!)}` : "naps are kept separate",
    la: lh ? "Shortest month" : "Nights tracked",
    lb: lh ? "Longest month" : "Average night",
    va: lh ? `${mon(sl.lowMonth!)} · ${fmt1(sl.monthlyAvgHours[sl.lowMonth!] ?? 0)}h` : fmtInt(sl.nights),
    vb: lh ? `${mon(sl.highMonth!)} · ${fmt1(sl.monthlyAvgHours[sl.highMonth!] ?? 0)}h` : `${fmt1(avg)}h`,
    det: [
      `${fmt1(avg)} hours a night, on average`,
      share ? `rem ${pct(share.rem * 100)}, deep ${pct(share.deep * 100)}, light ${pct(share.light * 100)} share of the night` : "",
      sl.naps > 0 ? plural(sl.naps, "nap", "naps") : "",
    ],
  });
}

function heatmapCard(s: WrapStats, extremes: boolean): CardCopy {
  const r = s.recovery;
  if (r.scoredDays === 0) {
    return finish({
      head: "no scored recoveries in this window yet",
      label: "recovery",
      hero: "0",
      unit: "green days.",
      cl: "one square per day",
      cr: "blank squares are days without a score",
      la: "Scored days",
      lb: "Average",
      va: "0",
      vb: "0%",
      det: ["recovery shows up here once a morning is scored"],
    });
  }
  const lh = extremes && r.lowMonth !== null && r.highMonth !== null;
  return finish({
    head: `green on ${fmtInt(r.counts.green)} of ${fmtInt(r.scoredDays)} days`,
    label: "recovery",
    hero: fmtInt(r.counts.green),
    unit: "green days.",
    cl: lh ? `rough in ${monLong(r.lowMonth!)}` : "one square per day",
    cr: lh ? `greenest by ${monLong(r.highMonth!)}` : "blank squares are days without a score",
    la: lh ? "Lowest month" : "Scored days",
    lb: lh ? "Best month" : "Average",
    va: lh ? `${mon(r.lowMonth!)} · ${pct(r.monthlyAvg[r.lowMonth!] ?? 0)}` : fmtInt(r.scoredDays),
    vb: lh ? `${mon(r.highMonth!)} · ${pct(r.monthlyAvg[r.highMonth!] ?? 0)}` : pct(r.avg ?? 0),
    det: [`${pct(r.avg ?? 0)} recovery on average`, `${plural(r.counts.red, "red day", "red days")}, ${fmtInt(r.counts.yellow)} yellow`],
  });
}

function strainCard(s: WrapStats): CardCopy {
  const st = s.strain;
  const p = st.peak;
  if (!p || st.avg === null) {
    return finish({
      head: "no scored strain in this window yet",
      label: "hardest day",
      hero: "0",
      unit: "strain.",
      cl: "strain runs from 0 to 21",
      cr: "each day is scored on its own",
      la: "Average day",
      lb: "Hardest day",
      va: "0",
      vb: "0",
      det: ["strain shows up here once a day is scored"],
    });
  }
  return finish({
    head: `${fmt1(p.strain)} strain on one ${WEEKDAY_LONG[weekdayIndex(p.date)]}`,
    label: "hardest day",
    hero: fmt1(p.strain),
    unit: "strain.",
    cl: `a normal day is ${fmt1(st.avg)}`,
    cr: st.ratio !== null ? `${fmt1(st.ratio)}\u00d7 that, on ${shortDate(p.date)}` : `on ${shortDate(p.date)}`,
    la: "Average day",
    lb: "Hardest day",
    va: fmt1(st.avg),
    vb: fmt1(p.strain),
    det: [
      p.longestSport ? `${p.longestSport.toLowerCase()} was the longest workout that day` : "",
      p.workoutCount === 0 ? "no workouts that day" : plural(p.workoutCount, "workout that day", "workouts that day"),
    ],
    items: [
      { value: fmtInt(p.kcal), label: "kcal" },
      { value: fmtInt(p.avgHr), label: "avg bpm" },
      { value: fmtInt(p.maxHr), label: "max bpm" },
    ],
  });
}

function hrvCard(s: WrapStats, extremes: boolean): CardCopy {
  const h = s.hrv;
  if (h.changePercent === null || h.firstMonth === null || h.avg === null) {
    return finish({
      head: "not enough hrv readings for a trend yet",
      label: "hrv",
      hero: fmtInt(h.days),
      unit: h.days === 1 ? "hrv reading." : "hrv readings.",
      cl: "one point per month",
      cr: "read each morning",
      la: "Readings",
      lb: "Average",
      va: fmtInt(h.days),
      vb: h.avg !== null ? `${fmtInt(h.avg)} ms` : "0 ms",
      det: ["a trend shows up here after a few mornings"],
    });
  }
  const p = h.changePercent;
  const since = monLong(h.firstMonth);
  const head = Math.abs(p) < 1 ? `hrv steady since ${since}` : p > 0 ? `hrv up ${fmtInt(p)} percent since ${since}` : `hrv down ${fmtInt(Math.abs(p))} percent since ${since}`;
  const lh = extremes && h.lowMonth !== null && h.highMonth !== null;
  return finish({
    head,
    label: "hrv",
    hero: fmtSignedPct(p),
    unit: "hrv change.",
    cl: lh ? `lowest in ${monLong(h.lowMonth!)}` : "one point per month",
    cr: lh ? `peaked in ${monLong(h.highMonth!)}` : "read each morning",
    la: lh ? "Lowest month" : "Readings",
    lb: lh ? "Peak month" : "Average",
    va: lh ? `${mon(h.lowMonth!)} · ${fmtInt(h.monthlyMean[h.lowMonth!] ?? 0)} ms` : fmtInt(h.days),
    vb: lh ? `${mon(h.highMonth!)} · ${fmtInt(h.monthlyMean[h.highMonth!] ?? 0)} ms` : `${fmtInt(h.avg)} ms`,
    det: [`${fmtInt(h.avg)} ms on an average morning`, h.peak ? `${fmtInt(h.peak.value)} ms on ${shortDate(h.peak.date)}, the high point` : ""],
  });
}

function sportsCard(s: WrapStats, extremes: boolean): CardCopy {
  const w = s.workouts;
  if (w.count === 0 || w.bySport.length === 0) {
    return finish({
      head: "no scored workouts in this window yet",
      label: "workouts",
      hero: "0",
      unit: "workouts.",
      cl: "top five by minutes",
      cr: "every scored session counts",
      la: "Workouts",
      lb: "Minutes",
      va: "0",
      vb: "0",
      det: ["workouts show up here once one is scored"],
    });
  }
  const lh = extremes && w.lowMonth !== null && w.highMonth !== null;
  const [a, b] = w.bySport;
  return finish({
    head: `${fmtInt(w.count)} workouts, and ${a.name.toLowerCase()} kept showing up`,
    label: "workouts",
    hero: fmtInt(w.count),
    unit: w.count === 1 ? "workout." : "workouts.",
    cl: lh ? `quiet in ${monLong(w.lowMonth!)}` : "top five by minutes",
    cr: lh ? `stacked up by ${monLong(w.highMonth!)}` : "every scored session counts",
    la: lh ? "Quietest month" : "Workouts",
    lb: lh ? "Busiest month" : "Minutes",
    va: lh ? `${mon(w.lowMonth!)} · ${fmtInt(w.byMonth[w.lowMonth!])}` : fmtInt(w.count),
    vb: lh ? `${mon(w.highMonth!)} · ${fmtInt(w.byMonth[w.highMonth!])}` : fmtInt(w.totalMinutes),
    det: [
      `${a.name.toLowerCase()}: ${plural(a.sessions, "session", "sessions")}, ${fmtInt(a.minutes)} min`,
      b ? `${b.name.toLowerCase()}: ${plural(b.sessions, "session", "sessions")}, ${fmtInt(b.minutes)} min` : "",
      `${fmtInt(w.totalMinutes)} workout minutes in all`,
    ],
    items: w.bySport.map((x) => ({ value: fmtInt(x.minutes), label: x.name })),
  });
}

function zonesCard(s: WrapStats): CardCopy {
  const z = s.zones;
  if (z.totalMinutes <= 0 || z.peakZone === null) {
    return finish({
      head: "no heart-rate zones recorded yet",
      label: "heart-rate zones",
      hero: "0",
      unit: "hours in zones 4 and 5.",
      cl: "zones 0 to 5",
      cr: "from scored workouts",
      la: "Easiest zone",
      lb: "Hardest zone",
      va: "Z0 · 0 min",
      vb: "Z5 · 0 min",
      det: ["zones show up here once a workout is scored"],
    });
  }
  return finish({
    head: `${fmt1(z.hardMinutes / 60)} hours in zones 4 and 5`,
    label: "heart-rate zones",
    hero: fmt1(z.hardMinutes / 60),
    unit: "hours in zones 4 and 5.",
    cl: `most time in zone ${z.peakZone}`,
    cr: `${fmtInt(z.hardMinutes)} min at the top end`,
    la: "Easiest zone",
    lb: "Hardest zone",
    va: `Z0 · ${fmtInt(z.minutes[0])} min`,
    vb: `Z5 · ${fmtInt(z.minutes[5])} min`,
    det: [`${fmtInt(z.totalMinutes)} minutes of workouts counted`, plural(z.workoutsWithZones, "workout with heart-rate zones", "workouts with heart-rate zones")],
    items: z.minutes.map((m, i) => ({ value: fmtInt(m), label: `Z${i}` })),
  });
}

function streaksCard(s: WrapStats): CardCopy {
  const g = s.streaks.green;
  const others = [
    `${plural(s.streaks.sleep7.length, "day", "days")} with 7+ hours asleep in a row, best run`,
    `${plural(s.streaks.workout.length, "day", "days")} of workouts in a row, best run`,
    `${plural(s.streaks.greenDays, "green day", "green days")} this year`,
  ];
  if (g.length === 0 || !g.start || !g.end) {
    return finish({
      head: "no green streak yet",
      label: "streaks",
      hero: "0",
      unit: "day green streak.",
      cl: "a missing day ends a run",
      cr: "only green days count",
      la: "Streak starts",
      lb: "Streak ends",
      va: "none yet",
      vb: "none yet",
      det: others,
    });
  }
  const scoreOn = (d: string) => s.recovery.days.find((x) => x.date === d)?.score ?? null;
  const first = scoreOn(g.start);
  const last = scoreOn(g.end);
  const ongoing = g.end === s.meta.windowEnd || g.end === s.recovery.days[s.recovery.days.length - 1]?.date;
  const head =
    g.length === 1 ? "one green day, the longest run so far" : ongoing ? `${fmtInt(g.length)} green days in a row, and counting` : `${fmtInt(g.length)} green days in a row, the longest run`;
  return finish({
    head,
    label: "streaks",
    hero: fmtInt(g.length),
    unit: `${fmtInt(g.length)}-day green streak.`,
    cl: first !== null ? `day one: ${first}%` : "a missing day ends a run",
    cr: last !== null ? `day ${fmtInt(g.length)}: ${last}%` : "only green days count",
    la: "Streak starts",
    lb: "Streak ends",
    va: shortDate(g.start),
    vb: shortDate(g.end),
    det: others,
  });
}

function compareCard(s: WrapStats, extremes: boolean): CardCopy {
  const c = s.comparisons;
  if (!c) {
    return finish({
      head: "not enough data for a comparison yet",
      label: "for scale",
      hero: "0",
      unit: "hours slept.",
      cl: "distance and sleep are compared",
      cr: "against fixed, sourced lengths",
      la: "You",
      lb: "For scale",
      va: "0",
      vb: "0",
      det: ["a comparison shows up here once there is distance or sleep"],
    });
  }
  const label = c.label.toLowerCase();
  if (c.kind === "route") {
    const lhRaw = lowHigh(
      s.workouts.monthlyDistanceKm.map((v, i) => (s.meta.monthStatus[i] === "empty" ? null : v)),
      s.meta.monthStatus,
    );
    const lh = extremes && lhRaw.lowMonth !== null && lhRaw.highMonth !== null;
    return finish({
      head: c.ratio >= 1 ? `covered ${label}, and then some` : `${fmtInt(c.ratio * 100)} percent of the way to ${label}`,
      label: "for scale",
      hero: fmtRatio(c.ratio),
      unit: `${label}.`,
      cl: lh ? `shortest in ${monLong(lhRaw.lowMonth!)}` : "workouts with distance only",
      cr: lh ? `farthest by ${monLong(lhRaw.highMonth!)}` : "measured by your workouts",
      la: lh ? "Shortest month" : "You",
      lb: lh ? "Farthest month" : "For scale",
      va: lh ? `${mon(lhRaw.lowMonth!)} · ${fmtInt(s.workouts.monthlyDistanceKm[lhRaw.lowMonth!])} km` : `${fmtInt(c.you)} km`,
      vb: lh ? `${mon(lhRaw.highMonth!)} · ${fmtInt(s.workouts.monthlyDistanceKm[lhRaw.highMonth!])} km` : `${fmtInt(c.them)} km`,
      det: [`${fmtInt(c.you)} km across workouts with distance`, `${label} is ${fmtInt(c.them)} km`],
      items: [
        { value: `${fmtInt(c.you)} km`, label: "You" },
        { value: `${fmtInt(c.them)} km`, label: barLabel(c.label) },
      ],
    });
  }
  const sl = s.sleep;
  const lh = extremes && sl.lowMonth !== null && sl.highMonth !== null;
  const shared = {
    label: "for scale",
    cl: lh ? `short nights in ${monLong(sl.lowMonth!)}` : "every scored night counts",
    cr: lh ? `long nights by ${monLong(sl.highMonth!)}` : "naps are kept separate",
    la: lh ? "Shortest month" : "You",
    lb: lh ? "Longest month" : "For scale",
  };
  if (c.kind === "film") {
    const times = c.ratio >= 10 ? fmtInt(c.ratio) : fmt1(c.ratio);
    return finish({
      ...shared,
      head: c.ratio >= 1 ? `slept through ${label} ${times} times, and then some` : `${fmtInt(c.ratio * 100)} percent of the way to ${label}`,
      hero: fmtRatio(c.ratio),
      unit: `${label}.`,
      va: lh ? `${mon(sl.lowMonth!)} · ${fmt1(sl.monthlyAvgHours[sl.lowMonth!] ?? 0)}h` : `${fmtInt(c.you)} h`,
      vb: lh ? `${mon(sl.highMonth!)} · ${fmt1(sl.monthlyAvgHours[sl.highMonth!] ?? 0)}h` : `${fmt1(c.them)} h`,
      det: [`${fmt1(c.you)} hours asleep in all`, `${label} run ${fmt1(c.them)} hours`],
      items: [
        { value: `${fmtInt(c.you)} h`, label: "You" },
        { value: `${fmt1(c.them)} h`, label: barLabel(c.label) },
      ],
    });
  }
  return finish({
    ...shared,
    head: `${fmt1(c.you)} full days asleep, and then some`,
    hero: fmt1(c.you),
    unit: "full days asleep.",
    va: lh ? `${mon(sl.lowMonth!)} · ${fmt1(sl.monthlyAvgHours[sl.lowMonth!] ?? 0)}h` : `${fmt1(sl.totalHours)} h`,
    vb: lh ? `${mon(sl.highMonth!)} · ${fmt1(sl.monthlyAvgHours[sl.highMonth!] ?? 0)}h` : `${fmt1(c.you)} days`,
    det: [`${fmt1(sl.totalHours)} hours asleep in all`, "24 hours to a day"],
    items: [
      { value: `${fmt1(c.you)} days`, label: "You" },
      { value: "1 day", label: "One day" },
    ],
  });
}

export function personaShortName(id: PersonaId): string {
  return PERSONA_NAMES[id].replace(/^The /, "");
}

function personaCard(s: WrapStats): CardCopy {
  const id = s.persona.id;
  const i = s.persona.inputs;
  const name = personaShortName(id);
  const r = s.recovery;
  const n0 = (x: number | null) => x ?? 0;
  type Why = { because: string; la: string; lb: string; va: string; vb: string; extra: string };
  const why: Record<PersonaId, () => Why> = {
    "recovery-machine": () => ({
      because: `because: ${pct(n0(i.avgRecovery))} average recovery, ${plural(r.counts.green, "green day", "green days")}`,
      la: "Average recovery",
      lb: "Green days",
      va: pct(n0(i.avgRecovery)),
      vb: fmtInt(r.counts.green),
      extra: `${fmtInt(s.streaks.green.length)}-day green streak at best`,
    }),
    grinder: () => ({
      because: `because: ${fmt1(n0(i.avgDayStrain))} average day strain, ${pct(n0(i.avgRecovery))} average recovery`,
      la: "Average strain",
      lb: "Average recovery",
      va: fmt1(n0(i.avgDayStrain)),
      vb: pct(n0(i.avgRecovery)),
      extra: `${fmtInt(s.workouts.count)} workouts logged`,
    }),
    metronome: () => ({
      because: `because: ${pct(n0(i.avgSleepConsistency))} sleep consistency, ${plural(s.sleep.nights, "night", "nights")} tracked`,
      la: "Sleep consistency",
      lb: "Nights tracked",
      va: pct(n0(i.avgSleepConsistency)),
      vb: fmtInt(s.sleep.nights),
      extra: `${fmt1(n0(s.sleep.avgHoursPerNight))} hours a night, on average`,
    }),
    "night-owl": () => ({
      because: `because: lights out around ${clock(n0(s.sleep.medianOnsetMinute))} on a typical night, ${plural(s.sleep.nights, "night", "nights")} tracked`,
      la: "Typical lights out",
      lb: "Nights tracked",
      va: clock(n0(s.sleep.medianOnsetMinute)),
      vb: fmtInt(s.sleep.nights),
      extra: `${fmt1(n0(s.sleep.avgHoursPerNight))} hours a night, on average`,
    }),
    "weekend-warrior": () => ({
      because: `because: ${pct(n0(i.weekendWorkoutShare) * 100)} of workouts on weekends, ${fmtInt(s.workouts.count)} workouts in all`,
      la: "Weekend share",
      lb: "Workouts",
      va: pct(n0(i.weekendWorkoutShare) * 100),
      vb: fmtInt(s.workouts.count),
      extra: `${fmtInt(s.workouts.byWeekday[5] + s.workouts.byWeekday[6])} of them on a saturday or sunday`,
    }),
    "comeback-kid": () => ({
      because: `because: hrv up ${fmtInt(n0(i.hrvChangePercent))} percent, ${fmtInt(n0(s.hrv.avg))} ms on an average morning`,
      la: "Hrv change",
      lb: "Average hrv",
      va: fmtSignedPct(n0(i.hrvChangePercent)),
      vb: `${fmtInt(n0(s.hrv.avg))} ms`,
      extra: s.hrv.peak ? `${fmtInt(s.hrv.peak.value)} ms on ${shortDate(s.hrv.peak.date)}, the high point` : `${fmtInt(s.hrv.days)} mornings read`,
    }),
    "fresh-start": () => ({
      because: `because: ${plural(r.scoredDays, "scored recovery day", "scored recovery days")} so far, ${fmtInt(s.meta.daysCovered)} days covered`,
      la: "Recovery days",
      lb: "Days covered",
      va: fmtInt(r.scoredDays),
      vb: fmtInt(s.meta.daysCovered),
      extra: "the full picture fills in after 30 scored days",
    }),
  };
  const w = why[id]();
  return finish({
    head: `the ${name.toLowerCase()}, apparently`,
    label: "persona",
    hero: name,
    unit: "",
    cl: "based on your year",
    cr: "no quiz required",
    la: w.la,
    lb: w.lb,
    va: w.va,
    vb: w.vb,
    det: [w.because, w.extra],
  });
}

function summaryCard(s: WrapStats): CardCopy {
  const m = s.summary;
  const since = s.hrv.firstMonth !== null ? mon(s.hrv.firstMonth) : mon(0);
  return finish({
    head: "the year in six numbers",
    label: "highlights",
    hero: hours(m.hoursSlept),
    unit: "hours slept.",
    cl: "the short version",
    cr: `${plural(m.daysCovered, "day", "days")} on the board`,
    la: "Window",
    lb: s.meta.offsetLabel,
    va: shortDate(s.meta.windowStart),
    vb: shortDate(s.meta.windowEnd),
    det: [`${plural(m.daysCovered, "day", "days")} covered, ${fmtInt(m.recoveryDays)} with a recovery score`, "read from the WHOOP API"],
    items: [
      { value: m.hoursSlept >= 10_000 ? fmtCompact(m.hoursSlept) : fmtInt(m.hoursSlept), label: "hours slept" },
      { value: fmtInt(m.greenDays), label: "green recovery days" },
      { value: m.hrvChangePercent !== null ? fmtSignedPct(m.hrvChangePercent) : "0%", label: `hrv change since ${since}` },
      { value: fmtInt(m.workouts), label: "workouts logged" },
      { value: m.peakStrain !== null ? fmt1(m.peakStrain) : "0", label: "strain on your hardest day" },
      { value: `${fmtInt(m.greenStreak)}-day`, label: "longest green streak" },
    ],
  });
}

function closingCard(s: WrapStats): CardCopy {
  const g = s.streaks.green;
  const p = s.strain.peak;
  return finish({
    head: `that's a wrap on ${s.meta.year}, ${s.meta.firstName}`,
    label: "the end",
    hero: "On to the next one.",
    unit: "",
    cl: s.meta.dataStart ? `started ${shortDate(s.meta.dataStart)}` : `started ${shortDate(s.meta.windowStart)}`,
    cr: `still going ${shortDate(s.meta.windowEnd)}`,
    la: "Recoveries",
    lb: "Workouts",
    va: fmtInt(s.recovery.scoredDays),
    vb: fmtInt(s.workouts.count),
    det: [
      g.length > 0 ? `${fmtInt(g.length)}-day green streak, the longest run` : "no green streak yet",
      p ? `${fmt1(p.strain)} strain on ${shortDate(p.date)}, the peak` : "no scored strain yet",
      `see you in ${s.meta.year + 1}`,
    ],
  });
}

export function buildCopy(stats: WrapStats): Record<CardId, CardCopy> {
  const extremes = !stats.meta.lowData;
  return {
    sleep: sleepCard(stats, extremes),
    heatmap: heatmapCard(stats, extremes),
    strain: strainCard(stats),
    hrv: hrvCard(stats, extremes),
    sports: sportsCard(stats, extremes),
    zones: zonesCard(stats),
    streaks: streaksCard(stats),
    compare: compareCard(stats, extremes),
    persona: personaCard(stats),
    summary: summaryCard(stats),
    closing: closingCard(stats),
  };
}

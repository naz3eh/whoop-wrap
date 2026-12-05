// Persona scoring thresholds. These are product choices for this site, not WHOOP facts.

export const PERSONA_TYPES = [
  "recovery-machine",
  "grinder",
  "metronome",
  "night-owl",
  "weekend-warrior",
  "comeback-kid",
] as const;

export type PersonaType = (typeof PERSONA_TYPES)[number];
export type PersonaId = PersonaType | "fresh-start";

export const PERSONA_NAMES: Record<PersonaId, string> = {
  "recovery-machine": "The Recovery Machine",
  grinder: "The Grinder",
  metronome: "The Metronome",
  "night-owl": "The Night Owl",
  "weekend-warrior": "The Weekend Warrior",
  "comeback-kid": "The Comeback Kid",
  "fresh-start": "The Fresh Start",
};

export const PERSONA_THRESHOLDS = {
  minRecoveryDays: 30,
  recoveryMachine: { recoveryFloor: 50, recoverySpan: 30, greenFloor: 0.2, greenSpan: 0.5 },
  grinder: { strainFloor: 11, strainSpan: 5, lowRecoveryBelow: 60, damping: 0.6 },
  metronome: { consistencyFloor: 60, consistencySpan: 30 },
  // Onset measured in hours after noon: 11.5 is 23:30, 14 is 02:00.
  nightOwl: { onsetFloor: 11.5, onsetSpan: 2.5 },
  // 2 of 7 days is the baseline share of weekend workouts.
  weekendWarrior: { baseline: 0.286, span: 0.3 },
  comebackKid: { hrvSpanPercent: 25 },
} as const;

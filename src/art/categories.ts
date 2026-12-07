// Sport keys, display names, illustration categories and the counting rule for training totals.
// Keys follow WHOOP's `sport_name`, normalised so `Strength Trainer`, `strength_trainer` and
// `strength-trainer` are the same sport.

export type SportCategory = "lift" | "run" | "ride" | "water" | "mind" | "combat" | "racket" | "ball" | "conditioning" | "other";

export const SPORT_CATEGORIES = ["lift", "run", "ride", "water", "mind", "combat", "racket", "ball", "conditioning", "other"] as const satisfies readonly SportCategory[];

/** `Hiking/Rucking` becomes `hiking-rucking`, `strength_trainer` becomes `strength-trainer`. */
export function sportKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Names that title case would get wrong. */
const DISPLAY_NAMES: Record<string, string> = {
  hiit: "HIIT",
  "f45-training": "F45 Training",
  barrys: "Barry's",
  "hiking-rucking": "Hiking/Rucking",
  "track-field": "Track & Field",
  "jiu-jitsu": "Jiu Jitsu",
  "obstacle-course-racing": "Obstacle Course Racing",
};

/** Words kept upper case wherever they appear in a key. */
const ACRONYMS = new Set(["hiit", "f45", "mma", "emom", "amrap", "sup"]);

/** `strength-trainer` becomes `Strength Trainer`, `hiit` becomes `HIIT`. At most 40 characters. */
export function sportName(key: string): string {
  if (DISPLAY_NAMES[key]) return DISPLAY_NAMES[key];
  return key
    .split("-")
    .filter(Boolean)
    .map((w) => (ACRONYMS.has(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(" ")
    .slice(0, 40);
}

/** A display name for running text: lower case, except words that are acronyms (HIIT, F45). */
export function sportNameLower(name: string): string {
  return name
    .split(" ")
    .map((w) => (/^[A-Z0-9]{2,}$/.test(w) && /[A-Z]/.test(w) ? w : w.toLowerCase()))
    .join(" ");
}

const GROUPS: Record<Exclude<SportCategory, "other">, readonly string[]> = {
  lift: ["weightlifting", "powerlifting", "strength-trainer", "functional-fitness"],
  run: ["running", "walking", "hiking-rucking", "track-field", "stairmaster", "stadium-steps", "dog-walking", "stroller-jogging", "obstacle-course-racing"],
  ride: ["cycling", "mountain-biking", "spin", "assault-bike"],
  water: ["swimming", "rowing", "kayaking", "paddleboarding", "surfing", "diving", "sailing", "water-skiing", "wakeboarding", "kite-boarding", "water-polo"],
  mind: ["yoga", "hot-yoga", "pilates", "barre", "barre3", "stretching", "dance"],
  combat: ["boxing", "kickboxing", "martial-arts", "jiu-jitsu", "wrestling", "fencing", "box-fitness"],
  racket: ["tennis", "pickleball", "padel", "paddle-tennis", "squash", "badminton", "table-tennis"],
  ball: [
    "soccer", "basketball", "volleyball", "baseball", "softball", "cricket", "football", "rugby", "ice-hockey",
    "field-hockey", "lacrosse", "handball", "netball", "ultimate", "spikeball", "golf", "disc-golf", "polo",
  ],
  conditioning: ["hiit", "f45-training", "barrys", "jumping-rope", "elliptical", "climber", "rock-climbing", "gymnastics", "parkour", "circus-arts"],
};

const CATEGORY_OF = new Map<string, SportCategory>(
  (Object.entries(GROUPS) as [SportCategory, readonly string[]][]).flatMap(([c, keys]) => keys.map((k) => [k, c] as const)),
);

/** Illustration category of a normalised sport key. Unknown keys are `other`. */
export function categoryOf(key: string): SportCategory {
  return CATEGORY_OF.get(key) ?? "other";
}

/**
 * Activities WHOOP can log that are not exercise. They never count toward training totals or the
 * favourite pick (an assumption of this site, stated in the README).
 */
export const NOT_EXERCISE: ReadonlySet<string> = new Set([
  "meditation", "sauna", "ice-bath", "massage-therapy", "percussive-massage", "air-compression", "watching-sports", "gaming",
  "cooking", "cleaning", "yard-work", "manual-labor", "high-stress-work", "dedicated-parenting", "stroller-walking",
  "babywearing", "toddlerwearing", "coaching", "public-speaking", "stage-performance", "musical-performance", "caddying",
  "commuting", "activity", "operations-tactical", "operations-medical", "operations-flying", "operations-water",
]);

export function isCounted(key: string): boolean {
  return !NOT_EXERCISE.has(key);
}

/** Art file for a sport category. */
export function categoryArt(c: SportCategory): ArtName {
  return c === "water" ? "swim" : c;
}

export const ART_NAMES = [
  "lift", "barbell", "run", "ride", "swim", "mind", "combat", "racket", "ball", "conditioning", "other", "energy", "sleep",
  "recovery", "pulse", "trail", "climb", "steps", "nights", "need", "vitals", "heart",
] as const;
export type ArtName = (typeof ART_NAMES)[number];

// Words and phrases that must never appear in generated copy. Checked by unit tests across all
// demo personas and edge-case inputs.

export const BANNED_HEALTH = ["diagnos", "medical", "doctor", "disease", "illness", "sick", "treat", "cure", "advice", "should", "recommend", "overtrain", "burnout", "healthy", "unhealthy"];
export const BANNED_NOVELTY = ["first ever", "first-ever", "world's first", "the first", "the only", "novel", "revolutionary", "unprecedented"];

/**
 * The public API has no exercise names, sets, reps or weights, so copy never implies weight
 * lifted. Matched case-insensitively on word boundaries.
 */
export const BANNED_LIFTING = ["reps", "rep", "sets", "set of", "1rm", "tonne", "tonnes", "tons", "volume", "kg lifted", "lbs", "pounds", "heaviest", "heavy", "pr", "pb", "personal best", "squat", "bench", "deadlift", "plates moved", "lifted"];

/** Phrases from the reference kit's copy. Year Wrap writes its own lines. */
export const BANNED_VRAJ = ["one step at a time", "one at a time", "apparently", "no quiz required", "based on your year", "based on your steps", "the year in six numbers", "six numbers", "cut down to 6 numbers", "the short version", "on to the next one", "kept showing up", "stacked up by", "loudest by", "slow in"];

/** Words that would turn a described vital into an interpretation. */
export const BANNED_VITALS = ["good", "bad", "low", "high", "normal", "abnormal", "diagnos"];

/** True when the phrase appears in the text as whole words, ignoring case. */
export function containsPhrase(text: string, phrase: string): boolean {
  const esc = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
  return new RegExp(`(^|[^a-z0-9])${esc}($|[^a-z0-9])`, "i").test(text);
}

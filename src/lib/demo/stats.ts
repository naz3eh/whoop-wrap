import { computeWrap, type WrapStats } from "@/lib/stats";
import { DEMO_AS_OF, DEMO_PERSONAS, generateSyntheticYear, syntheticBody, type DemoPersona } from "./generate";

const memo = new Map<DemoPersona, WrapStats>();

export function isDemoPersona(p: string | null): p is DemoPersona {
  return p !== null && (DEMO_PERSONAS as readonly string[]).includes(p);
}

/** Stats for a demo persona, computed once per server instance. */
export function demoStats(persona: DemoPersona): WrapStats {
  let s = memo.get(persona);
  if (!s) {
    s = computeWrap(generateSyntheticYear({ persona, asOf: DEMO_AS_OF }), { asOf: DEMO_AS_OF, year: 2026, body: syntheticBody(persona) });
    memo.set(persona, s);
  }
  return s;
}

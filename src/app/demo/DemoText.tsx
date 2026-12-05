"use client";

import { useEffect, useState } from "react";
import { buildCopy, CARD_IDS } from "@/lib/copy/build";
import { DEMO_AS_OF, DEMO_PERSONAS, generateSyntheticYear, type DemoPersona } from "@/lib/demo/generate";
import { demoPageSource } from "@/lib/demo/pageSource";
import type { WrapStats } from "@/lib/stats";
import { buildWrap } from "@/lib/wrap/build";

export function DemoText() {
  const [persona, setPersona] = useState<DemoPersona>("steady");
  const [stats, setStats] = useState<WrapStats | null>(null);

  useEffect(() => {
    let live = true;
    const raw = generateSyntheticYear({ persona, asOf: DEMO_AS_OF });
    buildWrap({ fetchPage: demoPageSource(raw), firstName: raw.firstName, asOf: DEMO_AS_OF }).then((s) => {
      if (live) setStats(s);
    });
    return () => {
      live = false;
    };
  }, [persona]);

  const copy = stats ? buildCopy(stats) : null;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex gap-2" role="group" aria-label="Demo persona">
        {DEMO_PERSONAS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPersona(p)}
            aria-pressed={p === persona}
            className="min-h-11 rounded-full border border-lime px-4 aria-pressed:bg-lime aria-pressed:text-ink"
          >
            {p}
          </button>
        ))}
      </div>
      {copy ? (
        <ol className="flex flex-col gap-4">
          {CARD_IDS.map((id, i) => (
            <li key={id}>
              <p className="text-sm opacity-70">
                {String(i + 1).padStart(2, "0")} / 11 · {copy[id].label}
              </p>
              <p className="text-lg">{copy[id].head}</p>
              <p className="font-display text-3xl text-lime">
                {copy[id].hero} {copy[id].unit}
              </p>
            </li>
          ))}
        </ol>
      ) : (
        <p>building the demo year</p>
      )}
    </div>
  );
}

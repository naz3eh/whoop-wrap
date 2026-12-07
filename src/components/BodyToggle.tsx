"use client";

import { useState } from "react";
import { fmt1 } from "@/lib/copy/format";
import type { BodyMeasurement } from "@/lib/stats";

/**
 * A private view of the person's height and weight, off by default. The numbers live only in this
 * component's memory: never in the stats, session storage, a card request or a PNG. When the
 * record is not in memory (a reload), it is read once from WHOOP on the first switch-on.
 */
export function BodyToggle({ initial, load }: { initial: BodyMeasurement | null; load: () => Promise<BodyMeasurement | null> }) {
  const [on, setOn] = useState(false);
  const [body, setBody] = useState<BodyMeasurement | null>(initial);
  const [state, setState] = useState<"idle" | "loading" | "none">("idle");

  const toggle = async () => {
    const next = !on;
    setOn(next);
    if (next && !body) {
      setState("loading");
      const b = await load();
      setBody(b);
      setState(b ? "idle" : "none");
    }
  };

  return (
    <div className="flex flex-col items-center gap-1 text-sm text-bone/85">
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <span>Show my height and weight here</span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          onClick={toggle}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-150 motion-reduce:transition-none ${on ? "bg-accent" : "bg-white/25"}`}
        >
          <span className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-bone transition-transform duration-150 motion-reduce:transition-none ${on ? "translate-x-5" : ""}`} />
          <span className="sr-only">Show my height and weight</span>
        </button>
      </label>
      <p aria-live="polite" className="min-h-5 text-center">
        {!on
          ? "Private: never drawn on a card or saved."
          : state === "loading"
            ? "Reading it from WHOOP"
            : body
              ? `${body.heightMeter.toFixed(2)} m tall, ${fmt1(body.weightKilogram)} kg. Only on this screen.`
              : "WHOOP has no height or weight on file for you."}
      </p>
    </div>
  );
}

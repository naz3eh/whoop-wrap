"use client";

import Image from "next/image";
import { useState } from "react";

// The demo year's own cards, from the real card route.
const CARDS = [
  { id: "favourite", alt: "Demo card: running, the favourite sport of the year, with sessions by sport" },
  { id: "summary", alt: "Demo card: the year's summary, a recovery mosaic and six metrics" },
  { id: "hardest", alt: "Demo card: the hardest workout's strain on a 0 to 21 dial" },
] as const;

const POSE = [
  { rest: "translateX(-48%) rotate(-8deg)", open: "translateX(-66%) rotate(-12deg)" },
  { rest: "translateY(-4%)", open: "translateY(-8%)" },
  { rest: "translateX(48%) rotate(8deg)", open: "translateX(66%) rotate(12deg)" },
];

/** Three real demo cards in a slightly fanned stack that spreads on hover, focus or tap. */
export function FanStack() {
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState(false);
  return (
    <button
      type="button"
      aria-label="Sample cards from the demo year. Tap to spread them."
      aria-pressed={open}
      onClick={() => setOpen((o) => !o)}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
      onPointerLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      className="group relative mx-auto flex h-[min(38dvh,330px)] w-full max-w-md items-center justify-center lg:h-[min(70dvh,560px)] lg:max-w-none"
    >
      {CARDS.map((c, i) => (
        <span
          key={c.id}
          className="fan-card absolute aspect-[9/16] h-full overflow-hidden rounded-xl shadow-none"
          style={{ transform: open || hover ? POSE[i].open : POSE[i].rest, zIndex: i === 1 ? 3 : 1 }}
        >
          <Image
            src={`/api/card/${c.id}?demo=steady`}
            // Generated PNGs, already sized and cached at the edge: the optimizer adds nothing.
            unoptimized
            alt={c.alt}
            width={1080}
            height={1920}
            sizes="(max-width: 1023px) 40vw, 320px"
            priority={i === 1}
            className="h-full w-full"
          />
        </span>
      ))}
      <span className="sr-only">{open ? "Cards spread" : "Cards stacked"}</span>
    </button>
  );
}

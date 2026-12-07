import { describe, expect, it } from "vitest";
import { buildDeck, copyElements, DECK_COPY } from "@/lib/copy/deck";
import { DEMO_AS_OF, DEMO_PERSONAS, generateSyntheticYear, syntheticBody } from "@/lib/demo/generate";
import { demoPageSource } from "@/lib/demo/pageSource";
import { demoStats } from "@/lib/demo/stats";
import { buildWrap } from "./build";
import { captionDraft } from "./cards-client";

// The site (/demo and /wrap) builds its stats in the browser: paginated reads, then computeWrap.
// The renderer behind renders/ and the landing cards calls demoStats. Both must land on the same
// numbers, card for card, or the site and the PNGs would tell two different years.

describe("site and renderer parity", () => {
  for (const persona of DEMO_PERSONAS) {
    it(`gives ${persona} the same stats, deck and card text on the site as in the renderer`, async () => {
      const raw = generateSyntheticYear({ persona, asOf: DEMO_AS_OF });
      const site = await buildWrap({
        fetchPage: demoPageSource(raw),
        firstName: raw.firstName,
        fetchBody: async () => syntheticBody(persona),
        asOf: DEMO_AS_OF,
      });
      const renderer = demoStats(persona);
      expect(site).toEqual(renderer);

      const siteDeck = buildDeck(site);
      expect(siteDeck).toEqual(buildDeck(renderer));
      for (const { id } of siteDeck) {
        expect(copyElements(DECK_COPY[id](site)), id).toEqual(copyElements(DECK_COPY[id](renderer)));
      }
      expect(captionDraft(site)).toBe(captionDraft(renderer));
    });
  }

  it("has no trace of the retired eleven-card deck's stats", () => {
    const s = demoStats("steady") as unknown as Record<string, unknown>;
    for (const gone of ["workouts", "zones", "persona", "comparisons", "summary"]) expect(s[gone], gone).toBeUndefined();
  });
});

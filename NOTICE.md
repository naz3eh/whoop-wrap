# Notices

## Card design

The card layouts (poster, ledger, split, dial and bleed), the palette and the copy are this
project's own and are drawn from scratch with satori. An earlier version used the Fitness Wrap
kit by Vraj Desai (https://github.com/vrajdesai78/fitness-wrap, MIT licence) as a visual
reference only. No artwork, images, code, colours or copy from that kit are bundled here, and a
test keeps the palette at a clear distance from the kit's colours.

## Fonts

The files in `src/assets/fonts/` are static instances built with `scripts/build-fonts.sh`
from the variable fonts in the Google Fonts repository.

- Bricolage Grotesque, copyright The Bricolage Grotesque Project Authors. SIL Open Font
  License 1.1, full text in `src/assets/fonts/OFL-Bricolage.txt`. Instance: width 75,
  weight 800, optical size 96. Kept for the font tests; the cards and the site no longer use it.
- Inter, copyright The Inter Project Authors. SIL Open Font License 1.1, full text in
  `src/assets/fonts/OFL-Inter.txt`. Instances: weight 500, 700 and 800 at optical size 14.
- Big Shoulders Display, copyright The Big Shoulders Project Authors. SIL Open Font License
  1.1, full text in `src/assets/fonts/OFL-BigShouldersDisplay.txt`. Instance: weight 900, used
  for card heroes and, as a Latin WOFF2 subset, for the site's display headlines.

## Illustrations

The card illustrations are generic stylised art, made once at build time with an AI image tool
from the prompts in `docs/ART_PROMPTS.md`. They contain no user data and no WHOOP imagery, and
nothing is generated at runtime. Until those files are added to `public/art/`, the cards use
the simple fallback drawings in `src/art/fallback/`, drawn by hand as SVG for this project.

## WHOOP

This site uses the official WHOOP API to read a person's data after they sign in. It is not
affiliated with, endorsed by or sponsored by WHOOP. "WHOOP" is used only to say which API the
site reads from.

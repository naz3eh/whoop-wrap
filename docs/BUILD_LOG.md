# Build log

## Milestone 0: scaffold

- Project folder: `~/code/whoop-wrap` (Nazeeh asked to build in this folder instead of
  `~/code/year-wrap`). The package name is `year-wrap`.
- Reference files: on 2026-12-05 `design/refs/` did not contain `vraj-01.jpg` to `vraj-13.jpg`,
  `yearbeat-01.png` or `tobi-whoop-ui-01.png`. Nazeeh said to continue. `vraj-kit-DESIGN.md` was
  copied from `kit/DESIGN.md` in https://github.com/vrajdesai78/fitness-wrap (MIT, commit
  28094c08). The thirteen story images are still needed before the card milestone.
- Node v22.16.0. Versions installed (all checked with `npm view` on 2026-12-05): next 16.5.0,
  react 19.3.1, iron-session 9.1.1, p-queue 10.0.0, zod 4.6.7, opentype.js 2.0.0, fflate 0.8.3,
  lucide-react 1.88.0, tailwindcss 4.3.5, vitest 5.1.2, sharp 0.35.6, tsx 4.23.15,
  @playwright/test 1.65.2.
- TypeScript: 7.0.2 is the newest, but `typescript-eslint` 8.74.0 (used by eslint-config-next
  16.5.0) declares `typescript >=4.8.4 <6.1.0`. Chose 6.0.3, the newest version both accept.
- create-next-app 16.5.0 turns on `cacheComponents` and `partialPrefetching` by default. Turned
  both off: every WHOOP route reads cookies per request, Cache Components forbids the `runtime`
  segment export, and nothing in this site benefits from prerendered dynamic data. Static pages
  still prerender.
- `next/font/google` replaced with `next/font/local` on the bundled Inter and Bricolage files,
  so builds and pages never contact a font CDN.
- Fonts: built with `scripts/build-fonts.sh`. Measured metrics match the prompt: Bricolage
  condensed ascent 930, descent 270, em 1000; Inter ascent 1984, descent 494, em 2048.
- Bricolage optical size: built instances at opsz 96, 48, 24 and 12 and compared advance widths
  and bounding boxes of digits, `%`, `.` and lowercase letters against the
  `BricolageCond-ExtraBold.ttf` shipped in Vraj's kit. opsz 96 differs by 0 units on every glyph
  checked; 48, 24 and 12 are looser (digit advances 7 to 17 percent wider). Kept opsz 96. This
  replaces the visual check against `vraj-01.jpg`, which was not available.
- `.claude/settings.json` sets `"includeCoAuthoredBy": false`.
- Gate: typecheck, lint, build passed.

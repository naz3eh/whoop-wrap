#!/usr/bin/env bash
# Builds static font instances for satori (which cannot read variable fonts).
# Sources: Google Fonts repository, OFL 1.1. Needs curl and python3.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OPSZ_BRICOLAGE="${OPSZ_BRICOLAGE:-96}"
mkdir -p "$ROOT/fonts/src" "$ROOT/src/assets/fonts"
cd "$ROOT/fonts/src"
curl -fL -o "BricolageGrotesque[opsz,wdth,wght].ttf" "https://github.com/google/fonts/raw/main/ofl/bricolagegrotesque/BricolageGrotesque%5Bopsz%2Cwdth%2Cwght%5D.ttf"
curl -fL -o "Inter[opsz,wght].ttf" "https://github.com/google/fonts/raw/main/ofl/inter/Inter%5Bopsz%2Cwght%5D.ttf"
curl -fL -o OFL-Bricolage.txt "https://github.com/google/fonts/raw/main/ofl/bricolagegrotesque/OFL.txt"
curl -fL -o OFL-Inter.txt "https://github.com/google/fonts/raw/main/ofl/inter/OFL.txt"
if [ ! -d .venv ]; then python3 -m venv .venv; fi
. .venv/bin/activate
pip install --quiet fonttools
fonttools varLib.instancer "BricolageGrotesque[opsz,wdth,wght].ttf" wdth=75 wght=800 opsz="$OPSZ_BRICOLAGE" -o "$ROOT/src/assets/fonts/BricolageCond-ExtraBold.ttf"
fonttools varLib.instancer "Inter[opsz,wght].ttf" wght=500 opsz=14 -o "$ROOT/src/assets/fonts/Inter-Medium.ttf"
fonttools varLib.instancer "Inter[opsz,wght].ttf" wght=700 opsz=14 -o "$ROOT/src/assets/fonts/Inter-Bold.ttf"
fonttools varLib.instancer "Inter[opsz,wght].ttf" wght=800 opsz=14 -o "$ROOT/src/assets/fonts/Inter-ExtraBold.ttf"
cp OFL-Bricolage.txt OFL-Inter.txt "$ROOT/src/assets/fonts/"

# Display face for hero numbers and words: Big Shoulders Display Black.
curl -fL -o "BigShouldersDisplay[wght].ttf" "https://github.com/google/fonts/raw/main/ofl/bigshouldersdisplay/BigShouldersDisplay%5Bwght%5D.ttf"
curl -fL -o OFL-BigShouldersDisplay.txt "https://github.com/google/fonts/raw/main/ofl/bigshouldersdisplay/OFL.txt"
fonttools varLib.instancer "BigShouldersDisplay[wght].ttf" wght=900 -o "$ROOT/src/assets/fonts/BigShouldersDisplay-Black.ttf"
cp OFL-BigShouldersDisplay.txt "$ROOT/src/assets/fonts/"
ls -la "$ROOT/src/assets/fonts"

# Web fonts for the site UI: Latin subsets as WOFF2 (the cards keep the full TTFs above).
pip install --quiet brotli
mkdir -p "$ROOT/src/assets/fonts/web"
UNICODES="U+0020-007E,U+00A0-00FF,U+0100-017F,U+2013-2014,U+2018-201E,U+2022,U+2026,U+2032-2033,U+2190-2193,U+2212"
for f in Inter-Medium Inter-Bold BigShouldersDisplay-Black; do
  pyftsubset "$ROOT/src/assets/fonts/$f.ttf" --unicodes="$UNICODES" --layout-features='kern,liga,calt,tnum' --flavor=woff2 --output-file="$ROOT/src/assets/fonts/web/$f.woff2"
done
ls -la "$ROOT/src/assets/fonts/web"

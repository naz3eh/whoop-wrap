import { access, readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { ArtName } from "./categories";

// Server-only. Loads an illustration (real art if public/art/<name>.png exists, otherwise the
// fallback), turns its luminance into alpha so white becomes transparent, fills what is left with
// one palette colour, and returns a PNG data URI for satori. Works on generic build-time files
// only; no user data ever reaches this code.

export interface ArtOptions {
  /** Fill colour, #RRGGBB. */
  ink: string;
  /** The card ground behind it. Not painted in: the PNG stays transparent. Kept in the key. */
  ground: string;
  /** Output size in px (square). */
  scale: number;
}

const ART_DIR = () => path.join(process.cwd(), "public/art");
/** A tinted illustration and the part of its square that has ink, as fractions of the side. */
export interface TintedArt {
  src: string;
  box: { x0: number; y0: number; x1: number; y1: number };
}

const memo = new Map<string, Promise<TintedArt>>();

export async function artPath(name: ArtName): Promise<{ file: string; real: boolean }> {
  const real = path.join(ART_DIR(), `${name}.png`);
  try {
    await access(real);
    return { file: real, real: true };
  } catch {
    return { file: path.join(ART_DIR(), "fallback", `${name}.png`), real: false };
  }
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

async function tint(name: ArtName, o: ArtOptions): Promise<TintedArt> {
  const { file } = await artPath(name);
  const size = Math.max(16, Math.round(o.scale));
  // The art folder is traced into the card route by outputFileTracingIncludes in next.config.ts;
  // the ignore comment stops this dynamic path from tracing the whole project.
  const grey = await sharp(await readFile(/* turbopackIgnore: true */ file)).flatten({ background: "#ffffff" }).greyscale().resize(size, size, { fit: "contain", background: "#ffffff" }).raw().toBuffer();
  const [r, g, b] = rgb(o.ink);
  const out = Buffer.alloc(size * size * 4);
  let x0 = size, y0 = size, x1 = 0, y1 = 0;
  for (let i = 0; i < size * size; i++) {
    out[i * 4] = r;
    out[i * 4 + 1] = g;
    out[i * 4 + 2] = b;
    const a = 255 - grey[i];
    out[i * 4 + 3] = a;
    if (a > 40) {
      const x = i % size;
      const y = (i - x) / size;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  const png = await sharp(out, { raw: { width: size, height: size, channels: 4 } }).png({ compressionLevel: 9, palette: false }).toBuffer();
  const box = x1 >= x0 ? { x0: x0 / size, y0: y0 / size, x1: (x1 + 1) / size, y1: (y1 + 1) / size } : { x0: 0, y0: 0, x1: 0, y1: 0 };
  return { src: `data:image/png;base64,${png.toString("base64")}`, box };
}

/** Tinted art as a PNG data URI with its inked box, memoised by name and options. */
export function getArt(name: ArtName, o: ArtOptions): Promise<TintedArt> {
  const key = `${name}|${o.ink}|${o.ground}|${Math.round(o.scale)}`;
  let p = memo.get(key);
  if (!p) {
    p = tint(name, o);
    memo.set(key, p);
    p.catch(() => memo.delete(key));
  }
  return p;
}

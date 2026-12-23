import type { Band } from './band';

const TURN = Math.PI * 2;
/** Pixels along the rim to a part of a turn. Edges are placed between parts, so they stay smooth */
const PART_PIXELS = 1.6;

type Color = readonly [number, number, number];

/** A band between two radii, in pixels, filled with rings from the inside out */
export interface PaintedBand {
  inner: number;
  outer: number;
  band: Band;
  /** How many of its rings to draw, as a share */
  filled: number;
}

/** Which band, row and part of a turn each pixel of a square falls in */
interface Layout {
  key: string;
  /** Pixels inside a band, and the entry of the colour table each one takes */
  pixels: Uint32Array;
  entries: Uint32Array;
  /** Rows of each band: a ring each, or fewer when rings are thinner than a pixel */
  rows: number[];
  /** Parts a turn is cut into */
  parts: number;
  /** Pixels on a rim, by their place in `pixels`, and how much of each the band covers */
  rims: Array<{ at: number; covered: number }>;
  image: ImageData;
  /** The image as one number a pixel */
  target: Uint32Array;
  /** Working room for a frame: changes of colour along each row, and the colour table */
  changes: Float32Array;
  colors: Uint32Array;
}

export type Painter = (context: CanvasRenderingContext2D, size: number, bands: PaintedBand[], colors: Color[]) => void;

function layoutOf(size: number, bands: PaintedBand[], key: string): Layout {
  const rows = bands.map(b => Math.max(1, Math.min(b.band.lines, Math.round(b.outer - b.inner))));
  const parts = Math.ceil((Math.max(...bands.map(b => b.outer)) * TURN) / PART_PIXELS);
  const rims: Layout['rims'] = [];
  const starts = rows.map((_, i) => rows.slice(0, i).reduce((sum, n) => sum + n, 0));
  const pixels: number[] = [];
  const entries: number[] = [];
  const center = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [dx, dy] = [x + 0.5 - center, y + 0.5 - center];
      const radius = Math.hypot(dx, dy);
      const at = bands.findIndex(b => radius > b.inner - 0.5 && radius < b.outer + 0.5);
      const band = bands[at];
      if (!band) continue;
      const count = rows[at] ?? 1;
      const row = Math.max(
        0,
        Math.min(count - 1, Math.floor(((radius - band.inner) / (band.outer - band.inner)) * count))
      );
      const covered = Math.min(1, radius - band.inner + 0.5, band.outer - radius + 0.5);
      if (covered < 1) rims.push({ at: pixels.length, covered });
      const turned = (Math.atan2(dx, -dy) / TURN + 1) % 1;
      pixels.push(y * size + x);
      entries.push(((starts[at] ?? 0) + row) * parts + Math.min(parts - 1, Math.floor(turned * parts)));
    }
  }
  const image = new ImageData(size, size);
  const height = rows.reduce((sum, n) => sum + n, 0);
  return {
    key,
    pixels: Uint32Array.from(pixels),
    entries: Uint32Array.from(entries),
    rows,
    parts,
    rims,
    image,
    target: new Uint32Array(image.data.buffer),
    changes: new Float32Array(height * (parts + 2) * 5),
    colors: new Uint32Array(height * parts),
  };
}

/**
 * Paints rings by colouring a table of rows and parts of a turn, then looking each pixel up in it. A frame costs about
 * the same for 200 rings and 2,000, where stroking thousands of arcs would drop frames on a phone. Rings thinner than a
 * pixel blend.
 */
export function createPainter(): Painter {
  let layout: Layout | null = null;
  return (context, size, bands, palette) => {
    const key = [size, ...bands.flatMap(b => [b.inner, b.outer, b.band.lines])].join();
    if (layout?.key !== key) layout = layoutOf(size, bands, key);
    const { rows, parts, rims, pixels, entries, image, target, changes, colors } = layout;

    // Each part of a ring adds its colour where it starts and takes it away where it ends, so a running sum along a row
    // gives the blend of the rings in it
    const height = rows.reduce((sum, n) => sum + n, 0);
    const width = parts + 2;
    changes.fill(0);
    const change = (at: number, color: Color, strength: number, weight: number): void => {
      const amount = strength * weight;
      changes[at] = (changes[at] ?? 0) + color[0] * amount;
      changes[at + 1] = (changes[at + 1] ?? 0) + color[1] * amount;
      changes[at + 2] = (changes[at + 2] ?? 0) + color[2] * amount;
      changes[at + 3] = (changes[at + 3] ?? 0) + amount;
      changes[at + 4] = (changes[at + 4] ?? 0) + weight;
    };
    /** An edge between two parts of a turn is shared between them, which keeps it smooth */
    const edge = (line: number, place: number, color: Color, strength: number, weight: number): void => {
      const part = Math.floor(place);
      const late = place - part;
      change((line + part) * 5, color, strength, weight * (1 - late));
      change((line + part + 1) * 5, color, strength, weight * late);
    };
    let first = 0;
    bands.forEach(({ band, filled }, b) => {
      const count = rows[b] ?? 1;
      const ids = band.ids.length;
      const perRing = count / band.lines;
      const drawn = Math.ceil(band.lines * filled);
      for (let ring = 0; ring < drawn; ring++) {
        const [from, to] = [ring * perRing, (ring + 1) * perRing];
        for (let row = Math.floor(from); row < Math.min(count, Math.ceil(to - 1e-6)); row++) {
          const weight = Math.min(to, row + 1) - Math.max(from, row);
          const line = (first + row) * width;
          for (let k = 0; k < ids; k++) {
            const at = ring * ids + k;
            const start = Math.min(1, band.starts[at] ?? 0) * parts;
            const stop = Math.min(1, band.ends[at] ?? 0) * parts;
            const color = palette[k];
            if (!color || stop - start < 0.01) continue;
            edge(line, start, color, band.strengths[at] ?? 0, weight);
            edge(line, stop, color, band.strengths[at] ?? 0, -weight);
          }
        }
      }
      first += count;
    });

    // While parts trade places they overlap in one spot and leave a gap in another. Overlaps mix, and a gap takes the
    // colour before it, so the band stays whole
    for (let row = 0; row < height; row++) {
      let [red, green, blue, strength, covered, last] = [0, 0, 0, 0, 0, 0];
      for (let part = 0; part < parts; part++) {
        const at = (row * width + part) * 5;
        const r = changes[at];
        const g = changes[at + 1];
        const b = changes[at + 2];
        const s = changes[at + 3];
        const c = changes[at + 4];
        if (r || g || b || s || c) {
          red += r ?? 0;
          green += g ?? 0;
          blue += b ?? 0;
          strength += s ?? 0;
          covered += c ?? 0;
          if (covered > 0.05 && strength > 0.002) {
            const opened = last === 0 ? part : 0;
            last =
              (Math.min(255, (strength / covered) * 255 + 0.5) << 24) |
              (Math.min(255, blue / strength + 0.5) << 16) |
              (Math.min(255, green / strength + 0.5) << 8) |
              Math.min(255, red / strength + 0.5);
            for (let gap = 0; gap < opened; gap++) colors[row * parts + gap] = last;
          }
        }
        colors[row * parts + part] = last;
      }
    }
    for (let i = 0; i < pixels.length; i++) target[pixels[i] ?? 0] = colors[entries[i] ?? 0] ?? 0;
    for (const { at, covered } of rims) {
      const pixel = pixels[at] ?? 0;
      const color = target[pixel] ?? 0;
      target[pixel] = (Math.round((color >>> 24) * covered) << 24) | (color & 0xffffff);
    }
    context.putImageData(image, 0, 0);
  };
}

/** "#5586d8" as its three channels */
export const channels = (hex: string): Color => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

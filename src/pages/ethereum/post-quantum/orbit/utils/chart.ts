import { byCoreStake, isAggregate, type CoreDay } from './core';

/** Unix seconds at the start of a UTC day */
export const daySeconds = (day: string): number => Date.parse(`${day}T00:00:00Z`) / 1000;

/** A point on a time chart: Unix seconds and a value, or null for a gap */
export const point = (seconds: number, value: number | null): [number, number | null] => [seconds, value];

/** Named holders a bar draws one by one; the rest share one band */
export const CHARTED_ENTITIES = 8;

/** A colour in OKLab, where straight-line distance tracks how different two colours look */
function oklab(hex: string): [number, number, number] {
  const channel = (offset: number): number => {
    const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = [channel(1), channel(3), channel(5)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const distance = (a: string, b: string): number => {
  const [x, y] = [oklab(a), oklab(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};

/**
 * One colour per named holder on the last day, largest first, while the palette lasts: each takes the palette colour
 * that looks most different from those already given, so the largest never repeat or nearly repeat one another. A
 * holder keeps its colour in every bar and legend.
 */
export function entityColors(days: CoreDay[], palette: readonly string[]): Map<string, string> {
  const colors = new Map<string, string>();
  const holders = [...(days.at(-1)?.entities ?? [])].filter(e => !isAggregate(e.entity)).sort(byCoreStake);
  for (const e of holders.slice(0, palette.length)) {
    colors.set(e.entity, farthestColor([...colors.values()], palette) ?? '');
  }
  return colors;
}

/** The palette colour not in `taken` that looks most different from all of them */
function farthestColor(taken: string[], palette: readonly string[]): string | undefined {
  const farthest = (color: string): number => Math.min(...taken.map(t => distance(color, t)));
  return palette
    .filter(color => !taken.includes(color))
    .reduce<
      string | undefined
    >((pick, color) => (pick === undefined || farthest(color) > farthest(pick) ? color : pick), undefined);
}

/**
 * `colors` plus a colour for each holder in `chart` it lacks: the palette colour most different from `reserved`, such
 * as the colours of today's largest holders, and from the others in the chart. Holders already coloured keep theirs.
 */
export function extendColors(
  colors: Map<string, string>,
  chart: string[],
  palette: readonly string[],
  reserved: readonly string[]
): Map<string, string> {
  const extended = new Map(colors);
  const taken = [...reserved, ...chart.flatMap(h => extended.get(h) ?? [])];
  for (const holder of new Set(chart)) {
    if (extended.has(holder)) continue;
    const color = farthestColor(taken, palette) ?? palette[0] ?? '';
    extended.set(holder, color);
    taken.push(color);
  }
  return extended;
}

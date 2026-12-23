import type { RingPart } from './CoreRings.types';

const TURN = Math.PI * 2;
/** Smallest share named beside the rings */
const NAMED = 0.018;
/** Least distance between two names, and how far up and down they may go, in the drawing's units */
const GAP = 19;
const LIMIT = 196;

export interface PlacedName {
  part: RingPart;
  right: boolean;
  /** The point on the rim it belongs to, and where the name sits, from the centre */
  rim: { x: number; y: number };
  x: number;
  y: number;
}

/** Names down each side of the rings, level with their part where there is room and pushed apart where there isn't */
export function namesOf(parts: RingPart[], rim: number): PlacedName[] {
  const total = parts.reduce((sum, p) => sum + p.share, 0) || 1;
  let end = 0;
  const all = parts.flatMap(part => {
    const middle = (end + part.share / 2) / total;
    end += part.share;
    if (part.share < NAMED) return [];
    const [x, y] = [Math.sin(middle * TURN) * rim, -Math.cos(middle * TURN) * rim];
    return [{ part, right: middle < 0.5, rim: { x, y }, x: 0, y: y * 1.06 }];
  });
  for (const right of [true, false]) {
    const side = all.filter(n => n.right === right).sort((a, b) => a.y - b.y);
    let least = -LIMIT;
    for (const name of side) {
      name.y = Math.max(name.y, least);
      least = name.y + GAP;
    }
    let most = LIMIT;
    for (const name of side.reverse()) {
      name.y = Math.min(name.y, most);
      most = name.y - GAP;
    }
    for (const name of side) {
      const away = Math.sqrt(Math.max(0, (rim + 16) ** 2 - name.y ** 2));
      name.x = Math.max(away, 26) * (right ? 1 : -1);
    }
  }
  return all;
}

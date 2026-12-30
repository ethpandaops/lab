import { describe, expect, it } from 'vitest';
import type { ReleaseState } from '@/pages/ethereum/forks/utils/required-releases';
import { groupStake, type StakeCell } from '@/pages/ethereum/forks/utils/stake-groups';
import { LABEL_HEIGHT, layoutSquares, placeSquares } from './squares';

const PITCH = 5;
const cell = (client: string | undefined, state: ReleaseState, count: number): StakeCell => ({ client, state, count });
const cells = [
  cell('lighthouse', 'updated', 130),
  cell('lighthouse', 'old', 190),
  cell('prysm', 'old', 97),
  cell('prysm', 'unknown', 40),
  cell('teku', 'updated', 3),
  cell(undefined, 'unknown', 150),
];
const blocks = cells.flatMap(entry => Array.from({ length: entry.count }, () => entry));

describe('squares', () => {
  it.each([320, 745, 1200])('gives every block a spot of its own under its group at %i pixels wide', width => {
    const groups = groupStake(cells, 'client', 'all');
    const layout = layoutSquares(groups, 'client', width, PITCH);
    const spots = placeSquares(blocks, groups, layout, 'client', PITCH);
    const taken = new Set<string>();
    blocks.forEach((block, i) => {
      const [x, y, opacity] = spots.slice(i * 3, i * 3 + 3) as unknown as [number, number, number];
      const place = layout.places[groups.findIndex(({ id }) => id === block.client)]!;
      expect(opacity).toBe(1);
      expect(x).toBeGreaterThanOrEqual(place.x);
      expect(x + PITCH).toBeLessThanOrEqual(Math.min(place.x + place.width, width));
      expect(y).toBeGreaterThanOrEqual(place.y + LABEL_HEIGHT);
      expect(y + PITCH).toBeLessThanOrEqual(Math.min(place.y + LABEL_HEIGHT + place.height, layout.height));
      taken.add(`${x},${y}`);
    });
    expect(taken.size).toBe(blocks.length);
  });

  it("hides blocks that can't be told when only known stake counts", () => {
    const groups = groupStake(cells, 'client', 'known');
    const spots = placeSquares(blocks, groups, layoutSquares(groups, 'client', 745, PITCH), 'client', PITCH);
    blocks.forEach(({ state }, i) => expect(spots[i * 3 + 2]).toBe(state === 'unknown' ? 0 : 1));
  });
});

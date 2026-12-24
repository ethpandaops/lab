import { describe, expect, it } from 'vitest';

import { columnLabel, inColumn, labelledColumns, pileColumns } from './columns';

/** Runs by how many holders they needed, as `[holders, runs]` */
const runs = (...counts: Array<[holders: number | null, runs: number]>): Array<number | null> =>
  counts.flatMap(([holders, times]) => Array.from({ length: times }, () => holders));
const labels = (needed: Array<number | null>, ...marks: Array<number | null>): string[] =>
  pileColumns(needed, marks).map(columnLabel);
const upTo = (from: number, to: number): string[] => Array.from({ length: to - from + 1 }, (_, i) => String(from + i));

describe('pileColumns', () => {
  it('gives each count its own column, and at least five of them', () => {
    expect(labels(runs([2, 10]), 1)).toEqual(upTo(1, 5));
    expect(labels(runs([4, 30], [5, 480], [6, 390], [7, 90], [8, 10]), 3)).toEqual(upTo(2, 8));
    expect(labels(runs([2, 9], [null, 1]), 3)).toEqual([...upTo(1, 5), 'None']);
  });

  it('puts the few runs far out in one last column, with the ones where named holders fall short', () => {
    const tail: Array<[number | null, number]> = [
      [12, 2],
      [90, 1],
      [365, 1],
      [null, 1],
    ];
    expect(labels(runs([4, 500], [5, 480], [7, 60], ...tail), 3)).toEqual([...upTo(2, 7), '8+']);
    // Not when today's or a pinned count is among them
    expect(labels(runs([4, 500], [5, 480], [7, 60], ...tail), 3, 9)).toEqual([...upTo(2, 9), '10+']);
  });

  it('shows where most runs are when they are spread wide', () => {
    const wide = runs(...Array.from({ length: 60 }, (_, i): [number, number] => [10 + i, i === 25 ? 40 : 10]));
    const columns = pileColumns(wide, [3]);
    expect(columns).toHaveLength(18);
    expect(columns.filter(c => inColumn(c, 35)).map(columnLabel)).toEqual(['35']);
    expect(columns.filter(c => inColumn(c, 3))).toEqual([columns[0]]);
    for (const n of new Set(wide)) expect(columns.filter(c => inColumn(c, n))).toHaveLength(1);
  });
});

describe('labelledColumns', () => {
  const shown = (needed: Array<number | null>, tallest: string, width: number): string[] => {
    const columns = pileColumns(needed, []);
    const all = columns.map(columnLabel);
    return [...labelledColumns(columns, all.indexOf(tallest), width)].sort((a, b) => a - b).map(i => all[i] ?? '');
  };

  it('keeps the tallest and the columns of many counts, and leaves out what would run into them', () => {
    const wide = runs(...Array.from({ length: 16 }, (_, i): [number, number] => [2 + i, 60]), [40, 1], [365, 1]);
    expect(shown(wide, '5', 118)).toEqual(['2', '5', '8', '11', '14', '18+']);
    expect(shown(wide, '5', 74)).toEqual(['5', '10', '18+']);
    expect(shown(runs([2, 9], [null, 1]), '2', 118)).toEqual(['1', '2', '3', '4', 'None']);
  });
});

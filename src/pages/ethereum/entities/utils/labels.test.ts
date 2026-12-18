import { describe, expect, it } from 'vitest';

import { formatLabel, labelSourceText, withUnattributedLast } from './labels';

describe('formatLabel', () => {
  it('shortens a whale cluster without a name of its own to its address ends', () => {
    const id = 'whale_0xc7b9cf19661db80c6a62f8d2f5d3d2b8e1aa250f';
    expect(formatLabel(id)).toBe('Whale 0xc7b9…250f');
    expect(formatLabel(id, id)).toBe('Whale 0xc7b9…250f');
  });

  it('shortens a Rocket Pool node without a name to its address ends', () => {
    expect(formatLabel('rocket-pool/node/0x1a2b0000000000000000000000000000000c3c4d')).toBe(
      'Rocket Pool node 0x1a2b…3c4d'
    );
  });

  it('keeps a retired short whale name whole', () => {
    expect(formatLabel('whale_0x9212')).toBe('Whale 0x9212…');
  });

  it('prefers a display name, and names validators without a label Unattributed', () => {
    expect(formatLabel('lido', 'Lido')).toBe('Lido');
    expect(formatLabel('whale_0xc7b9cf19661db80c6a62f8d2f5d3d2b8e1aa250f', 'Some Fund')).toBe('Some Fund');
    expect(formatLabel('unknown', 'unknown')).toBe('Unattributed');
    expect(formatLabel('kiln')).toBe('kiln');
  });
});

describe('withUnattributedLast', () => {
  it('moves the unattributed row to the end and keeps the rest in order', () => {
    const rows = ['b', 'unknown', 'a', 'c'];
    expect(withUnattributedLast(rows, id => id)).toEqual(['b', 'a', 'c', 'unknown']);
  });
});

describe('labelSourceText', () => {
  it('names the source and basis in plain words, keeping values it does not know', () => {
    expect(labelSourceText({ source: 'stakalytics', basis: 'asserted' })).toBe('Stakalytics, self-reported');
    expect(labelSourceText({ source: 'address_seed', basis: 'legacy' })).toBe(
      'Known withdrawal address, from an earlier label list'
    );
    expect(labelSourceText({ source: 'whale_cluster' })).toBe('Shared withdrawal address');
    expect(labelSourceText({ source: 'stakalytics', basis: 'audited' })).toBe('Stakalytics, audited');
    expect(labelSourceText({})).toBeUndefined();
  });
});

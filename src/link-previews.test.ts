import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { linkPreviewHeads, linkPreviewMeta } from './link-previews';

const heads = Object.entries(linkPreviewHeads('https://lab.example', 'The Lab'));

describe('link previews', () => {
  it.each(heads)('has an image of 1200 by 630 for %s, and texts that fit in an HTML attribute', (_, meta) => {
    const contents = meta.map(tag => ('title' in tag ? tag.title : tag.content));
    expect(contents.filter(text => /["<>&]/.test(text))).toEqual([]);
    const image = meta.find(tag => 'property' in tag && tag.property === 'og:image');
    const path = image && 'content' in image ? image.content.replace('https://lab.example', 'public') : '';
    const png = readFileSync(path);
    // Width and height in a PNG's header
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it('leaves pages without one to their own tags', () => {
    expect(linkPreviewMeta('/ethereum/forks/fulu', 'https://lab.example', 'The Lab')).toBeUndefined();
  });
});

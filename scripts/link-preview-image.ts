/**
 * Draws the image a page's link preview shows, in the look of the required release pages. X lays the page's title over
 * the bottom of it, so that stays empty.
 *
 *   node scripts/link-preview-image.ts <file> <title> <date> <goal> [half|squares]
 *   node scripts/link-preview-image.ts public/images/ethereum/forks/eip-8560.png \
 *     'Attester slashing pause' '7 January 2027' 'Over half of stake must update'
 *
 * Under the goal is a bar with a mark at half or, with `squares`, rows of squares.
 *
 * Then add the page to `src/link-previews.ts`.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const [file, title, date, goal, picture = 'half'] = process.argv.slice(2);
if (!file || !title || !date || !goal) throw new Error('Usage: <file> <title> <date> <goal> [half|squares]');

const { resolve } = createRequire(import.meta.url);
const inline = (path: string, type: string): string =>
  `url(data:${type};base64,${readFileSync(path).toString('base64')})`;
const font = inline(resolve('@fontsource-variable/geist/files/geist-latin-wght-normal.woff2'), 'font/woff2');
const logo = inline('public/images/lab.png', 'image/png');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`
  <style>
    @font-face { font-family: Geist; font-weight: 100 900; src: ${font}; }
    * { box-sizing: border-box; margin: 0; }
    body { width: 1200px; height: 630px; padding: 48px 72px 104px; background: #fbfaf6; color: #2c251e; font: 500 40px/1.2 Geist; display: flex; flex-direction: column; }
    .lab { display: flex; align-items: center; gap: 18px; font-weight: 600; }
    .logo { width: 64px; height: 64px; background: ${logo} center / contain no-repeat; }
    h1 { margin-top: 28px; font-size: 88px; line-height: 1.05; font-weight: 650; letter-spacing: -0.03em; }
    .date { margin-top: 10px; font-size: 56px; font-weight: 600; color: #2f7543; letter-spacing: -0.02em; }
    .goal { margin-top: auto; }
    .bar { position: relative; height: 72px; margin-top: 40px; border-radius: 12px; background: #c6c2bd; }
    .squares { height: 92px; margin-top: 28px; background: repeating-linear-gradient(90deg, #c6c2bd 0 20px, #fbfaf6 20px 24px); position: relative; }
    .squares::after { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(#0000 0 20px, #fbfaf6 20px 24px); }
    .half { position: absolute; left: 50%; top: -16px; bottom: -16px; width: 8px; margin-left: -4px; border-radius: 4px; background: #2c251e; }
  </style>
  <div class="lab"><div class="logo"></div>The Lab</div>
  <h1></h1>
  <p class="date"></p>
  <p class="goal"></p>
  ${picture === 'squares' ? '<div class="squares"></div>' : '<div class="bar"><div class="half"></div></div>'}
`);
await page.evaluate(
  texts => {
    for (const [selector, text] of Object.entries(texts)) document.querySelector(selector)!.textContent = text;
    return document.fonts.ready;
  },
  { h1: title, '.date': date, '.goal': goal }
);
await page.screenshot({ path: file });
await browser.close();

// Draws the game's logo, src/client/art/logo.svg: "Pack the Truck" in sticker lettering.
// Each letter is a centre line drawn with a thick round pen, so the letters are the game's own
// and look the same on every device. The ink outline is the same lines drawn wider underneath,
// and the solid drop is that outline again, moved down. Run: node tools/build-logo.mjs

import { writeFileSync } from 'node:fs';

const PEN = 16;
const EDGE = 5;
const DROP = 6;
const INK = '#17132b';
const GAP = 24;

// Centre lines on a grid: cap height 0 to 62, x-height from 22, baseline at 62.
const LETTERS = {
  P: { w: 29, d: 'M0,62V0H14A15,15 0 0 1 14,30H0' },
  a: { w: 38, d: 'M2,43a18,18 0 1 0 36,0a18,18 0 1 0 -36,0M38,25V62' },
  c: { w: 35, d: 'M35.3,29.1A20,20 0 1 0 35.3,54.9' },
  k: { w: 32, d: 'M0,0V62M30,24L5,45M13,38L31,62' },
  t: { w: 24, d: 'M10,4V50Q10,62 22,62H24M0,24H24' },
  h: { w: 36, d: 'M0,0V62M0,41Q0,23 18,23Q36,23 36,41V62' },
  e: { w: 38, d: 'M3,43H38A18,18 0 1 0 31.6,56.4' },
  T: { w: 46, d: 'M0,4H46M23,4V62' },
  r: { w: 24, d: 'M0,24V62M0,44Q1,24 24,24' },
  u: { w: 36, d: 'M0,24V44Q0,62 18,62Q36,62 36,44M36,24V62' },
};

/** A word's centre lines, laid out from x = 0, and its width. `tight` pulls a letter in under an overhang. */
function word(text, tight = {}) {
  let x = 0;
  const parts = [];
  for (const [i, ch] of [...text].entries()) {
    const letter = LETTERS[ch];
    if (!letter) throw new Error(`No letter ${ch}`);
    x -= tight[i] ?? 0;
    parts.push(`<path transform="translate(${x} 0)" d="${letter.d}"/>`);
    x += letter.w + GAP;
  }
  return { body: parts.join(''), width: x - GAP };
}

/** A word drawn as a sticker: drop, outline, then the letters in their colour. */
function sticker(w, colour, x, y, scale = 1) {
  const at = `translate(${x} ${y}) scale(${scale})`;
  const pen = (width, stroke, dy = 0) =>
    `<g transform="translate(0 ${dy / scale})" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${w.body}</g>`;
  return `<g transform="${at}">${pen(PEN + EDGE * 2, INK, DROP)}${pen(PEN + EDGE * 2, INK)}${pen(PEN, colour)}</g>`;
}

const pack = word('Pack');
const the = word('the');
const truck = word('Truck', { 1: 8 });

const big = 1.18;
const pad = PEN / 2 + EDGE + 4;
const packX = pad + 6;
const packY = pad;
const lineTwo = packY + 62 * big + 14;
const theScale = 0.56;
const theX = pad;
const truckX = theX + the.width * theScale + PEN * theScale + 22;
const truckY = lineTwo;
const theY = truckY + 62 * big - 62 * theScale;
const width = Math.ceil(truckX + truck.width * big + pad);
const height = Math.ceil(truckY + 62 * big + pad + DROP);

// A carton tipping off the end of the first word, as the one on the home screen's truck does.
const boxX = packX + pack.width * big + 30;
const carton = `<g transform="translate(${boxX} ${packY + 10}) rotate(14)" stroke="${INK}" stroke-width="5" stroke-linejoin="round">
<rect x="0" y="${DROP}" width="50" height="42" rx="4" fill="${INK}"/>
<rect x="0" y="0" width="50" height="42" rx="4" fill="#c9a77b"/>
<path d="M20,0V42H30V0" fill="#e6d3a8" stroke-width="3.5"/>
</g>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Pack the Truck">
${carton}
${sticker(pack, '#fff4df', packX, packY, big)}
${sticker(the, '#fff4df', theX, theY, theScale)}
${sticker(truck, '#ffcb47', truckX, truckY, big)}
</svg>
`;

writeFileSync(new URL('../src/client/art/logo.svg', import.meta.url), svg);
console.log(`logo.svg ${width} by ${height}`);

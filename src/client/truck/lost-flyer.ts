/**
 * The lost-pet flyer on the result card: copier paper, huge LOST lettering and a photocopied
 * face squashed against the lens. The face is a black and white photocopy with dots for shading,
 * and the paper's colour is the one spot colour, on its tongue or beak.
 */

const INK = '#17132b';
const WHITE = '#fffdf6';

/** Bright copier paper, by animal, so a row of flyers doesn't match. */
const PAPER: Record<string, string> = { sheep: '#ff9ec4', tortoise: '#84d977', crocodile: '#84d977', sloth: '#84d977' };

/** `paper` is the photocopy's white, `spot` the flyer's colour, and `back` that colour with dots. */
type Tones = { paper: string; spot: string; back: string; light: string; heavy: string };
type Blade = readonly [x: number, y: number, angle: number, length: number, width?: number];
type EyeOptions = { look?: readonly [number, number]; pupil?: 'round' | 'slit'; lid?: number; lidFill?: string };

const n = (v: number) => +v.toFixed(1);

const path = (d: string, fill = 'none', width = 2.5) =>
  `<path d="${d}" fill="${fill}"${width ? ` stroke="${INK}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"` : ''}/>`;

const solid = (d: string) => path(d, INK, 0);

const disc = (x: number, y: number, r: number, fill = INK, width = 0) =>
  `<circle cx="${x}" cy="${y}" r="${n(r)}" fill="${fill}"${width ? ` stroke="${INK}" stroke-width="${width}"` : ''}/>`;

const oval = (x: number, y: number, rx: number, ry: number, fill: string, turn = 0, width = 2.5) =>
  `<ellipse cx="${x}" cy="${y}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}"${width ? ` stroke="${INK}" stroke-width="${width}"` : ''}${turn ? ` transform="rotate(${turn} ${x} ${y})"` : ''}/>`;

/** Tapered strokes for fur and wrinkles, thick at the root like a brush pen. */
function fur(blades: readonly Blade[]): string {
  const d = blades.map(([x, y, angle, length, width = 2.6]) => {
    const a = (angle * Math.PI) / 180;
    const [dx, dy] = [Math.cos(a), Math.sin(a)];
    const [nx, ny] = [-dy, dx];
    const bend = length * 0.16;
    const mx = x + dx * length * 0.55 + nx * bend;
    const my = y + dy * length * 0.55 + ny * bend;
    return `M${n(x + nx * width)} ${n(y + ny * width)}Q${n(mx + nx * width * 0.6)} ${n(my + ny * width * 0.6)} ${n(x + dx * length)} ${n(y + dy * length)}Q${n(mx - nx * width * 0.6)} ${n(my - ny * width * 0.6)} ${n(x - nx * width)} ${n(y - ny * width)}Z`;
  });
  return solid(d.join(''));
}

function eye(x: number, y: number, rx: number, ry: number, c: Tones, { look = [0, 0], pupil = 'round', lid = 0, lidFill = c.heavy }: EyeOptions = {}): string {
  const px = n(x + look[0] * rx * 0.45);
  const py = n(y + look[1] * ry * 0.45);
  const r = Math.min(rx, ry);
  const iris = pupil === 'slit' ? oval(px, py, r * 0.24, ry * 0.8, INK, 0, 0) : disc(px, py, r * 0.48) + disc(n(px - r * 0.16), n(py - r * 0.18), r * 0.15, c.paper);
  let cover = '';
  if (lid) {
    const cut = y - ry + 2 * ry * lid;
    const w = rx * Math.sqrt(Math.max(0, 1 - ((cut - y) / ry) ** 2));
    cover = path(`M${n(x - w)} ${n(cut)}A${rx} ${ry} 0 ${lid > 0.5 ? 1 : 0} 1 ${n(x + w)} ${n(cut)}Z`, lidFill, 3);
  }
  return oval(x, y, rx, ry, c.paper) + iris + cover;
}

const puffs = (c: Tones, list: readonly (readonly [number, number, number])[]) => list.map(([x, y, r]) => disc(x, y, r, c.paper, 2.5)).join('');

/** A row of teeth along a lip from x 6 to 174 that dips by `sag`, clear of the mouth's corners. */
function teeth(c: Tones, y: number, sag: number, length: number, from: number, count: number): string {
  let d = '';
  for (let i = 0; i < count; i++) {
    const t = from + i * 0.12;
    const x = 6 + 168 * t;
    const lip = y + sag * t * (1 - t);
    d += `M${n(x - 7)} ${n(lip)}L${n(x)} ${n(lip + length)}L${n(x + 7)} ${n(lip)}Z`;
  }
  return path(d, c.paper, 2);
}

/** Black-faced, baffled and looking two ways at once, with its tongue hanging out. */
function sheep(c: Tones): string {
  return [
    puffs(c, [[14, 18, 26], [52, 2, 28], [92, -6, 30], [132, 2, 28], [168, 18, 26], [-2, 72, 24], [182, 72, 24]]),
    puffs(c, [[24, 148, 26], [156, 148, 26], [90, 162, 28]]),
    oval(23, 86, 25, 10, INK, -14, 0),
    oval(157, 86, 25, 10, INK, 14, 0),
    solid('M48 30Q90 12 132 30C146 62 138 100 122 128C114 141 66 141 58 128C42 100 34 62 48 30Z'),
    puffs(c, [[66, 28, 15], [92, 22, 18], [118, 28, 15]]),
    eye(60, 64, 20, 18, c, { look: [0.55, -0.5] }),
    eye(122, 60, 24, 21, c, { look: [-0.5, 0.6] }),
    path('M62 99Q90 85 118 99C124 115 112 131 90 133C68 131 56 115 62 99Z', c.paper),
    solid('M78 100q5-4 9 1q-5 0-6 5q-5-2-3-6Z'),
    solid('M102 100q-5-4-9 1q5 0 6 5q5-2 3-6Z'),
    path('M94 118q2 15 13 13q6-3 3-16Z', c.spot),
    path('M90 107V115M74 115Q90 127 106 113'),
  ].join('');
}

/** Very old, very slow, and still chewing. */
function tortoise(c: Tones): string {
  return [
    path('M-12 60C4-14 176-14 192 60Z', c.heavy),
    path('M52-4L66 30M128-4L114 30M66 30H114', 'none', 3),
    oval(90, 96, 68, 66, c.paper),
    path('M22 100C24 136 52 158 90 162C60 146 40 124 36 96Z', c.light, 0),
    path('M158 100C156 136 128 158 90 162C120 146 140 124 144 96Z', c.light, 0),
    fur([[60, 46, -6, 60, 2.2], [66, 56, -5, 48, 2], [72, 66, -3, 36, 1.8]]),
    eye(55, 84, 19, 18, c, { look: [0.3, 0.45], lid: 0.46, lidFill: c.light }),
    eye(125, 84, 21, 20, c, { look: [-0.4, 0.4], lid: 0.42, lidFill: c.light }),
    path('M36 106q17 8 36 0M108 106q17 8 36 0', 'none', 2.2),
    disc(84, 106, 2.4),
    disc(96, 106, 2.4),
    path('M50 124Q90 146 130 122'),
    path('M106 130q13-7 19 3q10 3 5 14q4 11-9 13q-10 7-16-3q-9-10 1-27Z', c.spot, 2.5),
    path('M112 136q6 8 4 20', 'none', 1.8),
  ].join('');
}

/** All grin, and it has no idea it is lost. */
function crocodile(c: Tones): string {
  return [
    disc(44, 34, 28, c.paper, 2.5),
    disc(136, 34, 28, c.paper, 2.5),
    path('M-8 60Q90 32 188 60V162H-8Z', c.paper),
    path('M-8 60Q90 32 188 60V78Q90 54-8 78Z', c.light, 0),
    eye(44, 30, 19, 18, c, { look: [0.65, 0.4], pupil: 'slit' }),
    eye(136, 30, 19, 18, c, { look: [-0.4, -0.45], pupil: 'slit' }),
    oval(72, 62, 7, 4.5, INK, -8, 0),
    oval(108, 62, 7, 4.5, INK, 8, 0),
    solid('M6 80Q90 160 174 80Q90 106 6 80Z'),
    oval(90, 122, 32, 9, c.spot, 0, 2),
    teeth(c, 80, 52, 15, 0.14, 7),
    teeth(c, 80, 160, -12, 0.2, 6),
  ].join('');
}

/** Asleep on one side and dribbling. It has not noticed yet. */
function sloth(c: Tones): string {
  return [
    disc(90, 76, 88, c.heavy, 2.5),
    oval(90, 88, 66, 54, c.paper),
    fur([[40, 36, 300, 16, 2.4], [62, 26, 280, 15, 2.4], [90, 22, 270, 15, 2.4], [118, 26, 260, 15, 2.4], [140, 36, 240, 16, 2.4]]),
    oval(52, 76, 30, 16, INK, -24, 0),
    oval(128, 76, 30, 16, INK, 24, 0),
    `<path d="M40 80q11-9 23-1" fill="none" stroke="${c.paper}" stroke-width="3.6" stroke-linecap="round"/>`,
    eye(128, 76, 14, 14, c, { look: [-0.4, 0.35], lid: 0.5, lidFill: INK }),
    oval(90, 96, 13, 9, INK, 0, 0),
    disc(86, 93, 2.2, c.paper),
    path('M58 112Q90 134 122 110'),
    path('M110 121q5 15 0 24q-8 5-10-4q1-10 5-17', c.paper),
    path('M152 6h13l-13 15h13', 'none', 3),
  ].join('');
}

const FACES: Record<string, (c: Tones) => string> = { sheep, tortoise, crocodile, sloth };

/** L, O, S and T, cut heavy and condensed like the type on a real flyer. */
const LOST =
  'M0 0H24V78H58V100H0Z' +
  'M92 0C110 0 122 12 122 30V70C122 88 110 100 92 100C74 100 62 88 62 70V30C62 12 74 0 92 0ZM92 22C88 22 86 25 86 30V70C86 75 88 78 92 78C96 78 98 75 98 70V30C98 25 96 22 92 22Z' +
  'M156 0C174 0 185 11 185 30V36H162V29C162 24 160 22 156 22C152 22 150 24 150 28C150 33 154 36 164 42C178 50 187 58 187 72C187 90 175 100 156 100C138 100 126 89 126 70V62H150V71C150 76 152 78 156 78C160 78 163 76 163 72C163 66 158 63 149 57C135 49 127 42 127 28C127 11 138 0 156 0Z' +
  'M191 0H251V22H233V100H209V22H191Z';

/** The picture for the flyer, and the paper it's printed on. `serial` keeps its ids unique on the page. */
export function lostFlyer(kind: string, serial: number): { art: string; paper: string } {
  const paper = PAPER[kind] ?? '#ffcb47';
  const back = `lost-back-${serial}`;
  const light = `lost-light-${serial}`;
  const heavy = `lost-heavy-${serial}`;
  const tones: Tones = { paper: WHITE, spot: paper, back: `url(#${back})`, light: `url(#${light})`, heavy: `url(#${heavy})` };
  const dots = (id: string, base: string, size: number, r: number) =>
    `<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="${size}" height="${size}" fill="${base}"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="${INK}"/></pattern>`;
  const face = (FACES[kind] ?? sheep)(tones);
  return {
    paper,
    art:
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 238" aria-hidden="true"><defs>${dots(back, paper, 4.4, 0.9)}${dots(light, WHITE, 4.4, 1)}${dots(heavy, WHITE, 3.6, 1.35)}</defs>` +
      `<path transform="translate(8.5 6) scale(.73)" d="${LOST}" fill="${INK}" fill-rule="evenodd"/>` +
      `<svg x="7" y="84" width="186" height="151" viewBox="0 0 180 146"><rect width="180" height="146" fill="${tones.back}"/>` +
      `<g transform="translate(90 73) scale(1.12) translate(-90 -73)">${face}</g></svg>` +
      `<rect x="7" y="84" width="186" height="151" fill="none" stroke="${INK}" stroke-width="3"/></svg>`,
  };
}

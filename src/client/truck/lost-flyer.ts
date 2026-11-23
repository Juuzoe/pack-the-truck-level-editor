/**
 * The lost-pet flyer on the result card: copier paper, huge LOST lettering and a photocopied
 * face squashed against the lens. The face is a black and white photocopy with dots for shading,
 * and the paper's colour is the one spot colour, on its tongue or beak.
 */

const INK = '#17132b';
const WHITE = '#fffdf6';

/** Bright copier paper, by animal, so a row of flyers doesn't match. */
const PAPER: Record<string, string> = {
  sheep: '#ff9ec4', rabbit: '#ff7b5c', cat: '#ff9ec4', penguin: '#ffcb47', tortoise: '#84d977', crocodile: '#84d977', elephant: '#5cc8ff',
  giraffe: '#5cc8ff', sloth: '#84d977', duck: '#ffcb47', duckling: '#ffcb47', gorilla: '#5cc8ff', goose: '#ff7b5c',
};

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

/** Nothing but teeth, and one ear that gave up. */
function rabbit(c: Tones): string {
  return [
    path('M44 54C30 20 34-8 50-12C66-8 70 22 68 50Z', c.paper),
    path('M50 46C42 24 44 6 51 0C59 6 61 26 60 46Z', c.spot, 0),
    path('M112 50C118 22 140 6 168 16C182 24 176 40 160 38C146 36 138 46 136 60Z', c.paper),
    path('M-6 160C-12 92 28 44 90 44C152 44 192 92 186 160Z', c.paper),
    path('M-6 160C-6 136 8 120 26 120C46 122 50 144 48 160Z', c.light, 0),
    path('M186 160C186 136 172 120 154 120C134 122 130 144 132 160Z', c.light, 0),
    fur([[90, 46, 90, 14, 2.8], [79, 48, 100, 11, 2.4], [101, 48, 80, 11, 2.4]]),
    eye(48, 80, 22, 23, c, { look: [0.6, 0.15] }),
    eye(132, 83, 17, 18, c, { look: [-0.75, -0.55] }),
    path('M74 113H90V140Q82 146 75 138Z', c.paper),
    path('M90 113H106V138Q98 146 90 140Z', c.paper),
    solid('M81 97H99L90 107Z'),
    path('M90 107V112M69 109Q80 119 90 112Q100 119 111 109'),
    fur([[60, 112, 176, 50, 1.5], [60, 122, 166, 50, 1.5], [120, 112, 4, 50, 1.5], [120, 122, 14, 50, 1.5]]),
  ].join('');
}

/** Heavy-lidded, side-eyeing you, with the tip of its tongue left out. */
function cat(c: Tones): string {
  return [
    path('M4 66L8-6L62 22Z', c.paper),
    path('M176 66L172-6L118 22Z', c.paper),
    path('M17 44L19 11L45 24Z', c.spot, 0),
    path('M163 44L161 11L135 24Z', c.spot, 0),
    path('M-6 150C-10 70 24 14 90 14C156 14 190 70 186 150Z', c.paper),
    path('M-6 150C-6 120 8 100 30 100C52 104 58 130 56 150Z', c.light, 0),
    path('M186 150C186 120 172 100 150 100C128 104 122 130 124 150Z', c.light, 0),
    fur([[90, 15, 90, 25, 4], [72, 17, 98, 19, 3.4], [108, 17, 82, 19, 3.4], [16, 88, -6, 19, 3], [164, 88, 186, 19, 3], [12, 106, -3, 17, 3], [168, 106, 183, 17, 3]]),
    eye(50, 66, 25, 21, c, { look: [0.8, 0.3], pupil: 'slit', lid: 0.42, lidFill: c.paper }),
    eye(130, 66, 25, 21, c, { look: [0.8, 0.3], pupil: 'slit', lid: 0.42, lidFill: c.paper }),
    path('M84 117q6 16 13 0Z', c.spot),
    solid('M78 92H102Q103 99 90 107Q77 99 78 92Z'),
    path('M90 107V114M67 113Q78 126 90 114Q102 126 113 113'),
    fur([[60, 102, 176, 64, 1.6], [60, 113, 166, 64, 1.6], [120, 102, 4, 64, 1.6], [120, 113, 14, 64, 1.6]]),
  ].join('');
}

/** Screaming down its own beak, eyes locked on the tip. */
function penguin(c: Tones): string {
  return [
    solid('M-12 160C-18 50 30-6 90-6C150-6 198 50 192 160Z'),
    path('M90 34C72 14 28 24 20 66C14 110 46 152 90 154C134 152 166 110 160 66C152 24 108 14 90 34Z', c.paper),
    eye(52, 60, 17, 17, c, { look: [0.9, 0.6] }),
    eye(128, 60, 17, 17, c, { look: [-0.9, 0.6] }),
    oval(90, 116, 34, 36, INK, 0, 0),
    oval(90, 136, 20, 14, c.light, 0, 2),
    path('M36 84Q90 58 144 84Q120 118 90 122Q60 118 36 84Z', c.spot),
    path('M50 96Q90 118 130 96Q114 118 90 122Q66 118 50 96Z', c.back, 0),
    fur([[78, 80, 196, 13, 2], [102, 80, -16, 13, 2]]),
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

/** Trying to see the end of its own trunk. */
function elephant(c: Tones): string {
  return [
    oval(-4, 66, 46, 76, c.light),
    oval(184, 66, 46, 76, c.light),
    fur([[-2, 30, 50, 30, 2.4], [182, 30, 130, 30, 2.4]]),
    path('M22 154C10 60 40-10 90-10C140-10 170 60 158 154Z', c.paper),
    fur([[62, 12, 6, 56, 2.2], [68, 23, 4, 44, 1.9]]),
    eye(46, 54, 17, 15, c, { look: [0.85, 0.75], lid: 0.26 }),
    eye(134, 54, 17, 15, c, { look: [-0.85, 0.75], lid: 0.26 }),
    path('M46 112C44 130 48 148 60 158L74 152C66 138 64 124 66 108Z', c.paper),
    path('M134 112C136 130 132 148 120 158L106 152C114 138 116 124 114 108Z', c.paper),
    path('M64 58C60 88 60 116 68 138C74 156 106 160 122 142C131 130 124 114 110 117C103 119 105 128 100 130C92 132 94 98 116 58Z', c.paper),
    path('M64 74Q88 83 113 72M63 89Q85 98 106 87M64 104Q82 112 99 102M67 119Q80 126 94 119M74 134Q86 141 99 132', 'none', 2),
    oval(114, 130, 4.5, 6.5, INK, 30, 0),
  ].join('');
}

/** Licking its own nostril with a very long tongue. */
function giraffe(c: Tones): string {
  const spots = ['M38 62q7-7 13 0q3 9-6 11q-10-1-7-11Z', 'M134 76q8-6 12 1q2 9-7 10q-8-2-5-11Z', 'M82 16q9-5 15 1q3 9-7 10q-10-1-8-11Z', 'M40 86q6-4 10 1q1 7-6 8q-6-2-4-9Z'];
  return [
    path('M56 36L48 8', 'none', 10),
    path('M124 36L132 8', 'none', 10),
    disc(48, 5, 10, c.heavy, 2.5),
    disc(132, 5, 10, c.heavy, 2.5),
    oval(12, 44, 24, 11, c.paper, 18),
    oval(168, 44, 24, 11, c.paper, -18),
    path('M28 152C18 70 40 14 90 14C140 14 162 70 152 152Z', c.paper),
    ...spots.map((d) => path(d, c.heavy, 2)),
    eye(58, 54, 20, 20, c, { look: [0.55, -0.35] }),
    eye(122, 54, 20, 20, c, { look: [-0.15, 0.75] }),
    fur([[46, 37, 240, 11, 1.8], [56, 33, 262, 11, 1.8], [134, 37, 300, 11, 1.8], [124, 33, 278, 11, 1.8]]),
    path('M36 104C36 82 144 82 144 104C148 142 120 158 90 158C60 158 32 142 36 104Z', c.paper),
    solid('M68 104q7-7 13 0q-6 1-7 7q-6-2-6-7Z'),
    solid('M112 104q-7-7-13 0q6 1 7 7q6-2 6-7Z'),
    path('M50 132Q90 148 130 128'),
    path('M96 137C120 150 150 126 137 102C130 91 117 97 122 108C124 120 110 127 96 126Z', c.spot),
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

/** One eye on you, one eye on the horizon. */
function duck(c: Tones): string {
  return [
    disc(90, 72, 90, c.paper, 2.5),
    fur([[90, -14, 90, 18, 3], [76, -12, 100, 14, 2.6], [104, -12, 80, 14, 2.6], [8, 88, 12, 16, 2.4], [172, 88, 168, 16, 2.4]]),
    eye(44, 52, 25, 25, c, { look: [-0.75, -0.2] }),
    eye(136, 56, 18, 18, c, { look: [0.75, 0.75] }),
    '<g transform="translate(0 -10) rotate(-6 90 112)">',
    path('M40 120Q90 170 140 120Z', c.back),
    path('M4 98Q90 62 176 98Q182 128 90 132Q-2 128 4 98Z', c.spot),
    path('M8 112Q90 130 172 112Q170 128 90 132Q10 128 8 112Z', c.back, 0),
    disc(77, 92, 3.4),
    disc(103, 92, 3.4),
    '</g>',
  ].join('');
}

/** Enormous wet eyes and a wobbling lip. You did this. */
function duckling(c: Tones): string {
  return [
    disc(90, 78, 88, c.spot, 2.5),
    fur([[90, -8, 90, 20, 3.4], [72, -6, 104, 18, 3], [108, -6, 76, 18, 3], [40, 12, 130, 14, 2.6], [140, 12, 50, 14, 2.6], [6, 60, 180, 12, 2.6], [174, 60, 0, 12, 2.6]]),
    eye(52, 66, 35, 37, c, { look: [0.12, 0.45] }),
    eye(128, 66, 35, 37, c, { look: [-0.12, 0.45] }),
    disc(62, 86, 4, c.paper),
    disc(138, 86, 4, c.paper),
    path('M28 96q-10 18 0 25q11 3 11-9q0-9-11-16Z', c.paper, 2.2),
    path('M152 96q10 18 0 25q-11 3-11-9q0-9 11-16Z', c.paper, 2.2),
    path('M74 110Q90 98 106 110Q90 124 74 110Z', c.paper),
    path('M70 134q5-6 10 0q5 6 10 0q5-6 10 0q5 6 10 0', 'none', 2.8),
  ].join('');
}

/** A heavy brow, huge nostrils and a slow, judging side-eye. */
function gorilla(c: Tones): string {
  return [
    disc(2, 70, 17, c.paper, 2.5),
    disc(178, 70, 17, c.paper, 2.5),
    oval(90, 74, 88, 92, c.heavy),
    path('M90 36C68 14 18 30 22 70C24 96 42 104 42 122C48 156 132 156 138 122C138 104 156 96 158 70C162 30 112 14 90 36Z', c.paper),
    eye(58, 68, 15, 15, c, { look: [0.8, 0.15] }),
    eye(122, 68, 15, 15, c, { look: [0.8, 0.15] }),
    solid('M18 56Q56 22 90 48Q124 22 162 56Q124 52 90 68Q56 52 18 56Z'),
    path('M56 88Q90 70 124 88Q134 106 112 110Q90 100 68 110Q46 106 56 88Z', c.heavy),
    oval(74, 97, 9.5, 7, INK, -12, 0),
    oval(106, 97, 9.5, 7, INK, 12, 0),
    path('M48 126Q69 137 90 128Q111 137 132 126'),
    path('M62 140Q90 150 118 140', 'none', 2.2),
  ].join('');
}

/** Mid-honk and furious, with teeth on its tongue like a real goose. */
function goose(c: Tones): string {
  return [
    disc(90, 66, 86, c.paper, 2.5),
    eye(54, 52, 22, 22, c, { look: [0.6, 0.5] }),
    eye(126, 52, 22, 22, c, { look: [-0.6, 0.5] }),
    fur([[16, 20, 26, 68, 7.5], [164, 20, 154, 68, 7.5]]),
    path('M42 90L90 112L138 90Q136 158 90 162Q44 158 42 90Z', INK),
    oval(90, 142, 24, 13, c.spot, 0, 2),
    path('M50 98l6 13l7-9l6 13l7-11l7 11l7-11l7 11l6-13l7 9l6-13Z', c.paper, 2),
    path('M24 84Q90 54 156 84L90 116Z', c.spot),
    path('M42 92L90 116L138 92Q90 104 42 92Z', c.back, 0),
    disc(78, 78, 3),
    disc(102, 78, 3),
  ].join('');
}

const FACES: Record<string, (c: Tones) => string> = { sheep, rabbit, cat, penguin, tortoise, crocodile, elephant, giraffe, sloth, duck, duckling, gorilla, goose };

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

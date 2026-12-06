import * as Phaser from 'phaser';
import { C, type Vec } from './core';
import { SCENE_ART } from './art/scene-frames';
import type { SceneName } from '../../shared/scenes';

/** Each world's sheet of pictures (tools/build-scenes.py). */
const SHEETS: Readonly<Record<SceneName, string>> = {
  meadow: new URL('./art/scenes/meadow.webp', import.meta.url).href,
  town: new URL('./art/scenes/town.webp', import.meta.url).href,
  seaside: new URL('./art/scenes/seaside.webp', import.meta.url).href,
  dusk: new URL('./art/scenes/dusk.webp', import.meta.url).href,
  canyon: new URL('./art/scenes/canyon.webp', import.meta.url).href,
  mountains: new URL('./art/scenes/mountains.webp', import.meta.url).href,
  pyramids: new URL('./art/scenes/pyramids.webp', import.meta.url).href,
};
const sheetKey = (world: SceneName): string => `world-${world}`;
/** The worlds whose sheets have loaded and been cut into their pictures. */
const sheetReady = new Set<SceneName>();
/** The worlds whose sheets are on their way. */
const sheetAsked = new Set<SceneName>();
/** The worlds whose sheets are kept, the latest last. A sheet is large once unpacked, so only two stay. */
const sheetsKept: SceneName[] = [];

/**
 * Loads a world's sheet and cuts it into its pictures. The game doesn't wait for it: the scene
 * is drawn with its plain colours until the pictures are there, and for good if the sheet never
 * comes. It loads outside the scene's own loader, which a restart (the next level, say) would
 * reset while the sheet was still coming. A failed load is tried again by the next delivery.
 */
export function loadSceneArt(scene: Phaser.Scene, world: SceneName): void {
  // The game's texture manager, which outlives the scene.
  const textures = scene.textures;
  const at = sheetsKept.indexOf(world);
  if (at >= 0) sheetsKept.splice(at, 1);
  sheetsKept.push(world);
  while (sheetsKept.length > 2) {
    const old = sheetsKept.shift();
    if (!old) break;
    sheetReady.delete(old);
    if (textures.exists(sheetKey(old))) textures.remove(sheetKey(old));
  }
  if (sheetReady.has(world) || sheetAsked.has(world)) return;
  sheetAsked.add(world);
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    sheetAsked.delete(world);
    // The player has moved on to two other worlds since.
    if (!sheetsKept.includes(world)) return;
    const key = sheetKey(world);
    if (!textures.exists(key)) textures.addImage(key, img);
    const sheet = textures.get(key);
    const art = SCENE_ART[world];
    for (const [name, { box }] of [...Object.entries(art.bands), ...Object.entries(art.things)]) {
      if (!sheet.has(name)) sheet.add(name, 0, box[0], box[1], box[2], box[3]);
    }
    sheetReady.add(world);
  };
  img.onerror = () => {
    sheetAsked.delete(world);
  };
  img.src = SHEETS[world];
}

/** Whether a world's pictures are there to draw. */
export const sceneArtReady = (world: SceneName): boolean => sheetReady.has(world);

/** How a picture from a sheet is put down. */
export type Look = {
  /** Mirrored left to right. */
  flip?: boolean;
  /** Painted as its plain shape in this colour. */
  fill?: string;
  /** Turned by this angle about the point it is put down by. */
  turn?: number;
};

export const FONT = 'ui-rounded, "SF Pro Rounded", Nunito, "Varela Round", "Arial Rounded MT Bold", "Segoe UI", system-ui, sans-serif';
export type Align = 'left' | 'center' | 'right';

type Rgba = { c: number; a: number };
const colorCache = new Map<string, Rgba>();

/** Parses '#rgb', '#rrggbb', '#rrggbbaa', 'rgba(...)' and 'white' into a Phaser colour + alpha. */
function rgba(col: string): Rgba {
  const hit = colorCache.get(col);
  if (hit) return hit;
  let c = 0;
  let a = 1;
  if (col.startsWith('#')) {
    let h = col.slice(1);
    if (h.length <= 4) h = [...h].map((ch) => ch + ch).join('');
    c = parseInt(h.slice(0, 6), 16);
    if (h.length === 8) a = parseInt(h.slice(6, 8), 16) / 255;
  } else if (col.startsWith('rgb')) {
    const [r = 0, g = 0, b = 0, alpha = 1] = (col.match(/[\d.]+/g) ?? []).map(Number);
    c = (r << 16) | (g << 8) | b;
    a = alpha;
  } else if (col === 'white') {
    c = 0xffffff;
  }
  const out = { c, a };
  colorCache.set(col, out);
  return out;
}

const measureCtx = document.createElement('canvas').getContext('2d');

/** Widths already measured: the same few labels are measured every frame. */
const widths = new Map<string, number>();

export function measure(s: string, size: number): number {
  if (!measureCtx) return s.length * size * 0.55;
  const key = `${size}|${s}`;
  const known = widths.get(key);
  if (known !== undefined) return known;
  measureCtx.font = `bold ${size}px ${FONT}`;
  const width = measureCtx.measureText(s).width;
  // Counts and sizes change while the score is counted; a long game shouldn't keep them all.
  if (widths.size > 500) widths.clear();
  widths.set(key, width);
  return width;
}

type Mat = readonly [number, number, number, number, number, number];
const ID: Mat = [1, 0, 0, 1, 0, 0];
const mul = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

/** Unit-circle corners as x, y pairs, one table for each corner count in use. */
const unitCircles = new Map<number, Float64Array>();
function unitCircle(n: number): Float64Array {
  let table = unitCircles.get(n);
  if (!table) {
    table = new Float64Array(n * 2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      table[i * 2] = Math.cos(a);
      table[i * 2 + 1] = Math.sin(a);
    }
    unitCircles.set(n, table);
  }
  return table;
}

/** Cosine of the sharpest turn (15°) at which a round join still can't be told from none. */
const STRAIGHT_ENOUGH = Math.cos((15 * Math.PI) / 180);

type TextSlot = { t: Phaser.GameObjects.Text; s: string; size: number; color: string; outline: string };

/** A step of the transform in force: a save, a move, a turn or a change of scale. */
type Step = readonly [kind: 'save' | 'move' | 'turn' | 'scale', a: number, b: number];

/** Texts sit above every mark and picture of their painter. */
const TEXT_ORDER = 1e6;

/**
 * Immediate-mode drawing on Phaser Graphics, with the same small API the prototype used on
 * its 2D canvas. Call `begin()` each frame, draw, then `end()`. Text uses a pool of Phaser
 * Text objects positioned through the current transform, and `picture()` puts down pictures
 * from a world's sheet the same way. Marks and pictures keep the order they were drawn in: a
 * mark made after a picture goes on a new sheet of Graphics above it.
 */
export class Painter {
  alpha = 1;
  private readonly slots: TextSlot[] = [];
  private used = 0;
  private m: Mat = ID;
  private stack: Mat[] = [];
  /** Everything this painter draws, in its own order, whatever else shares its layer. */
  private readonly root: Phaser.GameObjects.Container;
  private readonly sheets: Phaser.GameObjects.Graphics[] = [];
  private sheet = 0;
  private cur: Phaser.GameObjects.Graphics;
  /** A picture was put down since the last mark, so the next mark needs a sheet above it. */
  private covered = false;
  private readonly pictures: Phaser.GameObjects.Image[] = [];
  private shown = 0;
  /** The transform as the steps that made it, to bring a new sheet to the same place. */
  private steps: Step[] = [];
  /** This frame's sheets and pictures, bottom to top, and last frame's. */
  private order: (Phaser.GameObjects.Graphics | Phaser.GameObjects.Image)[] = [];
  private ordered: (Phaser.GameObjects.Graphics | Phaser.GameObjects.Image)[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    holder: Phaser.GameObjects.Container | null,
    depth: number,
    private readonly resolution: number
  ) {
    this.root = scene.add.container(0, 0);
    if (holder) holder.add(this.root);
    else this.root.setDepth(depth);
    this.cur = this.addSheet();
  }

  private addSheet(): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    this.root.add(g);
    this.sheets.push(g);
    return g;
  }

  /** The Graphics the next mark goes on. */
  private get g(): Phaser.GameObjects.Graphics {
    if (!this.covered) return this.cur;
    this.covered = false;
    this.sheet++;
    const g = this.sheets[this.sheet] ?? this.addSheet();
    // Phaser keeps one stack of saved transforms for every Graphics: the sheet left behind
    // must not leave its saves on it.
    for (const [kind] of this.steps) if (kind === 'save') this.cur.restore();
    for (const [kind, a, b] of this.steps) {
      if (kind === 'save') g.save();
      else if (kind === 'move') g.translateCanvas(a, b);
      else if (kind === 'turn') g.rotateCanvas(a);
      else g.scaleCanvas(a, b);
    }
    this.cur = g;
    this.order.push(g);
    return g;
  }

  begin(): void {
    for (let i = 0; i <= this.sheet; i++) this.sheets[i]?.clear();
    this.sheet = 0;
    this.cur = this.sheets[0] ?? this.addSheet();
    this.covered = false;
    this.shown = 0;
    this.steps = [];
    [this.order, this.ordered] = [this.ordered, this.order];
    this.order.length = 0;
    this.order.push(this.cur);
    this.used = 0;
    this.m = ID;
    this.stack = [];
    this.alpha = 1;
  }

  end(): void {
    // A frame cut short by an error can leave saves open on Phaser's one shared stack.
    while (this.stack.length) this.restore();
    for (let i = this.used; i < this.slots.length; i++) this.slots[i]?.t.setVisible(false);
    for (let i = this.shown; i < this.pictures.length; i++) this.pictures[i]?.setVisible(false);
    // The container draws its list in order. It is sorted only when this frame's order differs
    // from the last one's, which on the road is when something comes into view or leaves it.
    const { order, ordered } = this;
    if (order.length === ordered.length && order.every((o, i) => o === ordered[i])) return;
    order.forEach((o, i) => o.setDepth(i));
    this.root.sort('depth');
  }

  // A move, a turn or a save never calls for a new sheet by itself: it goes on the sheet in
  // use, and into the steps a later sheet starts from.
  save(): void {
    this.cur.save();
    this.stack.push(this.m);
    this.steps.push(['save', 0, 0]);
  }

  restore(): void {
    // One restore too many would make Phaser's renderer read an empty stack and stop the game.
    if (!this.stack.length) return;
    this.cur.restore();
    this.m = this.stack.pop() ?? ID;
    const from = this.steps.findLastIndex(([kind]) => kind === 'save');
    if (from >= 0) this.steps.length = from;
  }

  translate(x: number, y: number): void {
    this.cur.translateCanvas(x, y);
    this.steps.push(['move', x, y]);
    this.m = mul(this.m, [1, 0, 0, 1, x, y]);
  }

  rotate(a: number): void {
    this.cur.rotateCanvas(a);
    this.steps.push(['turn', a, 0]);
    const c = Math.cos(a);
    const s = Math.sin(a);
    this.m = mul(this.m, [c, s, -s, c, 0, 0]);
  }

  scale(sx: number, sy = sx): void {
    this.cur.scaleCanvas(sx, sy);
    this.steps.push(['scale', sx, sy]);
    this.m = mul(this.m, [sx, 0, 0, sy, 0, 0]);
  }

  /**
   * A picture from a world's sheet. The point of it at (`ox`, `oy`), as shares of its width and
   * height, goes on (x, y), and one of its pixels is `sx` by `sy` in the units drawn in.
   * Nothing is drawn until the sheet has loaded.
   */
  picture(world: SceneName, name: string, x: number, y: number, ox: number, oy: number, sx: number, sy = sx, look?: Look): void {
    if (!sheetReady.has(world)) return;
    const key = sheetKey(world);
    let img = this.pictures[this.shown];
    if (!img) {
      img = this.scene.add.image(0, 0, key, name);
      this.root.add(img);
      this.pictures.push(img);
    } else if (img.texture.key !== key) img.setTexture(key, name);
    else if (img.frame.name !== name) img.setFrame(name);
    this.shown++;
    const m = this.m;
    img
      .setOrigin(ox, oy)
      .setPosition(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5])
      .setRotation(Math.atan2(m[1], m[0]) + (look?.turn ?? 0))
      .setScale(Math.hypot(m[0], m[1]) * sx * (look?.flip ? -1 : 1), Math.hypot(m[2], m[3]) * sy)
      .setAlpha(this.alpha)
      .setVisible(true);
    if (look?.fill) img.setTint(rgba(look.fill).c).setTintMode(Phaser.TintModes.FILL);
    else img.setTint(0xffffff).setTintMode(Phaser.TintModes.MULTIPLY);
    this.order.push(img);
    this.covered = true;
  }

  private fill(col: string): void {
    const { c, a } = rgba(col);
    this.g.fillStyle(c, a * this.alpha);
  }

  private stroke(col: string, width: number): void {
    const { c, a } = rgba(col);
    this.g.lineStyle(width, c, a * this.alpha);
  }

  rect(x: number, y: number, w: number, h: number, col: string, r = 0): void {
    if (w < 0) {
      x += w;
      w = -w;
    }
    if (h < 0) {
      y += h;
      h = -h;
    }
    this.fill(col);
    const rr = Math.min(r, w / 2, h / 2);
    if (rr > 0.5) {
      // Phaser's rounded rectangle puts about 100 points on each corner.
      this.roundRectPath(x, y, w, h, rr);
      this.g.fillPath();
    } else this.g.fillRect(x, y, w, h);
  }

  /** A rounded rectangle's outline, its corners as finely divided as a circle of radius `r`. */
  private roundRectPath(x: number, y: number, w: number, h: number, r: number): void {
    const q = Math.max(3, Math.ceil(this.corners(r) / 4));
    const unit = unitCircle(q * 4);
    // Clockwise from the top-left corner; each corner runs a quarter turn of the table.
    const corners: [number, number, number][] = [
      [x + r, y + r, 2 * q],
      [x + w - r, y + r, 3 * q],
      [x + w - r, y + h - r, 0],
      [x + r, y + h - r, q],
    ];
    this.g.beginPath();
    let first = true;
    for (const [cx, cy, from] of corners) {
      for (let k = from; k <= from + q; k++) {
        const i = (k % (q * 4)) * 2;
        const px = cx + (unit[i] ?? 0) * r;
        const py = cy + (unit[i + 1] ?? 0) * r;
        if (first) this.g.moveTo(px, py);
        else this.g.lineTo(px, py);
        first = false;
      }
    }
    this.g.closePath();
  }

  /**
   * Fills the band between two lines of matching points, `upper[i]` above `lower[i]`, as two
   * triangles a step. The ground is a band a few hundred points long across the whole view:
   * as one polygon Phaser re-triangulates it from scratch every frame.
   */
  strip(upper: Vec[], lower: Vec[], col: string): void {
    const n = Math.min(upper.length, lower.length);
    if (n < 2) return;
    this.fill(col);
    for (let i = 1; i < n; i++) {
      const a = upper[i - 1];
      const b = upper[i];
      const c = lower[i];
      const d = lower[i - 1];
      if (!a || !b || !c || !d) continue;
      this.g.fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y);
      this.g.fillTriangle(a.x, a.y, c.x, c.y, d.x, d.y);
    }
  }

  strokeRect(x: number, y: number, w: number, h: number, col: string, width = 2, dash?: number[]): void {
    this.line(x, y, x + w, y, col, width, dash);
    this.line(x + w, y, x + w, y + h, col, width, dash);
    this.line(x + w, y + h, x, y + h, col, width, dash);
    this.line(x, y + h, x, y, col, width, dash);
  }

  /** Vertical two-colour gradient rectangle. */
  gradient(x: number, y: number, w: number, h: number, top: string, bottom: string): void {
    const t = rgba(top);
    const b = rgba(bottom);
    this.g.fillGradientStyle(t.c, t.c, b.c, b.c, this.alpha);
    this.g.fillRect(x, y, w, h);
  }

  /**
   * Corners for a round shape of radius `r` at the current scale. Phaser draws every circle
   * with 100 corners and every ellipse with 32, whatever their size, and a frame has a few
   * hundred small ones (eyes, bolts, wheels, leaves). This keeps each one within a quarter
   * of a pixel of a true circle at the closest zoom the game uses, about 4 pixels a unit.
   */
  private corners(r: number): number {
    const scale = Math.hypot(this.m[0], this.m[1]) || 1;
    return Math.max(12, Math.min(100, Math.ceil(9 * Math.sqrt(Math.abs(r) * scale))));
  }

  private roundPath(x: number, y: number, rx: number, ry: number): void {
    const unit = unitCircle(this.corners(Math.max(rx, ry)));
    this.g.beginPath();
    this.g.moveTo(x + rx, y);
    for (let i = 2; i < unit.length; i += 2) this.g.lineTo(x + (unit[i] ?? 0) * rx, y + (unit[i + 1] ?? 0) * ry);
    this.g.closePath();
  }

  circle(x: number, y: number, r: number, fill?: string | null, stroke?: string | null, width = 2): void {
    if (!(r > 0)) return;
    this.ellipse(x, y, r, r, fill, stroke, width);
  }

  ellipse(x: number, y: number, rx: number, ry: number, fill?: string | null, stroke?: string | null, width = 2): void {
    rx = Math.abs(rx);
    ry = Math.abs(ry);
    if (!(rx > 0) || !(ry > 0)) return;
    if (fill) {
      this.fill(fill);
      this.roundPath(x, y, rx, ry);
      this.g.fillPath();
    }
    if (stroke) {
      this.stroke(stroke, width);
      this.roundPath(x, y, rx, ry);
      this.g.strokePath();
    }
  }

  poly(pts: Vec[], fill?: string | null, stroke?: string | null, width = 1.5): void {
    const first = pts[0];
    if (!first || pts.length < 3) return;
    this.g.beginPath();
    this.g.moveTo(first.x, first.y);
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      if (p) this.g.lineTo(p.x, p.y);
    }
    this.g.closePath();
    if (fill) {
      this.fill(fill);
      this.g.fillPath();
    }
    if (stroke) {
      this.stroke(stroke, width);
      this.g.strokePath();
    }
  }

  line(x: number, y: number, X: number, Y: number, col: string = C.muted, width = 2, dash?: number[]): void {
    this.stroke(col, width);
    if (!dash || !dash.length) {
      this.g.lineBetween(x, y, X, Y);
      return;
    }
    const len = Math.hypot(X - x, Y - y);
    if (!len) return;
    const ux = (X - x) / len;
    const uy = (Y - y) / len;
    for (let d = 0, i = 0; d < len; i++) {
      const e = Math.min(len, d + (dash[i % dash.length] ?? 5));
      if (i % 2 === 0) this.g.lineBetween(x + ux * d, y + uy * d, x + ux * e, y + uy * e);
      d = e;
    }
  }

  /**
   * A thick stroke with round caps and joins (canvas lineCap/lineJoin 'round'). A join only
   * gets its round dot where the line turns enough for the corner to show: the road is a
   * polyline of a few hundred points that barely bend, and a dot at every one of them was
   * most of the cost of a frame.
   */
  polyline(pts: Vec[], width: number, col: string): void {
    const first = pts[0];
    if (!first || pts.length < 2) return;
    this.stroke(col, width);
    this.g.beginPath();
    this.g.moveTo(first.x, first.y);
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      if (p) this.g.lineTo(p.x, p.y);
    }
    this.g.strokePath();
    this.fill(col);
    const r = width / 2;
    const last = pts.length - 1;
    for (let i = 0; i <= last; i++) {
      const p = pts[i];
      if (!p) continue;
      const a = pts[i - 1];
      const b = pts[i + 1];
      if (a && b) {
        const ux = p.x - a.x;
        const uy = p.y - a.y;
        const vx = b.x - p.x;
        const vy = b.y - p.y;
        const lengths = Math.hypot(ux, uy) * Math.hypot(vx, vy);
        if (lengths > 0 && (ux * vx + uy * vy) / lengths > STRAIGHT_ENOUGH) continue;
      }
      this.roundPath(p.x, p.y, r, r);
      this.g.fillPath();
    }
  }

  /**
   * Text whose `y` is the baseline, matching canvas `fillText`. `outline` draws a thick edge
   * in that colour, so light text stays readable over sky and walls.
   */
  text(s: string, x: number, y: number, size = 16, col: string = C.text, align: Align = 'left', outline?: string): void {
    let slot = this.slots[this.used];
    if (!slot) {
      const t = this.scene.add.text(0, 0, '', {
        fontFamily: FONT,
        fontStyle: 'bold',
        fontSize: `${size}px`,
        color: col,
        resolution: this.resolution,
      });
      this.root.add(t.setDepth(TEXT_ORDER));
      slot = { t, s: '', size, color: col, outline: '' };
      this.slots.push(slot);
    }
    // The text is drawn at its size on screen, in whole pixels, rather than drawn small and
    // stretched by the transform, so scaled-up signs stay sharp.
    const m = this.m;
    const k = Math.hypot(m[0], m[1]);
    const px = Math.max(1, Math.round(size * k));
    const edge = outline ? `${outline} ${px}` : '';
    if (slot.outline !== edge) {
      slot.t.setStroke(outline ?? '#000000', outline ? Math.max(2, px * 0.22) : 0);
      slot.outline = edge;
    }
    this.used++;
    const { t } = slot;
    if (slot.size !== px) {
      t.setFontSize(px);
      slot.size = px;
    }
    if (slot.color !== col) {
      t.setColor(col);
      slot.color = col;
    }
    if (slot.s !== s) {
      t.setText(s);
      slot.s = s;
    }
    t.setPosition(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5])
      .setRotation(Math.atan2(m[1], m[0]))
      .setScale((size * k) / px)
      .setOrigin(align === 'left' ? 0 : align === 'center' ? 0.5 : 1, 0.78)
      .setAlpha(this.alpha)
      .setVisible(true);
  }
}

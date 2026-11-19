import type * as Phaser from 'phaser';
import { C, type Vec } from './core';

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

export function measure(s: string, size: number): number {
  if (!measureCtx) return s.length * size * 0.55;
  measureCtx.font = `bold ${size}px ${FONT}`;
  return measureCtx.measureText(s).width;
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

type TextSlot = { t: Phaser.GameObjects.Text; s: string; size: number; color: string; outline: string };

/**
 * Immediate-mode drawing on a Phaser Graphics object, with the same small API the
 * prototype used on its 2D canvas. Call `begin()` each frame, draw, then `end()`.
 * Text uses a pool of Phaser Text objects positioned through the current transform.
 */
export class Painter {
  readonly g: Phaser.GameObjects.Graphics;
  alpha = 1;
  private readonly slots: TextSlot[] = [];
  private used = 0;
  private m: Mat = ID;
  private stack: Mat[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly holder: Phaser.GameObjects.Container | null,
    private readonly depth: number,
    private readonly resolution: number
  ) {
    this.g = scene.add.graphics();
    if (holder) holder.add(this.g);
    else this.g.setDepth(depth);
  }

  begin(): void {
    this.g.clear();
    this.used = 0;
    this.m = ID;
    this.stack = [];
    this.alpha = 1;
  }

  end(): void {
    for (let i = this.used; i < this.slots.length; i++) this.slots[i]?.t.setVisible(false);
  }

  save(): void {
    this.g.save();
    this.stack.push(this.m);
  }

  restore(): void {
    this.g.restore();
    this.m = this.stack.pop() ?? ID;
  }

  translate(x: number, y: number): void {
    this.g.translateCanvas(x, y);
    this.m = mul(this.m, [1, 0, 0, 1, x, y]);
  }

  rotate(a: number): void {
    this.g.rotateCanvas(a);
    const c = Math.cos(a);
    const s = Math.sin(a);
    this.m = mul(this.m, [c, s, -s, c, 0, 0]);
  }

  scale(sx: number, sy = sx): void {
    this.g.scaleCanvas(sx, sy);
    this.m = mul(this.m, [sx, 0, 0, sy, 0, 0]);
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
    if (rr > 0.5) this.g.fillRoundedRect(x, y, w, h, rr);
    else this.g.fillRect(x, y, w, h);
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

  circle(x: number, y: number, r: number, fill?: string | null, stroke?: string | null, width = 2): void {
    if (!(r > 0)) return;
    if (fill) {
      this.fill(fill);
      this.g.fillCircle(x, y, r);
    }
    if (stroke) {
      this.stroke(stroke, width);
      this.g.strokeCircle(x, y, r);
    }
  }

  ellipse(x: number, y: number, rx: number, ry: number, fill?: string | null, stroke?: string | null, width = 2): void {
    if (fill) {
      this.fill(fill);
      this.g.fillEllipse(x, y, rx * 2, ry * 2);
    }
    if (stroke) {
      this.stroke(stroke, width);
      this.g.strokeEllipse(x, y, rx * 2, ry * 2);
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

  /** A thick stroke with round caps and joins (canvas lineCap/lineJoin 'round'). */
  polyline(pts: Vec[], width: number, col: string): void {
    const first = pts[0];
    if (!first || pts.length < 2) return;
    this.stroke(col, width);
    this.g.beginPath();
    this.g.moveTo(first.x, first.y);
    for (const p of pts.slice(1)) this.g.lineTo(p.x, p.y);
    this.g.strokePath();
    this.fill(col);
    for (const p of pts) this.g.fillCircle(p.x, p.y, width / 2);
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
      if (this.holder) this.holder.add(t);
      else t.setDepth(this.depth + 1);
      slot = { t, s: '', size, color: col, outline: '' };
      this.slots.push(slot);
    }
    const edge = outline ? `${outline} ${size}` : '';
    if (slot.outline !== edge) {
      slot.t.setStroke(outline ?? '#000000', outline ? Math.max(2, size * 0.22) : 0);
      slot.outline = edge;
    }
    this.used++;
    const { t } = slot;
    if (slot.size !== size) {
      t.setFontSize(size);
      slot.size = size;
    }
    if (slot.color !== col) {
      t.setColor(col);
      slot.color = col;
    }
    if (slot.s !== s) {
      t.setText(s);
      slot.s = s;
    }
    const m = this.m;
    t.setPosition(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5])
      .setRotation(Math.atan2(m[1], m[0]))
      .setScale(Math.hypot(m[0], m[1]))
      .setOrigin(align === 'left' ? 0 : align === 'center' ? 0.5 : 1, 0.78)
      .setAlpha(this.alpha)
      .setVisible(true);
  }
}

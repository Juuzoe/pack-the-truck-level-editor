import type { Painter } from './painter';
import type { Vec } from './core';

const xml = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
/** Records the same illustration commands as the game, for matching inventory icons. */
export class SvgArt {
  alpha = 1;
  private transform = '';
  private readonly stack: string[] = [];
  private readonly marks: string[] = [];
  save(): void {
    this.stack.push(this.transform);
  }
  restore(): void {
    this.transform = this.stack.pop() ?? '';
  }
  translate(x: number, y: number): void {
    this.transform += ` translate(${x} ${y})`;
  }
  rotate(a: number): void {
    this.transform += ` rotate(${(a * 180) / Math.PI})`;
  }
  scale(x: number, y = x): void {
    this.transform += ` scale(${x} ${y})`;
  }
  private add(
    tag: string,
    attrs: string,
    fill?: string | null,
    stroke?: string | null,
    width = 2
  ): void {
    this.marks.push(
      `<${tag} ${attrs} transform="${this.transform}" opacity="${this.alpha}" fill="${xml(fill ?? 'none')}" stroke="${xml(stroke ?? 'none')}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
    );
  }
  rect(x: number, y: number, w: number, h: number, fill: string, r = 0): void {
    if (w < 0) {
      x += w;
      w = -w;
    }
    if (h < 0) {
      y += h;
      h = -h;
    }
    this.add(
      'rect',
      `x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(r, w / 2, h / 2)}"`,
      fill
    );
  }
  circle(
    x: number,
    y: number,
    r: number,
    fill?: string | null,
    stroke?: string | null,
    width = 2
  ): void {
    this.add('circle', `cx="${x}" cy="${y}" r="${r}"`, fill, stroke, width);
  }
  ellipse(
    x: number,
    y: number,
    rx: number,
    ry: number,
    fill?: string | null,
    stroke?: string | null,
    width = 2
  ): void {
    this.add(
      'ellipse',
      `cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"`,
      fill,
      stroke,
      width
    );
  }
  poly(
    pts: Vec[],
    fill?: string | null,
    stroke?: string | null,
    width = 1.5
  ): void {
    this.add(
      'polygon',
      `points="${pts.map((p) => `${p.x},${p.y}`).join(' ')}"`,
      fill,
      stroke,
      width
    );
  }
  polyline(pts: Vec[], width: number, col: string): void {
    this.add(
      'polyline',
      `points="${pts.map((p) => `${p.x},${p.y}`).join(' ')}"`,
      null,
      col,
      width
    );
  }
  line(
    x: number,
    y: number,
    X: number,
    Y: number,
    col = '#302b29',
    width = 2,
    dash?: number[]
  ): void {
    this.add(
      'line',
      `x1="${x}" y1="${y}" x2="${X}" y2="${Y}"${dash ? ` stroke-dasharray="${dash.join(' ')}"` : ''}`,
      null,
      col,
      width
    );
  }
  strokeRect(
    x: number,
    y: number,
    w: number,
    h: number,
    col: string,
    width = 2,
    dash?: number[]
  ): void {
    this.line(x, y, x + w, y, col, width, dash);
    this.line(x + w, y, x + w, y + h, col, width, dash);
    this.line(x + w, y + h, x, y + h, col, width, dash);
    this.line(x, y + h, x, y, col, width, dash);
  }
  text(
    s: string,
    x: number,
    y: number,
    size = 16,
    col = '#302b29',
    align = 'left'
  ): void {
    this.marks.push(
      `<text x="${x}" y="${y}" transform="${this.transform}" opacity="${this.alpha}" font-family="sans-serif" font-weight="bold" font-size="${size}" fill="${xml(col)}" text-anchor="${align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start'}">${xml(s)}</text>`
    );
  }
  /** The recorder implements the complete drawing surface used by cargo and animals. */
  pen(): Painter {
    return this as unknown as Painter;
  }
  svg(view: number[]): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view.join(' ')}" aria-hidden="true">${this.marks.join('')}</svg>`;
  }
}

export function glueArtIcon(): string {
  const P = new SvgArt();
  P.poly(
    [
      { x: 32, y: 7 },
      { x: 48, y: 7 },
      { x: 46, y: 27 },
      { x: 34, y: 27 },
    ],
    '#bf7958',
    '#302b29',
    2.5
  );
  P.rect(30, 22, 20, 7, '#887653', 2);
  P.poly(
    [
      { x: 26, y: 29 },
      { x: 54, y: 29 },
      { x: 61, y: 69 },
      { x: 56, y: 74 },
      { x: 23, y: 74 },
      { x: 19, y: 68 },
    ],
    '#d6b879',
    '#302b29',
    2.8
  );
  P.rect(25, 41, 30, 23, '#f6e8c2', 3);
  P.strokeRect(26, 42, 28, 21, '#b08f60', 1);
  P.text('GLUE', 40, 56, 10, '#4a4235', 'center');
  P.line(25, 34, 23, 53, '#f2dba0', 2);
  P.line(27, 68, 51, 68, '#ac8a58', 1);
  for (const x of [35, 40, 45]) P.line(x, 8, x, 18, '#e5a575', 1);
  return P.svg([0, 0, 80, 80]);
}

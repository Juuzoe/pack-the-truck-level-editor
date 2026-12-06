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

type Pt = readonly [number, number];

/** The glue bottle, drawn like the special cargo: flat facets inside one warm brown line. */
export function glueArtIcon(): string {
  const P = new SvgArt();
  const ink = '#433027';
  const ring = (pts: readonly Pt[]) => pts.map(([x, y]) => ({ x, y }));
  /** A part: its outline in a base tone, its facets over that, and the line round it. */
  const part = (outline: readonly Pt[], base: string, facets: readonly (readonly [string, readonly Pt[]])[]) => {
    P.poly(ring(outline), base);
    for (const [fill, pts] of facets) P.poly(ring(pts), fill);
    P.poly(ring(outline), null, ink, 2.6);
  };
  const cream = '#f6ead6';
  const shade = '#e6d4b8';
  // The nozzle, with glue at its tip.
  part([[34.5, 5], [45.5, 5], [48.5, 23], [31.5, 23]], '#d6a154', [
    ['#e6bd74', [[34.5, 5], [39.5, 5], [38.5, 23], [31.5, 23]]],
    ['#ffc137', [[34.5, 5], [45.5, 5], [46.4, 10.5], [33.6, 10.5]]],
  ]);
  part([[29, 23], [51, 23], [51, 32], [59, 38.5], [59, 72], [21, 72], [21, 38.5], [29, 32]], cream, [
    [shade, [[46, 23], [51, 23], [51, 32], [59, 38.5], [59, 72], [50, 72], [50, 38], [46, 33]]],
    ['#9da66b', [[27, 43], [53, 43], [53, 65], [27, 65]]],
    ['#8a9459', [[53, 43], [53, 65], [36, 65]]],
    [cream, [[40, 45.5], [34, 55.5], [35.2, 59.6], [40, 62], [44.8, 59.6], [46, 55.5]]],
    [shade, [[40, 45.5], [40, 62], [44.8, 59.6], [46, 55.5]]],
  ]);
  return P.svg([0, 0, 80, 80]);
}

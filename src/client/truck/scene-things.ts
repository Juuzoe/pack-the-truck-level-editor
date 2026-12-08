import type { Painter } from './painter';
import type { Prop, Roadside, Scene } from './scenes';
import { thingOf, thingsNamed } from './scenes.ts';

/**
 * What stands by the road and lies in the field, drawn by the game: buildings, trees and small
 * things, each in a few plain shapes. A world of plain dark shapes (the pine hills, the
 * canyon, the mountains, the sea wall) gets them as one colour; the others get them in their
 * own colours with a soft line round them, lighter than the ink of the truck and its load, so
 * the scenery stays behind what the player packs.
 *
 * Everything is drawn in road units about the point it stands on, with up as negative y.
 */

type Pt = readonly [number, number];

const PAPER = '#fff4df';
const CORAL = '#ff7b5c';
const SUN = '#ffcb47';
const GLASS = '#bfe7f3';
const WOOD = '#c48d55';
const SLATE = '#5b5563';
const HAY = '#f1c75b';
const STRAW = '#c99a36';
const CARTON = '#d9a15c';
const LEAF = '#4d9a35';
const LEAF_LIGHT = '#6dbb4c';
const BARK = '#8a6a4a';
const STONE = '#b9b3a6';
/** A lit window, which shows in every world. */
const LAMPLIGHT = '#f8cf7a';

/** Draws shapes the way the world asks: in their colours with a line round them, or all in one colour. */
export class Brush {
  readonly P: Painter;
  /** The one colour of a world of plain shapes. */
  private readonly shade: string | undefined;
  private readonly edge: string;

  constructor(P: Painter, shade: string | undefined, edge: string) {
    this.P = P;
    this.shade = shade;
    this.edge = edge;
  }

  /** Whether this world shows only outlines: details inside a shape are left out. */
  get plain(): boolean {
    return this.shade !== undefined;
  }

  private tone(fill: string): string {
    return this.shade ?? fill;
  }

  shape(pts: readonly Pt[], fill: string, width = 1.2): void {
    this.P.poly(
      pts.map(([x, y]) => ({ x, y })),
      this.tone(fill),
      this.shade ? null : this.edge,
      width
    );
  }

  /**
   * A shape with no line round it: a leaf, a flag, a star. The line the game's renderer draws
   * round a very pointed corner sticks out far past it.
   */
  flat(pts: readonly Pt[], fill: string): void {
    this.P.poly(
      pts.map(([x, y]) => ({ x, y })),
      this.tone(fill)
    );
  }

  box(x: number, y: number, w: number, h: number, fill: string, width = 1.2): void {
    this.shape(
      [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ],
      fill,
      width
    );
  }

  disc(x: number, y: number, r: number, fill: string, width = 1.2): void {
    this.P.circle(x, y, r, this.tone(fill), this.shade ? null : this.edge, width);
  }

  oval(x: number, y: number, rx: number, ry: number, fill: string, width = 1.2): void {
    this.P.ellipse(x, y, rx, ry, this.tone(fill), this.shade ? null : this.edge, width);
  }

  /** Round shapes run together into one, a tree's crown or a bush: the line goes round them all. */
  blob(discs: readonly (readonly [number, number, number])[], fill: string, width = 1.2): void {
    if (!this.shade) for (const [x, y, r] of discs) this.P.circle(x, y, r + width, this.edge);
    for (const [x, y, r] of discs) this.P.circle(x, y, r, this.tone(fill));
  }

  /** A post, a rail or a branch: a thick line with round ends. */
  bar(pts: readonly Pt[], colour: string, width: number): void {
    this.P.polyline(
      pts.map(([x, y]) => ({ x, y })),
      width,
      this.tone(colour)
    );
  }

  /** Something inside a shape, a window frame or a plank line: only where things have their colours. */
  detail(draw: (P: Painter) => void): void {
    if (!this.shade) draw(this.P);
  }

  /** A light or an opening, in its own colour in every world. */
  light(pts: readonly Pt[], fill: string): void {
    this.P.poly(
      pts.map(([x, y]) => ({ x, y })),
      fill
    );
  }
}

const rectangle = (x: number, y: number, w: number, h: number): Pt[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

/** Smoke from a chimney top at (x, y): four puffs rising and thinning, one every 0.7 s. */
function smoke(P: Painter, x: number, y: number, clock: number): void {
  const alpha = P.alpha;
  for (let k = 0; k < 4; k++) {
    const t = (clock / 2800 + k / 4) % 1;
    P.alpha = alpha * 0.8 * (1 - t);
    P.circle(x + t * 12, y - 4 - t * 38, 3.5 + t * 6, '#ffffff');
  }
  P.alpha = alpha;
}

function barn(B: Brush): void {
  // The silo first, so the barn's roof overlaps it.
  B.box(14, -62, 17, 62, '#dfe8ea');
  B.oval(22.5, -62, 8.5, 6, '#b8c9cd');
  B.detail((P) => {
    P.line(14, -44, 31, -44, '#b8c9cd', 1.4);
    P.line(14, -24, 31, -24, '#b8c9cd', 1.4);
  });
  B.box(-34, -40, 50, 40, '#e2574c');
  B.shape(
    [
      [-37, -39],
      [-30, -53],
      [-9, -62],
      [12, -53],
      [19, -39],
    ],
    '#b94a40'
  );
  B.detail((P) => {
    P.rect(-20, -26, 22, 26, PAPER);
    P.line(-19, -25, 1, -1, '#e2574c', 2);
    P.line(1, -25, -19, -1, '#e2574c', 2);
    P.rect(-13, -51, 8, 7, PAPER);
  });
}

function windmill(B: Brush, clock: number): void {
  B.shape(
    [
      [-13, 0],
      [13, 0],
      [7.5, -60],
      [-7.5, -60],
    ],
    PAPER
  );
  B.detail((P) => {
    P.rect(-4, -13, 8, 13, WOOD);
    P.circle(0, -38, 3.2, GLASS);
  });
  B.shape(
    [
      [-10, -58],
      [10, -58],
      [6, -67],
      [0, -71],
      [-6, -67],
    ],
    CORAL
  );
  // The sails turn once every eight seconds.
  const hub = { x: 0, y: -63 };
  for (let b = 0; b < 4; b++) {
    const a = clock * 0.00079 + (b * Math.PI) / 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const at = (r: number, side: number): Pt => [hub.x + dx * r - dy * side, hub.y + dy * r + dx * side];
    B.bar([[hub.x, hub.y], at(42, 0)], '#7a6652', 1.6);
    B.shape([at(8, 1.5), at(42, 1.5), at(42, 10), at(8, 10)], '#fffaf1', 1);
  }
  B.disc(hub.x, hub.y, 3.4, SUN);
}

/** A farmhouse on moving day: cartons are stacked by the door. */
function farmhouse(B: Brush, clock: number): void {
  B.box(6, -84, 8, 16, '#b9785a');
  B.box(-30, -64, 44, 64, '#ffe2a8');
  B.shape(
    [
      [-34, -63],
      [-8, -84],
      [18, -63],
    ],
    '#c8553d'
  );
  B.detail((P) => {
    P.rect(-13, -22, 11, 22, CORAL);
    P.rect(-25, -54, 10, 10, GLASS);
    P.rect(-1, -54, 10, 10, GLASS);
    P.rect(-25, -31, 9, 10, GLASS);
  });
  B.box(15, -15, 16, 15, CARTON);
  B.box(19, -27, 12, 12, CARTON);
  B.box(30, -11, 11, 11, CARTON);
  smoke(B.P, 10, -85, clock);
}

/** Two hay bales and a scarecrow. */
function hay(B: Brush): void {
  B.box(-34, -21, 27, 21, HAY);
  B.detail((P) => {
    P.line(-25, -19, -25, -2, STRAW, 1.2);
    P.line(-16, -19, -16, -2, STRAW, 1.2);
  });
  B.disc(4, -13, 13, HAY);
  B.detail((P) => {
    P.circle(4, -13, 7.5, null, STRAW, 1.2);
    P.circle(4, -13, 2.4, STRAW);
  });
  B.bar(
    [
      [29, 0],
      [29, -46],
    ],
    '#7a6652',
    3
  );
  B.bar(
    [
      [17, -33],
      [41, -33],
    ],
    '#7a6652',
    3
  );
  B.shape(
    [
      [22, -36],
      [36, -36],
      [38, -17],
      [20, -17],
    ],
    CORAL
  );
  B.disc(29, -42, 5.5, PAPER);
  B.shape(
    [
      [20, -45],
      [38, -45],
      [33.5, -47],
      [32, -55],
      [26, -55],
      [24.5, -47],
    ],
    WOOD
  );
}

function house(B: Brush, clock: number, k: number): void {
  const walls = ['#fbe6b8', '#f6d4c2', '#dfe9d2'][Math.abs(k) % 3] ?? '#fbe6b8';
  const roof = ['#d9634b', '#6f8f9f', '#b9785a'][Math.abs(k) % 3] ?? '#d9634b';
  B.box(12, -68, 7, 14, '#b9785a');
  B.box(-26, -44, 52, 44, walls);
  B.shape(
    [
      [-31, -43],
      [0, -68],
      [31, -43],
    ],
    roof
  );
  B.detail((P) => {
    P.rect(-6, -20, 12, 20, '#8a5a3c');
    P.rect(-20, -34, 10, 10, GLASS);
    P.rect(10, -34, 10, 10, GLASS);
    P.circle(0, -50, 3.5, GLASS);
  });
  smoke(B.P, 15.5, -69, clock);
}

function shop(B: Brush): void {
  B.box(-36, -46, 72, 46, '#f4d9c0');
  B.box(-38, -53, 76, 8, '#b9785a');
  B.detail((P) => {
    P.rect(-28, -24, 28, 17, GLASS);
    P.rect(8, -22, 14, 22, '#6f8f9f');
    awning(P, -34, -36, 68);
  });
}

const WALLS = ['#fbe6b8', '#f4cdbb', '#d5e6e2', '#f1dfc8'];
const ROOFS = ['#c8553d', '#6f8f9f', '#b9785a'];
const DOORS = [CORAL, '#6f8f9f', '#8a5a3c', '#5f8f6f'];

/** Three town houses in a row, each its own height and colour, with a step up to every door. */
function terrace(B: Brush, clock: number, k: number): void {
  const n = Math.abs(k);
  // Each house: its left edge, its width and its height.
  const houses = [
    [-55, 36, 58],
    [-19, 38, 68],
    [19, 36, 54],
  ] as const;
  houses.forEach(([x, w, h], j) => {
    const gable = j === 1;
    B.box(x + (gable ? 5 : w - 13), -h - 21, 6, 16, '#b9785a');
    B.box(x, -h, w, h, WALLS[(n + j) % WALLS.length] ?? PAPER);
    const roof = ROOFS[(n + j * 2) % ROOFS.length] ?? CORAL;
    if (gable)
      B.shape(
        [
          [x - 2.5, -h + 1],
          [x + w / 2, -h - 19],
          [x + w + 2.5, -h + 1],
        ],
        roof
      );
    else
      B.shape(
        [
          [x - 2.5, -h + 1],
          [x + 5, -h - 13],
          [x + w - 5, -h - 13],
          [x + w + 2.5, -h + 1],
        ],
        roof
      );
    B.detail((P) => {
      const door = j % 2 ? x + w - 15 : x + 6;
      P.rect(door - 2, -2.6, 13, 2.6, STONE);
      P.rect(door, -20, 9, 17.4, DOORS[(n + j) % DOORS.length] ?? CORAL);
      P.rect(door + 2, -17.5, 5, 4.6, GLASS);
      const low = j % 2 ? x + 6 : x + w - 16;
      P.rect(low, -19.5, 10, 10.5, GLASS);
      P.rect(low - 1, -9, 12, 1.6, '#fffaf1');
      for (const up of [x + 6, x + w - 15]) {
        P.rect(up, -43, 9, 11.5, GLASS);
        P.rect(up - 1, -31.5, 11, 1.6, '#fffaf1');
      }
      if (gable) P.circle(x + w / 2, -h - 5, 3.2, GLASS);
    });
  });
  // A window box on the first house.
  B.detail((P) => {
    P.rect(-50, -31.5, 11, 3, '#8a5a3c');
    P.circle(-48, -33, 1.7, CORAL);
    P.circle(-44.5, -33.6, 1.7, SUN);
    P.circle(-41, -33, 1.7, CORAL);
  });
  smoke(B.P, -11, -90, clock);
}

/** The six stripes of a shop's awning, hanging out over the pavement. */
function awning(P: Painter, x: number, y: number, w: number): void {
  for (let i = 0; i < 6; i++) {
    const left = x + (i * w) / 6;
    P.poly(
      [
        { x: left, y },
        { x: left + w / 6, y },
        { x: left + w / 6 + 1.5, y: y + 9 },
        { x: left - 1.5, y: y + 9 },
      ],
      i % 2 ? PAPER : CORAL
    );
  }
}

/** A baker's: loaves in the window under a striped awning, and its sign out over the pavement. */
function bakery(B: Brush): void {
  B.box(-36, -70, 72, 70, '#f6dcc2');
  B.box(-39, -77, 78, 8, '#b9785a');
  B.detail((P) => {
    for (const x of [-27, -5.5, 16]) {
      P.rect(x, -62, 11, 13, GLASS);
      P.rect(x - 1, -49, 13, 1.6, '#fffaf1');
    }
    P.rect(-30, -26, 35, 19, GLASS);
    P.rect(-30, -9, 35, 2.4, '#8a5a3c');
    for (const x of [-23, -12.5, -2]) P.ellipse(x, -11.6, 4.2, 2.8, '#e2a45c');
    P.rect(12, -24, 14, 24, '#6f8f9f');
    P.rect(14.5, -21, 9, 9, GLASS);
    awning(P, -34, -38, 68);
  });
  B.bar(
    [
      [36, -53],
      [46, -53],
    ],
    SLATE,
    1.6
  );
  B.disc(46, -46.5, 5.6, SUN);
  B.detail((P) => {
    P.circle(46, -46.5, 2.6, null, '#b9785a', 1.4);
  });
}

/** A café: a low front with a wide window, and a table out under a parasol. */
function cafe(B: Brush): void {
  B.box(-41, -44, 50, 44, '#d5e6e2');
  B.box(-44, -51, 56, 8, '#6f8f9f');
  B.detail((P) => {
    P.rect(-35, -40, 38, 4.6, '#fffaf1');
    P.rect(-35, -31, 22, 19, GLASS);
    P.line(-24, -31, -24, -12, '#fffaf1', 1.2);
    P.rect(-7, -26, 10, 26, '#8a5a3c');
    P.rect(-5, -23, 6, 8, GLASS);
  });
  // Two chairs at a table, and the parasol over them.
  for (const [x, back] of [
    [15, 12.5],
    [38, 40.5],
  ] as const) {
    B.bar(
      [
        [back, -17],
        [back, 0],
      ],
      SLATE,
      1.5
    );
    B.bar(
      [
        [x - 2.5, -8.5],
        [x + 2.5, -8.5],
      ],
      SLATE,
      1.5
    );
    B.bar(
      [
        [x + (x < 26 ? 2.5 : -2.5), -8.5],
        [x + (x < 26 ? 2.5 : -2.5), 0],
      ],
      SLATE,
      1.5
    );
  }
  B.bar(
    [
      [26.5, 0],
      [26.5, -42],
    ],
    SLATE,
    1.6
  );
  B.box(20, -13.5, 13, 2.4, WOOD);
  B.flat(
    [
      [8, -31],
      [26.5, -44],
      [45, -31],
    ],
    CORAL
  );
  B.flat(
    [
      [20.5, -31],
      [26.5, -44],
      [32.5, -31],
    ],
    PAPER
  );
}

/** A block of flats: four floors with a balcony on each, a canopy over the door, the stair's hut and an aerial on the roof. */
function flats(B: Brush): void {
  B.box(7, -114, 13, 10, '#d9d0bf');
  B.bar(
    [
      [-15, -106],
      [-15, -121],
    ],
    SLATE,
    1.2
  );
  B.box(-32, -104, 64, 104, '#e9e2d3');
  B.box(-34, -108, 68, 6, SLATE);
  B.detail((P) => {
    P.rect(-32, -22, 64, 22, '#d9d0bf');
    for (const y of [-97, -78, -59, -40]) {
      for (const x of [-25, -5, 15]) P.rect(x, y, 10, 12, GLASS);
      P.rect(-8.5, y + 6.5, 17, 6.5, '#a9a4ad');
      P.rect(-8.5, y + 6.5, 17, 1.4, SLATE);
    }
    P.rect(-7, -19, 14, 19, '#6f8f9f');
    P.rect(-4.5, -16, 9, 8, GLASS);
    P.rect(-12, -23, 24, 3.2, SLATE);
  });
}

/** A street lamp: its arm reaches out over the road. */
function streetlamp(B: Brush): void {
  B.box(-2.6, -7, 5.2, 7, SLATE);
  B.bar(
    [
      [0, -6],
      [0, -66],
      [3, -73],
      [9, -76],
      [14, -75],
    ],
    SLATE,
    2.2
  );
  B.light(
    [
      [10, -75],
      [19, -75],
      [17, -69],
      [12, -69],
    ],
    '#ffe9a8'
  );
  B.bar(
    [
      [9.5, -75.5],
      [19.5, -75.5],
    ],
    SLATE,
    1.6
  );
}

/** A bus shelter: a roof on two posts, glass behind the bench, and the stop's sign beside it. */
function busstop(B: Brush): void {
  B.light(rectangle(-22, -41, 44, 31), 'rgba(191,231,243,0.62)');
  for (const x of [-22, 22]) {
    B.bar(
      [
        [x, 0],
        [x, -42],
      ],
      SLATE,
      2.2
    );
  }
  B.box(-27, -47, 54, 5, '#6f8f9f');
  B.box(-15, -14, 30, 3, WOOD);
  for (const x of [-11, 11]) {
    B.bar(
      [
        [x, 0],
        [x, -11],
      ],
      SLATE,
      1.8
    );
  }
  B.bar(
    [
      [34, 0],
      [34, -50],
    ],
    SLATE,
    2
  );
  B.disc(34, -55, 6.5, '#3f7fbf');
  B.detail((P) => {
    P.rect(30.4, -56.2, 7.2, 2.4, PAPER);
  });
}

/** A pillar box. */
function postbox(B: Brush): void {
  B.box(-5.6, -3, 11.2, 3, '#9c3527');
  B.box(-4.7, -22, 9.4, 19, '#d94f3d');
  B.oval(0, -22, 5.7, 3, '#c04433');
  B.detail((P) => {
    P.rect(-3, -17.5, 6, 1.5, '#5b2018');
    P.rect(-2.2, -13, 4.4, 4.6, PAPER);
  });
}

/** A wooden tub of flowers. */
function planter(B: Brush): void {
  B.blob(
    [
      [-7, -13, 6],
      [1, -16, 7.5],
      [9, -13, 6],
    ],
    LEAF
  );
  B.box(-14, -9, 28, 9, WOOD);
  B.detail((P) => {
    P.circle(-8, -16, 2, CORAL);
    P.circle(-1, -21, 2, SUN);
    P.circle(5, -17, 2, PAPER);
    P.circle(11, -15, 2, CORAL);
    P.line(-14, -4.5, 14, -4.5, '#a8743f', 1);
  });
}

function bench(B: Brush): void {
  B.box(-18, -13, 36, 3.2, WOOD);
  B.box(-18, -24, 36, 3.2, WOOD);
  for (const x of [-14, 14]) {
    B.bar(
      [
        [x, 0],
        [x, -24],
      ],
      SLATE,
      2.4
    );
  }
}

function bollards(B: Brush): void {
  for (const x of [-16, 16]) {
    B.box(x - 3.5, -13, 7, 13, SLATE);
    B.disc(x, -14, 4.6, SLATE);
  }
  B.bar(
    [
      [-16, -11],
      [-8, -7],
      [0, -5.5],
      [8, -7],
      [16, -11],
    ],
    SLATE,
    1.4
  );
}

/** An ice-cream stand, shut for the evening: a hut with a pointed roof and a flag. */
function kiosk(B: Brush): void {
  B.box(-17, -32, 34, 32, PAPER);
  B.shape(
    [
      [-24, -31],
      [0, -48],
      [24, -31],
    ],
    CORAL
  );
  B.bar(
    [
      [0, -48],
      [0, -62],
    ],
    SLATE,
    1.6
  );
  B.flat(
    [
      [0, -62],
      [11, -58.5],
      [0, -55],
    ],
    CORAL
  );
}

function cabin(B: Brush, clock: number): void {
  B.box(12, -56, 8, 18, '#7a5a44');
  B.box(-28, -30, 56, 30, '#9a6f4e');
  B.shape(
    [
      [-34, -29],
      [-4, -52],
      [32, -29],
    ],
    '#6b4a38'
  );
  B.light(rectangle(-18, -22, 12, 10), LAMPLIGHT);
  B.light(rectangle(4, -20, 9, 20), B.plain ? 'rgba(248,207,122,0.35)' : '#6b4a38');
  smoke(B.P, 16, -57, clock);
}

function woodpile(B: Brush): void {
  B.blob(
    [
      [-11, -6, 6],
      [1, -6, 6],
      [13, -6, 6],
      [-5, -16, 6],
      [7, -16, 6],
    ],
    WOOD
  );
  B.detail((P) => {
    for (const [x, y] of [
      [-11, -6],
      [1, -6],
      [13, -6],
      [-5, -16],
      [7, -16],
    ] as const)
      P.circle(x, y, 2.6, null, '#8a6a4a', 1);
  });
}

function signpost(B: Brush): void {
  B.bar(
    [
      [0, 0],
      [0, -44],
    ],
    BARK,
    3
  );
  B.shape(
    [
      [-16, -42],
      [10, -42],
      [15, -37.5],
      [10, -33],
      [-16, -33],
    ],
    WOOD
  );
  B.shape(
    [
      [16, -29],
      [-9, -29],
      [-14, -24.5],
      [-9, -20],
      [16, -20],
    ],
    WOOD
  );
}

/** A wind pump on a lattice tower, its fan turning once every six seconds. */
function windpump(B: Brush, clock: number): void {
  const legs: [Pt, Pt][] = [
    [
      [-12, 0],
      [-3, -70],
    ],
    [
      [12, 0],
      [3, -70],
    ],
    [
      [-9.5, -20],
      [6, -46],
    ],
    [
      [9.5, -20],
      [-6, -46],
    ],
    [
      [-11, -8],
      [11, -8],
    ],
  ];
  for (const leg of legs) B.bar(leg, SLATE, 2);
  // The tail vane, then the fan.
  B.flat(
    [
      [0, -74],
      [24, -82],
      [24, -66],
    ],
    SLATE
  );
  for (let i = 0; i < 8; i++) {
    const a = clock * 0.00105 + (i * Math.PI) / 4;
    const at = (r: number, d: number): Pt => [Math.cos(a + d) * r, -74 + Math.sin(a + d) * r];
    B.flat([at(3, 0), at(17, -0.2), at(17, 0.2)], SLATE);
  }
  B.disc(0, -74, 2.6, SLATE);
}

function boulders(B: Brush): void {
  B.shape(
    [
      [-26, 0],
      [-22, -15],
      [-10, -22],
      [1, -15],
      [4, 0],
    ],
    STONE
  );
  B.shape(
    [
      [0, 0],
      [5, -11],
      [17, -15],
      [26, -7],
      [28, 0],
    ],
    '#a9a295'
  );
}

/** A striped desert tent with its flap open. */
function tent(B: Brush): void {
  B.shape(
    [
      [-34, 0],
      [-25, -25],
      [0, -35],
      [25, -25],
      [34, 0],
    ],
    '#f3e2c0'
  );
  B.detail((P) => {
    for (const x of [-22, -11, 11, 22]) {
      P.poly(
        [
          { x: x - 2.5, y: -1 },
          { x: x + 2.5, y: -1 },
          { x: x * 0.74 + 2, y: -27 },
          { x: x * 0.74 - 2, y: -27 },
        ],
        '#c8553d'
      );
    }
  });
  B.light(
    [
      [-7, 0],
      [0, -22],
      [7, 0],
    ],
    '#6b4a38'
  );
  B.bar(
    [
      [0, -35],
      [0, -47],
    ],
    BARK,
    1.6
  );
  B.flat(
    [
      [0, -47],
      [10, -44],
      [0, -41],
    ],
    '#c8553d'
  );
}

function obelisk(B: Brush): void {
  B.box(-10, -6, 20, 6, '#cdb99a');
  B.shape(
    [
      [-6, -6],
      [-4.2, -66],
      [0, -74],
      [4.2, -66],
      [6, -6],
    ],
    '#dcc8a6'
  );
  B.detail((P) => {
    for (const y of [-56, -44, -32, -20]) P.line(-2.4, y, 2.4, y, '#b39a6c', 1.2);
  });
}

/** A desert well under a small roof, its bucket hanging. */
function well(B: Brush): void {
  for (const x of [-13, 13]) {
    B.bar(
      [
        [x, -12],
        [x, -40],
      ],
      BARK,
      2.4
    );
  }
  B.shape(
    [
      [-20, -39],
      [0, -50],
      [20, -39],
    ],
    '#c8553d'
  );
  B.bar(
    [
      [0, -40],
      [0, -24],
    ],
    BARK,
    1
  );
  B.box(-3.5, -24, 7, 7, WOOD);
  B.box(-17, -14, 34, 14, '#cdb99a');
  B.detail((P) => {
    P.line(-17, -7, 17, -7, '#b39a6c', 1);
  });
}

function round(B: Brush, clock: number, k: number): void {
  const sway = Math.sin(clock / 1700 + k * 2.1) * 1.2;
  B.box(-3, -24, 6, 24, BARK);
  B.blob(
    [
      [-10 + sway * 0.5, -36, 14],
      [10 + sway * 0.5, -38, 15],
      [sway, -53, 16],
    ],
    LEAF
  );
  B.detail((P) => {
    P.circle(-4 + sway, -57, 7, LEAF_LIGHT);
    P.circle(9 + sway * 0.5, -41, 5, LEAF_LIGHT);
  });
}

function poplar(B: Brush, clock: number, k: number): void {
  const sway = Math.sin(clock / 1500 + k * 1.3) * 1;
  B.box(-2.5, -18, 5, 18, BARK);
  B.shape(
    [
      [-11, -24],
      [-12, -52],
      [-7 + sway, -78],
      [sway * 1.4, -90],
      [7 + sway, -78],
      [12, -52],
      [11, -24],
      [0, -16],
    ],
    '#5aa63c'
  );
  B.detail((P) => {
    P.line(-3 + sway, -76, -6, -36, LEAF_LIGHT, 2.4);
  });
}

function bush(B: Brush): void {
  B.blob(
    [
      [-12, -8, 9],
      [0, -12, 12],
      [13, -8, 9],
    ],
    LEAF
  );
  B.detail((P) => {
    P.circle(-3, -15, 5, LEAF_LIGHT);
  });
}

/** A pine as a plain shape, for a world whose sheet has none. */
function pine(B: Brush): void {
  B.shape(
    [
      [0, -96],
      [-10, -70],
      [-5, -70],
      [-17, -44],
      [-8, -44],
      [-24, -14],
      [-4, -14],
      [-4, 0],
      [4, 0],
      [4, -14],
      [24, -14],
      [8, -44],
      [17, -44],
      [5, -70],
      [10, -70],
    ],
    '#3f7a4a'
  );
}

function saguaro(B: Brush, _clock: number, k: number): void {
  const green = '#6f9a5a';
  const tall = 58 + (Math.abs(k) % 3) * 8;
  B.bar(
    [
      [0, 0],
      [0, -tall],
    ],
    green,
    10
  );
  B.bar(
    [
      [-3, -tall * 0.45],
      [-15, -tall * 0.45],
      [-15, -tall * 0.78],
    ],
    green,
    7
  );
  if (Math.abs(k) % 2 === 0) {
    B.bar(
      [
        [3, -tall * 0.32],
        [14, -tall * 0.32],
        [14, -tall * 0.6],
      ],
      green,
      6.5
    );
  }
}

function deadtree(B: Brush): void {
  const bark = '#7a6652';
  B.bar(
    [
      [0, 0],
      [1, -22],
      [-1, -42],
    ],
    bark,
    6
  );
  B.bar(
    [
      [1, -24],
      [-15, -44],
      [-21, -60],
    ],
    bark,
    3.6
  );
  B.bar(
    [
      [0, -34],
      [14, -54],
      [25, -61],
    ],
    bark,
    3.6
  );
  B.bar(
    [
      [-1, -42],
      [-3, -68],
    ],
    bark,
    3
  );
  B.bar(
    [
      [14, -54],
      [15, -70],
    ],
    bark,
    2.4
  );
}

function palm(B: Brush, clock: number, k: number): void {
  const sway = Math.sin(clock / 1900 + k * 1.7) * 1.5;
  const top: Pt = [-4 + sway, -72];
  B.bar(
    [
      [0, 0],
      [3, -24],
      [1, -50],
      top,
    ],
    '#a07850',
    6
  );
  const tips: Pt[] = [
    [-36, -6],
    [-30, 20],
    [-20, -24],
    [17, -25],
    [33, -7],
    [29, 19],
  ];
  for (const [dx, dy] of tips) {
    const tip: Pt = [top[0] + dx + sway, top[1] + dy];
    // A darker leaf under each, a little larger, stands in for the line round it.
    B.flat(
      [
        [top[0] - Math.sign(dx) * 2, top[1] + 1],
        [top[0] + dx * 0.45, top[1] + dy * 0.45 - 13.5],
        [tip[0] + Math.sign(dx) * 2.5, tip[1] + 1],
        [top[0] + dx * 0.5, top[1] + dy * 0.5 - 1.5],
      ],
      '#4f7d36'
    );
    B.flat(
      [
        top,
        [top[0] + dx * 0.45, top[1] + dy * 0.45 - 12],
        tip,
        [top[0] + dx * 0.5, top[1] + dy * 0.5 - 3],
      ],
      '#6fa24c'
    );
  }
  B.disc(top[0], top[1], 3.4, '#8a6a4a', 1);
}

/** Something standing by the road, with its width in its own units. `k` is its place in the row. */
export type Item = {
  w: number;
  /** How far below the far edge of the roadside it stands: a lamp stands at the kerb. */
  drop?: number;
  draw: (B: Brush, clock: number, k: number) => void;
};

const DRAWN: Readonly<Partial<Record<Roadside, Item>>> = {
  barn: { w: 70, draw: barn },
  windmill: { w: 84, draw: windmill },
  farmhouse: { w: 76, draw: farmhouse },
  hay: { w: 78, draw: hay },
  house: { w: 64, draw: house },
  terrace: { w: 118, draw: terrace },
  shop: { w: 78, draw: shop },
  bakery: { w: 90, draw: bakery },
  cafe: { w: 92, draw: cafe },
  flats: { w: 70, draw: flats },
  streetlamp: { w: 26, drop: 34, draw: streetlamp },
  busstop: { w: 72, drop: 31, draw: busstop },
  postbox: { w: 14, drop: 32, draw: postbox },
  planter: { w: 30, drop: 32, draw: planter },
  bench: { w: 40, drop: 34, draw: bench },
  bollards: { w: 44, drop: 36, draw: bollards },
  kiosk: { w: 50, drop: 30, draw: kiosk },
  cabin: { w: 70, draw: cabin },
  woodpile: { w: 34, draw: woodpile },
  signpost: { w: 34, draw: signpost },
  windpump: { w: 50, draw: windpump },
  boulders: { w: 56, draw: boulders },
  tent: { w: 70, draw: tent },
  obelisk: { w: 22, draw: obelisk },
  well: { w: 44, draw: well },
  round: { w: 46, draw: round },
  poplar: { w: 26, draw: poplar },
  bush: { w: 44, draw: bush },
  pine: { w: 50, draw: pine },
  saguaro: { w: 34, draw: saguaro },
  deadtree: { w: 50, draw: deadtree },
  palm: { w: 70, draw: palm },
};

/** A single thing from the world's sheet, standing on its foot, in the world's one colour where it has one. */
function fromSheet(scene: Scene, name: string, size = 1, drop = 0): Item | undefined {
  const thing = thingOf(scene.name, name);
  if (!thing) return undefined;
  const [, , w, h] = thing.box;
  const k = thing.unit * size;
  return {
    w: w * k,
    drop,
    draw: (B, clock, place) => {
      B.P.picture(scene.name, name, 0, 0, 0.5, 1 - thing.foot / h, k, k, {
        ...(scene.shade ? { fill: scene.shade } : {}),
        flip: place % 2 === 0,
        // A tree leans a degree or so in the wind in its own time; a lamp stands still.
        turn: name.startsWith('pine') ? Math.sin(clock / 1900 + place * 1.7) * 0.014 : 0,
      });
    },
  };
}

/** Several things standing together as one: pines in a clump with grass at their feet. */
function clump(parts: readonly (readonly [Item, number, number])[]): Item {
  let left = 0;
  let right = 0;
  for (const [item, dx, size] of parts) {
    left = Math.min(left, dx - (item.w * size) / 2);
    right = Math.max(right, dx + (item.w * size) / 2);
  }
  return {
    w: right - left,
    draw: (B, clock, k) => {
      parts.forEach(([item, dx, size], j) => {
        B.P.save();
        B.P.translate(dx, 0);
        B.P.scale(size);
        item.draw(B, clock, k + j);
        B.P.restore();
      });
    },
  };
}

/**
 * What a name in a world's list stands for there. `pines` is the world's own pines from its
 * sheet, alone, in twos and in threes, with the sheet's grasses and rocks at their feet.
 */
export function roadsideItems(scene: Scene, names: readonly Roadside[]): Item[] {
  const out: Item[] = [];
  for (const name of names) {
    if (name === 'sealamp') {
      const lamp = fromSheet(scene, 'lamp', 1, 40);
      if (lamp) out.push(lamp);
      continue;
    }
    if (name === 'pines') {
      const pines = thingsNamed(scene.name, 'pine').flatMap((n) => fromSheet(scene, n) ?? []);
      const low = [...thingsNamed(scene.name, 'grass'), ...thingsNamed(scene.name, 'rock')].flatMap((n) => fromSheet(scene, n) ?? []);
      const p = (j: number) => pines[j % pines.length];
      const l = (j: number) => low[j % Math.max(1, low.length)];
      const groups: (readonly [Item | undefined, number, number])[][] = [
        [[p(0), 0, 1], [l(0), 30, 1]],
        [[p(1), -26, 0.72], [p(2), 22, 1], [l(1), -4, 1]],
        [[p(3), 0, 0.9], [l(2), -34, 1]],
        [[p(2), -44, 0.66], [p(0), 0, 1.04], [p(1), 46, 0.78], [l(3), 22, 1]],
        [[p(1), -18, 0.94], [p(3), 26, 0.62], [l(4), 2, 1]],
      ];
      for (const group of groups) {
        const parts = group.flatMap(([item, dx, size]) => (item ? [[item, dx, size] as const] : []));
        if (parts.length) out.push(clump(parts));
      }
      continue;
    }
    if (name === 'pine') {
      const own = thingsNamed(scene.name, 'pine').flatMap((n) => fromSheet(scene, n, 0.62) ?? []);
      if (own.length) {
        out.push(...own);
        continue;
      }
    }
    const drawn = DRAWN[name];
    if (drawn) out.push(drawn);
  }
  return out;
}

// ---- The field in front of the road.

function star(cx: number, cy: number, outer: number, inner: number, turn = 0): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2 + turn;
    const r = i % 2 ? inner : outer;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

const PROPS: Readonly<Record<Prop, (B: Brush) => void>> = {
  stone: (B) => {
    B.shape(
      [
        [-9, 0],
        [-7, -6],
        [0, -9],
        [8, -5],
        [10, 0],
      ],
      STONE
    );
  },
  tuft: (B) => {
    for (const [x, y] of [
      [-6, -7],
      [-1, -11],
      [4, -8],
      [8, -5],
    ] as const)
      B.bar(
        [
          [x * 0.3, 0],
          [x, y],
        ],
        '#3f8a48',
        1.6
      );
  },
  flowers: (B) => {
    for (const [x, h, c] of [
      [-6, 9, CORAL],
      [0, 13, SUN],
      [6, 8, PAPER],
    ] as const) {
      B.bar(
        [
          [x * 0.4, 0],
          [x, -h],
        ],
        '#3f8a48',
        1.4
      );
      B.disc(x, -h, 2.6, c, 0.8);
    }
  },
  daisies: (B) => {
    for (const [x, y] of [
      [-7, -3],
      [0, -6],
      [7, -2],
    ] as const) {
      B.disc(x, y, 2.8, PAPER, 0.8);
      B.detail((P) => P.circle(x, y, 1, SUN));
    }
  },
  mushroom: (B) => {
    B.box(-2, -6, 4, 6, PAPER, 0.9);
    B.shape(
      [
        [-8, -6],
        [-6, -11],
        [0, -13.5],
        [6, -11],
        [8, -6],
      ],
      '#d9534b',
      0.9
    );
    B.detail((P) => {
      P.circle(-3, -9.5, 1.2, PAPER);
      P.circle(3, -9, 1, PAPER);
    });
  },
  shell: (B) => {
    B.shape(
      [
        [-6, 0],
        [-8, -5],
        [-4, -9],
        [4, -9],
        [8, -5],
        [6, 0],
      ],
      '#f6e9d8',
      0.9
    );
    B.detail((P) => {
      for (const x of [-4, 0, 4]) P.line(0, 0, x, -8, '#d9c3a6', 0.9);
    });
  },
  starfish: (B) => {
    B.flat(star(0, -5, 8, 3.4, 0.3), '#e9895f');
  },
  driftwood: (B) => {
    B.bar(
      [
        [-14, -2],
        [2, -4],
        [14, -3],
      ],
      '#a48a6a',
      4
    );
    B.bar(
      [
        [2, -4],
        [8, -11],
      ],
      '#a48a6a',
      2.4
    );
  },
  fern: (B) => {
    for (const [x, y] of [
      [-13, -5],
      [-8, -12],
      [0, -15],
      [8, -12],
      [13, -5],
    ] as const)
      B.bar(
        [
          [0, 0],
          [x * 0.6, y * 0.8],
          [x, y],
        ],
        '#4f8a4a',
        2
      );
  },
  drybush: (B) => {
    for (const [x, y] of [
      [-10, -6],
      [-5, -12],
      [2, -13],
      [8, -9],
      [11, -3],
    ] as const)
      B.bar(
        [
          [0, 0],
          [x * 0.5, y * 0.7],
          [x, y],
        ],
        '#b89468',
        1.2
      );
  },
  skull: (B) => {
    B.bar(
      [
        [-11, -13],
        [-7, -8],
        [-3, -8],
      ],
      '#efe6d6',
      1.8
    );
    B.bar(
      [
        [11, -13],
        [7, -8],
        [3, -8],
      ],
      '#efe6d6',
      1.8
    );
    B.shape(
      [
        [-5, -10],
        [5, -10],
        [3.5, -2],
        [1.5, 0],
        [-1.5, 0],
        [-3.5, -2],
      ],
      '#efe6d6',
      0.9
    );
  },
  jar: (B) => {
    B.shape(
      [
        [-4, 0],
        [-8, -7],
        [-6, -15],
        [-3, -18],
        [-3.5, -22],
        [3.5, -22],
        [3, -18],
        [6, -15],
        [8, -7],
        [4, 0],
      ],
      '#c8744a',
      0.9
    );
    B.detail((P) => P.line(-6.5, -11, 6.5, -11, '#f3e2c0', 1.6));
  },
  cactus: (B) => {
    B.oval(0, -8, 7, 8.5, '#6f9a5a', 0.9);
    B.detail((P) => {
      P.line(0, -15, 0, -1, '#56803f', 1);
      P.circle(1, -17, 2.2, '#ee8c7a');
    });
  },
  log: (B) => {
    B.box(-14, -8, 26, 8, '#9a6f4e', 0.9);
    B.oval(12, -4, 3, 4, WOOD, 0.9);
  },
};

export function drawProp(B: Brush, prop: Prop): void {
  PROPS[prop](B);
}

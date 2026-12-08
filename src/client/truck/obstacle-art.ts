import { OBSTACLES, type ObstacleKind } from '../../shared/obstacles';
import type { Vec } from './core';
import type { Painter } from './painter';

const INK = '#17132b';

/**
 * Where the road is on screen. `x` and `y` take a distance along the road in road units and give
 * the point on its surface; `k` is pixels per road unit; `floor` is how high the truck's floor
 * rides above the road, in pixels, which overhead obstacles measure their clearance from.
 */
export type RoadView = { x: (u: number) => number; y: (u: number) => number; k: number; floor: number; x0: number; x1: number };

/** The surface of the road from `a` to `b`, `step` road units apart, raised by `lift` pixels. */
function along(v: RoadView, a: number, b: number, step: number, lift = 0): Vec[] {
  const pts: Vec[] = [];
  for (let u = a; u < b; u += step) pts.push({ x: v.x(u), y: v.y(u) - lift });
  pts.push({ x: v.x(b), y: v.y(b) - lift });
  return pts;
}

/** Alternating stripes along the road surface. */
function stripes(P: Painter, v: RoadView, a: number, b: number, step: number, width: number, one: string, two: string, lift = 0): void {
  const pts = along(v, a, b, step, lift);
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1];
    const q = pts[i];
    if (p && q) P.line(p.x, p.y, q.x, q.y, i % 2 ? one : two, width);
  }
}

/** Where the underside of an overhead obstacle is, on screen, above the road at `u`. */
const underside = (v: RoadView, u: number, clearance: number) => v.y(u) - v.floor - clearance * v.k;

/**
 * Draws the obstacles of a player's road that are in view. The back layer is everything beside
 * and on the road, drawn behind the truck; the front layer is what hangs over the road and
 * the wind, drawn over the load so a piece that hits them is seen to.
 */
export function drawObstacles(P: Painter, v: RoadView, list: readonly (readonly [ObstacleKind, number])[], layer: 'back' | 'front', time: number, gustOn: boolean): void {
  for (const [kind, at] of list) {
    const def = OBSTACLES[kind];
    const x = v.x(at);
    const x2 = v.x(at + def.length);
    if (x2 < v.x0 - 120 || x > v.x1 + 120) continue;
    if (layer === 'back') back(P, v, kind, at);
    else front(P, v, kind, at, time, gustOn);
  }
}

function back(P: Painter, v: RoadView, kind: ObstacleKind, at: number): void {
  const k = v.k;
  const mid = at + OBSTACLES[kind].length / 2;
  const mx = v.x(mid);
  const my = v.y(mid);
  switch (kind) {
    case 'speedbump':
      stripes(P, v, at + 4, at + 56, 7, 5 * k, '#f4c430', INK, 1 * k);
      break;
    case 'pothole':
      P.ellipse(mx, my + 3 * k, 22 * k, 5 * k, '#3c3442');
      P.ellipse(mx, my + 2 * k, 16 * k, 3 * k, '#272130');
      break;
    case 'log': {
      const y = v.y(at + 25) + 9 * k;
      P.ellipse(mx, y, 16 * k, 12 * k, '#9a6a3c', INK, 2 * k);
      P.ellipse(mx, y, 7 * k, 5 * k, '#d3a46b', INK, 1.2 * k);
      break;
    }
    case 'rock':
      P.poly(
        [
          { x: v.x(at + 2), y: v.y(at + 2) + 3 * k },
          { x: v.x(at + 12), y: v.y(at + 12) - 5 * k },
          { x: v.x(at + 30), y: v.y(at + 30) - 7 * k },
          { x: v.x(at + 52), y: v.y(at + 52) - 5 * k },
          { x: v.x(at + 78), y: v.y(at + 78) + 3 * k },
        ],
        '#a3a8ad',
        INK,
        2 * k
      );
      P.line(v.x(at + 22), v.y(at + 22), v.x(at + 34), v.y(at + 34) - 3 * k, '#d8dce0', 2 * k);
      break;
    case 'rails':
      for (const u of [at + 27, at + 63]) P.rect(v.x(u) - 5 * k, v.y(u) - 2 * k, 10 * k, 6 * k, '#5d5f66');
      crossing(P, v.x(at + 92), v.y(at + 92), k);
      break;
    case 'cattle':
      for (let u = at + 4; u < at + 138; u += 8) P.line(v.x(u), v.y(u) - 2 * k, v.x(u), v.y(u) + 4 * k, '#4c4f57', 2.5 * k);
      P.polyline(along(v, at, at + 140, 5, -4 * k), 2 * k, '#4c4f57');
      break;
    case 'roots':
      P.polyline(along(v, at, at + 170, 5, 1 * k), 4 * k, '#7d5634');
      P.line(v.x(at + 80), v.y(at + 80), v.x(at + 66), v.y(at + 66) + 10 * k, '#7d5634', 3 * k);
      P.line(v.x(at + 145), v.y(at + 145), v.x(at + 158), v.y(at + 158) + 8 * k, '#7d5634', 3 * k);
      break;
    case 'kerb':
      stripes(P, v, at + 6, at + 194, 12, 5 * k, '#e0e3e6', '#d0473a', 1 * k);
      break;
    case 'steps':
      P.polyline(along(v, at, at + 320, 4, 1 * k), 5 * k, '#c9c0b0');
      break;
    case 'ditch':
      P.polyline(along(v, at + 30, at + 120, 5, -2 * k), 6 * k, '#6d5033');
      warning(P, v.x(at - 10), v.y(at - 10), k, '#f4c430');
      break;
    case 'ramp': {
      P.polyline(along(v, at, at + 160, 5, 2 * k), 6 * k, '#c08a52');
      const ground = v.y(at);
      for (const u of [at + 70, at + 115, at + 155]) P.line(v.x(u), v.y(u), v.x(u), Math.max(ground, v.y(u)), '#8a5d33', 4 * k);
      break;
    }
    case 'humpback': {
      const rail = along(v, at + 10, at + 290, 6, 16 * k);
      P.polyline(rail, 3 * k, '#8c8378');
      for (let u = at + 20; u <= at + 280; u += 26) P.line(v.x(u), v.y(u), v.x(u), v.y(u) - 16 * k, '#8c8378', 3 * k);
      break;
    }
    case 'stopsign': {
      const x = v.x(at + 30);
      const y = v.y(at + 30);
      P.line(x, y, x, y - 70 * k, '#6b6f74', 4 * k);
      const r = 16 * k;
      const pts = Array.from({ length: 8 }, (_, i) => ({ x: x + Math.cos(Math.PI / 8 + (i * Math.PI) / 4) * r, y: y - 82 * k + Math.sin(Math.PI / 8 + (i * Math.PI) / 4) * r }));
      P.poly(pts, '#d63b30', '#ffffff', 2 * k);
      P.text('STOP', x, y - 78 * k, 9 * k, '#ffffff', 'center');
      break;
    }
    case 'mud':
      for (let u = at + 20; u < at + 250; u += 34) P.ellipse(v.x(u), v.y(u) + 1 * k, 20 * k, 4 * k, '#7a5532');
      break;
    case 'ice':
      P.polyline(along(v, at + 10, at + 250, 6, 1 * k), 5 * k, '#bfe8f5');
      for (let u = at + 30; u < at + 240; u += 50) P.line(v.x(u), v.y(u) - 1 * k, v.x(u + 10), v.y(u + 10) - 1 * k, '#ffffff', 2 * k);
      break;
    case 'roadworks':
      for (let u = at + 20; u <= at + 280; u += 52) cone(P, v.x(u), v.y(u), k);
      warning(P, v.x(at - 10), v.y(at - 10), k, '#f28a2e');
      break;
    case 'gust': {
      const y = v.y(at);
      P.line(v.x(at), y, v.x(at), y - 90 * k, '#6b6f74', 3 * k);
      P.poly([{ x: v.x(at), y: y - 90 * k }, { x: v.x(at) + 30 * k, y: y - 86 * k }, { x: v.x(at) + 30 * k, y: y - 80 * k }, { x: v.x(at), y: y - 76 * k }], '#f28a2e', INK, 1.5 * k);
      break;
    }
    case 'branch': {
      // The tree stands on the far side of the road; its branch reaches over it (front layer).
      const top = underside(v, mid, 135);
      const tx = mx + 38 * k;
      // A trunk that narrows as it rises, with a root flare at the ground and a line of bark.
      P.poly([
        { x: tx - 13 * k, y: my }, { x: tx - 8 * k, y: my - 10 * k }, { x: tx - 6 * k, y: top - 40 * k },
        { x: tx + 6 * k, y: top - 40 * k }, { x: tx + 8 * k, y: my - 10 * k }, { x: tx + 13 * k, y: my },
      ], BARK, INK, 2 * k);
      P.line(tx + 2 * k, my - 14 * k, tx + 1 * k, top - 30 * k, BARK_DARK, 2 * k);
      leaves(P, tx, top - 58 * k, k, [[0, 0, 30], [-24, 10, 20], [24, 8, 22], [-12, -20, 20], [14, -22, 19]]);
      break;
    }
    case 'heightbar': {
      const top = underside(v, mid, 160) - 14 * k;
      P.line(mx + 18 * k, my, mx + 18 * k, top, '#6b6f74', 5 * k);
      P.line(mx - 6 * k, top, mx + 18 * k, top, '#6b6f74', 5 * k);
      break;
    }
    case 'lowbridge': {
      const top = underside(v, mid, 110);
      // A pier behind the road holds the bridge up.
      P.rect(mx - 22 * k, top, 44 * k, my - top, '#9b8e7c');
      P.strokeRect(mx - 22 * k, top, 44 * k, my - top, INK, 1.5 * k);
      break;
    }
  }
}

function front(P: Painter, v: RoadView, kind: ObstacleKind, at: number, time: number, gustOn: boolean): void {
  const k = v.k;
  const def = OBSTACLES[kind];
  const mid = at + def.length / 2;
  const mx = v.x(mid);
  const o = def.overhead;
  if (o) {
    const bottom = underside(v, mid, o.clearance);
    const w = o.w * k;
    const h = o.h * k;
    if (kind === 'branch') {
      // The branch from the trunk to its tip, thick where it leaves the tree, with leaves along it.
      // Its underside is the height a stack hits it at.
      const root = mx + w / 2 + 6 * k;
      const tip = mx - w / 2 - 8 * k;
      P.poly([
        { x: root, y: bottom - h - 2 * k }, { x: mx, y: bottom - h + 1 * k }, { x: tip, y: bottom - h * 0.55 },
        { x: tip, y: bottom - h * 0.25 }, { x: mx, y: bottom }, { x: root, y: bottom + 2 * k },
      ], BARK, INK, 2 * k);
      P.line(mx - 10 * k, bottom - h * 0.5, mx - 22 * k, bottom - h - 10 * k, BARK, 3 * k);
      leaves(P, mx - 24 * k, bottom - h - 12 * k, k, [[0, 0, 11], [-12, 4, 8], [9, 3, 8]]);
      leaves(P, tip + 2 * k, bottom - h * 0.6, k, [[0, 0, 9], [-8, 5, 7]]);
      leaves(P, mx + 16 * k, bottom - h - 4 * k, k, [[0, 0, 8], [9, 2, 6]]);
    } else if (kind === 'heightbar') {
      P.rect(mx - w / 2, bottom - h, w, h, '#ffffff', 2 * k);
      P.rect(mx - w / 2, bottom - h, w / 2, h, '#d0473a', 2 * k);
      P.strokeRect(mx - w / 2, bottom - h, w, h, INK, 1.5 * k);
    } else {
      P.rect(mx - w / 2, bottom - h, w, h, '#b7a891');
      P.strokeRect(mx - w / 2, bottom - h, w, h, INK, 2 * k);
      P.line(mx - w / 2, bottom - h - 6 * k, mx + w / 2, bottom - h - 6 * k, '#8c8378', 3 * k);
      P.text('LOW BRIDGE', mx, bottom - h * 0.35, 10 * k, INK, 'center');
    }
    return;
  }
  if (kind === 'gust' && gustOn) {
    // Streaks of wind blowing back over the truck.
    const y = v.y(mid) - v.floor;
    P.alpha = 0.7;
    for (let i = 0; i < 6; i++) {
      const sx = mx + 200 * k - ((time * 9 + i * 73) % 400) * k;
      const sy = y - (90 + ((i * 29) % 4) * 22) * k;
      P.line(sx, sy, sx + 40 * k, sy, '#ffffff', 2.4 * k);
    }
    P.alpha = 1;
  }
}

const BARK = '#7d5634';
const BARK_DARK = '#5e3f24';
const LEAF = '#5c9e50';
const LEAF_LIGHT = '#82c069';

/**
 * A clump of leaves: overlapping round blobs inside one ink line, `[x, y, r]` each in road units
 * from (x, y), with a lighter top on each.
 */
function leaves(P: Painter, x: number, y: number, k: number, blobs: readonly (readonly [number, number, number])[]): void {
  for (const [dx, dy, r] of blobs) P.circle(x + dx * k, y + dy * k, (r + 2) * k, INK);
  for (const [dx, dy, r] of blobs) P.circle(x + dx * k, y + dy * k, r * k, LEAF);
  for (const [dx, dy, r] of blobs) P.circle(x + (dx - r * 0.25) * k, y + (dy - r * 0.3) * k, r * 0.55 * k, LEAF_LIGHT);
}

/** A railway crossing sign: a post and a white cross. */
function crossing(P: Painter, x: number, y: number, k: number): void {
  P.line(x, y, x, y - 70 * k, '#6b6f74', 4 * k);
  P.line(x - 16 * k, y - 86 * k, x + 16 * k, y - 62 * k, '#d0473a', 7 * k);
  P.line(x - 16 * k, y - 62 * k, x + 16 * k, y - 86 * k, '#d0473a', 7 * k);
  P.line(x - 15 * k, y - 85 * k, x + 15 * k, y - 63 * k, '#ffffff', 4 * k);
  P.line(x - 15 * k, y - 63 * k, x + 15 * k, y - 85 * k, '#ffffff', 4 * k);
}

/** A diamond warning sign on a post. */
function warning(P: Painter, x: number, y: number, k: number, fill: string): void {
  P.line(x, y, x, y - 60 * k, '#6b6f74', 4 * k);
  P.poly([{ x, y: y - 88 * k }, { x: x + 14 * k, y: y - 74 * k }, { x, y: y - 60 * k }, { x: x - 14 * k, y: y - 74 * k }], fill, INK, 2 * k);
  P.text('!', x, y - 69 * k, 14 * k, INK, 'center');
}

/** A traffic cone. */
function cone(P: Painter, x: number, y: number, k: number): void {
  P.poly([{ x: x - 9 * k, y }, { x: x - 3 * k, y: y - 24 * k }, { x: x + 3 * k, y: y - 24 * k }, { x: x + 9 * k, y }], '#f28a2e', INK, 1.5 * k);
  P.line(x - 6 * k, y - 10 * k, x + 6 * k, y - 10 * k, '#ffffff', 3 * k);
}

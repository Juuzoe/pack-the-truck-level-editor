import { CUSTOM_LIMITS, PLACES, customLevel, obstacleSpot, type CustomRoute, type CustomSpec } from '../../shared/custom';
import { OBSTACLES, OBSTACLE_KINDS, type ObstacleKind } from '../../shared/obstacles';
import { profileHeight } from './road';

const INK = '#17132b';
const SVG = 'http://www.w3.org/2000/svg';

/** A small picture of each obstacle, 32 by 24, standing on a road at the bottom. */
export function obstacleIcon(kind: ObstacleKind): string {
  const road = '<path d="M1 21H31" stroke="#5b5b71" stroke-width="3" stroke-linecap="round"/>';
  const s = `stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"`;
  switch (kind) {
    case 'speedbump':
      return `${road}<path d="M8 21Q16 11 24 21Z" fill="#f4c430" ${s}/><path d="M12 17l2 3M17 15l2 4" stroke="${INK}" stroke-width="2"/>`;
    case 'pothole':
      return `<path d="M1 21H9Q16 27 23 21H31" fill="none" stroke="#5b5b71" stroke-width="3" stroke-linecap="round"/><ellipse cx="16" cy="22.5" rx="5" ry="1.6" fill="#272130"/>`;
    case 'log':
      return `${road}<ellipse cx="16" cy="15" rx="8" ry="6" fill="#9a6a3c" ${s}/><ellipse cx="16" cy="15" rx="3.5" ry="2.6" fill="#d3a46b" ${s}/>`;
    case 'rock':
      return `${road}<path d="M6 21L9 12L16 8L23 11L27 21Z" fill="#a3a8ad" ${s}/><path d="M13 12l4-1" stroke="#fff" stroke-width="1.5"/>`;
    case 'rails':
      return `${road}<rect x="7" y="17" width="5" height="4" fill="#5d5f66"/><rect x="18" y="17" width="5" height="4" fill="#5d5f66"/><path d="M24 4l6 8M30 4l-6 8" stroke="#d0473a" stroke-width="3"/><path d="M27 8V21" stroke="#6b6f74" stroke-width="2"/>`;
    case 'cattle':
      return `${road}<path d="M6 17H26M8 15V22M12 15V22M16 15V22M20 15V22M24 15V22" stroke="#4c4f57" stroke-width="2"/>`;
    case 'roots':
      return `${road}<path d="M3 20Q6 15 9 20Q14 12 19 20Q23 16 27 20" fill="none" stroke="#7d5634" stroke-width="3" stroke-linecap="round"/>`;
    case 'kerb':
      return `<path d="M1 21H8V16H24V21H31" fill="none" stroke="#5b5b71" stroke-width="3" stroke-linejoin="round"/><path d="M9 15H13M17 15H21" stroke="#d0473a" stroke-width="2.5"/>`;
    case 'steps':
      return `<path d="M1 21H5V18H9V15H13V12H19V15H23V18H27V21H31" fill="none" stroke="#5b5b71" stroke-width="3" stroke-linejoin="round"/>`;
    case 'ditch':
      return `<path d="M1 14H6Q16 30 26 14H31" fill="none" stroke="#5b5b71" stroke-width="3" stroke-linecap="round"/><path d="M11 19Q16 23 21 19" fill="none" stroke="#6d5033" stroke-width="2.5"/>`;
    case 'ramp':
      return `${road}<path d="M4 21L24 9V21Z" fill="#c08a52" ${s}/><path d="M17 13V21M21 11V21" stroke="#8a5d33" stroke-width="1.5"/>`;
    case 'humpback':
      return `<path d="M1 21Q16 3 31 21" fill="none" stroke="#5b5b71" stroke-width="3" stroke-linecap="round"/><path d="M5 14Q16 0 27 14" fill="none" stroke="#8c8378" stroke-width="1.5"/><path d="M9 15V10M16 12V6M23 15V10" stroke="#8c8378" stroke-width="1.5"/>`;
    case 'stopsign':
      return `${road}<path d="M16 21V13" stroke="#6b6f74" stroke-width="2"/><path d="M13 2H19L23 6V11L19 15H13L9 11V6Z" fill="#d63b30" stroke="#fff" stroke-width="1.2"/><path d="M12 8.5H20" stroke="#fff" stroke-width="2"/>`;
    case 'mud':
      return `${road}<ellipse cx="11" cy="20" rx="7" ry="2.5" fill="#7a5532"/><ellipse cx="22" cy="20.5" rx="6" ry="2" fill="#7a5532"/><circle cx="16" cy="15" r="1.5" fill="#7a5532"/>`;
    case 'ice':
      return `${road}<path d="M4 19H28" stroke="#bfe8f5" stroke-width="4" stroke-linecap="round"/><path d="M8 18.5H12M19 18.5H23" stroke="#fff" stroke-width="1.5"/><path d="M16 6V14M12 8L20 12M20 8L12 12" stroke="#7cc6e0" stroke-width="1.5"/>`;
    case 'roadworks':
      return `${road}<path d="M10 20L14 6H18L22 20Z" fill="#f28a2e" ${s}/><path d="M12.5 14H19.5" stroke="#fff" stroke-width="2"/>`;
    case 'gust':
      return `${road}<path d="M6 21V4" stroke="#6b6f74" stroke-width="2"/><path d="M6 4L20 6V10L6 11Z" fill="#f28a2e" ${s}/><path d="M18 14H29M14 17H25" stroke="#7cc6e0" stroke-width="2" stroke-linecap="round"/>`;
    case 'branch':
      return `${road}<path d="M25 21V6" stroke="#7d5634" stroke-width="3"/><circle cx="25" cy="5" r="5" fill="#5f9e55"/><path d="M25 9H6" stroke="#7d5634" stroke-width="3" stroke-linecap="round"/><circle cx="8" cy="7" r="3" fill="#6fb35f"/><circle cx="14" cy="7" r="3" fill="#6fb35f"/>`;
    case 'heightbar':
      return `${road}<path d="M26 21V4H5" stroke="#6b6f74" stroke-width="2" fill="none"/><rect x="5" y="5" width="16" height="4" fill="#fff" ${s}/><path d="M5 7H9M13 7H17" stroke="#d0473a" stroke-width="4"/>`;
    case 'lowbridge':
      return `${road}<rect x="12" y="11" width="8" height="10" fill="#9b8e7c" ${s}/><rect x="2" y="5" width="28" height="7" fill="#b7a891" ${s}/>`;
  }
}

/** The editor's road map and the obstacles on it, as one section that keeps its state across redraws. */
export type RoadMap = { element: HTMLElement; redraw: () => void };

/**
 * Builds the obstacle section of the level editor: a palette of the 20 obstacles, a side view of
 * the whole road that can be scrolled or fitted to the width, and the controls for the selected
 * obstacle. A tap on the road puts the chosen obstacle there and a tap on an obstacle selects it.
 * `changed` is called after each edit of `spec.obstacles`.
 */
export function createRoadMap(spec: () => CustomSpec, changed: () => void): RoadMap {
  let chosen: ObstacleKind = 'speedbump';
  let selected: number | null = null;
  let cursor: number | null = null;
  let whole = false;

  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = ''): HTMLElementTagNameMap[K] => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const button = (text: string, onClick: () => void): HTMLButtonElement => {
    const b = make('button', text);
    b.type = 'button';
    b.onclick = onClick;
    return b;
  };

  const element = make('section', '', 'custom-section road-map');
  const heading = make('h3');
  const palette = make('div', '', 'obstacle-palette');
  palette.setAttribute('role', 'group');
  palette.setAttribute('aria-label', 'Obstacle to put on the road');
  const does = make('p', '', 'obstacle-does');
  const zoom = button('Show the whole road', () => {
    whole = !whole;
    redraw();
  });
  zoom.className = 'map-zoom';
  const frame = make('div', '', 'map-frame');
  frame.tabIndex = 0;
  frame.setAttribute('role', 'group');
  frame.setAttribute('aria-label', 'Road map');
  const help = make('p', 'Tap the road to put the chosen obstacle there, or tap an obstacle to select it. With the keyboard, the arrow keys move the marker or the selected obstacle, Enter puts an obstacle at the marker, the [ and ] keys select obstacles, and Delete removes the selected one.', 'map-help');
  help.id = 'map-help';
  frame.setAttribute('aria-describedby', 'map-help');
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('role', 'img');
  frame.append(svg);
  const status = make('p', '', 'map-status');
  status.setAttribute('aria-live', 'polite');
  const tools = make('div', '', 'custom-row map-tools');
  element.append(heading, palette, does, zoom, frame, help, status, tools);

  for (const kind of OBSTACLE_KINDS) {
    const b = button('', () => {
      chosen = kind;
      selected = null;
      redraw();
    });
    b.dataset.kind = kind;
    b.innerHTML = `<svg viewBox="0 0 32 24" aria-hidden="true">${obstacleIcon(kind)}</svg>`;
    b.append(make('span', OBSTACLES[kind].label));
    palette.append(b);
  }

  /** The road as it is now, or null while the draft can't be built. */
  const routeNow = (): CustomRoute | null => {
    try {
      return customLevel(spec()).route;
    } catch {
      return null;
    }
  };
  const list = () => (spec().obstacles ??= []);
  const middleOf = (route: CustomRoute, i: number): number => {
    const [kind, at] = route.obstacles[i] ?? ['speedbump', 0];
    return at + OBSTACLES[kind].length / 2;
  };
  /** Indexes of the obstacles in the order the truck meets them. */
  const inRoadOrder = (route: CustomRoute): number[] => route.obstacles.map((_, i) => i).sort((a, b) => middleOf(route, a) - middleOf(route, b));
  const partName = (part: number) => `part ${part + 1}`;

  /** Puts the chosen obstacle with its middle at `x`, on the nearest part of the road. */
  function place(x: number): void {
    const route = routeNow();
    if (!route) return;
    const all = list();
    if (all.length >= CUSTOM_LIMITS.obstacles) {
      status.textContent = `A road has ${CUSTOM_LIMITS.obstacles} obstacles at most. Remove one to put another on.`;
      return;
    }
    all.push({ kind: chosen, ...obstacleSpot(route.parts, x) });
    selected = all.length - 1;
    cursor = x;
    changed();
    const now = routeNow();
    const o = all[selected];
    status.textContent = o && now ? `${OBSTACLES[o.kind].label} put on ${partName(o.part)}.` : '';
    reveal(now ? middleOf(now, selected) : x);
  }

  /** Moves the selected obstacle along the road by `by` road units. */
  function shift(by: number): void {
    const route = routeNow();
    const all = list();
    const o = selected === null ? undefined : all[selected];
    if (!route || selected === null || !o) return;
    all[selected] = { kind: o.kind, ...obstacleSpot(route.parts, middleOf(route, selected) + by) };
    changed();
    const now = routeNow();
    if (now) reveal(middleOf(now, selected));
  }

  function remove(): void {
    if (selected === null) return;
    const all = list();
    const gone = all[selected];
    all.splice(selected, 1);
    selected = null;
    changed();
    if (gone) status.textContent = `The ${OBSTACLES[gone.kind].label.toLowerCase()} was taken off the road.`;
  }

  /** Selects the next (or previous) obstacle along the road. */
  function step(dir: 1 | -1): void {
    const route = routeNow();
    if (!route || !route.obstacles.length) return;
    const order = inRoadOrder(route);
    const at = selected === null ? -1 : order.indexOf(selected);
    const next = order[at === -1 ? (dir > 0 ? 0 : order.length - 1) : (at + dir + order.length) % order.length];
    if (next === undefined) return;
    selected = next;
    redraw();
    reveal(middleOf(route, next));
  }

  // Pixels per road unit, and the margin, of the last drawing.
  let scale = 0.32;
  const PAD = 24;
  const HEIGHT = 220;
  const BASE = 160;
  const LIFT = 0.55;

  /** Scrolls the close-up so the road at `x` is in view. */
  function reveal(x: number): void {
    if (whole) return;
    const px = PAD + x * scale;
    if (px < frame.scrollLeft + 40 || px > frame.scrollLeft + frame.clientWidth - 40) frame.scrollLeft = px - frame.clientWidth / 2;
  }

  frame.addEventListener('keydown', (e) => {
    const route = routeNow();
    if (!route) return;
    const by = e.shiftKey ? 10 : 40;
    const first = route.parts[0] ?? [520, 920];
    const move = (dx: number) => {
      if (selected !== null) shift(dx);
      else {
        cursor = Math.min(route.length - 200, Math.max(first[0], (cursor ?? (first[0] + first[1]) / 2) + dx));
        redraw();
        reveal(cursor);
      }
    };
    if (e.key === 'ArrowRight') move(by);
    else if (e.key === 'ArrowLeft') move(-by);
    else if (e.key === 'Enter' || e.key === ' ') place(cursor ?? (first[0] + first[1]) / 2);
    else if (e.key === ']') step(1);
    else if (e.key === '[') step(-1);
    else if ((e.key === 'Delete' || e.key === 'Backspace') && selected !== null) remove();
    else if (e.key === 'Escape' && selected !== null) {
      // Escape lets go of the obstacle; only a second one closes the editor.
      e.stopPropagation();
      selected = null;
      redraw();
    } else return;
    e.preventDefault();
  });
  frame.addEventListener('focus', () => {
    if (cursor === null) {
      const first = routeNow()?.parts[0];
      if (first) cursor = (first[0] + first[1]) / 2;
      redraw();
    }
  });

  // A tap, not a drag that scrolls the map.
  let downAt: { x: number; y: number } | null = null;
  svg.addEventListener('pointerdown', (e) => {
    downAt = { x: e.clientX, y: e.clientY };
  });
  svg.addEventListener('pointercancel', () => {
    downAt = null;
  });
  svg.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8) return;
    downAt = null;
    const route = routeNow();
    if (!route) return;
    const box = svg.getBoundingClientRect();
    const px = e.clientX - box.left;
    const py = e.clientY - box.top;
    // The nearest obstacle picture within reach of the tap.
    let hit: number | null = null;
    let near = 22;
    route.obstacles.forEach((_, i) => {
      const spot = iconSpot(route, i);
      const d = Math.hypot(spot.x - px, spot.y - 12 - py);
      if (d < near) {
        near = d;
        hit = i;
      }
    });
    if (hit !== null) {
      selected = hit;
      cursor = middleOf(route, hit);
      redraw();
      return;
    }
    place((px - PAD) / scale);
  });

  const roadY = (route: CustomRoute, x: number) => BASE + profileHeight(route, x) * LIFT;
  /** Where an obstacle's picture stands: on the road, or for one over the road, up in the air. */
  function iconSpot(route: CustomRoute, i: number): { x: number; y: number } {
    const [kind, at] = route.obstacles[i] ?? ['speedbump', 0];
    const def = OBSTACLES[kind];
    let top = Infinity;
    for (let u = at; u <= at + def.length; u += 10) top = Math.min(top, roadY(route, u));
    return { x: PAD + (at + def.length / 2) * scale, y: (def.overhead ? top - 34 : top) - 2 };
  }

  function redraw(): void {
    const s = spec();
    const route = routeNow();
    const all = s.obstacles ?? [];
    if (selected !== null && !all[selected]) selected = null;
    heading.textContent = `Obstacles, ${all.length} of ${CUSTOM_LIMITS.obstacles}`;
    for (const b of palette.querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.kind === chosen));
    does.textContent = `${OBSTACLES[chosen].label}: ${OBSTACLES[chosen].does}`;
    zoom.textContent = whole ? 'Show a close-up' : 'Show the whole road';
    if (!route) {
      svg.replaceChildren();
      return;
    }
    const L = route.length;
    const room = Math.max(280, (frame.clientWidth || 600) - 4);
    scale = whole ? (room - PAD * 2) / L : 0.32;
    const width = Math.round(PAD * 2 + L * scale);
    svg.setAttribute('viewBox', `0 0 ${width} ${HEIGHT}`);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(HEIGHT));
    const X = (x: number) => PAD + x * scale;
    const stepU = Math.max(3, 2 / scale);
    const pts: string[] = [];
    for (let u = 0; u <= L; u += stepU) pts.push(`${X(u).toFixed(1)},${roadY(route, u).toFixed(1)}`);
    pts.push(`${X(L).toFixed(1)},${roadY(route, L).toFixed(1)}`);
    const line = pts.join(' ');

    const parts = route.parts
      .map(([a, b], i) => `<path d="M${X(a)} ${HEIGHT - 4}V${HEIGHT - 14}M${X(b)} ${HEIGHT - 4}V${HEIGHT - 14}" stroke="#2f6b55" stroke-width="2"/><text x="${(X(a) + X(b)) / 2}" y="${HEIGHT - 6}" text-anchor="middle" font-size="12" font-weight="700" fill="${INK}">Part ${i + 1}</text>`)
      .join('');
    const { job } = customLevel(s);
    const stops = (job.stops ?? [])
      .map((stop, i) => {
        const x = X(stop.at);
        const y = roadY(route, stop.at);
        const name = PLACES[s.stops[i]?.place ?? '']?.name.replace(/^the /, '') ?? 'stop';
        return `<path d="M${x} ${y}V${y - 40}" stroke="${INK}" stroke-width="2"/><path d="M${x} ${y - 40}h18l-5 6 5 6h-18z" fill="#8ebbd2" stroke="${INK}" stroke-width="1.5"/><text x="${x}" y="${y - 46}" text-anchor="middle" font-size="12" font-weight="700" fill="${INK}">${name[0]?.toUpperCase() ?? ''}${name.slice(1)}</text>`;
      })
      .join('');
    const icons = route.obstacles
      .map(([kind, at], i) => {
        const def = OBSTACLES[kind];
        const spot = iconSpot(route, i);
        const k = whole ? 0.8 : 1;
        const band = `<path d="M${X(at)} ${BASE + 27}H${X(at + def.length)}" stroke="${i === selected ? '#2f6f93' : '#c9a463'}" stroke-width="4" stroke-linecap="round"/>`;
        const ring = i === selected ? `<rect x="${spot.x - 20}" y="${spot.y - 26}" width="40" height="30" rx="8" fill="#fff" fill-opacity="0.7" stroke="#2f6f93" stroke-width="3"/>` : '';
        return `${band}${ring}<g transform="translate(${spot.x - 16 * k} ${spot.y - 24 * k}) scale(${k})">${obstacleIcon(kind)}</g>`;
      })
      .join('');
    const mark =
      cursor !== null && document.activeElement === frame && selected === null
        ? `<path d="M${X(cursor)} 18V${HEIGHT - 20}" stroke="${INK}" stroke-width="2" stroke-dasharray="5 4"/><text x="${X(cursor)}" y="14" text-anchor="middle" font-size="12" font-weight="700" fill="${INK}">Marker</text>`
        : '';
    svg.innerHTML = `<rect width="${width}" height="${HEIGHT}" fill="#cfeef8"/>
      <rect y="${BASE + 20}" width="${width}" height="${HEIGHT - BASE - 20}" fill="#a9d6a0"/>
      ${parts}
      <polyline points="${line}" fill="none" stroke="#fff2cf" stroke-width="12" stroke-linejoin="round"/>
      <polyline points="${line}" fill="none" stroke="#5b5b71" stroke-width="7" stroke-linejoin="round"/>
      <text x="${X(0) + 4}" y="${BASE + 42}" font-size="12" font-weight="700" fill="${INK}">Start</text>
      <text x="${X(L) - 4}" y="${BASE + 42}" text-anchor="end" font-size="12" font-weight="700" fill="${INK}">Depot</text>
      ${stops}${icons}${mark}`;
    const order = inRoadOrder(route);
    svg.setAttribute(
      'aria-label',
      order.length
        ? `The road from the start to the depot, with ${order.map((i) => `${OBSTACLES[route.obstacles[i]?.[0] ?? 'speedbump'].says} on ${partName(all[i]?.part ?? 0)}`).join(', ')}.`
        : 'The road from the start to the depot, with no obstacles yet.'
    );

    tools.replaceChildren();
    const picked = selected === null ? undefined : all[selected];
    if (picked) {
      status.textContent ||= `Selected: the ${OBSTACLES[picked.kind].label.toLowerCase()} on ${partName(picked.part)}.`;
      tools.append(
        button('Move back', () => shift(-40)),
        button('Move ahead', () => shift(40)),
        button('Remove this obstacle', remove)
      );
    }
    if (all.length) {
      tools.append(
        button('Remove all obstacles', () => {
          s.obstacles = [];
          selected = null;
          changed();
          status.textContent = 'All obstacles were taken off the road.';
        })
      );
    }
    if (!picked && !status.textContent) status.textContent = `Tap the road to put a ${OBSTACLES[chosen].label.toLowerCase()} there.`;
  }

  // A new message for each change: the old one would otherwise stay up.
  const clearStatus = () => {
    status.textContent = '';
  };
  element.addEventListener('pointerdown', clearStatus, true);
  element.addEventListener(
    'keydown',
    (e) => {
      if (['Enter', ' ', 'ArrowLeft', 'ArrowRight', '[', ']', 'Delete', 'Backspace', 'Escape'].includes(e.key)) clearStatus();
    },
    true
  );

  return { element, redraw };
}

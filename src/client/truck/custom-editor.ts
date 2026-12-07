import { ANIMAL_KINDS, BALANCE_SIDES, BALANCE_STEPS, CARGO_KINDS, CUSTOM_LIMITS, FIXTURE_HIGH, FIXTURE_KINDS, FIXTURES_MOST, ONE_ONLY, PLACES, ROAD_PARTS, customLayout, customLevel, customMaximum, customTitle, isUsual, parseCustomSpec, type CustomFixture, type CustomSpec, type RoadPart } from '../../shared/custom';
import { ITEM_CATALOG } from '../../shared/items';
import { PEDAL_SECONDS, STEPS_PER_SECOND } from '../../shared/clock';
import { CUSTOM_LEVEL, describeJob } from '../../shared/levels';
import { SCENES, SCENE_LABELS, type SceneName } from '../../shared/scenes';
import { planClock } from './drive';
import { firstAnimalTip, peekOnRest } from './animal-tips';
import { playDraft } from './custom-play';
import { findDraft, listDrafts, saveDraft, startDraft, syncDrafts } from './drafts';
import { createRoadMap } from './road-map';

/** The truck sizes the editor offers, in bed units (50 per metre). */
const LENGTHS: [number, string][] = [[240, 'Short, 4.8 m'], [300, 'Medium, 6.0 m'], [360, 'Long, 7.2 m'], [420, 'Extra long, 8.4 m']];
const HEIGHTS: [number, string][] = [[130, 'Low'], [160, 'Medium'], [190, 'High']];

const SIDE_LABELS = { size: 'Size', weight: 'Weight', strength: 'Strength' } as const;

/** The fixtures of a bed laid out by hand, by name, and the colours the truck draws them in. */
const FIXTURE_NAMES: Readonly<Record<CustomFixture['kind'], string>> = {
  grip: 'Green mat',
  divider: 'Divider',
  shelf: 'Shelf',
  canopy: 'High shelf',
  step: 'Raised step',
  ramp: 'Ramp',
  arch: 'Wheel arch',
};
const FIXTURE_COLOURS: Readonly<Record<CustomFixture['kind'], string>> = {
  grip: '#7cc96b',
  divider: '#c59a65',
  shelf: '#829da1',
  canopy: '#829da1',
  step: '#4f948f',
  ramp: '#c59a65',
  arch: '#4f948f',
};
const SVG = 'http://www.w3.org/2000/svg';

/** A side view of the bed with its fixtures: the open back on the left, the cab on the right. */
function bedPicture(spec: CustomSpec): SVGSVGElement {
  const pad = 12;
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${spec.w + pad * 2 + 20} ${spec.h + pad * 2}`);
  svg.setAttribute('class', 'custom-bed');
  svg.setAttribute('aria-hidden', 'true');
  const floor = pad + spec.h;
  const shape = (tag: string, attrs: Record<string, string | number>) => {
    const node = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    svg.append(node);
    return node;
  };
  shape('rect', { x: pad, y: pad, width: spec.w, height: spec.h, fill: '#e8f5f8' });
  shape('line', { x1: pad, y1: pad, x2: pad, y2: floor, stroke: '#d4343a', 'stroke-width': 2.5, 'stroke-dasharray': '6 5' });
  if (spec.roof) shape('rect', { x: pad, y: pad - 6, width: spec.w + 6, height: 6, fill: '#5aa6a0', stroke: '#17132b', 'stroke-width': 2 });
  shape('rect', { x: pad + spec.w, y: pad, width: 8, height: spec.h, fill: '#5aa6a0', stroke: '#17132b', 'stroke-width': 2 });
  shape('rect', { x: pad + spec.w + 8, y: pad + spec.h * 0.35, width: 12, height: spec.h * 0.65, rx: 3, fill: '#ff7b5c', stroke: '#17132b', 'stroke-width': 2 });
  shape('rect', { x: pad - 4, y: floor, width: spec.w + 12, height: 8, fill: '#5aa6a0', stroke: '#17132b', 'stroke-width': 2 });
  for (const p of customLayout(spec)) {
    const cx = pad + p.x;
    const cy = floor - p.y;
    const r = shape('rect', { x: cx - p.w / 2, y: cy - p.h / 2, width: p.w, height: p.h, rx: 2, fill: FIXTURE_COLOURS[p.kind], stroke: '#17132b', 'stroke-width': 2 });
    if (p.angle) r.setAttribute('transform', `rotate(${(p.angle * 180) / Math.PI} ${cx} ${cy})`);
  }
  return svg;
}

/** A small picture of each world, for the list of worlds (tools/build-scenes.py). */
const WORLD_PICTURES: Readonly<Record<SceneName, string>> = {
  meadow: new URL('./art/scenes/thumb-meadow.webp', import.meta.url).href,
  town: new URL('./art/scenes/thumb-town.webp', import.meta.url).href,
  seaside: new URL('./art/scenes/thumb-seaside.webp', import.meta.url).href,
  dusk: new URL('./art/scenes/thumb-dusk.webp', import.meta.url).href,
  canyon: new URL('./art/scenes/thumb-canyon.webp', import.meta.url).href,
  mountains: new URL('./art/scenes/thumb-mountains.webp', import.meta.url).href,
  pyramids: new URL('./art/scenes/thumb-pyramids.webp', import.meta.url).href,
};

const cap = (s: string) => `${s[0]?.toUpperCase() ?? ''}${s.slice(1)}`;
const nameOf = (id: string): string => ITEM_CATALOG.get(id)?.name ?? id;
/** One of them, in lower case: "small carton". */
const oneOfKind = (id: string): string => ITEM_CATALOG.get(id)?.single ?? nameOf(id).toLowerCase();

/**
 * The editor of a player level. The player picks a truck, a load, passengers, up to three stops
 * and a road, all from lists, and takes it for a test drive. A draft that is finished with two
 * stars and its mission complete can be published from the result card. Every change is saved
 * to the draft (drafts.ts), so the editor opens where the player left it.
 *
 * `draft` picks the draft to open; without it, or when it was deleted on another device, the
 * editor opens the latest one, or starts the first. `back` is called when the player closes the
 * editor rather than driving, to return to the list the editor was opened from.
 */
export function openCustomEditor(go: (level: number) => void, options: { draft?: string | null; back?: () => void } = {}): void {
  const opened = (options.draft ? findDraft(options.draft) : null) ?? listDrafts()[0] ?? startDraft();
  if (!opened) {
    options.back?.();
    return;
  }
  document.getElementById('custom-editor')?.remove();
  const opener = document.activeElement;
  const id = opened.id;
  const draft: CustomSpec = structuredClone(opened.spec);

  const dialog = document.createElement('dialog');
  dialog.id = 'custom-editor';
  dialog.className = 'custom-editor';
  dialog.setAttribute('aria-labelledby', 'custom-title');

  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = ''): HTMLElementTagNameMap[K] => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };

  const header = make('header');
  const title = make('h2', opened.of ? 'Edit your level' : 'Build a level');
  title.id = 'custom-title';
  const close = make('button', '', 'icon');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close the level editor');
  close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>';
  header.append(title, close);

  const intro = make('p', opened.of ? 'Change your published level, then take it for a test drive. Finish it with two stars and you can publish the changes. They replace the level, and its board and its count of wrecks start again. Until then players still get the old one.' : 'Pick a truck, a load, stops and a road, put obstacles on the road map, then take it for a test drive. Finish it with two stars and you can publish it for other players. Every truck that loses something on your level counts as a wreck for you. Your draft saves as you go.');
  const body = make('div', '', 'custom-body');
  const summary = make('p', '', 'custom-summary');
  summary.setAttribute('role', 'status');
  const error = make('p', '', 'custom-error');
  error.setAttribute('role', 'alert');
  const actions = make('div', '', 'route-actions');
  const drive = make('button', 'Test drive', 'primary');
  drive.type = 'button';
  actions.append(drive);

  /** A labelled select. `set` gets the chosen value. */
  const select = (label: string, options: [string, string][], value: string, set: (v: string) => void): HTMLLabelElement => {
    const wrap = make('label', '', 'custom-field');
    const control = make('select');
    for (const [v, text] of options) control.add(new Option(text, v));
    control.value = value;
    control.onchange = () => {
      set(control.value);
      render();
    };
    wrap.append(make('span', label), control);
    return wrap;
  };

  const section = (heading: string, ...children: Node[]): HTMLElement => {
    const s = make('section', '', 'custom-section');
    s.append(make('h3', heading), ...children);
    return s;
  };

  /** Everything a stop can ask for: the cargo and animals on board that no other stop takes. */
  const takeable = (index: number): string[] =>
    [...draft.cargo.map((c) => c.id), ...draft.animals].filter((id) => !draft.stops.some((s, i) => i !== index && s.piece === id));

  /**
   * Drops stops that no longer make sense after a change, and keeps the rest in road order.
   * Obstacles on a part of the road that was removed go with it.
   */
  const tidy = (): void => {
    const onBoard = new Set([...draft.cargo.map((c) => c.id), ...draft.animals]);
    draft.stops = draft.stops
      .filter((s) => onBoard.has(s.piece))
      .map((s) => ({ ...s, after: Math.min(s.after, draft.road.length - 1) }))
      .sort((a, b) => a.after - b.after);
    if (draft.obstacles) draft.obstacles = draft.obstacles.filter((o) => o.part < draft.road.length);
    const balance = (draft.balance ?? []).filter((b) => onBoard.has(b.id) && !isUsual(b));
    if (balance.length) draft.balance = balance;
    else delete draft.balance;
  };

  /** What the level comes to, or what is wrong with it. */
  const check = (): void => {
    const checked = parseCustomSpec(draft);
    if (checked.ok) {
      const { job, route } = customLevel(checked.spec);
      const clock = planClock(job, route);
      const best = (clock.earliest / STEPS_PER_SECOND).toFixed(1);
      // The earliest time only matters while arriving early scores.
      const when = clock.reward ? ` The earliest it can arrive is ${best} seconds.` : '';
      summary.textContent = `${customTitle(checked.spec)}. ${cap(describeJob(job))}, worth up to ${customMaximum(job) + clock.reward} points.${when}`;
      error.textContent = '';
    } else {
      summary.textContent = '';
      error.textContent = checked.error;
    }
    drive.disabled = !checked.ok;
  };

  /** Saves the draft when it changed, so opening one doesn't make it the latest. */
  let savedAs = JSON.stringify(draft);
  const keep = (): void => {
    const now = JSON.stringify(draft);
    if (now === savedAs) return;
    saveDraft(id, draft);
    savedAs = now;
  };

  const map = createRoadMap(
    () => draft,
    () => {
      keep();
      map.redraw();
      check();
    }
  );

  function render(): void {
    tidy();
    keep();
    // The control with the focus is rebuilt: remember which one it was.
    const focused = document.activeElement instanceof HTMLElement && body.contains(document.activeElement) ? document.activeElement.dataset.at : undefined;
    body.replaceChildren();

    // ---- The truck.
    const roof = make('label', '', 'custom-check');
    const roofBox = make('input');
    roofBox.type = 'checkbox';
    roofBox.checked = draft.roof;
    roofBox.onchange = () => {
      draft.roof = roofBox.checked;
      render();
    };
    roofBox.dataset.at = 'roof';
    roof.append(roofBox, make('span', 'Closed roof'));
    const truck = make('div', '', 'custom-road');
    const fields: [string, HTMLLabelElement][] = [
      ['length', select('Length', LENGTHS.map(([v, t]) => [String(v), t]), String(draft.w), (v) => (draft.w = Number(v)))],
      ['height', select('Height', HEIGHTS.map(([v, t]) => [String(v), t]), String(draft.h), (v) => (draft.h = Number(v)))],
      ['glue', select('Glue', [0, 1, 2, 3].map((n) => [String(n), n === 0 ? 'None' : `${n} ${n === 1 ? 'use' : 'uses'}`]), String(draft.glue), (v) => (draft.glue = Number(v)))],
    ];
    for (const [key, field] of fields) {
      const control = field.querySelector('select');
      if (control) control.dataset.at = `truck-${key}`;
      truck.append(field);
    }
    body.append(section('Truck', truck, roof));

    // ---- The bed: the usual fixtures, or the author's own, each placed along the bed.
    const bed = make('div', '', 'custom-layout');
    const own = draft.layout !== undefined;
    const modes = select('Fixtures', [['usual', 'The usual ones for this truck'], ['own', 'Laid out by hand']], own ? 'own' : 'usual', (v) => {
      if (v === 'own') draft.layout = draft.layout ?? [{ kind: 'grip', at: 30 }];
      else delete draft.layout;
    });
    const modeControl = modes.querySelector('select');
    if (modeControl) modeControl.dataset.at = 'layout-mode';
    bed.append(modes);
    const picture = bedPicture(draft);
    if (own) bed.append(picture);
    const redrawBed = () => {
      keep();
      check();
      const next = bedPicture(draft);
      bed.querySelector('.custom-bed')?.replaceWith(next);
    };
    const spot = (at: number) => (at < 25 ? 'near the open back' : at > 75 ? 'by the cab' : 'in the middle');
    (draft.layout ?? []).forEach((p, i) => {
      const row = make('fieldset', '', 'custom-fixture');
      row.append(make('legend', `Fixture ${i + 1}`));
      const kind = select('Kind', FIXTURE_KINDS.map((k) => [k, FIXTURE_NAMES[k]]), p.kind, (v) => {
        const k = FIXTURE_KINDS.find((f) => f === v) ?? 'grip';
        const raised = k === 'shelf' || k === 'canopy';
        draft.layout?.splice(i, 1, { kind: k, at: p.at, ...(raised ? { high: p.high ?? (k === 'canopy' ? 65 : 45) } : {}) });
      });
      const kindControl = kind.querySelector('select');
      if (kindControl) kindControl.dataset.at = `fixture-kind-${i}`;
      const slider = (label: string, min: number, max: number, value: number, words: (v: number) => string, set: (v: number) => void, at: string) => {
        const wrap = make('label', '', 'custom-field custom-slider');
        const input = make('input');
        input.type = 'range';
        input.min = String(min);
        input.max = String(max);
        input.step = '5';
        input.value = String(value);
        input.dataset.at = at;
        input.setAttribute('aria-valuetext', words(value));
        const said = make('span', words(value), 'custom-slider-value');
        input.oninput = () => {
          const v = Number(input.value);
          set(v);
          input.setAttribute('aria-valuetext', words(v));
          said.textContent = words(v);
          redrawBed();
        };
        wrap.append(make('span', label), input, said);
        return wrap;
      };
      row.append(
        kind,
        slider('Along the bed', 0, 100, p.at, (v) => `${v}%, ${spot(v)}`, (v) => (p.at = v), `fixture-at-${i}`)
      );
      if (p.kind === 'shelf' || p.kind === 'canopy')
        row.append(slider('Height', FIXTURE_HIGH[0], FIXTURE_HIGH[1], p.high ?? 50, (v) => `${v}% of the way up`, (v) => (p.high = v), `fixture-high-${i}`));
      const remove = make('button', 'Remove', 'custom-remove');
      remove.type = 'button';
      remove.dataset.at = `fixture-remove-${i}`;
      remove.setAttribute('aria-label', `Remove fixture ${i + 1}, the ${FIXTURE_NAMES[p.kind].toLowerCase()}`);
      remove.onclick = () => {
        draft.layout?.splice(i, 1);
        render();
      };
      row.append(remove);
      bed.append(row);
    });
    if (own) {
      const add = make('button', 'Add a fixture');
      add.type = 'button';
      add.dataset.at = 'fixture-add';
      add.disabled = (draft.layout?.length ?? 0) >= FIXTURES_MOST;
      add.onclick = () => {
        draft.layout = [...(draft.layout ?? []), { kind: 'divider', at: 60 }];
        render();
      };
      bed.append(add);
    }
    body.append(
      section(
        'Truck layout',
        make('p', own ? `Put up to ${FIXTURES_MOST} fixtures in the bed. The open back is on the left and the cab on the right.` : 'The bed gets a green mat and one more fixture, as every player level does. Lay it out by hand to place your own.', 'custom-note'),
        bed
      )
    );

    // ---- The cargo: a count for each kind, with buttons to take one off or add one.
    const cargo = make('div', '', 'custom-cargo');
    for (const id of CARGO_KINDS) {
      const count = draft.cargo.find((c) => c.id === id)?.count ?? 0;
      const row = make('div', '', 'custom-count');
      const most = ONE_ONLY.includes(id) ? 1 : CUSTOM_LIMITS.count[1];
      const change = (by: number) => {
        const next = Math.max(0, Math.min(most, count + by));
        draft.cargo = draft.cargo.filter((c) => c.id !== id);
        if (next > 0) draft.cargo.push({ id, count: next });
        // Kept in the catalogue's order, so the list reads the same however it was built.
        draft.cargo.sort((a, b) => (CARGO_KINDS as readonly string[]).indexOf(a.id) - (CARGO_KINDS as readonly string[]).indexOf(b.id));
        render();
      };
      const less = make('button', '−');
      less.type = 'button';
      less.disabled = count <= 0;
      less.dataset.at = `less-${id}`;
      less.setAttribute('aria-label', `One ${oneOfKind(id)} fewer`);
      less.onclick = () => change(-1);
      const more = make('button', '+');
      more.type = 'button';
      more.disabled = count >= most;
      more.dataset.at = `more-${id}`;
      more.setAttribute('aria-label', `One more ${oneOfKind(id)}`);
      more.onclick = () => change(1);
      const label = make('span', nameOf(id), 'custom-name');
      const number = make('b', String(count));
      number.setAttribute('aria-label', `${count} on board`);
      row.append(label, less, number, more);
      cargo.append(row);
    }
    body.append(section('Cargo', cargo));

    // ---- The passengers.
    const riders = make('div', '', 'custom-riders');
    for (const id of ANIMAL_KINDS) {
      const wrap = make('label', '', 'custom-check');
      const box = make('input');
      box.type = 'checkbox';
      box.checked = draft.animals.includes(id);
      box.dataset.at = `animal-${id}`;
      box.onchange = () => {
        draft.animals = box.checked ? [...draft.animals, id] : draft.animals.filter((a) => a !== id);
        render();
        // The first time an animal with a trick goes on, its card says what the trick is.
        if (box.checked) firstAnimalTip(id, nameOf(id));
      };
      wrap.append(box, make('span', nameOf(id)));
      peekOnRest(wrap, id, () => nameOf(id), box);
      riders.append(wrap);
    }
    body.append(section('Passengers', riders));

    // ---- The balance: each piece on board can be changed for this level only.
    const balance = make('div', '', 'custom-balance');
    for (const id of [...draft.cargo.map((c) => c.id), ...draft.animals]) {
      const now = draft.balance?.find((b) => b.id === id) ?? { id, size: 100, weight: 100, strength: 100 };
      const row = make('fieldset', '', 'custom-balance-row');
      row.append(make('legend', nameOf(id)));
      for (const side of BALANCE_SIDES) {
        const field = select(SIDE_LABELS[side], BALANCE_STEPS[side].map((n) => [String(n), n === 100 ? 'Usual' : `${n}%`]), String(now[side]), (v) => {
          draft.balance = [...(draft.balance ?? []).filter((b) => b.id !== id), { ...now, [side]: Number(v) }];
        });
        const control = field.querySelector('select');
        if (control) control.dataset.at = `balance-${id}-${side}`;
        row.append(field);
      }
      balance.append(row);
    }
    const usual = make('button', 'Make everything usual again');
    usual.type = 'button';
    usual.dataset.at = 'balance-reset';
    usual.disabled = !draft.balance?.length;
    usual.onclick = () => {
      delete draft.balance;
      render();
    };
    body.append(section('Balance on this level', make('p', 'Change how big, heavy and strong each piece is, on this level only. A bigger piece is worth more points.', 'custom-note'), balance, usual));

    // ---- The world: where the level is. It changes the look of the drive and nothing else.
    const worlds = make('div', '', 'custom-worlds');
    worlds.setAttribute('role', 'radiogroup');
    worlds.setAttribute('aria-labelledby', 'custom-world-title');
    const chosen = draft.scene ?? 'meadow';
    for (const name of SCENES) {
      const card = make('label', '', 'custom-world');
      const pick = make('input');
      pick.type = 'radio';
      pick.name = 'custom-world';
      pick.value = name;
      pick.checked = name === chosen;
      pick.dataset.at = `world-${name}`;
      pick.onchange = () => {
        // The green hills are what a level gets when it names no world.
        if (name === 'meadow') delete draft.scene;
        else draft.scene = name;
        render();
      };
      const picture = make('img');
      picture.src = WORLD_PICTURES[name];
      picture.alt = '';
      picture.width = 240;
      picture.height = 135;
      card.append(pick, picture, make('span', SCENE_LABELS[name]));
      worlds.append(card);
    }
    const world = section('World', make('p', 'Where the delivery drives. The world changes how the drive looks and nothing else, so a new one needs no new test drive.', 'custom-note'), worlds);
    const worldTitle = world.querySelector('h3');
    if (worldTitle) worldTitle.id = 'custom-world-title';
    body.append(world);

    // ---- The road: its parts in order.
    const road = make('div', '', 'custom-road');
    const parts: [string, string][] = (Object.keys(ROAD_PARTS) as RoadPart[]).map((p) => [p, ROAD_PARTS[p].label]);
    draft.road.forEach((part, i) => {
      const field = select(`Part ${i + 1}`, parts, part, (v) => {
        const chosen = (Object.keys(ROAD_PARTS) as RoadPart[]).find((p) => p === v);
        if (chosen) draft.road[i] = chosen;
      });
      const control = field.querySelector('select');
      if (control) control.dataset.at = `road-${i}`;
      road.append(field);
    });
    const roadButtons = make('div', '', 'custom-row');
    const longer = make('button', 'Add a part');
    longer.type = 'button';
    longer.dataset.at = 'road-add';
    longer.disabled = draft.road.length >= CUSTOM_LIMITS.road[1];
    longer.onclick = () => {
      draft.road.push('flat');
      render();
    };
    const shorter = make('button', 'Remove the last part');
    shorter.type = 'button';
    shorter.dataset.at = 'road-remove';
    shorter.disabled = draft.road.length <= CUSTOM_LIMITS.road[0];
    shorter.onclick = () => {
      draft.road.pop();
      render();
    };
    roadButtons.append(longer, shorter);
    body.append(section('Road', road, roadButtons));
    body.append(map.element);
    map.redraw();

    // ---- The stops: where, what is unloaded there, and after which part of the road.
    const stops = make('div', '', 'custom-stops');
    const places: [string, string][] = Object.entries(PLACES).map(([key, p]) => [key, cap(p.name.replace(/^the /, ''))]);
    draft.stops.forEach((stop, i) => {
      const row = make('div', '', 'custom-stop');
      const freePlaces = places.filter(([key]) => key === stop.place || !draft.stops.some((s) => s.place === key));
      const where = select(`Stop ${i + 1}`, freePlaces, stop.place, (v) => (stop.place = v));
      const what = select('Unloads', takeable(i).map((id) => [id, nameOf(id)]), stop.piece, (v) => (stop.piece = v));
      const when = select('After', draft.road.map((p, k) => [String(k), `Part ${k + 1}, ${ROAD_PARTS[p].label.toLowerCase()}`]), String(stop.after), (v) => (stop.after = Number(v)));
      [where, what, when].forEach((field, k) => {
        const control = field.querySelector('select');
        if (control) control.dataset.at = `stop-${i}-${k}`;
      });
      const drop = make('button', 'Remove this stop');
      drop.type = 'button';
      drop.dataset.at = `stop-${i}-drop`;
      drop.onclick = () => {
        draft.stops.splice(i, 1);
        render();
      };
      row.append(where, what, when, drop);
      stops.append(row);
    });
    const freePlace = Object.keys(PLACES).find((key) => !draft.stops.some((s) => s.place === key));
    const freePiece = takeable(-1)[0];
    const add = make('button', 'Add a stop');
    add.type = 'button';
    add.dataset.at = 'stop-add';
    add.disabled = draft.stops.length >= CUSTOM_LIMITS.stops || !freePlace || !freePiece;
    add.onclick = () => {
      if (!freePlace || !freePiece) return;
      draft.stops.push({ place: freePlace, piece: freePiece, after: draft.stops.at(-1)?.after ?? 0 });
      render();
    };
    body.append(section(`Stops, up to ${CUSTOM_LIMITS.stops}`, stops, add));

    // ---- The pedals: how many seconds of each the driver gets on this level.
    const given = customLevel(draft).job;
    const pedals = make('div', '', 'custom-cargo');
    for (const side of ['faster', 'slower'] as const) {
      const word = cap(side);
      const value = draft[side] ?? given[side] ?? 0;
      const row = make('div', '', 'custom-count seconds');
      const change = (by: number) => {
        draft[side] = Math.max(PEDAL_SECONDS[0], Math.min(PEDAL_SECONDS[1], value + by));
        render();
      };
      const less = make('button', '−');
      less.type = 'button';
      less.disabled = value <= PEDAL_SECONDS[0];
      less.dataset.at = `less-${side}`;
      less.setAttribute('aria-label', `One second less of ${word}`);
      less.onclick = () => change(-1);
      const more = make('button', '+');
      more.type = 'button';
      more.disabled = value >= PEDAL_SECONDS[1];
      more.dataset.at = `more-${side}`;
      more.setAttribute('aria-label', `One second more of ${word}`);
      more.onclick = () => change(1);
      const number = make('b', `${value}s`);
      number.setAttribute('aria-label', `${value} ${value === 1 ? 'second' : 'seconds'} of ${word}`);
      row.append(make('span', word, 'custom-name'), less, number, more);
      pedals.append(row);
    }
    body.append(section('Speed pedals', pedals));

    check();
    if (focused) body.querySelector<HTMLElement>(`[data-at="${focused}"]`)?.focus({ preventScroll: true });
  }

  /** Closes the editor and sends the drafts. Closing without driving goes back where it came from. */
  const finish = (driving = false) => {
    if (dialog.open) dialog.close();
    if (!dialog.isConnected) return;
    dialog.remove();
    void syncDrafts();
    if (!driving && options.back) options.back();
    else if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
  };
  close.onclick = () => finish();
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    finish();
  });
  drive.onclick = () => {
    const checked = parseCustomSpec(draft);
    if (!checked.ok) return;
    keep();
    playDraft(id, checked.spec);
    finish(true);
    go(CUSTOM_LEVEL);
  };

  dialog.append(header, intro, body, summary, error, actions);
  document.body.append(dialog);
  render();
  dialog.showModal();
  dialog.scrollTop = 0;
  // The whole-road view fits the map to its width, which is only known once the dialog is open.
  map.redraw();
}

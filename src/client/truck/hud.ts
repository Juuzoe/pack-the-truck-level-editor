/** The HTML around the canvas: header, status, inventory, controls and the result card. */

import confetti from 'canvas-confetti';
import { bellAt, topShare, type Spread } from '../../shared/spread';
import { TIME_SCORES } from '../../shared/clock';
import { openGarage } from './garage';
import { TRIES } from '../../shared/tries';

const el = (id: string): HTMLElement => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id} in game.html`);
  return found;
};

let toastTimer = 0;

/**
 * A short message over the scene, gone after long enough to read it. The text stays in the
 * live region, so screen readers get it once whatever the picture does.
 */
export function say(s: string): void {
  const msg = el('msg');
  msg.textContent = s;
  window.clearTimeout(toastTimer);
  msg.classList.remove('show');
  if (!s) return;
  // Taken off and put back so a new message pops in even over the last one.
  void msg.offsetWidth;
  msg.classList.add('show');
  toastTimer = window.setTimeout(() => msg.classList.remove('show'), Math.min(7000, 2200 + s.length * 45));
}

const FLAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V4h12l-3 4 3 4H6" /></svg>';

/** "Try 1 of 2" leaves both tries to come, "Last try" one, "No tries left" none. */
const TRIES_CHIP = /^(?:Try (\d+) of (\d+)|Last try|No tries left)$/;

/**
 * The tries a player has on a delivery as dots: a filled one for each try still to come, the
 * one being packed for included, and an empty one for each used.
 */
export function triesPips(left: number): HTMLElement {
  const pips = document.createElement('span');
  pips.className = 'pips';
  pips.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < TRIES; i++) {
    const pip = document.createElement('i');
    if (i < left) pip.className = 'on';
    pips.append(pip);
  }
  return pips;
}

/** A colour for each status chip, read from its text: losses red, a full load green. */
function statKind(s: string): string {
  if (TRIES_CHIP.test(s)) return 'tries';
  if (/^(Lost|Broken) [1-9]/.test(s)) return 'bad';
  const full = /^(?:Loaded|Arrived) (\d+) of (\d+)$/.exec(s);
  if (full && full[1] === full[2]) return 'good';
  if (s.startsWith('Mission')) return 'mission';
  // `paused` also lights up the Resume button (see game.css).
  if (s === 'Paused') return 'paused';
  if (s === 'Replay' || s === 'Custom settings') return 'tag';
  return '';
}

/** What the picture already says, or nobody needs while playing, gets no chip. */
const chipShown = (s: string) => !/^Route /.test(s) && !/^(Lost|Broken) 0$/.test(s) && s !== 'Today’s delivery';

/** One chip. A mission is a flag that says what it is when tapped; "Loaded 3 of 9" reads "3 of 9". */
function chip(s: string, before: Map<string, string>): HTMLElement {
  const kind = statKind(s);
  const word = s.split(' ')[0] ?? s;
  if (kind === 'mission') {
    const flag = document.createElement('button');
    flag.type = 'button';
    flag.className = 'stat mission';
    flag.dataset.word = word;
    flag.setAttribute('aria-label', s);
    flag.innerHTML = FLAG;
    flag.onclick = () => say(s);
    return flag;
  }
  const item = document.createElement('span');
  item.className = kind ? `stat ${kind}` : 'stat';
  item.dataset.word = word;
  item.dataset.text = s;
  if (kind === 'tries') {
    const count = TRIES_CHIP.exec(s);
    const left = count?.[1] ? Number(count[2]) - Number(count[1]) + 1 : s === 'Last try' ? 1 : 0;
    item.classList.toggle('last', left === 1);
    item.classList.toggle('none', left === 0);
    const text = document.createElement('span');
    text.textContent = s;
    item.append(triesPips(left), text);
    return item;
  }
  const loaded = /^Loaded (.+)$/.exec(s);
  item.textContent = loaded?.[1] ?? s;
  if (loaded) item.setAttribute('aria-label', s);
  const was = before.get(word);
  if (was !== undefined && was !== s) item.classList.add('bump');
  return item;
}

export function status(...items: string[]): void {
  const host = el('stats');
  const text = items.join('|');
  if (host.dataset.text === text) return;
  host.dataset.text = text;
  const route = items.map((s) => /^Route (\d+)%/.exec(s)).find(Boolean);
  const bar = el('route-bar');
  bar.hidden = !route;
  if (route) {
    bar.style.setProperty('--p', `${route[1]}%`);
    bar.setAttribute('aria-valuenow', route[1] ?? '0');
  }
  const before = new Map<string, string>();
  for (const c of host.children) {
    if (c instanceof HTMLElement && c.dataset.word) before.set(c.dataset.word, c.dataset.text ?? '');
  }
  host.replaceChildren(...items.filter(chipShown).map((s) => chip(s, before)));
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/**
 * Writes a result figure. "715 of 950" shows the number large and "of 950" small; words in
 * place of a number, such as "Saving…", are set smaller.
 */
function figure(node: HTMLElement, text: string): void {
  const parts = /^(\S+) (of .+)$/.exec(text);
  node.classList.toggle('word', !parts && !/^[#\d]/.test(text));
  if (!parts) {
    node.textContent = text;
    return;
  }
  const rest = document.createElement('small');
  rest.textContent = parts[2] ?? '';
  node.replaceChildren(parts[1] ?? '', ' ', rest);
}

/** Counts a number up to its value, so the score lands with a little drama. */
function countUp(node: HTMLElement, to: number, suffix: string): void {
  const done = () => figure(node, `${to}${suffix}`);
  if (reducedMotion() || to <= 0) {
    done();
    return;
  }
  const start = performance.now();
  const ms = 900;
  const tick = () => {
    if (!node.isConnected) return;
    const t = Math.min(1, (performance.now() - start) / ms);
    const eased = 1 - (1 - t) ** 3;
    figure(node, `${Math.round(to * eased)}${suffix}`);
    if (t < 1) requestAnimationFrame(tick);
  };
  tick();
  // In a background tab animation frames may never come; land on the real number anyway.
  window.setTimeout(done, ms + 200);
}

let shoot: confetti.CreateTypes | null = null;
let celebratedAt = -Infinity;

/**
 * Paper confetti thrown in from both sides of the page (canvas-confetti), for a three-star
 * delivery or a player's first. Two reasons on one result throw it once.
 */
export function celebrate(): void {
  const now = performance.now();
  if (reducedMotion() || now - celebratedAt < 2000) return;
  celebratedAt = now;
  if (!shoot) {
    const canvas = document.createElement('canvas');
    canvas.className = 'confetti';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.append(canvas);
    // No worker: a worker from a blob address can be blocked inside the Reddit post.
    shoot = confetti.create(canvas, { resize: true, useWorker: false, disableForReducedMotion: true });
  }
  const burst: confetti.Options = {
    particleCount: 70,
    spread: 60,
    startVelocity: 55,
    ticks: 240,
    scalar: 1.1,
    shapes: ['square'],
    colors: ['#ffcb47', '#ff7b5c', '#5cc8ff', '#84d977', '#e86bb0', '#fff4df'],
  };
  void shoot({ ...burst, angle: 60, origin: { x: 0, y: 0.8 } });
  void shoot({ ...burst, angle: 120, origin: { x: 1, y: 0.8 } });
}

export function hint(text: string): void {
  el('hint').textContent = text;
}

/** The current delivery's packing tips, which the route preview shows in full. */
export function hintText(): string {
  return el('hint').textContent ?? '';
}

export function level(index: number, count: number, name: string, details: string): void {
  const place = `${index + 1} of ${count}`;
  el('level').textContent = place;
  // A set of one level has nowhere for the arrows to go.
  el('prev').hidden = el('next').hidden = count < 2;
  el('job').textContent = name;
  el('levels-open').setAttribute('aria-label', `${name}, ${place}. Choose a level.`);
  el('details').textContent = details;
}

/** The header's Leaderboard button, put away on a level that has no leaderboard dialog. */
export function showLeaderboardButton(show: boolean): void {
  el('board-open').hidden = !show;
}

export function reset(): void {
  el('inventory').replaceChildren();
  showInventory(true);
  setControls([]);
  hideResult();
  clock(null);
  say('');
}

/** Hides the cargo list altogether, for example while a replay plays. */
export function showInventory(show: boolean): void {
  el('inventory').hidden = !show;
}

/**
 * The cargo list and the packing hint only matter while packing. On the road and on the result
 * card they are put away, which gives the truck that space, and the list leaves the Tab order.
 */
export function setPacking(packing: boolean): void {
  const host = el('inventory');
  host.inert = !packing;
  host.classList.toggle('stowed', !packing);
}

/** Dims the tools for a placed piece while none is selected. */
export function toolsReady(ready: boolean): void {
  const dock = el('controls');
  if (dock.classList.contains('nothing-selected') === !ready) return;
  dock.classList.toggle('nothing-selected', !ready);
}

export type Control = {
  key: string;
  label: string;
  onClick: () => void;
  primary?: boolean;
  /** The result card's action that takes the focus when the card opens, if not the first primary one. */
  lead?: boolean;
  /** Toggle buttons report their state to assistive tech. */
  pressed?: boolean;
  /** An inline SVG; in the dock the button shows only the icon, unless it is the main action. */
  icon?: string;
  /** A button to hold down: called with true on press and false on release. */
  onHold?: (down: boolean) => void;
  /** A pedal: the button is its own tank, which empties as it is held. See `pedal`. */
  meter?: boolean;
  /** The letter key that does the same, shown on the button where there is a keyboard. */
  keycap?: string;
  /** Lives in the header's menu rather than the dock. */
  menu?: boolean;
  /** Packing tools share space by purpose and wrap as groups on a phone. */
  group?: 'item' | 'level' | 'main';
};

export function makeButton(c: Control): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.key = c.key;
  if (c.lead) b.dataset.lead = '1';
  if (c.icon) {
    b.className = 'icon labelled';
    b.setAttribute('aria-label', c.label);
    b.title = c.label;
    const cap = c.keycap ? `<kbd class="cap" aria-hidden="true">${c.keycap}</kbd>` : '';
    b.innerHTML = `${c.meter ? '<i class="tank" aria-hidden="true"></i>' : ''}${cap}${c.icon}<span>${c.label}</span>${c.meter ? '<b class="left" aria-hidden="true"></b>' : ''}`;
    if (c.keycap) b.setAttribute('aria-keyshortcuts', c.keycap);
  } else {
    b.textContent = c.label;
  }
  if (c.primary) b.classList.add('primary');
  if (c.pressed !== undefined) b.setAttribute('aria-pressed', String(c.pressed));
  b.onclick = c.onClick;
  if (c.onHold) {
    const hold = c.onHold;
    // The pressed state is the one record of the hold, so the game can clear it too.
    const set = (down: boolean) => {
      if (b.getAttribute('aria-pressed') === String(down)) return;
      b.setAttribute('aria-pressed', String(down));
      hold(down);
    };
    const isPress = (e: KeyboardEvent) => e.key === 'Enter' || e.key === ' ';
    b.setAttribute('aria-pressed', 'false');
    b.style.touchAction = 'none';
    b.onpointerdown = () => set(true);
    b.onpointerup = b.onpointercancel = b.onpointerleave = b.onblur = () => set(false);
    b.oncontextmenu = (e) => e.preventDefault();
    b.onkeydown = (e) => {
      if (!isPress(e)) return;
      e.preventDefault();
      set(true);
    };
    b.onkeyup = (e) => {
      if (!isPress(e)) return;
      e.preventDefault();
      set(false);
    };
  }
  return b;
}

/** Replaces the control bar. Returns the buttons by key for in-place updates. */
export function setControls(controls: Control[]): Map<string, HTMLButtonElement> {
  const buttons = new Map(controls.map((c) => [c.key, makeButton(c)]));
  const inMenu = controls.filter((c) => c.menu).flatMap((c) => buttons.get(c.key) ?? []);
  for (const b of inMenu) b.setAttribute('role', 'menuitem');
  el('menu-actions').replaceChildren(...inMenu);
  const dock = el('controls');
  // The bar is built again after Undo, Auto-pack or Drive. The keyboard stays where it was: on
  // the new button for the same action, or on the truck when that action is gone.
  const was = document.activeElement;
  const focusedKey = was instanceof HTMLElement && dock.contains(was) ? (was.dataset.key ?? '') : null;
  const grouped = controls.some((c) => c.group);
  dock.classList.toggle('packing-controls', grouped);
  if (grouped) {
    dock.replaceChildren(...(['item', 'level', 'main'] as const).map((group) => {
      const row = document.createElement('div');
      row.className = 'control-group control-' + group;
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', group === 'item' ? 'Selected item and history' : group === 'level' ? 'Level actions' : 'Packing actions');
      row.replaceChildren(...controls.filter((c) => !c.menu && c.group === group).flatMap((c) => buttons.get(c.key) ?? []));
      return row;
    }));
  } else {
    dock.replaceChildren(...controls.filter((c) => !c.menu).flatMap((c) => buttons.get(c.key) ?? []));
  }
  for (const [key, shortcut] of [['undo', 'Control+Z Meta+Z'], ['redo', 'Control+Shift+Z Meta+Shift+Z Control+Y'], ['remove', 'Delete']]) {
    const b = buttons.get(key!);
    if (b) {
      b.setAttribute('aria-keyshortcuts', shortcut!);
      b.title += key === 'undo' ? ' (Ctrl+Z)' : key === 'redo' ? ' (Ctrl+Shift+Z)' : ' (Delete)';
    }
  }
  if (focusedKey !== null && !dock.contains(document.activeElement)) {
    const same = buttons.get(focusedKey);
    if (same?.isConnected) same.focus({ preventScroll: true });
    else document.querySelector<HTMLElement>('#game-container canvas')?.focus({ preventScroll: true });
  }
  return buttons;
}

/** Whether the page is used with a mouse, and so most likely a keyboard: the pedals' A and D are worth naming. */
export const hasKeyboard = (): boolean => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/** How to use the pedals a level gives: by key where there is a keyboard, by button on a touch screen. */
export function pedalHelp(faster: boolean, slower: boolean, keys: boolean): string {
  const go = TIME_SCORES
    ? keys ? 'Hold D to go faster and score more' : 'Hold Faster to score more'
    : keys ? 'Hold D to go faster' : 'Hold Faster to speed up';
  const ease = keys ? 'A to slow down over the bumps' : 'Slower to protect the load';
  if (faster && slower) return `${go}, or ${ease}.`;
  if (faster) return `${go}.`;
  return `Hold ${ease}.`;
}

/** Points with their sign, using a true minus: +180, 0 or −40. */
const signed = (points: number) => (points > 0 ? `+${points}` : points < 0 ? `−${-points}` : '0');

let clockShown = '';

/**
 * The clock on the road: seconds down to the earliest possible arrival, then the seconds past it,
 * beside the speed points the truck would get if it arrived now. Called every step, so it only
 * touches the page when something it shows has changed.
 */
export function clock(view: { seconds: number; points: number } | null): void {
  const node = el('clock');
  if (!view) {
    node.hidden = true;
    clockShown = '';
    return;
  }
  const late = view.seconds < 0;
  const tenths = Math.round(Math.abs(view.seconds) * 10);
  const shown = `${late}:${tenths}:${view.points}`;
  if (shown === clockShown) return;
  clockShown = shown;
  node.hidden = false;
  el('clock-time').textContent = `${late ? '+' : ''}${(tenths / 10).toFixed(1)}`;
  el('clock-points').textContent = signed(view.points);
  node.classList.toggle('late', late);
  node.classList.toggle('losing', view.points < 0);
}

/** How full a pedal's tank is, from 0 to 1, and the whole seconds left in it. */
export function pedal(b: HTMLElement, share: number, seconds: number): void {
  const fill = (Math.round(share * 200) / 200).toFixed(3);
  if (b.style.getPropertyValue('--fill') !== fill) b.style.setProperty('--fill', fill);
  const left = b.querySelector('.left');
  const text = `${seconds}s`;
  if (left && left.textContent !== text) left.textContent = text;
  const empty = seconds <= 0;
  if (b.classList.contains('empty') === empty) return;
  b.classList.toggle('empty', empty);
  if (empty) b.setAttribute('aria-disabled', 'true');
  else b.removeAttribute('aria-disabled');
}

/** Changes a button's words, keeping its icon. */
export function relabel(b: HTMLElement, label: string): void {
  if (b.hasAttribute('aria-label')) b.setAttribute('aria-label', label);
  const text = b.querySelector('span');
  if (text) text.textContent = label;
  else b.textContent = label;
}

let menuBound = false;

/** The header's menu: opens under its button, and closes on a pick, Escape or a tap elsewhere. */
function bindMenu(): void {
  if (menuBound) return;
  menuBound = true;
  const open = el('menu-open');
  const menu = el('menu');
  const items = () => [...menu.querySelectorAll('button')];
  const show = (on: boolean, refocus = false) => {
    menu.hidden = !on;
    open.setAttribute('aria-expanded', String(on));
    if (on) items()[0]?.focus({ preventScroll: true });
    else if (refocus) open.focus({ preventScroll: true });
  };
  open.onclick = () => show(menu.hasAttribute('hidden'));
  // Sound is a switch: the menu stays open so the player sees it change. Any other pick closes
  // the menu before the pick runs, with the focus on the menu button, so the dialog it opens
  // gives the focus back there when it closes.
  menu.addEventListener(
    'click',
    (e) => {
      const b = e.target instanceof Element ? e.target.closest('button') : null;
      if (b && b.id !== 'sound') show(false, true);
    },
    true
  );
  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && e.target instanceof Node && !menu.contains(e.target) && !open.contains(e.target)) show(false);
  });
  menu.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      show(false, true);
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    e.stopPropagation();
    const list = items();
    const at = list.findIndex((b) => b === document.activeElement);
    const next = (at + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length;
    list[next]?.focus({ preventScroll: true });
  });
}

export type NavHandlers = { prev: () => void; next: () => void; leaderboard: () => void; levels: () => void; help: () => void };

export function openControlsHelp(): void {
  const dialog = el('controls-help');
  if (dialog instanceof HTMLDialogElement && !dialog.open) dialog.showModal();
}

/** Points the header buttons at the current delivery. */
export function bindNav(handlers: NavHandlers): void {
  el('help-open').onclick = handlers.help;
  el('prev').onclick = handlers.prev;
  el('next').onclick = handlers.next;
  el('board-open').onclick = handlers.leaderboard;
  el('levels-open').onclick = handlers.levels;
  bindMenu();
}

/** The star on the card of a piece with an ability. */
const STAR_BADGE = '<i class="ability" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17.1l-5.9 3.2 1.3-6.5L2.5 9.3l6.6-.8z" /></svg></i>';

/** A note with its full stop. Some notes are whole sentences and bring their own. */
const ended = (note: string): string => (/[.!?]$/.test(note) ? note : `${note}.`);

export type InventoryItem = {
  id: string;
  name: string;
  note: string;
  icon: string;
  count: () => number;
  emptyLabel?: string;
  /** Adds behaviour of its own to the card once it is built, such as an animal's tip. */
  decorate?: (b: HTMLButtonElement) => void;
  /** A piece with an ability of its own: a star on its card says to tap it and find out. */
  special?: boolean;
};
/** `select` marks a card as the active one without picking it (after a tool is put away). */
export type Inventory = { update: () => void; select: (id: string) => void };

export function inventory(items: InventoryItem[], onPick: (id: string) => void): Inventory {
  let active = items[0]?.id ?? '';
  const host = el('inventory');
  const rows = items.map((it) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = it.special ? 'part special' : 'part';
    b.innerHTML = `${it.icon}<b class="count" aria-hidden="true"></b>${it.special ? STAR_BADGE : ''}<span class="part-text"><span class="part-name">${it.name}</span></span>`;
    b.onclick = () => {
      active = it.id;
      onPick(it.id);
      update();
      // What the piece does, the moment it matters.
      if (it.note) say(`${it.name}. ${ended(it.note)}`);
      b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    it.decorate?.(b);
    return { b, it, count: b.querySelector('.count') };
  });
  host.replaceChildren(...rows.map((r) => r.b));
  host.scrollLeft = 0;
  // A mouse wheel scrolls the row sideways, since the row has nothing to scroll up and down.
  host.onwheel = (e) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || host.scrollWidth <= host.clientWidth) return;
    e.preventDefault();
    host.scrollLeft += e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * 40 : e.deltaY;
  };
  function update(): void {
    for (const { b, it, count } of rows) {
      const left = it.count();
      b.classList.toggle('active', active === it.id);
      b.classList.toggle('empty', left <= 0);
      b.setAttribute('aria-pressed', String(active === it.id));
      if (count) count.textContent = left > 0 ? String(left) : '✓';
      b.setAttribute('aria-label', `${it.name}, ${left > 0 ? `${left} left` : (it.emptyLabel ?? 'all loaded')}.${it.note ? ` ${ended(it.note)}` : ''}`);
    }
  }
  update();
  return {
    update,
    select(id: string) {
      active = id;
      update();
    },
  };
}

export type ResultView = {
  title: string;
  /** What happened on the run, under More about this run. */
  detail: string;
  /** A line under the title on the card itself, for a card with no scores (the end of a replay). */
  lead?: string;
  points: string;
  best: string;
  note: string;
  /** Short lines about how other drivers did, shown once the server answers. */
  stats: string[];
  actions: Control[];
  /** 0 to 3 stars; leave out for a card without a rating. */
  stars?: number;
  /** A special mission's outcome: under the title when it failed, else first under More about this run. */
  mission?: { done: boolean; text: string };
  /** What the passengers thought of the ride, out of five stars. */
  reviews?: { who: string; stars: number; quote: string; kind?: string }[];
  /** The score as numbers, so it can count up. `points` is used when this is missing. */
  score?: { points: number; max: number };
  /** How long the drive took, and what the clock added or took away. */
  time?: { seconds: number; points: number };
  /** What this run earned for the garage: "New paint for your truck: Sky blue." */
  unlock?: string;
  /** Tries still to come on this delivery, for a delivery that has a limit. */
  triesLeft?: number;
};

/**
 * The second sticker beside the score: the player's place on the leaderboard once the score is
 * on it, "Saving…" while it goes, and their best when there is no leaderboard to place them on.
 */
let place: { rank: number; players: number; today: boolean } | { saving: true; today: boolean } | null = null;
let best = '';
let bestToday = false;

function showSecond(): void {
  const label = el('result-second-label');
  const value = el('result-best');
  if (place) {
    label.textContent = place.today ? 'Place today' : 'Place';
    figure(value, 'saving' in place ? 'Saving…' : `#${place.rank.toLocaleString('en-US')} of ${place.players.toLocaleString('en-US')}`);
    // The place lands with a little pop once the leaderboard has answered.
    value.classList.remove('landed');
    if (!('saving' in place)) {
      void value.offsetWidth;
      value.classList.add('landed');
    }
  } else {
    label.textContent = bestToday ? 'Best today' : 'Your best';
    figure(value, best);
  }
}

/** Whether the player last left More about this run open; the next card opens the same way. */
let moreOpen = false;

export function showResult(view: ResultView): void {
  el('result-title').textContent = view.title;
  const tries = el('result-tries');
  tries.hidden = view.triesLeft === undefined;
  if (view.triesLeft !== undefined) {
    const left = view.triesLeft;
    const text = document.createElement('span');
    text.textContent = left === 0 ? 'No tries left' : left === 1 ? '1 try left' : `${left} tries left`;
    tries.replaceChildren(triesPips(left), text);
    tries.classList.toggle('none', left === 0);
  }
  const lead = el('result-lead');
  lead.textContent = view.lead ?? '';
  lead.hidden = !view.lead;
  el('result-detail').textContent = view.detail;
  el('result-scores').hidden = false;
  const stars = el('result-stars');
  stars.hidden = view.stars === undefined;
  if (view.stars !== undefined) {
    const n = view.stars;
    stars.setAttribute('aria-label', `${n} of 3 stars`);
    stars.querySelectorAll('svg').forEach((s, i) => s.classList.toggle('on', i < n));
  }
  const time = el('result-time');
  time.hidden = !view.time;
  time.classList.toggle('losing', (view.time?.points ?? 0) < 0);
  if (view.time) {
    el('result-time-taken').textContent = `${view.time.seconds.toFixed(1)}s`;
    el('result-time-points').textContent = signed(view.time.points);
  }
  const mission = el('result-mission');
  mission.hidden = !view.mission;
  if (view.mission && !view.mission.done) {
    // A failed mission is stamped on the card in one big word, with the reason under it.
    const stamp = document.createElement('span');
    stamp.className = 'stamp';
    stamp.textContent = 'Failed';
    const pause = document.createElement('span');
    pause.className = 'visually-hidden';
    pause.textContent = ': ';
    const why = document.createElement('span');
    why.className = 'why';
    why.textContent = failedReason(view.mission.text);
    mission.replaceChildren(stamp, pause, why);
  } else {
    mission.textContent = view.mission?.text ?? '';
  }
  mission.className = `mission ${view.mission?.done ? 'done' : 'failed'}`;
  // A failed mission is why the card shows one star at most, so it goes under the title. A kept
  // one waits under More about this run.
  if (view.mission && !view.mission.done) el('result-title').after(mission);
  else el('result-more').querySelector('.more-body')?.prepend(mission);
  shownReviews = view.reviews ?? [];
  fact = null;
  factRoll = Math.random();
  el('result-unlock').hidden = !view.unlock;
  el('result-unlock-text').textContent = view.unlock ?? '';
  el('result-unlock-open').onclick = openGarage;
  // A new card starts without the last delivery's photos.
  showTrip(null);
  el('name-form').hidden = true;
  onNameSubmit = null;
  showStanding(null);
  updateResult({ ...view, scope: 'all' });
  if (view.score) countUp(el('result-points'), view.score.points, ` of ${view.score.max}`);
  const more = el('result-more');
  more.hidden = false;
  if (more instanceof HTMLDetailsElement) {
    more.open = moreOpen;
    if (!more.dataset.bound) {
      more.dataset.bound = '1';
      more.addEventListener('toggle', () => {
        moreOpen = more.open;
        // Flyers slap up as the fold opens. A flyer rebuilt for a late photo has no class, so it stays put.
        for (const flyer of more.querySelectorAll('.flyer')) flyer.classList.toggle('slap', more.open);
        syncResultScroll();
      });
    }
  }
  // Replay the pop-in each time the card opens.
  const card = el('result');
  card.style.animation = 'none';
  void card.offsetWidth;
  card.style.animation = '';
  if (view.stars === 3) celebrate();
  const actions = placeActions(view.actions);
  watchResultScroll(card);
  card.hidden = false;
  // A card opened earlier may have been scrolled; each result starts at its title.
  card.scrollTop = 0;
  syncResultScroll();
  // Focus starts on the suggested next step (Next delivery after three stars), so Enter takes it.
  (actions.find((b) => b.dataset.lead) ?? actions.find((b) => b.classList.contains('primary')) ?? actions[0])?.focus({ preventScroll: true });
}

/**
 * Puts the card's buttons in place: the main ones along the bottom, and a replay of the crash
 * with the rest of the run under More about this run. Returns the main ones.
 */
function placeActions(controls: Control[]): HTMLButtonElement[] {
  const made = controls.map((c) => ({ c, b: makeButton(c) }));
  const main = made.filter(({ c }) => c.key !== 'crash').map(({ b }) => b);
  el('result-actions').replaceChildren(...main);
  el('result-more-actions').replaceChildren(...made.filter(({ c }) => c.key === 'crash').map(({ b }) => b));
  return main;
}

let resultScrollWatched = false;

/** Keeps the `overflowing` class on the result card in step with its scroll position and size. */
function watchResultScroll(card: HTMLElement): void {
  if (resultScrollWatched) return;
  resultScrollWatched = true;
  card.addEventListener('scroll', syncResultScroll, { passive: true });
  if (typeof ResizeObserver === 'function') new ResizeObserver(syncResultScroll).observe(card);
}

/**
 * The result actions stay pinned to the bottom of the card. While more of the card is
 * hidden under them, they get a top edge so the cut-off content reads as scrollable.
 */
function syncResultScroll(): void {
  const card = el('result');
  card.classList.toggle('overflowing', !card.hidden && card.scrollTop + card.clientHeight < card.scrollHeight - 2);
}

/**
 * `today` labels Best as the day's, for the board of the delivery of the day.
 * A new result card starts with the all-time label.
 */
export type ResultUpdate = Partial<Pick<ResultView, 'points' | 'best' | 'note' | 'stats'>> & { scope?: 'today' | 'all' };

export function updateResult(view: ResultUpdate): void {
  if (view.scope !== undefined) bestToday = view.scope === 'today';
  if (view.points !== undefined) figure(el('result-points'), view.points);
  if (view.best !== undefined) best = view.best;
  if (view.scope !== undefined || view.best !== undefined) showSecond();
  if (view.note !== undefined) el('result-note').textContent = view.note;
  if (view.stats !== undefined) showFact(view.stats);
  syncResultScroll();
}

/**
 * Where the score sits on the board. The player's place among the drivers ("#12 of 180") goes
 * in the sticker beside the score; under More about this run come a headline and a bell curve
 * with the score marked and what it beat shaded. On a level that is this run among every run
 * ever ("Top 7% of 412 runs"), so the curve and the number of runs move after each one. On the
 * delivery of the day it is the player's best among the day's drivers ("Top 7% of 180
 * drivers"), so it changes with the drivers. `saving` holds the place while the score goes to
 * the leaderboard; null hides it.
 */
export type Standing =
  | { state: 'saving'; heading: string; today: boolean }
  | {
      state: 'placed';
      heading: string;
      /** The board of the delivery of the day, so the sticker says "Place today". */
      today: boolean;
      rank: number;
      players: number;
      /** The player's best on this board, which is what the rank is for. */
      points: number;
      spread: Spread | null;
      /**
       * This run among all the board's runs, itself included, and its points. Absent from a
       * server that doesn't count runs: the card then places the best among the drivers' bests.
       */
      run?: { rank: number; runs: number; points: number };
      /** In the Reddit post: posts the result as a comment. */
      onComment?: () => void;
      /** On the web build: the name the score went under, and a way to change it. */
      who?: { name: string; onRename: () => void };
    };

const count = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

export function showStanding(view: Standing | null): void {
  const host = el('result-standing');
  host.hidden = !view;
  place = view === null ? null : view.state === 'saving' ? { saving: true, today: view.today } : { rank: view.rank, players: view.players, today: view.today };
  showSecond();
  if (!view) {
    host.replaceChildren();
    syncResultScroll();
    return;
  }
  const title = document.createElement('h3');
  title.id = 'standing-title';
  title.textContent = view.heading;
  const parts: HTMLElement[] = [title];

  if (view.state === 'saving') {
    host.classList.add('saving');
    const wait = document.createElement('p');
    wait.className = 'standing-wait';
    wait.textContent = 'Putting your score on the leaderboard…';
    parts.push(wait, bellChart({ max: 1, counts: [1], mean: 0.5, sd: 0.17 }, null, 0));
    host.replaceChildren(...parts);
    syncResultScroll();
    return;
  }

  host.classList.remove('saving');
  const { rank, players } = view;

  // "Top 7%" as the headline: this run among every run, or the best among the drivers' bests
  // from a server that doesn't count runs. The first run, and the best one, get words of their own.
  const spot = view.run
    ? { rank: view.run.rank, of: view.run.runs, points: view.run.points, one: 'run', many: 'runs', mine: 'This run' }
    : { rank, of: players, points: view.points, one: 'driver', many: 'drivers', mine: 'Your best' };
  const top = document.createElement('p');
  top.className = 'standing-top';
  const big = document.createElement('b');
  const small = document.createElement('span');
  if (spot.of <= 1) {
    big.textContent = 'First driver';
    small.textContent = 'Nobody else has finished this one yet.';
  } else if (spot.rank === 1) {
    big.textContent = 'Top spot';
    small.textContent = `The best of ${count(spot.of, spot.one, spot.many)}.`;
  } else {
    big.textContent = `Top ${topShare(spot.rank, spot.of)}%`;
    small.textContent = `of ${count(spot.of, spot.one, spot.many)}`;
  }
  top.append(big, ' ', small);
  parts.push(top);

  if (view.spread && spot.of > 1) {
    parts.push(bellChart(view.spread, spot.points, (spot.of - spot.rank) / (spot.of - 1), { mine: spot.mine, many: spot.many }));
  }

  // Under the chart: the web player's name with a way to change it, and in the Reddit post a
  // way to share the result.
  const foot = document.createElement('div');
  foot.className = 'standing-foot';
  const who = document.createElement('p');
  who.className = 'standing-who';
  if (view.who) {
    const name = document.createElement('b');
    name.textContent = view.who.name;
    who.append('As ', name, ' ', linkButton('Change name', view.who.onRename));
  }
  if (view.onComment) foot.append(linkButton('Post your score as a comment', view.onComment));
  if (view.who || view.onComment) {
    foot.prepend(who);
    parts.push(foot);
  }
  host.replaceChildren(...parts);
  syncResultScroll();
}

function linkButton(text: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'link';
  b.textContent = text;
  b.onclick = onClick;
  return b;
}

const SVG = 'http://www.w3.org/2000/svg';
const CURVE_STEPS = 64;

/**
 * The bell curve of the board's scores from 0 to the delivery's best possible score: the normal
 * distribution with their mean and standard deviation. The part left of the player's score, the
 * runs it beat, is shaded in the sun colour, and a red dot on the curve marks the score.
 * `beaten` (0 to 1) and `words` only word the description. With `mine` null it is a faint
 * placeholder.
 */
function bellChart(
  spread: Spread,
  mine: number | null,
  beaten: number,
  words: { mine: string; many: string } = { mine: 'This run', many: 'runs' }
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'bell-wrap';
  const plot = document.createElement('div');
  plot.className = 'bell';
  const max = Math.max(1e-9, spread.max);
  // Drawn in a 100 by 50 box stretched to the plot: x is the share of the range, y is down.
  const at = (i: number) => {
    const x = (i / CURVE_STEPS) * max;
    return { x: (100 * i) / CURVE_STEPS, y: 50 - 46 * bellAt(x, spread) };
  };
  const points = Array.from({ length: CURVE_STEPS + 1 }, (_, i) => at(i));
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join('');
  const area = (upTo: number) => {
    const inside = points.filter((p) => p.x <= upTo);
    const end = { x: upTo, y: 50 - 46 * bellAt((upTo / 100) * max, spread) };
    const edge = [...inside, end];
    return `M0 50${edge.map((p) => `L${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join('')}L${upTo.toFixed(2)} 50Z`;
  };
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 100 50');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const path = (d: string, cls: string) => {
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', d);
    p.setAttribute('class', cls);
    p.setAttribute('vector-effect', 'non-scaling-stroke');
    svg.append(p);
  };
  path(area(100), 'bell-all');
  const share = mine === null ? 0 : Math.max(0, Math.min(100, (100 * mine) / max));
  if (mine !== null) path(area(share), 'bell-beaten');
  // A dashed line up to the top of the bell marks the average.
  const meanAt = Math.max(0, Math.min(100, (100 * spread.mean) / max));
  if (mine !== null) path(`M${meanAt.toFixed(2)} 50L${meanAt.toFixed(2)} 4`, 'bell-mean-line');
  path(line, 'bell-line');
  plot.append(svg);

  if (mine === null) {
    plot.setAttribute('aria-hidden', 'true');
  } else {
    // The player's score: a red dot on the curve.
    const marker = document.createElement('span');
    marker.className = 'bell-you';
    marker.style.left = `${share}%`;
    // How far down the plot the curve is at the player's score, 0 at the top.
    marker.style.setProperty('--t', ((50 - 46 * bellAt(mine, spread)) / 50).toFixed(3));
    plot.append(marker);
    const scored = spread.counts.reduce((a, b) => a + b, 0);
    plot.setAttribute('role', 'img');
    plot.setAttribute(
      'aria-label',
      `A bell curve of how ${scored.toLocaleString('en-US')} ${words.many} scored, centred on ${Math.round(spread.mean).toLocaleString('en-US')} ` +
        `of ${spread.max.toLocaleString('en-US')} points. ${words.mine}, ${mine.toLocaleString('en-US')}, beat ${Math.round(100 * beaten)}% of the others.`
    );
  }
  const axis = document.createElement('div');
  axis.className = 'spread-axis';
  axis.setAttribute('aria-hidden', 'true');
  const low = document.createElement('span');
  low.textContent = '0';
  // The average sits under its dashed line, slid along only as far as it takes to stay clear
  // of the labels at the two ends, and hidden when the card is too narrow for all three.
  const middle = document.createElement('span');
  middle.className = 'bell-mean';
  middle.style.left = `${meanAt}%`;
  middle.textContent = mine === null ? '' : `avg ${Math.round(spread.mean).toLocaleString('en-US')}`;
  const high = document.createElement('span');
  high.textContent = mine === null ? '' : `${spread.max.toLocaleString('en-US')} pts`;
  axis.append(low, middle, high);
  if (mine !== null && typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      const width = axis.clientWidth;
      if (!width) return;
      const half = middle.offsetWidth / 2;
      const from = low.offsetWidth + 8 + half;
      const to = width - high.offsetWidth - 8 - half;
      middle.style.visibility = to < from ? 'hidden' : '';
      middle.style.left = `${Math.max(from, Math.min(to, (meanAt / 100) * width))}px`;
    }).observe(axis);
  }
  wrap.append(plot, axis);
  return wrap;
}

const STAR_PATH = 'M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17.1l-5.9 3.2 1.3-6.5L2.5 9.3l6.6-.8z';

/** Five small outlined stars, drawn like the big ones so the empty ones stay visible on white. */
function reviewStars(n: number): string {
  return Array.from(
    { length: 5 },
    (_, i) => `<svg viewBox="0 0 24 24" aria-hidden="true"${i < n ? ' class="on"' : ''}><path d="${STAR_PATH}" /></svg>`
  ).join('');
}

/** The reviews of the card being shown; each goes beside its animal's poster. */
let shownReviews: NonNullable<ResultView['reviews']> = [];

/** One review: five stars and a quote, with the name when it has no poster to sit beside. */
function reviewNote(r: NonNullable<ResultView['reviews']>[number], named: boolean): HTMLElement {
  const box = document.createElement('div');
  box.className = 'review';
  if (named) {
    const who = document.createElement('b');
    who.textContent = r.who;
    box.append(who);
  }
  const stars = document.createElement('span');
  stars.className = 'review-stars';
  stars.setAttribute('role', 'img');
  stars.setAttribute('aria-label', `${r.who}: ${r.stars} of 5 stars`);
  stars.innerHTML = reviewStars(Math.max(0, Math.min(5, Math.round(r.stars))));
  const quote = document.createElement('q');
  quote.textContent = r.quote;
  box.append(stars, quote);
  return box;
}

/**
 * One fact under the score, picked at random from the lines about this run and the other
 * drivers, and the facts about the animals aboard. It stays put while the server's lines come in.
 */
let fact: string | null = null;
let factRoll = 0;
let factExtras: string[] = [];

export function setFactExtras(lines: string[]): void {
  factExtras = lines;
}

function showFact(stats: string[]): void {
  const pool = [...stats, ...factExtras];
  if (fact === null || !pool.includes(fact)) fact = pool[Math.floor(factRoll * pool.length)] ?? null;
  const host = el('result-fact');
  host.hidden = !fact;
  el('result-fact-text').textContent = fact ?? '';
}

/** A kind of piece that didn't arrive whole: its cargo icon and "Two small cartons fell out." */
export type TripLoss = { icon: string; text: string; count: number };

/** The before-and-after photos (image addresses) and what was lost on the way. */
export type TripView = {
  before: string | null;
  after: string | null;
  /** Each passenger's result; completePoster artwork already contains tape and tabs. */
  animals: { name: string; kind?: string; art: string; paper: string; outcome?: 'arrived' | 'lost'; completePoster?: boolean }[];
  losses: TripLoss[];
};

function heading(text: string): HTMLHeadingElement {
  const h = document.createElement('h3');
  h.textContent = text;
  return h;
}

/** A photo in a white frame with a caption under it, like a print stuck in an album. */
function photoCard(url: string, alt: string, caption: string): HTMLElement {
  const figure = document.createElement('figure');
  figure.className = 'photo';
  const img = document.createElement('img');
  img.alt = alt;
  img.decoding = 'async';
  // A photo that loads late makes the card taller: the pinned actions may need their edge.
  img.onload = syncResultScroll;
  img.src = url;
  const text = document.createElement('figcaption');
  text.textContent = caption;
  figure.append(img, text);
  return figure;
}

/**
 * Shows the load as it set off next to what reached the depot, each animal's outcome,
 * and the other pieces lost on the way. Null hides it.
 */
export function showTrip(view: TripView | null): void {
  const host = el('result-trip');
  const parts: HTMLElement[] = [];
  if (view && (view.before || view.after)) {
    const photos = document.createElement('div');
    photos.className = 'trip-photos';
    // Captioned like the road's own Start and Finish signs (capitals come from game.css).
    if (view.before) photos.append(photoCard(view.before, 'The truck as you packed it, at the start of the drive.', 'Start'));
    if (view.after) photos.append(photoCard(view.after, 'The truck as it reached the depot.', 'Finish'));
    parts.push(heading('Before and after'), photos);
  }
  // Each animal's poster with its review beside it; a review whose animal has no poster stands alone.
  const reviews = view ? shownReviews : [];
  if (view?.animals.length || reviews.length) {
    parts.push(heading('Animal passengers'));
    const list = document.createElement('div');
    list.className = 'trip-animals trip-animal-results';
    const placed = new Set<number>();
    for (const a of view?.animals ?? []) {
      const card = document.createElement('figure');
      card.className = a.completePoster ? 'flyer flyer-illustrated' : 'flyer';
      card.dataset.outcome = a.outcome ?? 'lost';
      card.style.setProperty('--flyer', a.paper);
      card.innerHTML = `<span class="flyer-art" role="img">${a.art}</span><figcaption></figcaption>${
        a.completePoster ? '' : `<span class="flyer-tabs" aria-hidden="true">${'<i></i>'.repeat(7)}</span>`
      }`;
      const arrived = a.outcome === 'arrived';
      card.querySelector('.flyer-art')?.setAttribute('aria-label',
        `${arrived ? 'An arrived' : 'A lost'} poster for ${a.name}. ${arrived ? 'Arrived safely.' : 'Lost.'}`);
      const caption = card.querySelector('figcaption');
      if (caption) caption.textContent = a.name;
      const row = document.createElement('div');
      row.className = 'trip-animal';
      row.append(card);
      const at = reviews.findIndex((r, i) => !placed.has(i) && (r.kind ? r.kind === a.kind : r.who === a.name));
      const r = reviews[at];
      if (r) {
        placed.add(at);
        row.append(reviewNote(r, false));
      }
      list.append(row);
    }
    reviews.forEach((r, i) => {
      if (placed.has(i)) return;
      const row = document.createElement('div');
      row.className = 'trip-animal';
      row.append(reviewNote(r, true));
      list.append(row);
    });
    parts.push(list);
  }
  // A picture of each kind of piece lost, with how many: the sentence is there for screen readers.
  if (view?.losses.length) {
    parts.push(heading('Lost'));
    const list = document.createElement('ul');
    list.className = 'trip-lost';
    for (const loss of view.losses) {
      const li = document.createElement('li');
      li.title = loss.text;
      li.innerHTML = `<span class="trip-icon" aria-hidden="true">${loss.icon}</span><b aria-hidden="true">×${loss.count}</b><span class="visually-hidden"></span>`;
      const text = li.lastElementChild;
      if (text) text.textContent = loss.text;
      list.append(li);
    }
    parts.push(list);
  }
  host.replaceChildren(...parts);
  host.hidden = !parts.length;
  syncResultScroll();
}

let onNameSubmit: ((name: string) => void) | null = null;

/** What the name form asks for: the player's name on the leaderboard unless told otherwise. */
export type NameAsk = { label: string; action: string; maxLength: number; placeholder?: string };
const PLAYER_NAME: NameAsk = { label: 'Name on the leaderboard', action: 'Save name', maxLength: 20 };

/**
 * Asks for a name inside the result card: a leaderboard name on the web build, where players
 * have no Reddit account, or what `ask` says, such as a level's name. `onName` gets what was
 * typed; answer a bad name with `nameNote`.
 */
export function askName(note: string, current: string, onName: (name: string) => void, ask: NameAsk = PLAYER_NAME): void {
  const form = el('name-form');
  const input = el('player-name');
  if (!(form instanceof HTMLFormElement) || !(input instanceof HTMLInputElement)) return;
  const label = form.querySelector('label');
  const action = form.querySelector('button[type="submit"]');
  if (label) label.textContent = ask.label;
  if (action) action.textContent = ask.action;
  input.maxLength = ask.maxLength;
  input.placeholder = ask.placeholder ?? '';
  input.setAttribute('autocomplete', ask === PLAYER_NAME ? 'nickname' : 'off');
  input.autocapitalize = ask === PLAYER_NAME ? 'words' : 'sentences';
  onNameSubmit = onName;
  if (!form.dataset.bound) {
    form.dataset.bound = '1';
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      onNameSubmit?.(input.value);
    });
  }
  input.value = current;
  nameNote(note);
  form.hidden = false;
  syncResultScroll();
  input.focus({ preventScroll: true });
  form.scrollIntoView({ block: 'nearest' });
}

export function nameNote(text: string): void {
  el('name-note').textContent = text;
}

export function hideNameForm(): void {
  const form = el('name-form');
  if (form.contains(document.activeElement)) {
    const host = el('result-actions');
    (host.querySelector<HTMLElement>('button.primary') ?? host.querySelector('button'))?.focus({ preventScroll: true });
  }
  form.hidden = true;
  onNameSubmit = null;
  syncResultScroll();
}

/** A plain card for the end of a replay: title, one line and actions, no scores. */
export function showMessageCard(title: string, detail: string, actions: Control[], triesLeft?: number): void {
  // A message is not a delivery: no fact under it.
  factExtras = [];
  showResult({ title, lead: detail, detail: '', points: '', best: '', note: '', stats: [], reviews: [], actions, ...(triesLeft === undefined ? {} : { triesLeft }) });
  el('result-scores').hidden = true;
  el('result-more').hidden = true;
}

/** "Mission failed: the cake broke." as its reason alone, "The cake broke.", for under the stamp. */
const failedReason = (text: string): string => {
  const reason = text.replace(/^(?:mission )?failed:\s*/i, '');
  return reason.charAt(0).toUpperCase() + reason.slice(1);
};

/** Swaps the result actions, keeping keyboard focus on the same action if it survives. */
export function resultActions(actions: Control[]): void {
  const host = el('result-actions');
  const focused = document.activeElement instanceof HTMLElement && host.contains(document.activeElement) ? document.activeElement.dataset.key : undefined;
  const buttons = placeActions(actions);
  buttons.find((b) => b.dataset.key === focused)?.focus({ preventScroll: true });
  syncResultScroll();
}

export function hideResult(): void {
  const card = el('result');
  const focused = document.activeElement;
  card.hidden = true;
  // Focus left on an action inside the hidden card would be lost: hand it to the truck.
  if (focused instanceof HTMLElement && card.contains(focused)) {
    document.querySelector<HTMLElement>('#game-container canvas')?.focus({ preventScroll: true });
  }
  syncResultScroll();
}

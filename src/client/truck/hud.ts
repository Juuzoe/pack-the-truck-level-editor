/** The HTML around the canvas: header, status, inventory, controls and the result card. */

import confetti from 'canvas-confetti';
import { barOf, topShare, type Spread } from '../../shared/spread';

const el = (id: string): HTMLElement => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id} in game.html`);
  return found;
};

/** Announced to screen readers through the live region. */
export function say(s: string): void {
  el('msg').textContent = s;
}

/** A colour for each status chip, read from its text: losses red, a full load green. */
function statKind(s: string): string {
  if (/^(Lost|Broken) [1-9]/.test(s)) return 'bad';
  const loaded = /^Loaded (\d+) of (\d+)$/.exec(s);
  if (loaded && loaded[1] === loaded[2]) return 'good';
  if (s.startsWith('Route')) return 'route';
  if (s.startsWith('Bonus')) return 'bonus';
  if (s.startsWith('Mission')) return 'mission';
  // `paused` also lights up the Resume button (see game.css).
  if (s === 'Paused') return 'tag paused';
  if (s === 'Replay' || s === 'Custom settings' || s === 'Today’s delivery') return 'tag';
  return '';
}

export function status(...items: string[]): void {
  const host = el('stats');
  const text = items.join('|');
  if (host.dataset.text === text) return;
  host.dataset.text = text;
  host.replaceChildren(
    ...items.map((s) => {
      const item = document.createElement('span');
      const kind = statKind(s);
      item.className = kind ? `stat ${kind}` : 'stat';
      const route = /^Route (\d+)%/.exec(s);
      if (route) item.style.setProperty('--p', `${route[1]}%`);
      item.textContent = s;
      return item;
    })
  );
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/**
 * Writes a result figure. "715 of 950" shows the number large and "of 950" small, so the
 * score boxes stay one line high on a phone; words in place of a number are set smaller.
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
  el('level').textContent = `${index + 1} of ${count}`;
  el('job').textContent = name;
  el('details').textContent = details;
}

export function reset(): void {
  el('inventory').replaceChildren();
  showInventory(true);
  setControls([]);
  hideResult();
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
  el('hint').hidden = !packing;
}

export type Control = {
  key: string;
  label: string;
  onClick: () => void;
  primary?: boolean;
  /** Toggle buttons report their state to assistive tech. */
  pressed?: boolean;
  /** An inline SVG; on narrow screens the button shows only the icon. */
  icon?: string;
};

export function makeButton(c: Control): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.key = c.key;
  if (c.icon) {
    b.className = 'icon labelled';
    b.setAttribute('aria-label', c.label);
    b.innerHTML = `${c.icon}<span>${c.label}</span>`;
  } else {
    b.textContent = c.label;
  }
  if (c.primary) b.classList.add('primary');
  if (c.pressed !== undefined) b.setAttribute('aria-pressed', String(c.pressed));
  b.onclick = c.onClick;
  return b;
}

/** Replaces the control bar. Returns the buttons by key for in-place updates. */
export function setControls(controls: Control[]): Map<string, HTMLButtonElement> {
  const buttons = new Map(controls.map((c) => [c.key, makeButton(c)]));
  el('controls').replaceChildren(...buttons.values());
  return buttons;
}

export type NavHandlers = { restart: () => void; prev: () => void; next: () => void; leaderboard: () => void };

/** Points the header buttons at the current delivery. */
export function bindNav(handlers: NavHandlers): void {
  el('restart').onclick = handlers.restart;
  el('prev').onclick = handlers.prev;
  el('next').onclick = handlers.next;
  el('board-open').onclick = handlers.leaderboard;
}

export type InventoryItem = { id: string; name: string; note: string; icon: string; count: () => number; emptyLabel?: string };
/** `select` marks a card as the active one without picking it (after a tool is put away). */
export type Inventory = { update: () => void; select: (id: string) => void };

export function inventory(items: InventoryItem[], onPick: (id: string) => void): Inventory {
  let active = items[0]?.id ?? '';
  const host = el('inventory');
  const rows = items.map((it) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'part';
    b.innerHTML = `${it.icon}<span><span class="part-name">${it.name}</span><small><b class="count"></b></small>${
      it.note ? `<small class="note">${it.note}</small>` : ''
    }</span>`;
    b.onclick = () => {
      active = it.id;
      onPick(it.id);
      update();
    };
    return { b, it, count: b.querySelector('.count') };
  });
  host.replaceChildren(...rows.map((r) => r.b));
  host.scrollLeft = 0;
  function update(): void {
    for (const { b, it, count } of rows) {
      const left = it.count();
      b.classList.toggle('active', active === it.id);
      b.classList.toggle('empty', left <= 0);
      b.setAttribute('aria-pressed', String(active === it.id));
      if (count) count.textContent = left > 0 ? `${left} left` : (it.emptyLabel ?? 'All loaded');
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
  detail: string;
  points: string;
  best: string;
  note: string;
  /** Short lines about how other drivers did, shown once the server answers. */
  stats: string[];
  actions: Control[];
  /** 0 to 3 stars; leave out for a card without a rating. */
  stars?: number;
  /** A special mission's outcome, shown as a banner under the title. */
  mission?: { done: boolean; text: string };
  /** What the passengers thought of the ride, out of five stars. */
  reviews?: { who: string; stars: number; quote: string }[];
  /** The score as numbers, so it can count up. `points` is used when this is missing. */
  score?: { points: number; max: number };
};

export function showResult(view: ResultView): void {
  el('result-title').textContent = view.title;
  el('result-detail').textContent = view.detail;
  el('result-scores').hidden = false;
  const stars = el('result-stars');
  stars.hidden = view.stars === undefined;
  if (view.stars !== undefined) {
    const n = view.stars;
    stars.setAttribute('aria-label', `${n} of 3 stars`);
    stars.querySelectorAll('svg').forEach((s, i) => s.classList.toggle('on', i < n));
  }
  const mission = el('result-mission');
  mission.hidden = !view.mission;
  mission.textContent = view.mission?.text ?? '';
  mission.className = `mission ${view.mission?.done ? 'done' : 'failed'}`;
  renderReviews(view.reviews ?? []);
  // A new card starts without the last delivery's photos; the delivery adds its own.
  showTrip(null);
  el('name-form').hidden = true;
  onNameSubmit = null;
  showStanding(null);
  updateResult({ ...view, scope: 'all' });
  if (view.score) countUp(el('result-points'), view.score.points, ` of ${view.score.max}`);
  // Replay the pop-in each time the card opens.
  const card = el('result');
  card.style.animation = 'none';
  void card.offsetWidth;
  card.style.animation = '';
  if (view.stars === 3) celebrate();
  const actions = view.actions.map(makeButton);
  el('result-actions').replaceChildren(...actions);
  watchResultScroll(card);
  card.hidden = false;
  // A card opened earlier may have been scrolled; each result starts at its title.
  card.scrollTop = 0;
  syncResultScroll();
  // Focus starts on the suggested next step (Next delivery after three stars), so Enter takes it.
  (actions.find((b) => b.classList.contains('primary')) ?? actions[0])?.focus({ preventScroll: true });
}

let resultScrollWatched = false;

/** Keeps the `more` class on the result card in step with its scroll position and size. */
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
  card.classList.toggle('more', !card.hidden && card.scrollTop + card.clientHeight < card.scrollHeight - 2);
}

/**
 * `today` labels Best as the day's, for the board of the delivery of the day.
 * A new result card starts with the all-time label.
 */
export type ResultUpdate = Partial<Pick<ResultView, 'points' | 'best' | 'note' | 'stats'>> & { scope?: 'today' | 'all' };

export function updateResult(view: ResultUpdate): void {
  if (view.scope !== undefined) {
    const today = view.scope === 'today';
    const label = (id: string, text: string) => {
      const dt = el(id).previousElementSibling;
      if (dt) dt.textContent = text;
    };
    label('result-best', today ? 'Best today' : 'Your best');
  }
  if (view.points !== undefined) figure(el('result-points'), view.points);
  if (view.best !== undefined) figure(el('result-best'), view.best);
  if (view.note !== undefined) el('result-note').textContent = view.note;
  if (view.stats !== undefined) {
    const list = el('result-stats');
    list.replaceChildren(
      ...view.stats.map((s) => {
        const li = document.createElement('li');
        li.textContent = s;
        return li;
      })
    );
    list.hidden = !view.stats.length;
  }
  syncResultScroll();
}

/**
 * Where the score sits among everyone's on the board: "Top 7%", "#12 of 180", and a small
 * chart of how all the drivers' best scores spread out, with the player's bar picked out.
 * `saving` holds the place while the score goes to the leaderboard; null hides it.
 */
export type Standing =
  | { state: 'saving'; heading: string }
  | {
      state: 'placed';
      heading: string;
      rank: number;
      players: number;
      /** The player's best on this board, which is what the rank is for. */
      points: number;
      spread: Spread | null;
      /** Opens the full leaderboard. */
      onBoard: () => void;
      /** On the web build: the name the score went under, and a way to change it. */
      who?: { name: string; onRename: () => void };
    };

const count = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

export function showStanding(view: Standing | null): void {
  const host = el('result-standing');
  host.hidden = !view;
  if (!view) {
    host.replaceChildren();
    syncResultScroll();
    return;
  }
  const head = document.createElement('div');
  head.className = 'standing-head';
  const title = document.createElement('h3');
  title.id = 'standing-title';
  title.textContent = view.heading;
  head.append(title);
  const parts: HTMLElement[] = [head];

  if (view.state === 'saving') {
    host.classList.add('saving');
    const wait = document.createElement('p');
    wait.className = 'standing-wait';
    wait.textContent = 'Putting your score on the leaderboard…';
    parts.push(wait, spreadChart({ max: 1, counts: [2, 3, 5, 7, 8, 7, 5, 3, 2, 1] }, null));
    host.replaceChildren(...parts);
    syncResultScroll();
    return;
  }

  host.classList.remove('saving');
  const { rank, players } = view;
  const place = document.createElement('span');
  place.className = 'standing-rank';
  place.textContent = `#${rank.toLocaleString('en-US')} of ${players.toLocaleString('en-US')}`;
  head.append(place);

  // "Top 7%" as the headline; the first driver, and the leader, get words of their own.
  const top = document.createElement('p');
  top.className = 'standing-top';
  const big = document.createElement('b');
  const small = document.createElement('span');
  if (players <= 1) {
    big.textContent = 'First driver!';
    small.textContent = 'Nobody else has finished this one yet.';
  } else if (rank === 1) {
    big.textContent = 'Top spot!';
    small.textContent = `Ahead of ${count(players - 1, 'other driver', 'other drivers')}.`;
  } else {
    big.textContent = `Top ${topShare(rank, players)}%`;
    small.textContent = `of ${count(players, 'driver', 'drivers')}`;
  }
  top.append(big, ' ', small);
  parts.push(top);

  if (view.spread && players > 1) parts.push(spreadChart(view.spread, view.points));

  // Under the chart: the web player's name with a way to change it, and the full board.
  const foot = document.createElement('div');
  foot.className = 'standing-foot';
  const who = document.createElement('p');
  who.className = 'standing-who';
  if (view.who) {
    const name = document.createElement('b');
    name.textContent = view.who.name;
    who.append('As ', name, ' ', linkButton('Change name', view.who.onRename));
  }
  foot.append(who, linkButton('See the leaderboard', view.onBoard));
  parts.push(foot);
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

/** Bars for each slice of the score range, tallest at full height, with "You" over the player's own. */
function spreadChart(spread: Spread, mine: number | null): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'spread-wrap';
  const chart = document.createElement('div');
  chart.className = 'spread';
  const tallest = Math.max(1, ...spread.counts);
  const yours = mine === null ? -1 : barOf(mine, spread.max, spread.counts.length);
  spread.counts.forEach((n, i) => {
    const bar = document.createElement('span');
    bar.className = i === yours ? 'bar you' : n ? 'bar' : 'bar empty';
    bar.style.setProperty('--h', `${n ? Math.max(8, Math.round((100 * n) / tallest)) : 0}%`);
    bar.style.setProperty('--i', String(i));
    if (i === yours) {
      const tag = document.createElement('b');
      tag.className = 'you-tag';
      tag.textContent = 'You';
      bar.append(tag);
    }
    chart.append(bar);
  });
  if (mine === null) {
    chart.setAttribute('aria-hidden', 'true');
  } else {
    const drivers = spread.counts.reduce((a, b) => a + b, 0);
    chart.setAttribute('role', 'img');
    chart.setAttribute(
      'aria-label',
      `How ${count(drivers, 'driver', 'drivers')} scored, from 0 to ${spread.max.toLocaleString('en-US')} points. ` +
        `Your best, ${mine.toLocaleString('en-US')}, is in bar ${yours + 1} of ${spread.counts.length}.`
    );
  }
  const axis = document.createElement('div');
  axis.className = 'spread-axis';
  axis.setAttribute('aria-hidden', 'true');
  const low = document.createElement('span');
  low.textContent = '0';
  const high = document.createElement('span');
  high.textContent = mine === null ? '' : `${spread.max.toLocaleString('en-US')} pts`;
  axis.append(low, high);
  wrap.append(chart, axis);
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

function renderReviews(reviews: NonNullable<ResultView['reviews']>): void {
  const host = el('result-reviews');
  host.hidden = !reviews.length;
  const list = host.querySelector('ul');
  if (!list) return;
  list.replaceChildren(
    ...reviews.map((r) => {
      const li = document.createElement('li');
      const head = document.createElement('div');
      head.className = 'review-head';
      const who = document.createElement('b');
      who.textContent = r.who;
      const stars = document.createElement('span');
      stars.className = 'review-stars';
      stars.setAttribute('role', 'img');
      stars.setAttribute('aria-label', `${r.stars} of 5 stars`);
      stars.innerHTML = reviewStars(Math.max(0, Math.min(5, Math.round(r.stars))));
      head.append(who, stars);
      const quote = document.createElement('q');
      quote.textContent = r.quote;
      li.append(head, quote);
      return li;
    })
  );
}

/** A kind of piece that didn't arrive whole: its cargo icon and "Two small cartons fell out." */
export type TripLoss = { icon: string; text: string };

/** The before-and-after photos (image addresses) and what was lost on the way. */
export type TripView = {
  before: string | null;
  after: string | null;
  /** Lost animals, each with its picture standing on the road (an SVG). */
  animals: { name: string; art: string }[];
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
 * Shows the load as it set off next to what reached the depot, then what was lost: each lost
 * animal on the road with a Lost sticker, and a line for each kind of piece. Null hides it.
 */
export function showTrip(view: TripView | null): void {
  const host = el('result-trip');
  const parts: HTMLElement[] = [];
  if (view && (view.before || view.after)) {
    const photos = document.createElement('div');
    photos.className = 'trip-photos';
    if (view.before) photos.append(photoCard(view.before, 'The truck as you packed it, at the start of the drive.', 'At the start'));
    if (view.after) photos.append(photoCard(view.after, 'The truck as it reached the depot.', 'At the depot'));
    parts.push(heading('Before and after'), photos);
  }
  if (view && (view.animals.length || view.losses.length)) {
    parts.push(heading('Lost on the way'));
    // The lost animals stand to the side of the list of pieces.
    const lost = document.createElement('div');
    // Several animals line up in a row of their own, over the list.
    lost.className = view.animals.length > 1 ? 'trip-lost-row many' : 'trip-lost-row';
    parts.push(lost);
    if (view.animals.length) {
      const row = document.createElement('div');
      row.className = 'trip-animals';
      for (const a of view.animals) {
        const card = document.createElement('figure');
        card.className = 'photo lost';
        card.innerHTML = `<b class="lost-tag">Lost</b><span class="photo-art" role="img">${a.art}</span><figcaption></figcaption>`;
        card.querySelector('.photo-art')?.setAttribute('aria-label', `${a.name}, left on the road and upset.`);
        const caption = card.querySelector('figcaption');
        if (caption) caption.textContent = a.name;
        row.append(card);
      }
      lost.append(row);
    }
    if (view.losses.length) {
      const list = document.createElement('ul');
      list.className = 'trip-lost';
      for (const loss of view.losses) {
        const li = document.createElement('li');
        li.innerHTML = `<span class="trip-icon" aria-hidden="true">${loss.icon}</span><span></span>`;
        const text = li.lastElementChild;
        if (text) text.textContent = loss.text;
        list.append(li);
      }
      lost.append(list);
    }
  }
  host.replaceChildren(...parts);
  host.hidden = !parts.length;
  syncResultScroll();
}

let onNameSubmit: ((name: string) => void) | null = null;

/**
 * Asks for a leaderboard name inside the result card, on the web build where players have no
 * Reddit account. `onName` gets what was typed; answer a bad name with `nameNote`.
 */
export function askName(note: string, current: string, onName: (name: string) => void): void {
  const form = el('name-form');
  const input = el('player-name');
  if (!(form instanceof HTMLFormElement) || !(input instanceof HTMLInputElement)) return;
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
export function showMessageCard(title: string, detail: string, actions: Control[]): void {
  showResult({ title, detail, points: '', best: '', note: '', stats: [], reviews: [], actions });
  el('result-scores').hidden = true;
}

/** Swaps the result actions, keeping keyboard focus on the same action if it survives. */
export function resultActions(actions: Control[]): void {
  const host = el('result-actions');
  const focused = document.activeElement instanceof HTMLElement && host.contains(document.activeElement) ? document.activeElement.dataset.key : undefined;
  const buttons = actions.map(makeButton);
  host.replaceChildren(...buttons);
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

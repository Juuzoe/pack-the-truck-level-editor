/** The HTML around the canvas: header, status, inventory, controls and the result card. */

const el = (id: string): HTMLElement => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id} in game.html`);
  return found;
};

/** Announced to screen readers through the live region. */
export function say(s: string): void {
  el('msg').textContent = s;
}

export function status(...items: string[]): void {
  const host = el('stats');
  const text = items.join('|');
  if (host.dataset.text === text) return;
  host.dataset.text = text;
  host.replaceChildren(
    ...items.map((s) => {
      const item = document.createElement('span');
      item.className = 'stat';
      item.textContent = s;
      return item;
    })
  );
}

export function hint(text: string): void {
  el('hint').textContent = text;
}

export function level(index: number, count: number, name: string, details: string): void {
  el('level').textContent = `${index + 1} of ${count}`;
  el('job').textContent = name;
  el('details').textContent = details;
}

export function reset(): void {
  el('inventory').replaceChildren();
  setControls([]);
  hideResult();
  say('');
}

/** The cargo list only does something while packing; otherwise it is dimmed and skipped by Tab. */
export function setPacking(packing: boolean): void {
  el('inventory').inert = !packing;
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

export type InventoryItem = { id: string; name: string; note: string; icon: string; count: () => number };
export type Inventory = { update: () => void };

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
      if (count) count.textContent = left > 0 ? `${left} left` : 'All loaded';
    }
  }
  update();
  return { update };
}

export type ResultView = {
  title: string;
  detail: string;
  points: string;
  best: string;
  rank: string;
  note: string;
  actions: Control[];
};

export function showResult(view: ResultView): void {
  el('result-title').textContent = view.title;
  el('result-detail').textContent = view.detail;
  updateResult(view);
  const actions = view.actions.map(makeButton);
  el('result-actions').replaceChildren(...actions);
  el('result').hidden = false;
  actions[0]?.focus({ preventScroll: true });
}

export function updateResult(view: Partial<Pick<ResultView, 'points' | 'best' | 'rank' | 'note'>>): void {
  if (view.points !== undefined) el('result-points').textContent = view.points;
  if (view.best !== undefined) el('result-best').textContent = view.best;
  if (view.rank !== undefined) el('result-rank').textContent = view.rank;
  if (view.note !== undefined) el('result-note').textContent = view.note;
}

/** Swaps the result actions, keeping keyboard focus on the same action if it survives. */
export function resultActions(actions: Control[]): void {
  const host = el('result-actions');
  const focused = document.activeElement instanceof HTMLElement && host.contains(document.activeElement) ? document.activeElement.dataset.key : undefined;
  const buttons = actions.map(makeButton);
  host.replaceChildren(...buttons);
  buttons.find((b) => b.dataset.key === focused)?.focus({ preventScroll: true });
}

export function hideResult(): void {
  el('result').hidden = true;
}

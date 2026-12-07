import { hasKeyboard } from './hud';
import { shapeIcon, type IconPose } from './shapes';

/**
 * A card for each animal with a trick of its own: a little looping picture of the trick, drawn
 * with the game's own art, and one sentence about it. A delivery that carries such an animal
 * opens with its card, before the first piece goes in, the first time the player meets it. In
 * the level editor, and for a card the player closed early, it opens the first time that animal
 * is picked. After that, resting the pointer on the animal for a second (or holding a finger on
 * it, or keeping the keyboard focus on it) shows it again beside the animal. Penguins and
 * giraffes have nothing of their own, so they have none.
 */
const SEEN_KEY = 'pack-the-truck:animal-tips:v1';
const DWELL_MS = 1000;

type Tip = {
  says: string;
  /** The other things in the picture, besides the animal itself. */
  props: string[];
};

const TIPS: Readonly<Record<string, Tip>> = {
  rabbit: { says: 'Rabbits hop about the bed, and a hard bump makes them leap.', props: [] },
  cat: { says: 'Cats prowl, and every third move they pounce, often onto the top of a stack.', props: ['box', 'box2'] },
  sheep: { says: 'Drop something on a sheep and its wool squashes, then bounces it back up.', props: ['box'] },
  tortoise: { says: 'Bump a tortoise on the head and it hides in its shell for a moment, which makes it smaller.', props: ['box'] },
  sloth: { says: 'Sloths sleep. Drop something on one and it wakes up grumpy and throws it towards the open back.', props: ['box', 'z'] },
  crocodile: { says: 'Put something on a crocodile’s mouth and it bites down and holds it there for the whole ride.', props: ['box'] },
  elephant: { says: 'Leave something touching the tip of the trunk and the elephant sneezes it across the truck.', props: ['box', 'puff'] },
  gorilla: { says: 'On a hard bump the gorilla drums its chest, and the cargo around it jumps.', props: ['box', 'box2'] },
  goose: { says: 'A startled goose flaps and half lifts off, so keep it away from the open back.', props: [] },
  duck: { says: 'Daisy’s ducklings follow her around the bed, and she calls out if one falls off.', props: ['duckling', 'duckling2'] },
  duckling: { says: 'Ducklings stay close to Daisy the duck and waddle after her when she moves away.', props: ['duck', 'duckling2'] },
};

/**
 * The moments of a trick that the picture steps through, for the animals whose trick changes
 * how they stand: the first is how the animal waits, and game.css times the rest to the loop.
 * `undefined` is the animal as it is painted.
 */
const POSES: Readonly<Record<string, readonly (IconPose | undefined)[]>> = {
  // Compressed under the carton.
  sheep: [undefined, { mood: 28 }],
  // Inside its shell, down on its belly.
  tortoise: [undefined, { mood: 49, squash: 0.76 }],
  // Asleep, rubbing the bump, throwing.
  sloth: [{ mood: 3 }, { mood: 106 }, { mood: 94 }],
  // Asleep with its jaws open, jaws shut on the carton.
  crocodile: [{ mood: 3 }, { mood: 80 }],
  // The deep breath, the sneeze.
  elephant: [undefined, { mood: 67 }, { mood: 73 }],
};

/** The pictures that show the open back of the truck: the trick sends something out of it. */
const OPEN_BACK = new Set(['sloth', 'goose']);

export const hasAnimalTip = (kind: string): boolean => Object.hasOwn(TIPS, kind);

function seen(): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

/** Kinds already introduced in this page, for when storage is not there. */
const shownHere = new Set<string>();

function markSeen(kind: string): void {
  shownHere.add(kind);
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...seen(), kind])]));
  } catch {
    // Without storage the card shows once per visit.
  }
}

const hasSeen = (kind: string): boolean => shownHere.has(kind) || seen().includes(kind);

/** The small carton's shape is `box`. */
const PROP_SHAPE: Record<string, string> = { box: 'box', box2: 'box', duck: 'duck', duckling: 'duckling', duckling2: 'duckling' };

/** The looping picture: the bed, the animal, and whatever its trick needs. */
function scene(kind: string, tip: Tip): HTMLDivElement {
  const stage = document.createElement('div');
  stage.className = 'tip-scene';
  stage.dataset.kind = kind;
  stage.setAttribute('aria-hidden', 'true');
  const actor = (cls: string, html: string) => {
    const span = document.createElement('span');
    span.className = `tip-actor ${cls}`;
    span.innerHTML = html;
    return span;
  };
  const parts: HTMLElement[] = [];
  if (OPEN_BACK.has(kind)) parts.push(actor('tip-back', '<i></i>'));
  parts.push(actor('tip-bed', ''));
  for (const prop of tip.props) {
    if (prop === 'z') parts.push(actor('tip-z', '<b>z</b><b>z</b><b>z</b>'));
    else if (prop === 'puff') parts.push(actor('tip-puff', '<i></i><i></i><i></i>'));
    else parts.push(actor(`tip-${prop}`, shapeIcon(PROP_SHAPE[prop] ?? 'box')));
  }
  parts.push(actor('tip-animal', (POSES[kind] ?? [undefined]).map((pose) => shapeIcon(kind, pose)).join('')));
  stage.append(...parts);
  return stage;
}

/** What the card says about seeing it again, in the words of the device in hand. */
const againHint = (): string =>
  hasKeyboard() ? 'Rest the pointer on an animal for a second to see this again.' : 'Hold a finger on an animal for a second to see this again.';

/** The card's picture, name and sentence. */
function cardBody(kind: string, title: string, idPrefix: string): HTMLElement[] {
  const tip = TIPS[kind];
  if (!tip) return [];
  const heading = document.createElement('h2');
  heading.id = `${idPrefix}-title`;
  heading.textContent = title;
  const says = document.createElement('p');
  says.textContent = tip.says;
  return [scene(kind, tip), heading, says];
}

/**
 * Opens the card for an animal as a dialog, with a button to close it. The focus goes back
 * where it was.
 */
export function showAnimalTip(kind: string, title: string): void {
  if (!hasAnimalTip(kind)) return;
  hideAnimalPeek();
  document.getElementById('animal-tip')?.remove();
  const opener = document.activeElement;
  const dialog = document.createElement('dialog');
  dialog.id = 'animal-tip';
  dialog.className = 'animal-tip';
  dialog.setAttribute('aria-labelledby', 'animal-tip-title');
  const hint = document.createElement('p');
  hint.className = 'tip-again';
  hint.textContent = againHint();
  const ok = document.createElement('button');
  ok.type = 'button';
  ok.className = 'primary';
  ok.textContent = 'Got it';
  const finish = () => {
    if (dialog.open) dialog.close();
    dialog.remove();
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
  };
  ok.onclick = finish;
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    finish();
  });
  dialog.append(...cardBody(kind, title, 'animal-tip'), hint, ok);
  document.body.append(dialog);
  dialog.showModal();
  ok.focus({ preventScroll: true });
  markSeen(kind);
}

/**
 * Before a delivery: the cards of the animals aboard that the player has not met yet, one
 * after the other in one dialog, so their tricks are known before the first piece goes in.
 * Closing it early leaves the rest for when those animals are picked.
 */
export function introduceAnimals(aboard: readonly { kind: string; title: string }[]): void {
  const kinds = new Set<string>();
  const fresh = aboard.filter((a) => hasAnimalTip(a.kind) && !hasSeen(a.kind) && !kinds.has(a.kind) && kinds.add(a.kind));
  if (!fresh.length) return;
  hideAnimalPeek();
  document.getElementById('animal-tip')?.remove();
  const opener = document.activeElement;
  const dialog = document.createElement('dialog');
  dialog.id = 'animal-tip';
  dialog.className = 'animal-tip';
  dialog.setAttribute('aria-labelledby', 'animal-tip-title');
  const finish = () => {
    if (dialog.open) dialog.close();
    dialog.remove();
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
  };
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    finish();
  });
  const show = (at: number) => {
    const animal = fresh[at];
    if (!animal) {
      finish();
      return;
    }
    const last = at === fresh.length - 1;
    const lead = document.createElement('p');
    lead.className = 'tip-lead';
    lead.textContent = fresh.length > 1 ? `On this delivery, passenger ${at + 1} of ${fresh.length}.` : 'On this delivery.';
    const hint = document.createElement('p');
    hint.className = 'tip-again';
    hint.textContent = againHint();
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'primary';
    ok.textContent = last ? 'Start packing' : 'Next passenger';
    ok.onclick = () => show(at + 1);
    dialog.replaceChildren(lead, ...cardBody(animal.kind, animal.title, 'animal-tip'), hint, ok);
    ok.focus({ preventScroll: true });
    markSeen(animal.kind);
  };
  document.body.append(dialog);
  dialog.showModal();
  show(0);
}

/** Opens the card the first time this kind of animal is picked, and never again by itself. */
export function firstAnimalTip(kind: string, title: string): void {
  if (hasAnimalTip(kind) && !hasSeen(kind)) showAnimalTip(kind, title);
}

// ---- The card again, beside the animal, after a second's rest on it.

/**
 * How the card was brought up, which says what puts it away: the pointer leaving, the focus
 * moving on, or the next tap somewhere else after a held finger.
 */
type PeekBy = 'pointer' | 'focus' | 'hold';

let peek: { card: HTMLElement; anchor: HTMLElement; watch: number; by: PeekBy } | null = null;

export function hideAnimalPeek(): void {
  if (!peek) return;
  window.clearInterval(peek.watch);
  const { card, anchor } = peek;
  peek = null;
  anchor.removeAttribute('aria-describedby');
  if (card.matches(':popover-open')) card.hidePopover();
  card.remove();
}

function showPeek(anchor: HTMLElement, kind: string, title: string, by: PeekBy): void {
  if (!anchor.isConnected || document.getElementById('animal-tip')) return;
  hideAnimalPeek();
  const card = document.createElement('div');
  card.className = 'animal-peek';
  card.setAttribute('role', 'tooltip');
  card.id = 'animal-peek';
  card.append(...cardBody(kind, title, 'animal-peek'));
  // In the top layer it shows above an open dialog, such as the level editor.
  const layered = typeof card.showPopover === 'function';
  if (layered) card.popover = 'manual';
  (layered ? document.body : (anchor.closest('dialog') ?? document.body)).append(card);
  if (layered) card.showPopover();
  // Beside the animal: under it where there is room, else above it, always on screen. The
  // layout size, not the drawn one, which is smaller while the card pops in.
  const at = anchor.getBoundingClientRect();
  const width = card.offsetWidth;
  const height = card.offsetHeight;
  const left = Math.min(Math.max(8, at.left + at.width / 2 - width / 2), window.innerWidth - width - 8);
  const below = at.bottom + 8 + height <= window.innerHeight - 8;
  const top = below ? at.bottom + 8 : Math.max(8, at.top - 8 - height);
  card.style.left = `${Math.max(8, left)}px`;
  card.style.top = `${top}px`;
  anchor.setAttribute('aria-describedby', card.id);
  // The animal can be rebuilt under the card, as the editor does on every change; the card goes with it.
  const watch = window.setInterval(() => {
    if (!anchor.isConnected) hideAnimalPeek();
  }, 250);
  peek = { card, anchor, watch, by };
  card.addEventListener('pointerleave', () => leave(anchor));
}

let grace = 0;

/** The pointer left the animal or its card: the card goes, unless the pointer is back on either. */
function leave(anchor: HTMLElement): void {
  window.clearTimeout(grace);
  grace = window.setTimeout(() => {
    if (!peek || peek.anchor !== anchor || peek.by !== 'pointer') return;
    if (anchor.matches(':hover') || peek.card.matches(':hover')) return;
    hideAnimalPeek();
  }, 150);
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && peek) {
    e.stopPropagation();
    hideAnimalPeek();
  }
}, true);

// A card brought up by a held finger stays until the next tap somewhere else.
document.addEventListener('pointerdown', (e) => {
  if (!peek || !(e.target instanceof Node)) return;
  if (!peek.card.contains(e.target) && !peek.anchor.contains(e.target)) hideAnimalPeek();
}, true);

/**
 * Shows the card again when the pointer rests on `anchor` for a second, a finger holds it, or
 * the keyboard focus stays on it. A hold that opened the card does not also tap the animal.
 * `focusable` is the control inside `anchor` that takes the focus, when it is not `anchor`.
 */
export function peekOnRest(anchor: HTMLElement, kind: string, title: () => string, focusable: HTMLElement = anchor): void {
  if (!hasAnimalTip(kind)) return;
  let timer = 0;
  /** Set when a held finger brought the card up, so the tap that ends the hold is not a pick. */
  let held = false;
  const wait = (by: PeekBy) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      showPeek(anchor, kind, title(), by);
      held = by === 'hold';
    }, DWELL_MS);
  };
  const stop = () => window.clearTimeout(timer);
  anchor.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse') wait('pointer');
  });
  anchor.addEventListener('pointerleave', (e) => {
    stop();
    if (e.pointerType === 'mouse') leave(anchor);
  });
  anchor.addEventListener('pointerdown', (e) => {
    held = false;
    if (e.pointerType === 'mouse') stop();
    else wait('hold');
  });
  anchor.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'mouse') stop();
  });
  anchor.addEventListener('pointercancel', stop);
  // A long press would otherwise open the browser's own menu.
  anchor.addEventListener('contextmenu', (e) => {
    if (held || peek?.anchor === anchor) e.preventDefault();
  });
  // The tap that ends a hold only brings up the card.
  anchor.addEventListener('click', (e) => {
    if (!held) return;
    held = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  focusable.addEventListener('focus', () => {
    if (focusable.matches(':focus-visible')) wait('focus');
  });
  focusable.addEventListener('blur', () => {
    stop();
    if (peek?.anchor === anchor && peek.by === 'focus') hideAnimalPeek();
  });
}

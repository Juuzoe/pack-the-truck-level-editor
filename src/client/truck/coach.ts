/**
 * The driver (Sam, unless another was picked in the garage) shows a new player round their first delivery: one tip at a time, next to
 * the thing it is about, moving on as soon as the player does it. Nothing waits for a Next
 * button, and Skip ends the tips for good. It runs once per browser for players with no
 * finished delivery yet, and `?tips` in the address shows it again.
 */

import { arrow, autoUpdate, computePosition, flip, offset, shift, type Placement, type VirtualElement } from '@floating-ui/dom';
import type { Phase } from './delivery';
import { currentDriver, driverFace } from './garage';
import { celebrate, hasKeyboard, pedalHelp } from './hud';
import { coachStep, playedBefore, saveCoachStep } from './storage';

/** What the guide needs to know about the delivery on screen. */
export type CoachView = {
  phase: Phase;
  watching: boolean;
  /** Pieces in the truck. */
  placed: number;
  /** Required pieces loaded, out of `total`. */
  loaded: number;
  total: number;
  /** The piece picked in the cargo list: "a small carton" or "Snap the crocodile". */
  piece: string;
  /** On the result card: whether the run earned a star and kept its mission. */
  wentWell: boolean;
  /** Whether this is the tutorial's own truck, rather than a first real delivery. */
  tutorial: boolean;
  /** Whether the player has turned a piece yet, by any of the ways there are. */
  turned: boolean;
  /** The first piece with an ability of its own, in a sentence: "the ice cube". Null without one. */
  special: string | null;
};

/** A box on the page, in CSS pixels. */
export type ClientBox = { x: number; y: number; width: number; height: number };

type StepId = 'place' | 'pick' | 'more' | 'special' | 'start' | 'drive' | 'finish';

type Step = {
  id: StepId;
  /** What the bubble points at, and the side of it the bubble prefers. */
  anchor: () => Element | VirtualElement | null;
  side: Placement;
  /** Set for a tip shown at the top of a card instead of floating next to its anchor. */
  inside?: true;
  say: (v: CoachView) => string;
  /** The tip is on screen only while this holds. */
  shows: (v: CoachView) => boolean;
  /** The tip is done once this holds. */
  over: (v: CoachView) => boolean;
};

/** How long the tip on the road stays up. */
const DRIVE_TIP_MS = 8000;

const byId = (id: string) => document.getElementById(id);
const control = (key: string) => document.querySelector(`#controls button[data-key="${key}"]`);

let target: (() => ClientBox | null) | null = null;
/** The tip the player has reached, or null once the tips are finished or skipped. */
let step: number | null = null;
let view: CoachView | null = null;
let picked = false;
/** Whether the player tapped the card of a piece with an ability while the tip about them was up. */
let checked = false;
let finishShown = false;
let runSince = 0;
let keyboard = false;
let started = false;
/** Whether the delivery should draw the "Tap here" outline. */
let outlineOn = false;
/** Whether the first tip is up and points at the place in the truck where the picked piece fits. */
let spotOn = false;

/** Where the piece the tips talk about is: the one picked in the truck, or the last one put in. */
let pieceTarget: (() => ClientBox | null) | null = null;

/** A box from the delivery as an element Floating UI can point at, or the stage without one. */
const boxElement = (box: () => ClientBox | null): VirtualElement => ({
  getBoundingClientRect() {
    const r = box() ?? byId('stage')?.getBoundingClientRect() ?? { x: 0, y: 0, width: 0, height: 0 };
    return { x: r.x, y: r.y, width: r.width, height: r.height, left: r.x, top: r.y, right: r.x + r.width, bottom: r.y + r.height };
  },
});

/** The "Tap here" outline in the truck. */
const outline = boxElement(() => target?.() ?? null);
/** The piece in the truck that the tip about moving and turning is about. */
const piece = boxElement(() => pieceTarget?.() ?? null);

const STEPS: Step[] = [
  {
    id: 'place',
    anchor: () => (target?.() ? outline : byId('stage')),
    side: 'bottom',
    say: (v) =>
      keyboard
        ? `Hi! Let’s load up. Focus the truck and press Enter for ${v.piece}, then press Enter again to drop it.`
        : `Hi! Let’s load up. Tap the dotted outline to put ${v.piece} in the truck.`,
    shows: (v) => v.phase === 'plan',
    over: (v) => v.placed >= 1 || v.loaded >= v.total,
  },
  {
    id: 'pick',
    // The tip points at the next piece to pick: the one picked already if any are left of it,
    // or else the first in the list with some left.
    anchor: () =>
      document.querySelector('#inventory .part.active:not(.empty)') ?? document.querySelector('#inventory .part:not(.empty)') ?? byId('inventory'),
    side: 'bottom',
    say: () => 'Nice one. Pick the next piece from your cargo, then put it in the truck the same way.',
    shows: (v) => v.phase === 'plan',
    over: (v) => picked || v.placed >= 2,
  },
  {
    id: 'more',
    // The tip is about a piece, so it points at one in the truck, not at a button.
    anchor: () => (pieceTarget?.() ? piece : byId('stage')),
    side: 'bottom',
    say: () =>
      keyboard
        ? 'Hold R and move the mouse to turn the piece in the air. Release R to move it again.'
        : 'Drag any piece to move it, or drag its ring to turn it. A long piece often fits better turned.',
    // After a few more pieces the player has the hang of it, and the tip steps aside.
    shows: (v) => v.phase === 'plan' && v.placed < 5,
    // Done the moment a piece turns, however it was turned.
    over: (v) => v.turned || v.loaded >= v.total,
  },
  {
    // A star marks the card of a piece with an ability of its own; tapping the card says what it is.
    id: 'special',
    anchor: () => document.querySelector('#inventory .part.special') ?? byId('inventory'),
    side: 'bottom',
    say: (v) =>
      `Some pieces have an ability of their own, and a star on their card. ${keyboard ? 'Pick' : 'Tap'} ${v.special ?? 'one'} in your cargo to see what it does.`,
    shows: (v) => v.phase === 'plan' && !!v.special,
    // A delivery without such a piece passes over this tip.
    over: (v) => checked || !v.special || v.phase !== 'plan',
  },
  {
    // Points at the cargo while there is some to load, then at Drive.
    id: 'start',
    anchor: () => (view && view.loaded < view.total ? byId('inventory') : control('start')),
    side: 'top',
    say: (v) =>
      v.loaded < v.total ? 'Load the rest of your cargo, then press Drive.' : 'Everything is aboard. Press Drive and watch the bumps.',
    shows: (v) => v.phase === 'plan',
    over: (v) => v.phase !== 'plan',
  },
  {
    // On a level with pedals the tip points at them, and names A and D where there is a keyboard.
    id: 'drive',
    anchor: () =>
      control('faster') ?? control('slower') ?? [...document.querySelectorAll('#stats .stat')].find((chip) => chip.textContent?.startsWith('Lost')) ?? byId('stats'),
    side: 'top',
    say: () =>
      control('faster') || control('slower')
        ? `${pedalHelp(!!control('faster'), !!control('slower'), keyboard || hasKeyboard())} Lost counts what falls out.`
        : 'Lost counts what falls out, and Broken counts what breaks.',
    shows: (v) => v.phase === 'run' && performance.now() - runSince < DRIVE_TIP_MS,
    over: (v) => v.phase === 'tally' || v.phase === 'result',
  },
  {
    // On a phone the result card fills the stage, so a floating tip would cover it: this one
    // opens the card instead.
    id: 'finish',
    anchor: () => byId('result'),
    side: 'top',
    inside: true,
    say: (v) =>
      v.tutorial
        ? v.wentWell
          ? 'That’s the tutorial done! Your first real delivery is next, and a new truck comes every day.'
          : 'Not bad for a first go. Try again, or move on to your first real delivery.'
        : v.wentWell
          ? 'That’s your first delivery done! A new truck comes every day, so come back tomorrow.'
          : 'That’s your first delivery done. Try again to bring more home, or come back tomorrow for a new truck.',
    shows: (v) => v.phase === 'result',
    over: (v) => finishShown && v.phase !== 'result',
  },
];

type Bubble = {
  root: HTMLElement;
  arrow: HTMLElement;
  text: HTMLElement;
  count: HTMLElement;
  dots: HTMLElement;
  skip: HTMLButtonElement;
  /** A live region of its own, so each new tip is read out once. */
  live: HTMLElement;
};

let bubble: Bubble | null = null;
let shown: { id: StepId; anchor: Element | VirtualElement } | null = null;
let stopFollowing: (() => void) | null = null;

function makeBubble(): Bubble | null {
  const stage = byId('stage');
  if (!stage) return null;
  const root = document.createElement('div');
  root.id = 'coach';
  root.className = 'coach';
  root.hidden = true;
  // The face and name of the driver picked in the garage: Sam for a new player.
  const driver = currentDriver();
  root.innerHTML = `<div class="coach-arrow"></div>
    <div class="coach-face">${driverFace(driver)}</div>
    <div class="coach-body">
      <div class="coach-head">
        <p class="coach-who"><b></b><span>Your driver</span></p>
        <span class="coach-dots" aria-hidden="true">${STEPS.map(() => '<i></i>').join('')}</span>
        <span class="coach-count visually-hidden"></span>
        <button type="button" class="coach-skip" aria-label="Skip the tips">Skip</button>
      </div>
      <p class="coach-text"></p>
    </div>`;
  const who = root.querySelector('.coach-who b');
  if (who) who.textContent = driver.name;
  const live = document.createElement('p');
  live.className = 'visually-hidden';
  live.setAttribute('role', 'status');
  // Right after the stage, so the tip's buttons come next in the Tab order.
  stage.after(root, live);
  const pick = <T extends Element>(selector: string, type: new () => T): T => {
    const found = root.querySelector(selector);
    if (!(found instanceof type)) throw new Error(`Missing ${selector} in the coach bubble`);
    return found;
  };
  const made: Bubble = {
    root,
    live,
    arrow: pick('.coach-arrow', HTMLElement),
    text: pick('.coach-text', HTMLElement),
    count: pick('.coach-count', HTMLElement),
    dots: pick('.coach-dots', HTMLElement),
    skip: pick('.coach-skip', HTMLButtonElement),
  };
  made.skip.onclick = () => {
    end();
    made.live.textContent = 'The tips are off.';
  };
  return made;
}

/** Finishes the tips for good, whether the player skipped them or saw them through. */
function end(): void {
  step = null;
  saveCoachStep(null);
  hide();
}

function hide(): void {
  stopFollowing?.();
  stopFollowing = null;
  shown = null;
  if (!bubble || bubble.root.hidden) return;
  // Focus on a button that disappears would be lost: hand it to the truck.
  const hadFocus = bubble.root.contains(document.activeElement);
  bubble.root.hidden = true;
  if (hadFocus) document.querySelector<HTMLElement>('#game-container canvas')?.focus({ preventScroll: true });
}

function show(s: Step, at: Element | VirtualElement, v: CoachView): void {
  bubble ??= makeBubble();
  const b = bubble;
  if (!b) return;
  const text = s.say(v);
  const index = STEPS.indexOf(s);
  const fresh = shown?.id !== s.id;
  if (b.text.textContent !== text) b.text.textContent = text;
  if (fresh) {
    b.live.textContent = text;
    b.count.textContent = `Tip ${index + 1} of ${STEPS.length}.`;
    b.dots.querySelectorAll('i').forEach((dot, i) => dot.className = i < index ? 'done' : i === index ? 'now' : '');
    // Pops in on each new tip, as feedback for what the player just did.
    b.root.classList.remove('pop');
    void b.root.offsetWidth;
    b.root.classList.add('pop');
  }
  if (fresh || shown?.anchor !== at) {
    stopFollowing?.();
    stopFollowing = null;
    if (s.inside && at instanceof Element) {
      at.prepend(b.root);
      b.root.classList.add('inside');
      b.root.removeAttribute('style');
      delete b.root.dataset.side;
      // Scroll anchoring would keep the card where it was and push the new tip out of view.
      at.scrollTop = 0;
    } else {
      // Back next to the stage, in case the last tip sat in a card.
      if (b.root.classList.contains('inside')) byId('stage')?.after(b.root);
      b.root.classList.remove('inside');
      // A button the tip points at can be built again (after Undo, say): the tip then finds the
      // new one rather than jumping to the corner of the page.
      const place = () => {
        if (at instanceof Element && !at.isConnected) schedule();
        else void position(b, at, s.side);
      };
      // The outline and the piece in the truck move with the camera and the player's drag, so
      // they are followed every frame.
      stopFollowing = autoUpdate(at, b.root, place, { animationFrame: at === outline || at === piece });
    }
  }
  b.root.hidden = false;
  shown = { id: s.id, anchor: at };
}

async function position(b: Bubble, at: Element | VirtualElement, side: Placement): Promise<void> {
  const { x, y, placement, middlewareData } = await computePosition(at, b.root, {
    strategy: 'fixed',
    placement: side,
    // The last resort, where the tip fits on neither side of what it points at, is to slide over
    // it: a tip is never cut off by the edge of the page.
    middleware: [offset(14), flip({ padding: 8 }), shift({ padding: 8, crossAxis: true }), arrow({ element: b.arrow, padding: 20 })],
  });
  Object.assign(b.root.style, { left: `${x}px`, top: `${y}px` });
  b.root.dataset.side = placement.split('-')[0] ?? 'bottom';
  const tip = middlewareData.arrow;
  Object.assign(b.arrow.style, { left: tip?.x === undefined ? '' : `${tip.x}px`, top: tip?.y === undefined ? '' : `${tip.y}px` });
}

let queued = false;
/** Refreshes once, after whatever changed the page has finished changing it. */
function schedule(): void {
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    refresh();
  });
}

function refresh(): void {
  const v = view;
  if (step === null || !v) {
    hide();
    return;
  }
  // Tips the player has already done are passed over: Auto-pack can finish several at once.
  for (let s = STEPS[step]; s && s.over(v); s = STEPS[step]) {
    step++;
    picked = false;
    checked = false;
    saveCoachStep(step);
  }
  const s = STEPS[step];
  if (!s) {
    end();
    return;
  }
  // A dialog (the route, the leaderboard) has the player's attention; the tip waits for it.
  const up = !v.watching && !document.querySelector('dialog[open]') && s.shows(v);
  // Decided before the anchor, which is the place in the truck the first tip points at. Keyboard
  // players get no outline to tap, and the tip still points there: anchored to the whole stage
  // it had no room above or below and was cut off by the top of the page.
  spotOn = up && s.id === 'place';
  outlineOn = spotOn && !keyboard;
  const at = up ? s.anchor() : null;
  if (!at) {
    hide();
    return;
  }
  if (s.id === 'finish' && !finishShown) {
    finishShown = true;
    // The tips count as seen from here, even if the player leaves without pressing Got it.
    saveCoachStep(null);
    // Confetti for a run that went well, not for a failed mission or a card with no stars.
    if (v.wentWell) celebrate();
  }
  show(s, at, v);
}

function startOnce(): void {
  if (started) return;
  started = true;
  const again = fromStart || new URLSearchParams(window.location.search).has('tips');
  step = again ? 0 : playedBefore() ? null : coachStep();
  if (step === null) return;
  // Tips name the keys for keyboard players and the taps for everyone else.
  window.addEventListener('keydown', (e) => {
    if (keyboard || e.key === 'Shift' || e.ctrlKey || e.metaKey || e.altKey) return;
    keyboard = true;
    schedule();
  }, { capture: true });
  window.addEventListener('pointerdown', () => {
    if (!keyboard) return;
    keyboard = false;
    schedule();
  }, { capture: true });
  // The route preview and the leaderboard are dialogs: hide while one is open, return after.
  new MutationObserver(schedule).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
}

/** Whether a new player is being shown round. */
export function coachActive(): boolean {
  startOnce();
  return step !== null;
}

/**
 * Called by each delivery as it opens. `outlineAt` says where the "Tap here" outline is on
 * the page, and `pieceAt` where the picked piece in the truck is (or the last one put in).
 * Returns the function to call when the delivery closes.
 */
export function attachCoach(outlineAt: () => ClientBox | null, pieceAt: () => ClientBox | null): () => void {
  startOnce();
  target = outlineAt;
  pieceTarget = pieceAt;
  view = null;
  return () => {
    if (target === outlineAt) target = null;
    if (pieceTarget === pieceAt) pieceTarget = null;
    view = null;
    outlineOn = false;
    spotOn = false;
    hide();
  };
}

/** The delivery's state, after anything changed. Cheap when nothing the tips use did. */
export function coachUpdate(next: CoachView): void {
  if (step === null) return;
  const was = view;
  if (
    was &&
    was.phase === next.phase &&
    was.watching === next.watching &&
    was.placed === next.placed &&
    was.loaded === next.loaded &&
    was.total === next.total &&
    was.piece === next.piece &&
    was.turned === next.turned &&
    was.special === next.special
  )
    return;
  if (next.phase === 'run' && was?.phase !== 'run') {
    runSince = performance.now();
    window.setTimeout(schedule, DRIVE_TIP_MS + 50);
  }
  view = next;
  schedule();
}

/** The player picked a card in the cargo list: `special` when its piece has an ability. */
export function coachPicked(special: boolean): void {
  const id = step === null ? null : STEPS[step]?.id;
  if (id === 'pick') picked = true;
  else if (id === 'special' && special) checked = true;
  else return;
  schedule();
}

/** Whether the first tip is the current one, so the delivery works out where the outline goes. */
export function coachWantsOutline(): boolean {
  return step !== null && STEPS[step]?.id === 'place';
}

/** Set by the home screen's Tutorial: the tips run from the first one, even for a player who has seen them. */
let fromStart = false;

export function startTipsAgain(): void {
  fromStart = true;
  if (!started) return;
  step = 0;
  picked = false;
  checked = false;
  finishShown = false;
  saveCoachStep(0);
  schedule();
}

/** Whether the outline is drawn: while the first tip is up, and not for keyboard players, who don't tap. */
export function coachShowsOutline(): boolean {
  return outlineOn && step !== null;
}

/** Whether the first tip is up, with or without the outline, and needs to know where the piece fits. */
export function coachPointsAtSpot(): boolean {
  return spotOn && step !== null;
}

import type * as Phaser from 'phaser';
import { called } from '../../shared/levels';
import { M, bodyAt, clamp, hits, meta, setSensor, type Body, type Pair, type Vec } from './core';
import { firstAnimalTip, hasAnimalTip, peekOnRest } from './animal-tips';
import { hasKeyboard, inventory, say, type Inventory, type InventoryItem } from './hud';
import { shapeIcon } from './shapes';
import { playRefuse, playRemove, playTurn } from './sound';

export type PartDef = {
  id: string;
  name: string;
  single: string;
  note: string;
  shape: string;
  limit: number;
  /** An animal's own name: "Snap". */
  pet?: string;
  /** A piece with an ability of its own (ice, an animal): its card is marked with a star. */
  special?: boolean;
  /** Builds the body (not yet in the world). */
  make: (x: number, y: number) => Body;
};

type EditorOptions = {
  world: Phaser.Physics.Matter.World;
  definitions: PartDef[];
  tools?: (InventoryItem & { onPick: () => void })[];
  onChooseCargo?: (id: string) => void;
  /** A piece in the truck was turned, by its ring, R and the mouse, or Q and E. */
  onTurn?: () => void;
  /** Where new pieces may be dropped: [minX, minY, maxX, maxY]. */
  bounds: readonly [number, number, number, number];
  /** Where a piece placed from the keyboard appears. */
  dropPoint: Vec;
  /** How far right a held piece can go: the headboard, so nothing is put down on the cab. */
  maxRight?: number;
  obstacles: Body[];
  isPlanning: () => boolean;
  pointerDown: () => boolean;
  pairs: () => Pair[];
  onChange: () => void;
  onEditStart?: () => void;
  onEditEnd?: () => void;
  onEditCancel?: () => void;
};

/** Q and E turn fifteen degrees left and right, or one degree with Shift. R enables continuous mouse aiming. */
export const ROTATE_STEP = Math.PI / 12;
const FINE_ROTATE = Math.PI / 180;
/** What to do with a piece just picked up. A phone has no right button and no Escape key. */
const handling = (): string =>
  hasKeyboard()
    ? 'Drag to move the piece. Hold R and move the mouse to rotate it. Release R to move again. Escape cancels.'
    : 'Drag the piece to move it, or drag its ring to rotate it.';
const KEY_STEP = 8;
const FINE_STEP = 2;

const withArticle = (s: string) => `${/^[aeiou]/.test(s) ? 'an' : 'a'} ${s}`;
const cap = (s: string) => `${s[0]?.toUpperCase() ?? ''}${s.slice(1)}`;
/** "Snap the crocodile" or "a small carton". */
const oneOf = (d: PartDef) => (d.pet ? called(d) : withArticle(d.single));
/** An animal's card title: "Shelly the tortoise", or "Tortoise" for one of a family, which has no name. */
export const tipTitle = (d: PartDef) => (d.pet ? cap(called(d)) : cap(d.single));
/** "small cartons", "wardrobes", "benches": the plural for the middle of a sentence. */
function pluralOf(d: PartDef): string {
  const name = d.name.toLowerCase();
  if (name.endsWith('s')) return name;
  return /(s|x|ch|sh)$/.test(d.single) ? `${d.single}es` : `${d.single}s`;
}

/**
 * Free placement with gravity: pieces stay physical, the pointer (or keyboard) lifts
 * them, and a drop that overlaps something solid is undone.
 */
export class Editor {
  bodies: Body[] = [];
  selected: Body | null = null;
  held: Body | null = null;
  private chosen: string;
  private rotating = false;
  /** After R, mouse movement carries the item until an explicit click or Enter drops it. */
  private followPointer = false;
  get followsPointer(): boolean { return this.followPointer; }
  private rotationWasHeld = false;
  private releaseAfterRotation = false;
  private old: { p: Vec; a: number; wasStatic: boolean } | null = null;
  private readonly inv: Inventory;

  constructor(private readonly o: EditorOptions) {
    this.chosen = o.definitions[0]?.id ?? '';
    this.inv = inventory(
      [...o.definitions.map((d) => ({
        id: d.id,
        name: d.name,
        note: d.note,
        icon: shapeIcon(d.shape),
        count: () => d.limit - this.count(d.id),
        ...(d.special ? { special: true } : {}),
        // An animal with a trick of its own shows its card again after a second's rest on it.
        ...(hasAnimalTip(d.shape) ? { decorate: (b: HTMLButtonElement) => peekOnRest(b, d.shape, () => tipTitle(d)) } : {}),
      })), ...(o.tools ?? [])],
      (id) => {
        const tool = o.tools?.find(t => t.id === id);
        if (tool) { tool.onPick(); return; }
        if (this.held) this.release();
        this.chosen = id;
        this.selected = null;
        o.onChooseCargo?.(id);
        const d = this.def(id);
        if (d) say(`Tap inside the truck to place ${oneOf(d)}.`);
        // The first time an animal with a trick is picked, its card says what the trick is.
        if (d) firstAnimalTip(d.shape, tipTitle(d));
      }
    );
  }

  private def(id: string | undefined): PartDef | undefined {
    return this.o.definitions.find((d) => d.id === id);
  }

  /** "Snap the crocodile" or "the small carton", for the middle of a sentence. */
  called(b: Body): string {
    const d = this.def(meta(b).kind);
    return d ? called(d) : 'the piece';
  }

  /** The same, starting a sentence. */
  calledCap(b: Body): string {
    return cap(this.called(b));
  }

  private count(id: string): number {
    return this.bodies.filter((b) => meta(b).kind === id).length;
  }

  refreshInventory(): void { this.inv.update(); }

  /** The piece picked in the cargo list: "a small carton" or "Snap the crocodile". */
  chosenName(): string {
    const d = this.def(this.chosen);
    return d ? oneOf(d) : 'a piece';
  }

  /**
   * Where the picked piece would rest if dropped as near the cab as it fits, for the first-run
   * tip's "Tap here" outline: its box, and the point to tap. Null when none of that piece are
   * left or there is no room on the floor.
   */
  freeSpot(): { x0: number; y0: number; x1: number; y1: number; at: Vec } | null {
    const d = this.def(this.chosen);
    if (!d || this.count(d.id) >= d.limit) return null;
    const b = this.spawn(d, { x: 0, y: 0 });
    const [x0, y0, x1, y1] = this.o.bounds;
    const solid = [...this.o.obstacles, ...this.bodies];
    const half = (b.bounds.max.x - b.bounds.min.x) / 2;
    const below = b.bounds.max.y - b.position.y;
    const above = b.position.y - b.bounds.min.y;
    // From the cab towards the open back: held a little above the floor, then let down until
    // it touches something (the floor, a wheel arch or another piece).
    for (let x = x1 - half; x >= x0 + half; x -= 6) {
      const top = Math.max(y0 + above, y1 - below - 24);
      M.Body.setPosition(b, { x, y: top });
      if (hits(b, solid)) continue;
      for (let i = 0; i < 80 && !hits(b, solid); i++) M.Body.translate(b, { x: 0, y: 1 });
      M.Body.translate(b, { x: 0, y: -1 });
      if (hits(b, solid)) continue;
      return { x0: b.bounds.min.x, y0: b.bounds.min.y, x1: b.bounds.max.x, y1: b.bounds.max.y, at: { ...b.position } };
    }
    return null;
  }

  /** Marks the cargo card picked last as active again, after a tool such as glue is put away. */
  showChosen(): void {
    this.inv.select(this.chosen);
  }

  private changed(): void {
    this.inv.update();
    this.o.onChange();
  }

  private spawn(d: PartDef, p: Vec): Body {
    const b = d.make(p.x, p.y);
    const m = meta(b);
    m.kind = d.id;
    m.name = d.name;
    return b;
  }

  private lift(b: Body, offset: Vec): void {
    this.followPointer = false;
    this.o.onEditStart?.();
    this.old = { p: { ...b.position }, a: b.angle, wasStatic: b.isStatic };
    M.Body.setStatic(b, true);
    setSensor(b, true);
    meta(b).offset = offset;
    this.selected = b;
    this.held = b;
  }

  /** Creates the chosen piece at `p`, held. Returns null when none are left. */
  private create(p: Vec): Body | null {
    const d = this.def(this.chosen);
    if (!d) return null;
    if (this.count(d.id) >= d.limit) {
      say(d.limit === 1 ? `${cap(called(d))} is already in the truck. Pick another piece.` : `All the ${pluralOf(d)} are in the truck. Pick another piece.`);
      return null;
    }
    this.o.onEditStart?.();
    const b = this.spawn(d, p);
    this.o.world.add(b);
    this.bodies.push(b);
    this.lift(b, { x: 0, y: 0 });
    this.old = null;
    this.changed();
    return b;
  }

  down(p: Vec): void {
    if (!this.o.isPlanning() || this.rotating) return;
    if (this.held) {
      // A piece picked up from the keyboard can be taken on with the mouse. Any other click puts
      // the piece in hand down first, as after R, so it is never left hanging as a ghost.
      if (!this.followPointer && bodyAt(p, [this.held])) {
        meta(this.held).offset = M.Vector.sub(this.held.position, p);
        return;
      }
      this.release();
      return;
    }
    const existing = bodyAt(p, this.bodies);
    if (existing) {
      this.lift(existing, M.Vector.sub(existing.position, p));
      say(meta(existing).animal ? 'Animals stay upright. Drag to move it.' : handling());
      return;
    }
    const [x0, y0, x1, y1] = this.o.bounds;
    if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) {
      say('Tap inside the truck to place a piece.');
      return;
    }
    const made = this.create(p);
    if (made) say(meta(made).animal ? 'Animals stay upright. Drag to move it.' : handling());
  }

  move(p: Vec): void {
    const b = this.held;
    if (b && !this.rotating && (this.o.pointerDown() || this.followPointer)) {
      M.Body.setPosition(b, M.Vector.add(p, meta(b).offset ?? { x: 0, y: 0 }));
      this.keepOffCab(b);
    }
  }

  /** Resume dragging from the cursor's current position after a rotation gesture. */
  anchorPointer(p: Vec): void {
    if (this.held) meta(this.held).offset = M.Vector.sub(this.held.position, p);
  }

  /** Slides a held piece back in from over the cab, however it was moved. */
  private keepOffCab(b: Body): void {
    const most = this.o.maxRight;
    if (most !== undefined && b.bounds.max.x > most) M.Body.translate(b, { x: most - b.bounds.max.x, y: 0 });
  }

  valid(b: Body): boolean {
    return !hits(b, [...this.o.obstacles, ...this.bodies.filter((o) => o !== b)]);
  }

  /**
   * Lifts a piece that sits in the floor or in another piece just clear of it, and gravity
   * settles it. A tap on the floor puts a big piece's middle there, and a turn swings a corner
   * into what the piece rests on, so it may need to rise by up to half its own height. Returns
   * false, with the piece back where it was, when that is not enough.
   */
  private rise(b: Body): boolean {
    const start = { ...b.position };
    const most = (b.bounds.max.y - b.bounds.min.y) / 2 + 20;
    for (let up = 0; up < most && !this.valid(b); up += 2) M.Body.translate(b, { x: 0, y: -2 });
    if (this.valid(b)) return true;
    M.Body.setPosition(b, start);
    return false;
  }

  /** Whether the held piece can be put down where it is, as it is or after rising clear. */
  fits(b: Body): boolean {
    if (this.valid(b)) return true;
    const start = { ...b.position };
    const ok = this.rise(b);
    M.Body.setPosition(b, start);
    return ok;
  }

  /** A movement pointer released during a second-pointer rotation drops after that rotation finishes. */
  releasePointer(): void {
    // R hands control back as a cursor carry, independent of the original drag button.
    // Ignore its queued mouseup too: only a new click or Enter ends this carry.
    if (this.followPointer) return;
    if (this.rotating && this.rotationWasHeld) {
      this.releaseAfterRotation = true;
      return;
    }
    this.release();
  }

  /** Drops the held piece. Returns false when the spot was taken and the drop was undone. */
  release(): boolean {
    const b = this.held;
    if (!b) return true;
    // Dropped or turned into the floor or another piece: lift it just clear. A piece on the
    // floor could not be turned at all while a turn was refused for touching what it stood on.
    const ok = this.rise(b);
    if (!ok) {
      if (this.old) {
        M.Body.setPosition(b, this.old.p);
        M.Body.setAngle(b, this.old.a);
        meta(b).idle = this.old.wasStatic;
      } else {
        this.o.world.remove(b);
        this.bodies = this.bodies.filter((v) => v !== b);
        this.selected = null;
      }
      say('That spot is taken. Move it somewhere clear.');
      playRefuse();
    } else {
      meta(b).idle = false;
    }
    setSensor(b, false);
    for (const pair of this.o.pairs()) {
      if (pair.bodyA.parent === b || pair.bodyB.parent === b) pair.isSensor = pair.bodyA.isSensor || pair.bodyB.isSensor;
    }
    if (this.bodies.includes(b)) M.Body.setStatic(b, !!meta(b).idle);
    this.held = null;
    this.old = null;
    this.rotating = false;
    this.followPointer = false;
    this.rotationWasHeld = this.releaseAfterRotation = false;
    this.changed();
    this.o.onEditEnd?.();
    return ok;
  }

  /** Starts a rotation gesture without moving the item's pivot. */
  beginRotation(): boolean {
    const b = this.selected;
    if (!b || !this.o.isPlanning() || this.rotating || (this.held && this.held !== b)) return false;
    if (meta(b).animal) {
      say('Animals stay upright. Drag to move it instead.');
      return false;
    }
    this.rotationWasHeld = this.held === b;
    this.releaseAfterRotation = false;
    // Keep the original pickup snapshot and history transaction when the item is already held.
    if (!this.rotationWasHeld) this.lift(b, { x: 0, y: 0 });
    this.rotating = true;
    return true;
  }

  setRotation(angle: number): void {
    if (!this.rotating || !this.held || !Number.isFinite(angle)) return;
    if (Math.abs(angle - this.held.angle) > 0.01) this.o.onTurn?.();
    M.Body.setAngle(this.held, angle);
  }

  endRotation(keepHeld = false): void {
    if (!this.rotating) return;
    if (keepHeld || (this.rotationWasHeld && !this.releaseAfterRotation)) {
      this.rotating = false;
      this.rotationWasHeld = this.releaseAfterRotation = false;
      if (keepHeld) this.followPointer = true;
      return;
    }
    this.release();
  }

  /** Shortcuts always act on the selected item, even if the pointer is over another one. */
  rotate(delta: number): void {
    const b = this.selected;
    if (!b || !this.o.isPlanning()) {
      say('Select a piece in the truck first.');
      return;
    }
    if (meta(b).animal) {
      say('Animals stay upright. Drag to move it instead.');
      return;
    }
    playTurn();
    this.o.onTurn?.();
    if (this.held) {
      M.Body.rotate(b, delta);
      return;
    }
    if (!this.beginRotation()) return;
    this.setRotation(b.angle + delta);
    this.endRotation();
  }

  /** Takes the held piece, or the one at `p`, back to the cargo list. */
  takeBack(p: Vec): boolean {
    if (!this.o.isPlanning()) return false;
    const b = this.held ?? bodyAt(p, this.bodies);
    if (!b) return false;
    this.selected = b;
    this.remove();
    return true;
  }

  remove(): void {
    const s = this.selected;
    if (!s || !this.o.isPlanning()) {
      say('Select a piece in the truck first.');
      return;
    }
    this.o.onEditStart?.();
    this.o.world.remove(s);
    this.bodies = this.bodies.filter((b) => b !== s);
    this.selected = this.held = null;
    this.old = null;
    this.rotating = false;
    this.followPointer = false;
    this.changed();
    this.o.onEditEnd?.();
    say(`${this.calledCap(s)} is back with your cargo.`);
    playRemove();
  }

  /** Keyboard play on the focused truck. Returns true when the key was used. */
  key(k: string, fine: boolean): boolean {
    if (!this.o.isPlanning()) return false;
    const step = fine ? FINE_STEP : KEY_STEP;
    switch (k) {
      case 'q':
      case 'Q':
        this.rotate(fine ? -FINE_ROTATE : -ROTATE_STEP);
        return true;
      case 'e':
      case 'E':
        this.rotate(fine ? FINE_ROTATE : ROTATE_STEP);
        return true;
      case 'Delete':
      case 'Backspace':
        this.remove();
        return true;
      case 'Enter':
      case ' ':
        this.keyPlace();
        return true;
      case 'Escape':
        return this.cancel();
      case 'ArrowLeft':
        return this.keyMove(-step, 0);
      case 'ArrowRight':
        return this.keyMove(step, 0);
      case 'ArrowUp':
        return this.keyMove(0, -step);
      case 'ArrowDown':
        return this.keyMove(0, step);
      case '[':
        return this.cycle(-1);
      case ']':
        return this.cycle(1);
      default:
        return false;
    }
  }

  private keyPlace(): void {
    if (this.held) {
      const name = this.calledCap(this.held);
      if (this.release()) say(`${name} is placed.`);
      return;
    }
    if (this.selected) {
      this.lift(this.selected, { x: 0, y: 0 });
      say(`${this.calledCap(this.selected)} is picked up. Arrow keys move it, Enter drops it, Escape puts it back.`);
      return;
    }
    const b = this.create(this.o.dropPoint);
    const d = b ? this.def(meta(b).kind) : undefined;
    if (!d) return;
    say(`${cap(oneOf(d))} is ready. Arrow keys move it, Enter drops it, Escape cancels.`);
  }

  private keyMove(dx: number, dy: number): boolean {
    if (!this.held) {
      if (!this.selected) return false;
      this.lift(this.selected, { x: 0, y: 0 });
    }
    const b = this.held;
    if (!b) return false;
    const [x0, y0, x1, y1] = this.o.bounds;
    M.Body.setPosition(b, { x: clamp(b.position.x + dx, x0 - 40, x1 + 40), y: clamp(b.position.y + dy, y0 - 40, y1) });
    this.keepOffCab(b);
    return true;
  }

  cancel(): boolean {
    const b = this.held;
    if (!b) {
      if (!this.selected) return false;
      this.selected = null;
      return true;
    }
    this.o.onEditCancel?.();
    this.rotating = false;
    this.followPointer = false;
    this.rotationWasHeld = this.releaseAfterRotation = false;
    const name = this.calledCap(b);
    if (this.old) {
      M.Body.setPosition(b, this.old.p);
      M.Body.setAngle(b, this.old.a);
      this.release();
      say(`${name} is back where it was.`);
    } else {
      this.o.world.remove(b);
      this.bodies = this.bodies.filter((v) => v !== b);
      this.selected = this.held = null;
      this.changed();
      say(`${name} is back with your cargo.`);
    }
    return true;
  }

  private cycle(dir: number): boolean {
    if (this.held) return true;
    if (!this.bodies.length) {
      say('The truck is empty.');
      return true;
    }
    const at = this.selected ? this.bodies.indexOf(this.selected) : -1;
    const next = this.bodies[(at + dir + this.bodies.length) % this.bodies.length] ?? null;
    this.selected = next;
    if (next) say(`${this.calledCap(next)} is selected. Enter picks it up, Delete takes it out.`);
    return true;
  }

  /** Places a piece directly (used by the auto-packer and when restoring a load). */
  add(id: string, p: Vec, angle = 0): Body | null {
    const d = this.def(id);
    if (!d) return null;
    const b = this.spawn(d, p);
    M.Body.setAngle(b, angle);
    meta(b).idle = false;
    this.o.world.add(b);
    this.bodies.push(b);
    this.changed();
    return b;
  }

  clear(): void {
    for (const b of this.bodies) this.o.world.remove(b);
    this.bodies = [];
    this.selected = this.held = null;
    this.old = null;
    this.rotating = false;
    this.followPointer = false;
    this.changed();
  }

  /** Releases everything so the load is fully simulated. */
  activate(): void {
    this.release();
    this.selected = null;
    for (const b of this.bodies) M.Body.setStatic(b, false);
  }

  /** Puts a fallen piece back in the inventory. */
  returnItem(b: Body): boolean {
    if (!this.bodies.includes(b) || b === this.held) return false;
    this.o.world.remove(b);
    this.bodies = this.bodies.filter((o) => o !== b);
    if (this.selected === b) this.selected = null;
    this.changed();
    return true;
  }

  /** The kind's plural name in a sentence: "small cartons", "wardrobes". */
  pluralName(b: Body): string {
    const d = this.def(meta(b).kind);
    return d ? pluralOf(d) : 'pieces';
  }
}

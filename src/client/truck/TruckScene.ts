import * as Phaser from 'phaser';
import { dailyLevel, dayOf } from '../../shared/daily';
import { levelIndex } from '../../shared/levels';
import { bindMatter, type Vec } from './core';
import { createDelivery, type Bounds, type Delivery, type Env, type Placement, type Watch } from './delivery';
import * as hud from './hud';
import { closeLeaderboard } from './leaderboard';
import { Painter } from './painter';

/** The play area in game units (the prototype's 1000×680 desktop or 600×810 phone layout) and the pixel ratio. */
export type View = { W: number; H: number; dpr: number };
type SceneData = { level?: number; blueprint?: Placement[]; watch?: Watch };

const STEP_MS = 1000 / 60;
/** Keys that also work while focus is on the page rather than the truck. */
const PAGE_KEYS = new Set(['q', 'Q', 'r', 'R', 'Delete', 'Backspace', 'g', 'G']);

export class TruckScene extends Phaser.Scene {
  private delivery: Delivery;
  private state: Env['state'];
  private level = 0;
  private acc = 0;
  private readonly visible: Bounds = { x0: 0, y0: 0, x1: 0, y1: 0 };

  constructor(private readonly view: View) {
    super('truck');
  }

  /**
   * Shows the whole play area as large as the canvas allows, centred, and records how far
   * the canvas reaches past it so the scenery can be drawn out to the edges.
   */
  private fit(): void {
    const { W, H } = this.view;
    const pw = this.scale.width;
    const ph = this.scale.height;
    // Device pixels per game unit. The canvas is sized in device pixels, so this includes the pixel ratio.
    const zoom = Math.min(pw / W, ph / H);
    const x0 = (W - pw / zoom) / 2;
    const y0 = (H - ph / zoom) / 2;
    this.cameras.main.setSize(pw, ph).setOrigin(0, 0).setZoom(zoom).setScroll(x0, y0);
    Object.assign(this.visible, { x0, y0, x1: W - x0, y1: H - y0 });
  }

  create(data: SceneData): void {
    const { W, H, dpr } = this.view;
    // The game opens on the delivery of the day, the one the home screen shows.
    this.level = levelIndex(data.level ?? dailyLevel(dayOf(Date.now())));
    this.acc = 0;
    closeLeaderboard();

    bindMatter(this);
    const world = this.matter.world;
    world.autoUpdate = false;
    world.engine.positionIterations = 10;
    world.engine.velocityIterations = 8;
    world.engine.constraintIterations = 6;
    world.engine.enableSleeping = false;

    // Draw in game units; the camera maps them onto a device-pixel canvas the size of the stage.
    this.cameras.main.setBackgroundColor('#56b4ec');
    this.fit();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.fit, this);

    const truckLayer = this.add.container(0, 0).setDepth(2);
    this.state = { sim: false, tick: 0, phase: 'plan', pointerDown: false };
    const restart = (level: number, blueprint?: Placement[], watch?: Watch) =>
      this.scene.restart({ level, ...(blueprint ? { blueprint } : {}), ...(watch ? { watch } : {}) });
    this.delivery = createDelivery(
      {
        world,
        W,
        H,
        visible: this.visible,
        level: this.level,
        bg: new Painter(this, null, 0, dpr),
        truck: new Painter(this, truckLayer, 0, dpr),
        fg: new Painter(this, null, 3, dpr),
        truckLayer,
        state: this.state,
        pairs: () => world.engine.pairs.list,
        restart,
      },
      data.blueprint,
      data.watch
    );
    hud.bindNav({
      restart: () => restart(this.level),
      prev: () => restart(this.level - 1),
      next: () => restart(this.level + 1),
      leaderboard: () => this.delivery.showLeaderboard(),
    });

    const canvas = this.game.canvas;
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'application');
    canvas.setAttribute('aria-label', 'Truck bed');
    canvas.setAttribute('aria-describedby', 'keys-help');

    const at = (p: Phaser.Input.Pointer): Vec => ({ x: p.worldX, y: p.worldY });
    const up = () => {
      this.state.pointerDown = false;
      this.delivery.up();
    };
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      canvas.focus({ preventScroll: true });
      // The right button takes a piece back out instead of picking it up.
      if (p.rightButtonDown()) {
        this.delivery.takeBack(at(p));
        return;
      }
      this.state.pointerDown = true;
      this.delivery.down(at(p));
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.delivery.move(at(p)));
    this.input.on('pointerup', up);
    this.input.on('pointerupoutside', up);
    this.input.mouse?.disableContextMenu();

    // Letter shortcuts go by the key's place on the keyboard, not the letter it types, so R,
    // Q and G work in any layout (with a Russian layout the R key types "к").
    const LETTERS: Record<string, string> = { KeyR: 'r', KeyQ: 'q', KeyG: 'g' };
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('dialog[open]')) return;
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return;
      const key = LETTERS[e.code] ?? e.key;
      if (t !== canvas && !PAGE_KEYS.has(key)) return;
      if (this.delivery.key(key, e.shiftKey)) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    this.events.once('shutdown', () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.fit, this);
      window.removeEventListener('keydown', onKey);
      this.delivery.dispose();
    });
  }

  /** Restarts the current delivery after the canvas layout changes. */
  relayout(): void {
    this.scene.restart({ level: this.level });
  }

  override update(_time: number, delta: number): void {
    const st = this.state;
    this.acc += Math.min(delta || 16.7, 45);
    let steps = 0;
    while (this.acc >= STEP_MS && steps++ < 4) {
      if (st.sim) {
        st.tick++;
        this.delivery.before();
        this.matter.world.step(STEP_MS);
        this.delivery.after();
      }
      this.acc -= STEP_MS;
    }
    // Between steps the scene is drawn part of the way from the last state to the current one.
    this.delivery.draw(st.sim ? Math.min(1, this.acc / STEP_MS) : 1);
  }
}

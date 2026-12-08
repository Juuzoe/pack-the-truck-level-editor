import * as Phaser from 'phaser';
import { dailyLevel, dayOf } from '../../shared/daily';
import { CUSTOM_LEVEL, jobAt, levelIndex, stepLevel } from '../../shared/levels';
import { sceneFor } from '../../shared/scenes';
import { bindMatter, type Vec } from './core';
import { bedFor, createDelivery, moveLoad, type Bounds, type Delivery, type Env, type Placement, type Watch } from './delivery';
import * as hud from './hud';
import { closeLeaderboard } from './leaderboard';
import { openCustomEditor } from './custom-editor';
import { currentCustom, playTutorial } from './custom-play';
import { openLevelsMenu } from './levels-menu';
import { loadSceneArt, Painter } from './painter';
import { SCENE_LIST } from './scenes';
import { takeLevel, takeOpeningMenu, takeTutorial } from './storage';
import { startTipsAgain } from './coach';

/** The play area in game units (the prototype's 1000×680 desktop or 600×810 phone layout) and the pixel ratio. */
export type View = { W: number; H: number; dpr: number };
/** `quiet` marks a rebuild for a new screen shape while packing. */
type SceneData = { level?: number; blueprint?: Placement[]; watch?: Watch; quiet?: boolean };

const STEP_MS = 1000 / 60;
/** Keys that also work while focus is on the page rather than the truck. */
const PAGE_KEYS = new Set(['q', 'Q', 'e', 'E', 'r', 'R', 'Delete', 'Backspace', 'g', 'G', 'Escape', 'p', 'P']);
/**
 * Start held gestures and toggles once; rotation is driven by mouse movement, not key repeat.
 * Enter too: held down to skip the count, its repeats would press Try again on the card.
 */
const ONCE_KEYS = new Set(['q', 'e', 'r', 'g', 'p', 'escape', ' ', 'enter']);

export class TruckScene extends Phaser.Scene {
  private delivery: Delivery;
  private state: Env['state'];
  private level = 0;
  private acc = 0;
  private readonly visible: Bounds = { x0: 0, y0: 0, x1: 0, y1: 0 };
  /**
   * The layout the running delivery was built in. The view changes the moment the screen
   * crosses between the phone and desktop layouts; a drive, its count, the result or a
   * replay carry on in this one, framed to fit, until the next restart.
   */
  private built: View = { W: 0, H: 0, dpr: 1 };
  /** The area the camera frames at the moment, eased towards `aim()`. */
  private readonly shown: Bounds = { x0: 0, y0: 0, x1: 0, y1: 0 };
  /** Frames drawn, and the one a photo was last asked for in: the renderer takes one per frame. */
  private frames = 0;
  private photoFrame = -1;
  /** Set after the first error in a frame, which is the only one logged. */
  private failed = false;

  constructor(private readonly view: View) {
    super('truck');
  }

  /** The whole play area. */
  private area(): Bounds {
    return { x0: 0, y0: 0, x1: this.built.W, y1: this.built.H };
  }

  /**
   * What the camera should frame. On the tall phone layout the play area is mostly sky while
   * packing, so it shows just the truck, bumper to open back, as large as fits. The drive,
   * the count and the result show the whole play area.
   */
  private aim(): Bounds {
    const { W, H } = this.built;
    return H > W && this.state.phase === 'plan' ? this.delivery.frame : this.area();
  }

  /**
   * Shows the area the camera frames as large as the canvas allows, centred, and records how
   * far the canvas reaches past it so the scenery can be drawn out to the edges.
   */
  private fit(): void {
    const { x0: left, y0: top, x1: right, y1: bottom } = this.shown;
    const pw = this.scale.width;
    const ph = this.scale.height;
    // Device pixels per game unit. The canvas is sized in device pixels, so this includes the pixel ratio.
    const zoom = Math.min(pw / (right - left), ph / (bottom - top));
    const x0 = (left + right - pw / zoom) / 2;
    const y0 = (top + bottom - ph / zoom) / 2;
    this.cameras.main.setSize(pw, ph).setOrigin(0, 0).setZoom(zoom).setScroll(x0, y0);
    Object.assign(this.visible, { x0, y0, x1: x0 + pw / zoom, y1: y0 + ph / zoom });
  }

  /** Eases the camera towards what it should frame: the drive opens with it pulling back from the truck. */
  private follow(delta: number): void {
    const aim = this.aim();
    const shown = this.shown;
    if (shown.x0 === aim.x0 && shown.y0 === aim.y0 && shown.x1 === aim.x1 && shown.y1 === aim.y1) return;
    const k = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1 - Math.exp(-delta / 220);
    for (const edge of ['x0', 'y0', 'x1', 'y1'] as const) {
      const gap = aim[edge] - shown[edge];
      shown[edge] = Math.abs(gap) < 0.5 ? aim[edge] : shown[edge] + gap * k;
    }
    this.fit();
  }

  /**
   * A load placed in the layout this delivery was built in, moved to the same spots in the
   * current one. Loads only ever come back to the level they were packed for.
   */
  private carry(load: Placement[]): Placement[] {
    const { built, view } = this;
    return moveLoad(load, bedFor(built.W, built.H, this.level), bedFor(view.W, view.H, this.level));
  }

  create(data: SceneData): void {
    this.built = { ...this.view };
    const { W, H, dpr } = this.built;
    // The game opens on the delivery of the day, the one the home screen shows, unless the home
    // screen's New levels link asked for one.
    // The home screen's Tutorial opens the tutorial's own short truck, with Sam's tips from the start.
    // The home screen's Play opens the next delivery the player has not finished.
    const tutorial = data.level === undefined && takeTutorial();
    if (tutorial) {
      startTipsAgain();
      // The tutorial is a truck of its own, played in the player level's slot.
      playTutorial();
    }
    // A level asked for is taken even when the tutorial opens, so it can't open a later game
    // in place of today's truck.
    const asked = data.level === undefined ? takeLevel() : null;
    this.level = levelIndex(data.level ?? (tutorial ? CUSTOM_LEVEL : (asked ?? dailyLevel(dayOf(Date.now())))));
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
    // The colour behind everything is the world's sky, for the moment before the first frame.
    const look = sceneFor(this.level, jobAt(this.level));
    this.cameras.main.setBackgroundColor(SCENE_LIST[look].sky[0]?.[1] ?? '#56b4ec');
    loadSceneArt(this, look);
    Object.assign(this.shown, this.area());
    this.fit();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.fit, this);

    const truckLayer = this.add.container(0, 0).setDepth(2);
    this.state = { sim: false, tick: 0, phase: 'plan', pointerDown: false };
    // A load or a replay's way back to packing is kept in place if the layout changed meanwhile.
    const restart = (level: number, blueprint?: Placement[], watch?: Watch) =>
      this.scene.restart({
        level,
        ...(blueprint ? { blueprint: this.carry(blueprint) } : {}),
        ...(watch ? { watch: watch.back ? { ...watch, back: this.carry(watch.back) } : watch } : {}),
      });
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
        openLevels: () => openLevelsMenu(this.level, (level) => restart(level)),
        openEditor: () => openCustomEditor((level) => restart(level), { draft: currentCustom()?.draft ?? null }),
        fromClient: (p) => {
          const cam = this.cameras.main;
          const box = this.game.canvas.getBoundingClientRect();
          const css = box.width / this.scale.width;
          return { x: cam.scrollX + (p.x - box.left) / (cam.zoom * css), y: cam.scrollY + (p.y - box.top) / (cam.zoom * css) };
        },
        toClient: (p) => {
          const cam = this.cameras.main;
          const box = this.game.canvas.getBoundingClientRect();
          // CSS pixels per canvas pixel: the canvas is sized in device pixels.
          const css = box.width / this.scale.width;
          return { x: box.left + (p.x - cam.scrollX) * cam.zoom * css, y: box.top + (p.y - cam.scrollY) * cam.zoom * css };
        },
        photo: (area, done) => {
          // The renderer takes one snapshot per frame, after the frame is drawn.
          const frame = this.frames;
          if (this.photoFrame === frame) return false;
          const cam = this.cameras.main;
          const pw = this.scale.width;
          const ph = this.scale.height;
          // In canvas pixels, no bigger than the canvas. An area reaching past an edge is moved
          // back inside rather than cut, so the photo keeps its shape.
          const w = Math.min(pw, Math.round((area.x1 - area.x0) * cam.zoom));
          const h = Math.min(ph, Math.round((area.y1 - area.y0) * cam.zoom));
          const x = Math.max(0, Math.min(pw - w, Math.round((area.x0 - cam.scrollX) * cam.zoom)));
          const y = Math.max(0, Math.min(ph - h, Math.round((area.y0 - cam.scrollY) * cam.zoom)));
          if (w < 16 || h < 16) return true;
          this.photoFrame = frame;
          this.game.renderer.snapshotArea(x, y, w, h, (shot) => {
            if (shot instanceof HTMLImageElement && shot.src) done(shot.src);
          }, 'image/jpeg', 0.86);
          return true;
        },
      },
      data.blueprint,
      data.watch,
      data.quiet
    );
    // A new delivery opens already framed; only a change of phase is eased.
    Object.assign(this.shown, this.aim());
    this.fit();
    hud.bindNav({
      help: () => this.delivery.showHelp(),
      // The arrows go round the set this level is in: the classic deliveries or the new levels.
      prev: () => restart(stepLevel(this.level, -1)),
      next: () => restart(stepLevel(this.level, 1)),
      leaderboard: () => this.delivery.showLeaderboard(),
      // The list covers the truck, so a drive waits behind it, as it does for the leaderboard.
      levels: () => {
        this.delivery.pause();
        openLevelsMenu(this.level, (level) => restart(level));
      },
    });

    // The home screen's level links open the game with the list of levels showing.
    const opening = takeOpeningMenu();
    if (opening) openLevelsMenu(this.level, (level) => restart(level), opening === 'player' ? 'create' : undefined);

    const canvas = this.game.canvas;
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'application');
    canvas.setAttribute('aria-label', 'Truck bed');
    canvas.setAttribute('aria-describedby', 'keys-help');

    const at = (p: Phaser.Input.Pointer): Vec => ({ x: p.worldX, y: p.worldY });
    let movementPointer: number | null = null;
    const up = (p: Phaser.Input.Pointer) => {
      // A ring gesture has its own pointer. Its release must not drop a keyboard-held item
      // or end a different finger's movement gesture.
      if (p.id !== movementPointer) return;
      movementPointer = null;
      if (!this.state.pointerDown) return;
      this.state.pointerDown = false;
      this.delivery.up();
    };
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      canvas.focus({ preventScroll: true });
      // Right-click cancels an adjustment; returning cargo is an explicit action.
      if (p.rightButtonDown()) {
        movementPointer = null;
        this.delivery.cancel();
        return;
      }
      if (movementPointer !== null && this.state.pointerDown) return;
      movementPointer = p.id;
      this.state.pointerDown = true;
      this.delivery.down(at(p));
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (movementPointer === null || p.id === movementPointer) this.delivery.move(at(p));
    });
    this.input.on('pointerup', up);
    this.input.on('pointerupoutside', up);
    this.input.mouse?.disableContextMenu();

    // Letter shortcuts go by the key's place on the keyboard, not the letter it types, so R,
    // Q, E, G and the A and D pedals work in any layout (with a Russian layout the R key types "к").
    const LETTERS: Record<string, string> = { KeyR: 'r', KeyQ: 'q', KeyE: 'e', KeyG: 'g', KeyA: 'a', KeyD: 'd' };
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey) return;
      if (document.querySelector('dialog[open]')) return;
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return;
      if (e.code === 'F1') {
        e.preventDefault();
        this.delivery.showHelp();
        return;
      }
      if (e.ctrlKey || e.metaKey) {
        const direction = e.code === 'KeyZ' ? (e.shiftKey ? 'redo' : 'undo') : e.code === 'KeyY' ? 'redo' : null;
        if (direction && this.delivery.history(direction)) e.preventDefault();
        return;
      }
      const key = LETTERS[e.code] ?? e.key;
      if (e.repeat && ONCE_KEYS.has(key.toLowerCase())) {
        e.preventDefault();
        return;
      }
      // On a level with a speed control the arrows drive the truck wherever the focus is.
      if (this.delivery.throttleKey(key, true)) {
        e.preventDefault();
        return;
      }
      if (t !== canvas && !PAGE_KEYS.has(key)) return;
      if (this.delivery.key(key, e.shiftKey)) e.preventDefault();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyR' || e.key.toLowerCase() === 'r') this.delivery.releaseRotation();
      if (this.delivery.throttleKey(LETTERS[e.code] ?? e.key, false)) e.preventDefault();
    };
    const onBlur = () => { movementPointer = null; this.delivery.releaseThrottle(); this.delivery.cancel(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    this.events.once('shutdown', () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.fit, this);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      this.delivery.dispose();
    });
  }

  /**
   * After the screen crosses between the phone and desktop layouts. While packing, the
   * delivery is rebuilt in the new layout with the load where the player left it. Anything
   * later (the drive, the count, the result, a replay) would be lost to a rebuild, so it
   * carries on in the old layout, framed to fit, and the next restart switches.
   */
  relayout(): void {
    const { built, view } = this;
    // The window can cross between the layouts before the first delivery is built (a slow
    // phone opening the post): that delivery is then built in the new layout anyway.
    if (built.W === 0) return;
    const load = built.W === view.W && built.H === view.H && built.dpr === view.dpr ? null : this.delivery.packing();
    if (!load) {
      this.fit();
      return;
    }
    this.scene.restart({ level: this.level, blueprint: this.carry(load), quiet: true });
  }

  override update(_time: number, delta: number): void {
    // Phaser asks for the next frame only after this one returns, so an error here would stop
    // the game for good, with no button working. It is logged once and the game goes on.
    try {
      this.tick(delta);
    } catch (error) {
      if (!this.failed) console.error('Pack the Truck hit an error in a frame and carried on:', error);
      this.failed = true;
    }
  }

  private tick(delta: number): void {
    this.frames++;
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
    this.follow(delta || 16.7);
    // Between steps the scene is drawn part of the way from the last state to the current one.
    this.delivery.draw(st.sim ? Math.min(1, this.acc / STEP_MS) : 1);
  }
}

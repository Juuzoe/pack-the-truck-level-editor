import * as Phaser from 'phaser';
import { Painter, loadSceneArt, sceneArtReady } from './truck/painter';
import { illustratedSky, illustratedGround } from './truck/world-art';
import { SCENE_LIST } from './truck/scenes';
import type { Scenery } from './truck/scenery';
import type { SceneName } from '../shared/scenes';

const WORLDS: readonly SceneName[] = ['dusk', 'mountains', 'meadow'];
const HOLD = 12_000;
const FADE = 1_200;

/** Same art, scenery layers and road drawing as gameplay, without any physics simulation. */
export function startHomeWorld(parent: HTMLElement, logo: HTMLElement): () => void {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  class HomeWorld extends Phaser.Scene {
    private layers: { holder: Phaser.GameObjects.Container; pen: Painter }[] = [];
    private current = 0;
    private active = 0;
    private elapsed = 0;
    private travel = 0;
    private clock = 0;
    private blend = -1;
    private road = 0;
    private unit = 1;
    private lastFrame = performance.now();

    create(): void {
      for (let i = 0; i < 2; i++) {
        const holder = this.add.container(0, 0).setDepth(i);
        this.layers.push({ holder, pen: new Painter(this, holder, 0, Math.min(window.devicePixelRatio || 1, 2)) });
      }
      loadSceneArt(this, WORLDS[0]!);
      loadSceneArt(this, WORLDS[1]!);
      const measure = () => {
        const frame = parent.getBoundingClientRect();
        const truck = logo.getBoundingClientRect();
        this.road = truck.bottom - frame.top - truck.width * 2 / 1705;
        this.unit = Math.max(0.35, truck.width / 1705 * 79 / 29);
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(parent);
      observer.observe(logo);
      const resume = () => { this.lastFrame = performance.now(); };
      document.addEventListener('visibilitychange', resume);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        observer.disconnect();
        document.removeEventListener('visibilitychange', resume);
      });
      parent.dataset.world = WORLDS[0];
    }

    private draw(index: number, world: SceneName): void {
      const layer = this.layers[index]!;
      const W = this.scale.width, H = this.scale.height;
      const view = { x0: 0, y0: 0, x1: W, y1: H };
      const scenery: Scenery = {
        base: this.road, scale: this.unit, zoom: 1,
        // The menu has no packing gap: the fence and scenery continue behind the logo.
        clear: [-10000, -9999], top: -10000, room: [0, 0], scene: SCENE_LIST[world],
        // The setting sun of the dusk would hide its smile behind the hills.
        sunClear: true,
      };
      const P = layer.pen;
      P.begin();
      illustratedSky(P, W, H, view, this.travel, this.clock, 23, scenery);
      const top = Array.from({ length: Math.ceil(W / 8) + 1 }, (_, i) => ({ x: Math.min(W, i * 8), y: this.road }));
      illustratedGround(P, top, H, this.unit, this.travel, { base: this.road, unit: this.unit }, scenery.scene, this.clock);
      P.end();
    }

    override update(): void {
      const now = performance.now();
      const elapsed = now - this.lastFrame;
      this.lastFrame = now;
      if (document.hidden) return;
      const dt = reduced.matches ? 0 : Math.min(elapsed, 1000);
      this.clock += dt;
      this.travel += dt * 0.1012 * this.unit;
      this.elapsed += dt;
      const world = WORLDS[this.current]!;
      const next = WORLDS[(this.current + 1) % WORLDS.length]!;
      if (!reduced.matches && this.elapsed >= HOLD && this.blend < 0 && sceneArtReady(next)) {
        this.blend = 0;
      }
      if (reduced.matches && this.blend >= 0) this.blend = -1;
      const other = 1 - this.active;
      this.layers[this.active]!.holder.setDepth(0).setAlpha(1).setVisible(true);
      this.draw(this.active, world);
      this.layers[other]!.holder.setVisible(this.blend >= 0);
      if (this.blend >= 0) {
        this.blend += dt;
        this.layers[other]!.holder.setDepth(1).setAlpha(Math.min(1, this.blend / FADE));
        this.draw(other, next);
        if (this.blend >= FADE) {
          // Hide the outgoing atlas before loading the third sheet evicts its texture.
          this.layers[this.active]!.holder.setVisible(false);
          this.current = (this.current + 1) % WORLDS.length;
          this.active = other;
          this.elapsed = 0;
          this.blend = -1;
          parent.dataset.world = WORLDS[this.current];
          loadSceneArt(this, WORLDS[(this.current + 1) % WORLDS.length]!);
        }
      }
    }
  }
  const game = new Phaser.Game({
    type: Phaser.AUTO, parent, transparent: true,
    width: parent.clientWidth, height: parent.clientHeight,
    scale: { mode: Phaser.Scale.RESIZE },
    scene: HomeWorld,
    render: { antialias: true },
    audio: { noAudio: true },
    fps: { target: 30 },
    banner: false,
  });
  return () => game.destroy(true);
}

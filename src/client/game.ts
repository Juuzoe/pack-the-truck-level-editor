import { animalPoster } from './truck/animal-posters';
import { showTrip } from './truck/hud';
import * as Phaser from 'phaser';
import { exitExpandedMode } from '@devvit/web/client';
import { showAnimalTip } from './truck/animal-tips';
import { HAT_AT, rerollAnimalLooks } from './truck/garage';
import { sharePhoto } from './truck/share-photo';
import { drawCargo, makeShape, shapeIcon } from './truck/shapes';
import { SvgArt } from './truck/svg-art';
import { meta } from './truck/core';
import { animalLook } from './truck/garage';
import { bindSound } from './truck/sound';
import { TruckScene, type View } from './truck/TruckScene';

bindSound(document.getElementById('sound'));

// The logo in the corner goes back to the home screen. On Reddit that is the post the game
// opened over; on the web the link itself goes there.
document.getElementById('home-logo')?.addEventListener('click', (e) => {
  if (!('devvit' in globalThis)) return;
  e.preventDefault();
  try {
    exitExpandedMode(e);
  } catch {
    // Already in the post.
  }
});

/** The prototype's two layouts: a wide desktop scene and a tall phone scene. */
function pickView(): View {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  return window.innerWidth < 751 ? { W: 600, H: 810, dpr } : { W: 1000, H: 680, dpr };
}

const view = pickView();
const scene = new TruckScene(view);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game-container',
  backgroundColor: '#56b4ec',
  width: view.W * view.dpr,
  height: view.H * view.dpr,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: 'matter',
    matter: { autoUpdate: false, enableSleeping: false, debug: false },
  },
  // The art sheet is drawn far smaller than it is on a phone and on the far hills: smaller
  // copies of it, made once when it loads, keep its thin ink edges from flickering as they pass.
  render: { mipmapFilter: 'LINEAR_MIPMAP_LINEAR' },
  // The sounds are synthesized in sound.ts. Phaser's own sound manager would open a second
  // audio context as the page loads, before any tap, and never use it.
  audio: { noAudio: true },
  scene: [scene],
});

// Only in `vite build --mode test`: lets a test drive the game loop directly, since a
// background browser tab throttles requestAnimationFrame to almost nothing.
declare const __TEST_HOOKS__: boolean;
if (__TEST_HOOKS__) Object.assign(window, { __game: game, __scene: scene, __hats: HAT_AT, __sharePhoto: sharePhoto, __animalPoster: animalPoster, __showTrip: showTrip, __animalTip: showAnimalTip, __animalIcon: shapeIcon, __reroll: rerollAnimalLooks, __makeShape: makeShape, __animalLook: animalLook,
  // An animal's drawing alone, in its builder's units, for fitting its body to it.
  __artOf: (kind: string) => {
    const b = makeShape(kind, 0, 0, 1);
    const art = new SvgArt();
    drawCargo(art.pen(), b, 0);
    return { svg: art.svg([-300, -300, 600, 600]), offset: meta(b).visualOffset };
  },
});

// The canvas takes the stage's own shape, in device pixels, and the scene fills it edge to
// edge around the play area. The stage shrinks once the inventory and stats fill in (and on
// any layout change), which a window resize event does not report, so watch it directly.
const container = document.getElementById('game-container');
function fitCanvas(): void {
  if (!container || !game.isBooted) return;
  const w = Math.max(1, Math.round(container.clientWidth * view.dpr));
  const h = Math.max(1, Math.round(container.clientHeight * view.dpr));
  // Phaser fits the canvas to the container size it measured last and only measures again
  // afterwards, so a stage that just grew would keep the old, smaller fit.
  game.scale.getParentBounds();
  if (w !== game.scale.width || h !== game.scale.height) game.scale.setGameSize(w, h);
  else game.scale.refresh();
}
game.events.once(Phaser.Core.Events.READY, fitCanvas);
if (container) new ResizeObserver(fitCanvas).observe(container);
// The canvas moves when the cargo list shows or hides; make sure a tap right after that
// lands where the player sees it, not where the canvas was a moment ago.
window.addEventListener('pointerdown', () => game.scale.updateBounds(), { capture: true });

let resizeTimer = 0;
window.addEventListener('resize', () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    const next = pickView();
    if (next.W === view.W && next.dpr === view.dpr) return;
    Object.assign(view, next);
    fitCanvas();
    scene.relayout();
  }, 250);
});

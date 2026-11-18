import * as Phaser from 'phaser';
import { TruckScene, type View } from './truck/TruckScene';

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
  backgroundColor: '#192527',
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
  scene: [scene],
});

// The stage shrinks once the inventory and stats fill in (and on any layout change),
// which a window resize event does not report. Refit the canvas whenever it changes.
const container = document.getElementById('game-container');
if (container) new ResizeObserver(() => game.scale.refresh()).observe(container);

let resizeTimer = 0;
window.addEventListener('resize', () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    const next = pickView();
    if (next.W === view.W && next.dpr === view.dpr) return;
    Object.assign(view, next);
    game.scale.setGameSize(view.W * view.dpr, view.H * view.dpr);
    scene.relayout();
  }, 250);
});

import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { ORIGINAL_JOBS, passengersOf } from '../src/shared/levels.ts';
import { CROCODILE_JAW_LENGTH, CROCODILE_MOUTH } from '../src/client/truck/animal-art.ts';

// Drops a carton on the crocodile's mouth in the real game, drives, and checks that it is
// bitten and still held at the end of the ride.
await mkdir('test-artifacts', { recursive: true });
const server = spawn(process.execPath, ['tools/serve.mjs'], { stdio: 'inherit' });
let browser;
try {
  for (let attempt = 0; attempt < 100; attempt++) {
    try { if ((await fetch('http://127.0.0.1:5199/game.html')).ok) break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('http://127.0.0.1:5199/game.html');
  await page.waitForFunction(() => window.__scene?.state?.phase === 'plan');
  // The crocodile's own delivery, where Auto-pack always loads it.
  const level = ORIGINAL_JOBS.findIndex(job => job.name === 'Crocodile flatbed' && passengersOf(job).some(p => p.shape === 'crocodile'));
  assert.ok(level >= 0);
  await page.evaluate(level => { window.__scene.scene.restart({ level, quiet: true }); }, level);
  await page.waitForFunction(level => window.__scene.level === level && window.__scene.state.phase === 'plan', level);
  await page.getByRole('button', { name: 'Auto-pack', exact: true }).evaluate(button => button.click());
  await page.waitForFunction(() => document.querySelector('button[aria-label="Drive"]')?.classList.contains('ready'));
  const placed = await page.evaluate(({ mouth }) => {
    const scene = window.__scene;
    const all = scene.matter.world.engine.world.bodies;
    const croc = all.find(b => b.plugin.shape === 'crocodile');
    if (!croc) return { error: 'no crocodile: ' + JSON.stringify({ level: scene.level, bodies: all.map(b => [b.plugin?.kind, b.plugin?.shape, b.isStatic]), comp: scene.matter.world.localWorld?.bodies?.length, comps: (scene.matter.world.localWorld?.composites ?? []).length }) };
    const m = croc.plugin, s = m.visualScale ?? 1, o = m.visualOffset ?? { x: 0, y: 0 };
    const c = Math.cos(croc.angle), si = Math.sin(croc.angle);
    const lx = mouth.x * s - o.x, ly = mouth.y * s - o.y;
    const world = { x: croc.position.x + lx * c - ly * si, y: croc.position.y + lx * si + ly * c };
    const piece = all.filter(b => b.plugin.kind && !b.plugin.animal && !b.plugin.debris)
      .sort((a, b) => (a.bounds.max.x - a.bounds.min.x) - (b.bounds.max.x - b.bounds.min.x))[0];
    if (!piece) return { error: 'no cargo' };
    const h = piece.bounds.max.y - piece.bounds.min.y;
    // Rest it right on the open mouth, so the ride starts with it touching the jaws.
    scene.matter.body.setPosition(piece, { x: world.x, y: world.y - h / 2 });
    return { mouth: world, croc: { x: croc.position.x, y: croc.position.y, top: croc.bounds.min.y, scale: s }, piece: piece.plugin.kind };
  }, { mouth: CROCODILE_MOUTH });
  console.log('placed', JSON.stringify(placed));
  assert.ok(!placed.error, placed.error);
  await page.screenshot({ path: 'test-artifacts/crocodile-placed.png' });
  await page.getByRole('button', { name: 'Drive', exact: true }).evaluate(button => button.click());
  await page.waitForFunction(() => window.__scene.state.phase === 'run');
  // Pictures of the bite itself, for a person to look at: as it bites, mid-snap, shut, and holding.
  const crop = async (name) => {
    const box = await page.evaluate(() => {
      const scene = window.__scene;
      const croc = scene.matter.world.engine.world.bodies.find(b => b.plugin.shape === 'crocodile');
      const cam = scene.cameras.main, rect = scene.game.canvas.getBoundingClientRect();
      const k = rect.width / scene.game.canvas.width * cam.zoom;
      const x = (croc.bounds.min.x - cam.worldView.x) * k + rect.left, y = (croc.bounds.min.y - cam.worldView.y) * k + rect.top;
      return { x: Math.max(0, x - 70), y: Math.max(0, y - 90), width: (croc.bounds.max.x - croc.bounds.min.x) * k + 140, height: (croc.bounds.max.y - croc.bounds.min.y) * k + 140 };
    });
    const shot = await page.screenshot({ clip: box, type: 'jpeg', quality: 55 });
    await writeFile('test-artifacts/' + name + '.jpg', shot);
    console.log('SHOT', name, shot.toString('base64'));
  };
  // In real time, as a player sees it.
  await page.waitForFunction(() => window.__scene.matter.world.engine.world.bodies.find(b => b.plugin.shape === 'crocodile')?.plugin.brain?.state === 'clamp', null, { timeout: 15000, polling: 'raf' });
  await crop('bite-1-snapping');
  await page.waitForTimeout(120);
  await crop('bite-2-shut');
  await page.waitForTimeout(1200);
  await crop('bite-3-holding');
  const log = await page.evaluate(({ mouth }) => {
    const scene = window.__scene;
    const out = [];
    const world = () => scene.matter.world.engine.world;
    let clamped = false;
    for (let step = 0; step < 900 && scene.state.phase === 'run'; step++) {
      scene.update(0, 1000 / 60);
      const croc = world().bodies.find(b => b.plugin.shape === 'crocodile');
      if (!croc) { out.push({ step, gone: true }); break; }
      const q = croc.plugin.brain;
      const first = q?.state === 'clamp' && !clamped;
      if (first) clamped = true;
      if (step % 30 === 0 || first || scene.state.phase !== 'run' || step === 899) {
        const pairs = scene.matter.world.engine.pairs.list.filter(p => p.isActive && (p.bodyA.parent === croc || p.bodyB.parent === croc));
        const m = croc.plugin, s = m.visualScale ?? 1, o = m.visualOffset ?? { x: 0, y: 0 };
        const local = p => { const dx = p.x - croc.position.x, dy = p.y - croc.position.y; const c = Math.cos(-croc.angle), si = Math.sin(-croc.angle); return { x: (dx * c - dy * si + o.x) / s, y: (dx * si + dy * c + o.y) / s }; };
        out.push({ step, state: q?.state, readyAt: q?.reaction?.readyAt, victim: q?.victim?.plugin?.kind ?? null,
          static: croc.isStatic, constraints: world().constraints.length,
          contacts: pairs.map(p => { const other = p.bodyA.parent === croc ? p.bodyB.parent : p.bodyA.parent;
            return { other: other.plugin?.kind ?? (other.isStatic ? 'static' : '?'), count: p.collision.supportCount,
              fromMouth: (p.collision.supports ?? []).map(sp => sp ? Math.round(Math.hypot(local(sp).x - mouth.x, local(sp).y - mouth.y)) : null) }; }) });
      }
    }
    return { out, phase: scene.state.phase, failed: scene.failed };
  }, { mouth: CROCODILE_MOUTH });
  console.log('reach', Math.round(CROCODILE_JAW_LENGTH), 'phase', log.phase, 'failed', log.failed);
  for (const e of log.out) console.log(JSON.stringify(e));
  await page.screenshot({ path: 'test-artifacts/crocodile-drive.png' });

  await writeFile('test-artifacts/crocodile-bite.json', JSON.stringify(log, null, 2));
  console.log('errors', JSON.stringify(errors));
  assert.deepEqual(errors, []);
  assert.equal(log.failed, false, 'no frame may fail');
  assert.ok(log.out.some(e => e.state === 'clamp'), 'the crocodile must bite the carton on its mouth');
  const last = log.out.at(-1);
  assert.equal(last.state, 'clamp', 'it must still be holding at the end of the ride');
  assert.equal(last.victim, placed.piece, 'it must hold the piece that touched its mouth');
  console.log('Crocodile bite check passed.');
} finally {
  if (browser) await browser.close();
  server.kill();
}

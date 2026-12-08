import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

await mkdir('test-artifacts', { recursive: true });
const server = spawn(process.execPath, ['tools/serve.mjs'], { stdio: 'inherit' });
let browser;
try {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch('http://127.0.0.1:5199/game.html')).ok) break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
  const errors = [], metrics = [];
  const page = await browser.newPage();
  page.setDefaultTimeout(30000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && m.text().includes('hit an error in a frame')) errors.push(m.text()); });
  await page.addInitScript(() => localStorage.setItem('pack-the-truck:coach:v1', 'done'));
  const restart = async (level, blueprint) => {
    await page.evaluate(({ level, blueprint }) => {
      window.__oldDelivery = window.__scene.delivery;
      // The check drives a delivery more often than its two tries allow.
      for (const k of Object.keys(localStorage)) if (k.startsWith('pack-the-truck:tries:')) localStorage.removeItem(k);
      window.__scene.scene.restart({ level, blueprint, quiet: true });
    }, { level, blueprint });
    await page.waitForFunction(() => window.__scene.delivery !== window.__oldDelivery && window.__scene.state.phase === 'plan');
  };
  const drive = (batch, mode, input = 'buttons') => page.evaluate(({ batch, mode, input }) => {
    const scene = window.__scene;
    // This synchronous block owns the JS thread, so no animation frame can interleave.
    scene.acc = 0;
    document.querySelector('button[aria-label="Drive"]').click();
    if (scene.state.phase !== 'run') throw new Error('The saved load did not start driving.');
    const startTick = scene.state.tick;
    let peakSpeed = 0;
    // Compare frame rates before the end card can start halfway through a two-step frame.
    const until = mode === 'switch' ? 600 : 720;
    for (let step = 0; step < until && scene.state.phase === 'run'; step += batch) {
      // Exact simulation-step boundaries, including direct reversals and pedal exhaustion.
      const want = mode === 'cruise' || step < 180 ? 0 :
        mode === 'faster' ? 1 : mode === 'slower' ? -1 :
        Math.floor((step - 180) / 60) % 3 === 0 ? 1 :
        Math.floor((step - 180) / 60) % 3 === 1 ? -1 : 0;
      if (input === 'keys') {
        scene.delivery.throttleKey('d', false);
        scene.delivery.throttleKey('a', false);
        if (want) scene.delivery.throttleKey(want > 0 ? 'd' : 'a', true);
      } else {
        for (const [side, direction] of [['slower', -1], ['faster', 1]]) {
          const button = document.querySelector('button[data-key="' + side + '"]');
          if (button) button.dispatchEvent(new PointerEvent(want === direction ? 'pointerdown' : 'pointerup', { pointerId: 1 }));
        }
      }
      scene.update(0, batch * 1000 / 60);
      for (const b of scene.matter.world.engine.world.bodies) {
        if (!Number.isFinite(b.position.x + b.position.y + b.velocity.x + b.velocity.y + b.angle)) throw new Error('Non-finite physics state.');
        if (b.plugin.kind && !b.plugin.lost && !b.plugin.dead) peakSpeed = Math.max(peakSpeed, Math.hypot(b.velocity.x, b.velocity.y));
      }
    }
    const bodies = scene.matter.world.engine.world.bodies.filter(b => b.plugin.kind && !b.plugin.debris)
      .map(b => ({ kind: b.plugin.kind, x: b.position.x, y: b.position.y, a: b.angle, vx: b.velocity.x, vy: b.velocity.y,
        lost: !!b.plugin.lost, dead: !!b.plugin.dead }));
    scene.state.sim = false;
    return { failed: scene.failed, phase: scene.state.phase, ticks: scene.state.tick - startTick, peakSpeed, bodies };
  }, { batch, mode, input });

  for (const [width, height] of [[375, 810], [1280, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto('http://127.0.0.1:5199/game.html');
    await page.waitForFunction(() => window.__scene?.state?.phase === 'plan');
    for (const level of [0, 8, 10, 13, 16, 25, 39]) {
      await restart(level);
      await page.getByRole('button', { name: 'Auto-pack', exact: true }).evaluate(b => b.click());
      await page.waitForFunction(() => document.querySelector('button[aria-label="Drive"]')?.classList.contains('ready'));
      const load = await page.evaluate(() => window.__scene.delivery.packing());
      assert.ok(load.length > 0);
      for (const mode of ['cruise', 'faster', 'slower', 'switch']) {
        await restart(level, load);
        const result = await drive(1, mode);
        assert.equal(result.failed, false);
        assert.ok(result.ticks > 0);
        metrics.push({ width, level, mode, ...result });
        if (mode === 'switch') {
          await restart(level, load);
          const batched = await drive(2, mode);
          assert.equal(batched.failed, false);
          if (level === 8) {
            await restart(level, load);
            const keyboard = await drive(1, mode, 'keys');
            assert.deepEqual(keyboard, result, 'buttons and keyboard must give the same physical result');
          }
          assert.equal(batched.ticks, result.ticks, '30 and 60 fps must simulate the same number of steps');
          assert.equal(batched.phase, result.phase);
          assert.equal(batched.bodies.length, result.bodies.length);
          for (let i = 0; i < result.bodies.length; i++) {
            const a = result.bodies[i], b = batched.bodies[i];
            assert.equal(a.kind, b.kind);
            assert.equal(a.lost, b.lost);
            assert.equal(a.dead, b.dead);
            for (const field of ['x', 'y', 'a', 'vx', 'vy']) {
              assert.ok(Math.abs(a[field] - b[field]) < 1e-5,
                JSON.stringify({ width, level, piece: a.kind, field, at60: a[field], at30: b[field] }));
            }
          }
        }
      }
      console.log('Pedal drives and frame-rate comparison passed:', JSON.stringify({ width, level }));
    }
    await page.screenshot({ path: 'test-artifacts/pedal-physics-' + width + '.png' });
  }
  assert.deepEqual(errors, []);
  await writeFile('test-artifacts/pedal-physics.json', JSON.stringify(metrics, null, 2));
  console.log('All pedal physics checks passed.');
} finally {
  if (browser) await browser.close();
  server.kill();
}

import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { ORIGINAL_JOBS, passengersOf } from '../src/shared/levels.ts';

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
  for (const [width, height] of [[375, 320], [700, 320]]) {
    await page.setViewportSize({ width, height });
    await page.goto('http://127.0.0.1:5199/');
    await page.screenshot({ path: `test-artifacts/home-${width}.png` });
  }
  for (const [width, height] of [[375, 810], [1280, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto('http://127.0.0.1:5199/game.html');
    await page.waitForFunction(() => window.__scene?.state?.phase === 'plan');
    for (const shape of ['sheep', 'tortoise', 'sloth', 'crocodile']) {
      const level = ORIGINAL_JOBS.findIndex(job => passengersOf(job).some(p => p.shape === shape));
      assert.ok(level >= 0, `A playable level must contain ${shape}`);
      // Some animals share a delivery, driven more often than its two tries allow.
      await page.evaluate(level => { for (const k of Object.keys(localStorage)) if (k.startsWith('pack-the-truck:tries:')) localStorage.removeItem(k); window.__scene.scene.restart({ level, quiet: true }); }, level);
      await page.waitForFunction(level => window.__scene.level === level && window.__scene.state.phase === 'plan', level);
      // Exercise the actual packing controls; coach cards can overlap them on first launch.
      await page.getByRole('button', { name: 'Auto-pack', exact: true }).evaluate(button => button.click());
      await page.screenshot({ path: `test-artifacts/${shape}-${width}-packed.png` });
      await page.getByRole('button', { name: 'Drive', exact: true }).evaluate(button => button.click());
      await page.waitForFunction(() => window.__scene.state.phase === 'run');
      const result = await page.evaluate(() => {
        const scene = window.__scene;
        for (let step = 0; step < 240 && scene.state.phase === 'run'; step++) scene.update(0, 1000 / 60);
        return { failed: scene.failed, phase: scene.state.phase };
      });
      assert.equal(result.failed, false, `${shape} at ${width}px must run without a frame error`);
      await page.screenshot({ path: `test-artifacts/${shape}-${width}-drive.png` });
    }
  }
  assert.deepEqual(errors, []);
  console.log('Browser checks passed: home cards at 375/700px and all four animals at 375/1280px.');
} finally {
  if (browser) await browser.close();
  server.kill();
}

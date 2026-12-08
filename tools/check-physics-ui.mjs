import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { ORIGINAL_PHYSICS } from '../src/shared/physics.ts';
import { TEAM_BALANCE } from '../src/shared/team-balance.ts';

// The settings start from the team's balance file, which can change the original values.
const START = { ...ORIGINAL_PHYSICS, ...TEAM_BALANCE.physics };

await mkdir('test-artifacts', { recursive: true });
const server = spawn(process.execPath, ['tools/serve.mjs'], { stdio: 'inherit' });
let browser;
try {
  for (let attempt = 0; attempt < 100; attempt++) {
    try { if ((await fetch('http://127.0.0.1:5199/game.html')).ok) break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
  const errors = [], metrics = [];
  const page = await browser.newPage();
  // The game opens on today's delivery, and the card that introduces its animals would cover the page.
  await page.addInitScript(() => localStorage.setItem('pack-the-truck:animal-tips:v1', JSON.stringify(['tortoise', 'sheep', 'crocodile', 'sloth'])));
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && message.text().includes('hit an error in a frame')) errors.push(message.text()); });
  for (const [width, height] of [[375, 320], [700, 320]]) {
    await page.setViewportSize({ width, height });
    await page.goto('http://127.0.0.1:5199/');
    await page.screenshot({ path: `test-artifacts/home-${width}.png` });
  }
  const openSettings = async () => {
    await page.getByRole('button', { name: 'Level tools', exact: true }).click();
    await page.locator('dialog.item-settings select').first().selectOption('__physics');
  };
  const waitPlan = () => page.waitForFunction(() => window.__scene?.state?.phase === 'plan');
  const restart = async data => {
    await page.evaluate(data => {
      window.__previousDelivery = window.__scene.delivery;
      window.__scene.scene.restart(data);
    }, data);
    await page.waitForFunction(() => window.__scene.delivery !== window.__previousDelivery && window.__scene.state.phase === 'plan');
  };
  const driveMetrics = () => page.evaluate(() => {
      const scene = window.__scene;
      const cargo = scene.matter.world.engine.world.bodies.filter(b => b.plugin.kind && !b.plugin.debris);
      const positions = new Map(cargo.map(b => [b, { ...b.position }]));
      let peakSpeed = 0, lift = 0, steps = 0;
      for (; steps < 1000 && scene.state.phase === 'run'; steps++) {
        scene.update(0, 1000 / 60);
        for (const b of cargo) {
          if (b.plugin.lost || b.plugin.dead) continue;
          peakSpeed = Math.max(peakSpeed, Math.hypot(b.velocity.x, b.velocity.y));
          lift = Math.max(lift, positions.get(b).y - b.position.y);
          if (!Number.isFinite(b.position.x + b.position.y + b.velocity.x + b.velocity.y)) throw new Error('Physics produced a non-finite body.');
        }
      }
      return { failed: scene.failed, phase: scene.state.phase, steps, cargo: cargo.length, peakSpeed, lift,
        damaged: cargo.filter(b => b.plugin.dead).length,
        lost: cargo.filter(b => b.plugin.lost).length };
    });

  for (const [width, height] of [[375, 810], [1280, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto('http://127.0.0.1:5199/game.html');
    await waitPlan();
    await restart({ level: 10, quiet: true });
    await openSettings();
    assert.equal(await page.getByLabel('Movement strength', { exact: true }).inputValue(), String(START.motionStrength));
    await page.getByLabel('Movement strength', { exact: true }).fill('1.8');
    await page.getByRole('button', { name: 'Apply settings', exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('dialog[open]'));
    await waitPlan();
    await page.reload(); await waitPlan();
    await openSettings();
    assert.equal(await page.getByLabel('Movement strength', { exact: true }).inputValue(), '1.8', 'physics drafts must persist on reload');
    await page.getByLabel('Movement strength', { exact: true }).fill('2');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await openSettings();
    assert.equal(await page.getByLabel('Movement strength', { exact: true }).inputValue(), '1.8', 'Cancel must leave the applied draft alone');
    await page.getByRole('button', { name: 'Reset selected values', exact: true }).click();
    assert.equal(await page.getByLabel('Movement strength', { exact: true }).inputValue(), String(START.motionStrength));
    // Export, change and import exercise the team's actual shared draft rather than a separate settings file.
    await page.locator('dialog.item-settings select').first().selectOption('__publish');
    const downloadEvent = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export draft', exact: true }).click();
    const download = await downloadEvent;
    const stream = await download.createReadStream();
    let json = ''; for await (const chunk of stream) json += chunk;
    const exported = JSON.parse(json);
    assert.deepEqual(exported.physics, START);
    exported.physics.jumpStrength = 2.4;
    await page.getByLabel('Import a draft', { exact: true }).setInputFiles({ name: 'balance.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(exported)) });
    await page.getByRole('status').filter({ hasText: 'Draft imported' }).waitFor();
    await page.locator('dialog.item-settings select').first().selectOption('__physics');
    assert.equal(await page.getByLabel('Jump strength', { exact: true }).inputValue(), '2.4');
    await page.getByRole('button', { name: 'Reset selected values', exact: true }).click();
    await page.screenshot({ path: `test-artifacts/physics-settings-${width}.png`, fullPage: true });
    const dimensions = await page.locator('dialog.item-settings').evaluate(dialog => ({ width: dialog.getBoundingClientRect().width, viewport: innerWidth }));
    assert.ok(dimensions.width <= dimensions.viewport);
    await page.getByRole('button', { name: 'Apply settings', exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('dialog[open]')); await waitPlan();
    await restart({ level: 10, quiet: true });
    await page.getByRole('button', { name: 'Auto-pack', exact: true }).evaluate(button => button.click());
    // Auto-pack searches on a deferred frame. Capture only after its full load is ready.
    await page.waitForFunction(() => document.querySelector('button[aria-label="Drive"]')?.classList.contains('ready'));
    const load = await page.evaluate(() => window.__scene.delivery.packing());
    await page.screenshot({ path: `test-artifacts/physics-packed-${width}.png` });
    await page.getByRole('button', { name: 'Drive', exact: true }).evaluate(button => button.click());
    await page.waitForFunction(() => window.__scene.state.phase === 'run');
    const result = await driveMetrics();
    assert.equal(result.failed, false);
    assert.ok(result.cargo > 0 && result.peakSpeed > 2, JSON.stringify(result));
    metrics.push({ width, tuning: 'dynamic', ...result });
    await page.screenshot({ path: `test-artifacts/physics-ride-${width}.png` });
    // Compare motion using precisely the same load and route with the former force/grip values.
    const legacy = { ...ORIGINAL_PHYSICS, motionStrength: 1, jumpStrength: 1, frictionScale: 1,
      bounceBoost: 0, dragScale: 1, safeImpactBonus: 0, damageScale: 1, edgeAssist: 0 };
    await page.evaluate(physics => {
      const key = Object.keys(localStorage).find(key => key.startsWith('pack-the-truck:physics:v1:'));
      if (!key) throw new Error('The physics persistence key is missing.');
      localStorage.setItem(key, JSON.stringify(physics));
    }, legacy);
    await page.reload(); await waitPlan();
    assert.ok(Array.isArray(load) && load.length > 0, 'the comparison requires a saved load');
    await restart({ level: 10, blueprint: load, quiet: true });
    const restored = await page.evaluate(() => window.__scene.delivery.packing());
    assert.equal(restored.length, load.length, 'the whole comparison load must finish restoring before Drive');
    await page.getByRole('button', { name: 'Drive', exact: true }).evaluate(button => button.click());
    await page.waitForFunction(() => window.__scene.state.phase === 'run');
    const before = await driveMetrics();
    assert.equal(before.failed, false);
    metrics.push({ width, tuning: 'previous motion', ...before });
    console.log('Same-load rough-road comparison:', JSON.stringify({ width, dynamic: result, previousMotion: before }));
    // The following viewport starts with the committed defaults, including empty level drafts.
    await page.evaluate(() => localStorage.clear());
  }
  assert.deepEqual(errors, []);
  await writeFile('test-artifacts/physics-metrics.json', JSON.stringify(metrics, null, 2));
  console.log('Physics settings, persistence, cancel, reset, export/import and real bumpy drives passed.', JSON.stringify(metrics));
} finally {
  if (browser) await browser.close();
  server.kill();
}

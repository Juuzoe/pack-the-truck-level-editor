import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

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
  const waitPlan = () => page.waitForFunction(() => window.__scene?.state?.phase === 'plan');
  const openItem = async id => {
    await page.getByRole('button', { name: 'Level tools', exact: true }).click();
    await page.locator('dialog.item-settings select').first().selectOption(id);
  };
  for (const [width, height] of [[375, 320], [700, 320]]) {
    await page.setViewportSize({ width, height });
    await page.goto('http://127.0.0.1:5199/');
    await page.screenshot({ path: `test-artifacts/fragile-home-${width}.png` });
  }
  for (const [width, height] of [[375, 810], [1280, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto('http://127.0.0.1:5199/game.html');
    await waitPlan();
    await openItem('glass');
    assert.equal(await page.getByLabel('Fragile', { exact: true }).isChecked(), true);
    assert.equal(await page.getByLabel('Breaks at hit speed', { exact: true }).count(), 1);
    assert.equal(await page.getByLabel('Health', { exact: true }).count(), 0);
    assert.equal(await page.getByLabel('Hits to break', { exact: true }).count(), 0);
    await page.locator('dialog.item-settings select').first().selectOption('carton');
    assert.equal(await page.getByLabel('Fragile', { exact: true }).isChecked(), false);
    assert.equal(await page.getByLabel('Breaks at hit speed', { exact: true }).count(), 0);
    await page.getByLabel('Fragile', { exact: true }).check();
    await page.getByLabel('Breaks at hit speed', { exact: true }).fill('5');
    await page.getByRole('button', { name: 'Apply settings', exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('dialog[open]'));
    await page.reload(); await waitPlan();
    await openItem('carton');
    assert.equal(await page.getByLabel('Fragile', { exact: true }).isChecked(), true);
    assert.equal(await page.getByLabel('Breaks at hit speed', { exact: true }).inputValue(), '5');
    await page.getByLabel('Breaks at hit speed', { exact: true }).fill('7');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await openItem('carton');
    assert.equal(await page.getByLabel('Breaks at hit speed', { exact: true }).inputValue(), '5');
    await page.getByRole('button', { name: 'Reset selected values', exact: true }).click();
    assert.equal(await page.getByLabel('Fragile', { exact: true }).isChecked(), false);
    await page.locator('dialog.item-settings select').first().selectOption('glass');
    await page.screenshot({ path: `test-artifacts/fragile-settings-${width}.png`, fullPage: true });
    const dimensions = await page.locator('dialog.item-settings').evaluate(dialog => ({ width: dialog.getBoundingClientRect().width, viewport: innerWidth }));
    assert.ok(dimensions.width <= dimensions.viewport);
    await page.getByRole('button', { name: 'Apply settings', exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('dialog[open]')); await waitPlan();
    await page.evaluate(() => { window.__previousDelivery = window.__scene.delivery; window.__scene.scene.restart({ level: 10, quiet: true }); });
    await page.waitForFunction(() => window.__scene.delivery !== window.__previousDelivery && window.__scene.state.phase === 'plan');
    await page.getByRole('button', { name: 'Auto-pack', exact: true }).evaluate(button => button.click());
    await page.waitForFunction(() => document.querySelector('button[aria-label="Drive"]')?.classList.contains('ready'));
    await page.getByRole('button', { name: 'Drive', exact: true }).evaluate(button => button.click());
    await page.waitForFunction(() => window.__scene.state.phase === 'run');
    const result = await page.evaluate(() => {
      const scene = window.__scene;
      const cargo = scene.matter.world.engine.world.bodies.filter(b => b.plugin.kind && !b.plugin.debris);
      const durable = cargo.filter(b => !b.plugin.tuning?.fragile && b.plugin.shape !== 'ice');
      let steps = 0;
      for (; steps < 1000 && scene.state.phase === 'run'; steps++) scene.update(0, 1000 / 60);
      return { failed: scene.failed, steps, durable: durable.length,
        damagedDurable: durable.filter(b => b.plugin.dead).map(b => b.plugin.kind) };
    });
    assert.equal(result.failed, false);
    assert.ok(result.durable > 0);
    assert.deepEqual(result.damagedDurable, []);
    metrics.push({ width, ...result });
    await page.screenshot({ path: `test-artifacts/fragile-ride-${width}.png` });
    await page.evaluate(() => localStorage.clear());
  }
  assert.deepEqual(errors, []);
  await writeFile('test-artifacts/fragile-metrics.json', JSON.stringify(metrics, null, 2));
  console.log('Fragile tags, break-speed persistence, Cancel, Reset and durable cargo on bumpy drives passed.', JSON.stringify(metrics));
} finally {
  if (browser) await browser.close();
  server.kill();
}

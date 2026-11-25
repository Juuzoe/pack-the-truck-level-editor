import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

await mkdir('test-artifacts', { recursive: true });
const server = spawn(process.execPath, ['tools/serve.mjs'], { stdio: 'inherit' });
let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    try { if ((await fetch('http://127.0.0.1:5199/game.html')).ok) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(ready, 'Preview server started');
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const [width, height] of [[375, 320], [700, 320]]) {
    await page.setViewportSize({ width, height });
    await page.goto('http://127.0.0.1:5199/');
    await page.screenshot({ path: `test-artifacts/posters-home-${width}.png` });
  }
  for (const [width, height] of [[375, 810], [1280, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto('http://127.0.0.1:5199/game.html');
    await page.waitForFunction(() => window.__scene?.state?.phase === 'plan');
    // Use the actual HUD renderer with every approved crop in one result card.
    await page.evaluate(() => {
      window.__game.loop.stop();
      const animals = ['elephant', 'crocodile', 'sloth', 'tortoise', 'sheep'].flatMap(kind =>
        ['arrived', 'lost'].map(outcome => ({ name: kind, ...window.__animalPoster(kind, outcome) })));
      document.getElementById('result').hidden = false;
      const more = document.getElementById('result-more');
      more.hidden = false;
      more.open = true;
      window.__showTrip({ before: null, after: null, animals, losses: [] });
    });
    await page.waitForFunction(() => [...document.querySelectorAll('.animal-poster-crop img')].every(img => img.complete && img.naturalWidth === 1024));
    assert.equal(await page.locator('.flyer-illustrated').count(), 10);
    assert.equal(await page.locator('[data-outcome="arrived"]').count(), 5);
    assert.equal(await page.locator('[data-outcome="lost"]').count(), 5);
    assert.equal(await page.locator('.flyer-illustrated .flyer-tabs').count(), 0);
    const bounds = await page.locator('.animal-poster-crop').evaluateAll(nodes => nodes.map(node => {
      const r = node.getBoundingClientRect();
      return { x: r.x, right: r.right, width: r.width, height: r.height };
    }));
    for (const box of bounds) {
      assert.ok(box.width > 90 && box.height > 90);
      assert.ok(box.x >= 0 && box.right <= width, 'Posters fit the viewport');
    }
    await page.screenshot({ path: `test-artifacts/posters-${width}.png`, fullPage: true });
    for (const outcome of ['arrived', 'lost']) {
      await page.locator(`.flyer-illustrated[data-outcome="${outcome}"]`).last().screenshot({
        path: `test-artifacts/sheep-${outcome}-${width}.png`,
      });
    }
    // Rebuilding for a late truck photo never duplicates flyers; restarting clears them.
    await page.evaluate(() => {
      const poster = window.__animalPoster('elephant', 'arrived');
      const view = { before: null, after: null, animals: [{ name: 'Elephant', ...poster }], losses: [] };
      window.__showTrip(view);
      window.__showTrip(view);
    });
    assert.equal(await page.locator('.flyer').count(), 1);
    await page.evaluate(() => window.__showTrip(null));
    assert.equal(await page.locator('.flyer').count(), 0);
  }
  assert.deepEqual(errors, []);
  console.log('Portrait checks passed: all ten exact sheet crops loaded, responsive layouts at 375/1280px, home at 375/700px, accessible outcomes and reset.');
} finally {
  if (browser) await browser.close();
  server.kill();
}

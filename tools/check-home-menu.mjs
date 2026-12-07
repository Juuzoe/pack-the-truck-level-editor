import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

await mkdir('test-artifacts', { recursive: true });
const server = spawn(process.execPath, ['tools/serve.mjs'], { stdio: 'inherit' });
let browser;
try {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch('http://127.0.0.1:5199/')).ok) break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => { errors.push(e.message); console.error('Browser error:', e.message); });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('http://127.0.0.1:5199/');
  await page.waitForSelector('#home-world canvas');
  await page.waitForFunction(() => document.getElementById('home-world').dataset.world === 'dusk');
  await page.waitForFunction(() => {
    const image = document.getElementById('home-logo-art');
    return image instanceof HTMLImageElement && image.complete && image.naturalWidth === 1705;
  });
  assert.equal(await page.locator('#home-logo-art').getAttribute('alt'), 'Pack the Truck');
  assert.equal(await page.locator('.logo path').count(), 0, 'Use the approved illustration, not redrawn lettering or truck geometry');
  const labels = await page.locator('.home-menu a').allTextContents();
  assert.deepEqual(labels.map(s => s.trim()), ['Daily Level', 'More Levels', 'Tutorial']);
  assert.equal(await page.locator('#play').count(), 0);
  assert.equal(await page.locator('#start').getAttribute('href'), 'game.html');
  assert.equal(await page.locator('#tutorial').getAttribute('href'), 'game.html?tutorial');
  for (const [width, height] of [[1920,1080], [1280,720], [375,810], [375,320], [700,320]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(500);
    const boxes = await page.locator('.home-menu a, .logo').evaluateAll(nodes => nodes.map(n => {
      const r = n.getBoundingClientRect();
      return { label: n.textContent.trim(), left:r.left, top:r.top, right:r.right, bottom:r.bottom, width:r.width, height:r.height };
    }));
    for (const b of boxes) {
      assert.ok(b.left >= -1 && b.right <= width+1 && b.top >= -1 && b.bottom <= height+1, JSON.stringify({width,height,b}));
      if (b.label !== 'Pack the Truck') assert.ok(b.height >= 44, 'Buttons retain a 44px target');
      assert.ok(Math.abs((b.left+b.right)/2-width/2) < 1, 'Centered at every size');
    }
    await page.screenshot({path: 'test-artifacts/home-'+width+'x'+height+'.png'});
  }
  await page.setViewportSize({width:1280,height:720});
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('#start').evaluate(n => n === document.activeElement), true);
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('#levels').evaluate(n => n === document.activeElement), true);
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('#tutorial').evaluate(n => n === document.activeElement), true);
  console.log('HOME_LAYOUT_JPEG:'+(await page.screenshot({type:'jpeg',quality:65})).toString('base64'));
  // Only gameplay's real sheets may supply scenery; the old home illustration is gone.
  const sheetRequests = [];
  page.on('response', r => { if (r.url().includes('.webp')) sheetRequests.push(r.url()); });
  await page.waitForFunction(() => document.getElementById('home-world').dataset.world === 'mountains', null, {timeout:25000});
  await page.screenshot({path:'test-artifacts/home-mountains.png'});
  await page.waitForFunction(() => document.getElementById('home-world').dataset.world === 'meadow', null, {timeout:25000});
  await page.screenshot({path:'test-artifacts/home-meadow.png'});
  const jpeg = await page.screenshot({type:'jpeg',quality:65});
  console.log('HOME_REVIEW_JPEG:'+jpeg.toString('base64'));
  const requests = await page.evaluate(() => performance.getEntriesByType('resource').map(e => e.name));
  for (const world of ['dusk','mountains','meadow']) assert.ok(requests.some(r => r.includes(world) && r.includes('.webp')), 'Loaded actual '+world+' sheet');
  assert.ok(!requests.some(r => /home-roadside|home-fence|home-clouds/.test(r)), 'No old home background');
  const reduced = await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'});
  reduced.on('pageerror', e => errors.push(e.message));
  await reduced.goto('http://127.0.0.1:5199/');
  await reduced.waitForFunction(() => document.getElementById('home-world').dataset.world === 'dusk');
  await reduced.waitForTimeout(14500);
  assert.equal(await reduced.locator('#home-world').getAttribute('data-world'), 'dusk');
  assert.equal(await reduced.locator('.wheel-turn').first().evaluate(n => getComputedStyle(n).animationName), 'none');
  await reduced.screenshot({path:'test-artifacts/home-reduced-motion.png'});
  assert.deepEqual(errors, []);
  await writeFile('test-artifacts/home-check.json', JSON.stringify({passed:true,viewports:5,worlds:['dusk','mountains','meadow'],sheetRequests,errors}, null, 2));
  console.log('Centered home, real scenery cycling, links, keyboard, viewports and reduced motion passed.');
} finally {
  await browser?.close();
  server.kill();
}

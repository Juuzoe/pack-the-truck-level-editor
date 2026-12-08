import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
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
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  await page.addInitScript(() => localStorage.setItem('pack-the-truck:coach:v1', 'done'));
  // The game opens on today's delivery, and the card that introduces its animals would cover the page.
  await page.addInitScript(() => localStorage.setItem('pack-the-truck:animal-tips:v1', JSON.stringify(['tortoise', 'sheep', 'crocodile', 'sloth'])));
  const load = () => page.evaluate(() => window.__scene.delivery.packing());
  const reset = async () => {
    await page.evaluate(() => { window.__old = window.__scene.delivery; window.__scene.scene.restart({ level: 0, quiet: true }); });
    await page.waitForFunction(() => window.__scene.delivery !== window.__old && window.__scene.state.phase === 'plan');
    await page.evaluate(() => { window.__scene.state.sim = false; });
  };
  const center = () => page.locator('.rotation-hit').evaluate(circle => {
    const point = new DOMPoint(+circle.getAttribute('cx'), +circle.getAttribute('cy')).matrixTransform(circle.getScreenCTM());
    return { x: point.x, y: point.y };
  });
  const expectCenter = point => page.waitForFunction(({ x, y }) => {
    const c = document.querySelector('.rotation-hit');
    const p = new DOMPoint(+c.getAttribute('cx'), +c.getAttribute('cy')).matrixTransform(c.getScreenCTM());
    return Math.hypot(p.x - x, p.y - y) < 2;
  }, point);
  const expectAngle = angle => page.waitForFunction(angle => Math.abs(window.__scene.delivery.packing()[0].a - angle) < 0.02, angle);
  const sensor = () => page.evaluate(() => window.__scene.matter.world.engine.world.bodies.find(b => b.plugin.kind).isSensor);
  const aiming = () => page.locator('#stage').evaluate(stage => stage.classList.contains('aiming-rotation'));
  const unchangedPosition = (a, b) => assert.ok(Math.hypot(a.p.x - b.p.x, a.p.y - b.p.y) < 0.02, 'aiming must not move the item');

  for (const [width, height] of [[1280, 900], [375, 810]]) {
    console.log('Checking R-held mouse aiming at', width);
    await page.setViewportSize({ width, height });
    await page.goto('http://127.0.0.1:5199/game.html');
    await page.waitForFunction(() => window.__scene?.state?.phase === 'plan');
    await reset();
    await page.locator('#game-container canvas').focus();
    await page.keyboard.press('Enter');
    await page.locator('.rotation-tool:not([hidden])').waitFor();
    const pivot = await center(), start = (await load())[0];
    await page.mouse.move(pivot.x, pivot.y);
    await page.keyboard.down('r');
    assert.equal(await aiming(), true);
    assert.ok(Math.abs((await load())[0].a - start.a) < 0.001, 'pressing R must not jump the angle');
    await page.mouse.move(pivot.x + 2, pivot.y - 2);
    assert.ok(Math.abs((await load())[0].a - start.a) < 0.001, 'cursor jitter near the pivot is ignored');
    await page.mouse.move(pivot.x, pivot.y + 80, { steps: 4 });
    await expectAngle(Math.PI / 2);
    unchangedPosition(start, (await load())[0]);
    assert.equal(await sensor(), true, 'no mouse button or ring click is needed to rotate an item held in the air');
    await page.locator('#game-container canvas').dispatchEvent('keydown', { key: 'r', code: 'KeyR', repeat: true });
    await page.mouse.move(pivot.x - 80, pivot.y, { steps: 4 });
    await expectAngle(Math.PI);
    await page.mouse.move(pivot.x, pivot.y - 80, { steps: 4 });
    await expectAngle(Math.PI * 1.5);
    await page.screenshot({ path: 'test-artifacts/mouse-aim-' + width + '.png' });
    // Keyup must finish the gesture even after focus leaves the canvas.
    await page.locator('#menu-open').focus();
    await page.keyboard.up('r');
    assert.equal(await aiming(), false);
    assert.equal(await sensor(), true, 'releasing R keeps an already-held item suspended');
    const released = (await load())[0];
    const carryTarget = { x: pivot.x + 20, y: pivot.y - 70 };
    await page.mouse.move(carryTarget.x, carryTarget.y, { steps: 4 });
    await expectCenter({ x: pivot.x + 20, y: pivot.y + 10 });
    assert.equal(await sensor(), true, 'the item keeps following the mouse with no button held after R is released');
    assert.ok(Math.abs((await load())[0].a - released.a) < 0.001, 'mouse movement stops rotating as soon as R is released');
    await page.mouse.click(carryTarget.x, carryTarget.y);
    assert.equal(await sensor(), false, 'a deliberate click drops the carried item');
    await page.keyboard.press('Control+z');
    assert.equal((await load()).length, 0, 'placement and mouse aiming must be one Undo step');
    await page.keyboard.press('Control+Shift+z');
    assert.ok(Math.abs((await load())[0].a - released.a) < 0.001);

    // Switch from an actual mouse drag to aiming and back, without cursor rebasing jumps.
    await reset();
    await page.locator('#game-container canvas').focus();
    await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
    await page.locator('.rotation-tool:not([hidden])').waitFor();
    const dragPivot = await center(), beforeDrag = (await load())[0];
    await page.mouse.move(dragPivot.x, dragPivot.y); await page.mouse.down();
    await page.keyboard.down('r');
    await page.mouse.move(dragPivot.x + 60, dragPivot.y + 60, { steps: 4 });
    await expectAngle(Math.PI / 4);
    unchangedPosition(beforeDrag, (await load())[0]);
    await page.keyboard.up('r');
    unchangedPosition(beforeDrag, (await load())[0]);
    await page.mouse.move(dragPivot.x + 80, dragPivot.y + 70, { steps: 4 });
    await page.waitForFunction(({ x, y }) => {
      const c = document.querySelector('.rotation-hit');
      const p = new DOMPoint(+c.getAttribute('cx'), +c.getAttribute('cy')).matrixTransform(c.getScreenCTM());
      return Math.hypot(p.x - x, p.y - y) < 2;
    }, { x: dragPivot.x + 20, y: dragPivot.y + 10 });
    assert.ok(Math.abs((await load())[0].a - Math.PI / 4) < 0.02);
    await page.mouse.up();
    assert.equal(await sensor(), true, 'releasing the original drag after R must not drop the carried item');
    await page.mouse.move(dragPivot.x + 88, dragPivot.y + 75, { steps: 3 });
    await expectCenter({ x: dragPivot.x + 28, y: dragPivot.y + 15 });
    await page.mouse.click(dragPivot.x + 88, dragPivot.y + 75);
    assert.equal(await sensor(), false);
    await page.keyboard.press('Control+z');
    unchangedPosition(beforeDrag, (await load())[0]);
    assert.ok(Math.abs((await load())[0].a - beforeDrag.a) < 0.001);

    // A selected placed item also rotates without clicking a handle.
    await page.evaluate(() => {
      const s = window.__scene, p = s.delivery.packing()[0].p;
      s.delivery.down(p); s.delivery.up();
    });
    const placedPivot = await center();
    await page.mouse.move(placedPivot.x + 70, placedPivot.y);
    const placed = (await load())[0];
    await page.keyboard.down('r');
    assert.ok(Math.abs((await load())[0].a - placed.a) < 0.001);
    await page.mouse.move(placedPivot.x, placedPivot.y + 70, { steps: 4 });
    await expectAngle(placed.a + Math.PI / 2);
    await page.keyboard.up('r');
    assert.equal(await sensor(), true, 'an item picked up by R stays held when rotation ends');
    await page.mouse.move(placedPivot.x + 12, placedPivot.y + 76, { steps: 4 });
    await expectCenter({ x: placedPivot.x + 12, y: placedPivot.y + 6 });
    await page.locator('#game-container canvas').focus();
    await page.keyboard.press('Enter');
    assert.equal(await sensor(), false, 'Enter deliberately drops the item after rotation');

    // Releasing the mouse during rotation must not queue a drop on the later R release.
    const airPivot = await center();
    await page.mouse.move(airPivot.x, airPivot.y); await page.mouse.down();
    await page.keyboard.down('r');
    await page.mouse.move(airPivot.x + 60, airPivot.y, { steps: 3 });
    await page.mouse.up();
    assert.equal(await sensor(), true);
    await page.keyboard.up('r');
    assert.equal(await sensor(), true, 'releasing R must not execute a deferred mouse-button drop');
    await page.mouse.move(airPivot.x + 72, airPivot.y + 8, { steps: 4 });
    await expectCenter({ x: airPivot.x + 12, y: airPivot.y + 8 });
    await page.screenshot({ path: 'test-artifacts/carry-after-rotation-' + width + '.png' });
    // The pointer can be over the visible ring: that click must still drop, not steal control.
    const carryCenter = await center();
    await page.keyboard.down('r');
    await page.mouse.move(carryCenter.x + 42, carryCenter.y, { steps: 3 });
    await page.keyboard.up('r');
    assert.equal(await sensor(), true);
    await page.mouse.click(carryCenter.x + 42, carryCenter.y);
    assert.equal(await sensor(), false, 'clicking over the ring drops a mouse-carried item');

    // Escape and loss of focus clear the mode and restore the original pickup.
    const cancelStart = (await load())[0], cancelPivot = await center();
    await page.mouse.move(cancelPivot.x, cancelPivot.y); await page.mouse.down();
    await page.keyboard.down('r');
    await page.mouse.move(cancelPivot.x - 70, cancelPivot.y, { steps: 4 });
    await page.keyboard.press('Escape');
    await page.mouse.up(); await page.keyboard.up('r');
    assert.equal(await aiming(), false);
    unchangedPosition(cancelStart, (await load())[0]);
    assert.ok(Math.abs((await load())[0].a - cancelStart.a) < 0.001);
    await page.evaluate(() => { const s = window.__scene; s.delivery.down(s.delivery.packing()[0].p); s.delivery.up(); });
    await page.locator('#game-container canvas').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.down('r');
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.keyboard.up('r');
    assert.equal(await aiming(), false);
    assert.equal(await sensor(), false);
    console.log('R hold, continuous buttonless mouse aiming, stable pivot, release, drag resumption, history and cancellation passed at', width);
  }
  assert.deepEqual(errors, []);
} finally {
  if (browser) await browser.close();
  server.kill();
}

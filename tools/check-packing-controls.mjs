import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { jobAt } from '../src/shared/levels.ts';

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
  page.setDefaultTimeout(20000);
  page.setDefaultNavigationTimeout(20000);
  page.on('pageerror', e => { errors.push(e.message); console.error('Browser error:', e.message); });
  page.on('console', m => { if (m.type() === 'error' && m.text().includes('hit an error in a frame')) errors.push(m.text()); });
  await page.addInitScript(() => localStorage.setItem('pack-the-truck:coach:v1', 'done'));
  // The game opens on today's delivery, and the card that introduces its animals would cover the page.
  await page.addInitScript(() => localStorage.setItem('pack-the-truck:animal-tips:v1', JSON.stringify(['tortoise', 'sheep', 'crocodile', 'sloth'])));
  const waitPlan = () => page.waitForFunction(() => window.__scene?.state?.phase === 'plan');
  const restart = async (level = 0, blueprint) => {
    await page.evaluate(({ level, blueprint }) => {
      window.__oldDelivery = window.__scene.delivery;
      // The check drives a delivery more often than its two tries allow.
      for (const k of Object.keys(localStorage)) if (k.startsWith('pack-the-truck:tries:')) localStorage.removeItem(k);
      window.__scene.scene.restart({ level, blueprint, quiet: true });
    }, { level, blueprint });
    await page.waitForFunction(() => window.__scene.delivery !== window.__oldDelivery && window.__scene.state.phase === 'plan');
    await page.evaluate(() => { window.__scene.state.sim = false; });
  };
  const load = () => page.evaluate(() => window.__scene.delivery.packing());
  const selectFirst = async () => {
    await page.evaluate(() => {
      const scene = window.__scene, p = scene.delivery.packing()[0].p;
      scene.state.pointerDown = true; scene.delivery.down(p);
      scene.state.pointerDown = false; scene.delivery.up();
    });
    await page.locator('.rotation-tool:not([hidden])').waitFor();
  };
  const ringPoint = (angle = 0) => page.locator('.rotation-hit').evaluate((circle, angle) => {
    const cx = +circle.getAttribute('cx'), cy = +circle.getAttribute('cy'), r = +circle.getAttribute('r');
    const matrix = circle.getScreenCTM();
    const center = new DOMPoint(cx, cy).matrixTransform(matrix);
    const point = new DOMPoint(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r).matrixTransform(matrix);
    return { x: point.x, y: point.y, cx: center.x, cy: center.y, r };
  }, angle);
  await page.setViewportSize({ width: 375, height: 810 });
  await page.goto('http://127.0.0.1:5199/game.html'); await waitPlan();
  // A new keyboard-held item keeps its ring, and using the ring must not drop it.
  await restart();
  await page.locator('#game-container canvas').focus();
  await page.keyboard.press('Enter');
  await page.locator('.rotation-tool:not([hidden])').waitFor();
  await page.locator('.rotation-hit').focus();
  await page.keyboard.press('Shift+ArrowRight');
  await page.waitForFunction(() => document.querySelector('.rotation-hit')?.getAttribute('aria-valuenow') === '15');
  const heldStart = (await load())[0], heldRing = await ringPoint(Math.PI / 12);
  await page.mouse.move(heldRing.x, heldRing.y); await page.mouse.down();
  for (let deg = 16; deg <= 43; deg++) await page.mouse.move(heldRing.cx + Math.cos(deg * Math.PI / 180) * heldRing.r, heldRing.cy + Math.sin(deg * Math.PI / 180) * heldRing.r);
  await page.mouse.up();
  const heldRotated = (await load())[0];
  assert.ok(Math.abs(heldRotated.a - 43 * Math.PI / 180) < 0.02);
  assert.ok(Math.hypot(heldRotated.p.x - heldStart.p.x, heldRotated.p.y - heldStart.p.y) < 0.01);
  assert.equal(await page.evaluate(() => {
    const b = window.__scene.matter.world.engine.world.bodies.find(b => b.plugin.kind);
    return b.isStatic && b.isSensor;
  }), true, 'releasing the ring must leave an already-held item in hand');
  await page.locator('.rotation-hit').focus();
  await page.keyboard.press('ArrowRight');
  assert.ok(Math.abs((await load())[0].a - 44 * Math.PI / 180) < 0.02, 'the focused ring also rotates held items from the keyboard');
  await page.locator('#game-container canvas').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Control+z');
  assert.equal((await load()).length, 0, 'pickup, movement and rotation stay one placement history step');
  await page.keyboard.press('Control+Shift+z');
  const restoredHeld = (await load())[0];
  assert.ok(Math.abs(restoredHeld.a - 44 * Math.PI / 180) < 0.02);

  // The ring follows a real mouse drag and reflects rotation before the item is released.
  await selectFirst();
  const mouseCenter = await ringPoint();
  await page.mouse.move(mouseCenter.cx, mouseCenter.cy);
  await page.mouse.down();
  await page.locator('.rotation-tool:not([hidden])').waitFor();
  await page.keyboard.press('q');
  await page.mouse.move(mouseCenter.cx - 18, mouseCenter.cy - 12, { steps: 4 });
  await page.waitForFunction(() => document.querySelector('.rotation-hit')?.getAttribute('aria-valuenow') === '29');
  const movedRing = await ringPoint();
  assert.ok(Math.hypot(movedRing.cx - (mouseCenter.cx - 18), movedRing.cy - (mouseCenter.cy - 12)) < 2, 'the visible ring follows the held item');
  await page.screenshot({ path: 'test-artifacts/held-item-rotation.png' });
  await page.mouse.up();
  await page.keyboard.press('Control+z');
  const unmoved = (await load())[0];
  assert.ok(Math.abs(unmoved.a - restoredHeld.a) < 0.001 && Math.hypot(unmoved.p.x - restoredHeld.p.x, unmoved.p.y - restoredHeld.p.y) < 0.1);

  // Cancelling a rotation on a held item restores the original pickup, not an intermediate angle.
  await selectFirst();
  await page.locator('#game-container canvas').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowUp');
  const cancelHeldRing = await ringPoint();
  await page.mouse.move(cancelHeldRing.x, cancelHeldRing.y); await page.mouse.down();
  await page.mouse.move(cancelHeldRing.cx, cancelHeldRing.cy + cancelHeldRing.r, { steps: 4 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  const cancelledHeld = (await load())[0];
  assert.ok(Math.abs(cancelledHeld.a - unmoved.a) < 0.001 && Math.hypot(cancelledHeld.p.x - unmoved.p.x, cancelledHeld.p.y - unmoved.p.y) < 0.1);

  // If the movement pointer is released during rotation, keep the pivot until rotation ends.
  await selectFirst();
  await page.locator('#game-container canvas').focus();
  await page.keyboard.press('Enter');
  const deferredRing = await ringPoint();
  await page.mouse.move(deferredRing.x, deferredRing.y); await page.mouse.down();
  await page.evaluate(() => window.__scene.delivery.up());
  assert.equal(await page.evaluate(() => window.__scene.matter.world.engine.world.bodies.find(b => b.plugin.kind).isSensor), true);
  await page.mouse.move(deferredRing.cx, deferredRing.cy + deferredRing.r, { steps: 4 });
  await page.mouse.up();
  assert.equal(await page.evaluate(() => window.__scene.matter.world.engine.world.bodies.find(b => b.plugin.kind).isSensor), false, 'a deferred drop completes when rotation ends');

  // A real touch gesture follows the same ring path on the phone.
  await restart();
  await page.evaluate(() => { const d = window.__scene.delivery; d.key('Enter', false); d.key('Enter', false); });
  await page.locator('.rotation-tool:not([hidden])').waitFor();
  const touch = await ringPoint();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await page.evaluate(() => {
    window.__touchEvents = [];
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) document.addEventListener(type, event => {
      if (event.pointerType !== 'touch') return;
      window.__touchEvents.push({ type, target: event.target.getAttribute?.('class'), button: event.button, pointer: event.pointerId, x: event.clientX, y: event.clientY });
    }, true);
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: touch.x, y: touch.y }] });
  for (let deg = 1; deg <= 27; deg++) await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove', touchPoints: [{ x: touch.cx + Math.cos(deg * Math.PI / 180) * touch.r, y: touch.cy + Math.sin(deg * Math.PI / 180) * touch.r }],
  });
  await page.waitForTimeout(100);
  console.log('Touch rotation diagnostics:', await page.evaluate(() => ({
    load: window.__scene.delivery.packing(), events: window.__touchEvents,
    slider: document.querySelector('.rotation-hit')?.outerHTML, message: document.getElementById('msg')?.textContent,
  })));
  assert.ok(Math.abs((await load())[0].a - 27 * Math.PI / 180) < 0.04, 'touch rotation updates while dragging');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(100);
  assert.ok(Math.abs((await load())[0].a - 27 * Math.PI / 180) < 0.04, 'touch release keeps the chosen angle');
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await cdp.detach();

  // Rotation into a supporting surface keeps the pivot while turning, then rises clear on release.
  await restart();
  await page.evaluate(() => {
    const s = window.__scene, d = s.delivery;
    d.key('Enter', false); d.key('Enter', false);
    const piece = s.matter.world.engine.world.bodies.find(b => b.plugin.kind);
    const x = piece.position.x;
    const support = s.matter.world.engine.world.bodies
      .filter(b => !b.plugin.kind && b.isStatic && b.bounds.min.y > piece.position.y &&
        b.bounds.min.x < piece.bounds.max.x && b.bounds.max.x > piece.bounds.min.x)
      .sort((a, b) => a.bounds.min.y - b.bounds.min.y)[0];
    if (!support) throw new Error('No support under the test piece.');
    const y = support.bounds.min.y - (piece.bounds.max.y - piece.position.y) - 0.1;
    s.state.pointerDown = true; d.down({ ...piece.position }); d.move({ x, y });
    s.state.pointerDown = false; d.up();
  });
  await page.locator('.rotation-tool:not([hidden])').waitFor();
  const supported = (await load())[0], overlapPoint = await ringPoint();
  await page.mouse.move(overlapPoint.x, overlapPoint.y); await page.mouse.down();
  for (let deg = 1; deg <= 45; deg++) await page.mouse.move(overlapPoint.cx + Math.cos(deg * Math.PI / 180) * overlapPoint.r, overlapPoint.cy + Math.sin(deg * Math.PI / 180) * overlapPoint.r);
  // A turn swings a corner into what the piece rests on. The pivot stays put during the
  // gesture, and on release the piece rises just clear and keeps its new angle.
  assert.equal(await page.locator('.rotation-tool.invalid').count(), 0, 'a turn the piece can rise clear of is not marked as refused');
  const overlapping = (await load())[0];
  assert.ok(Math.hypot(overlapping.p.x - supported.p.x, overlapping.p.y - supported.p.y) < 0.01);
  await page.mouse.up();
  const turned = (await load())[0];
  assert.ok(Math.abs(turned.a - overlapping.a) < 0.001 && Math.abs(turned.p.x - supported.p.x) < 0.01 && turned.p.y < supported.p.y, 'a turn into the support lifts the piece clear and keeps the angle');

  // Animals visibly have no rotation handle and ignore the rotation shortcuts.
  await restart();
  await page.locator('#inventory button.part').filter({ hasText: /tortoise/i }).first().click();
  await page.evaluate(() => { const d = window.__scene.delivery; d.key('Enter', false); d.key('Enter', false); d.key('r', false); });
  assert.equal((await load())[0].a, 0);
  assert.equal(await page.locator('.rotation-tool:not([hidden])').count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Snap rotation to fifteen degrees', exact: true }).isEnabled(), false);


  for (const [width, height] of [[1280, 900], [375, 810], [320, 740]]) {
    await page.setViewportSize({ width, height });
    console.log('Checking packing controls at', width, height);
    await page.goto('http://127.0.0.1:5199/game.html'); await waitPlan(); await restart();
    for (const key of ['route', 'reset', 'settings', 'undo', 'redo', 'remove', 'snap']) {
      assert.equal(await page.locator('#controls button[data-key="' + key + '"]').count(), 1);
      assert.equal(await page.locator('#menu button[data-key="' + key + '"]').count(), 0);
    }
    const layout = await page.locator('#controls').evaluate(dock => ({
      scroll: document.documentElement.scrollWidth, viewport: innerWidth,
      buttons: [...dock.querySelectorAll('button')].map(b => {
        const r = b.getBoundingClientRect();
        return { key: b.dataset.key, x: r.x, right: r.right, width: r.width, height: r.height };
      }),
      labels: [...dock.querySelectorAll('button:not([data-key="start"]):not([data-key="pack"]) span')].map(s => s.getBoundingClientRect().width),
    }));
    assert.ok(layout.scroll <= layout.viewport, JSON.stringify(layout));
    for (const b of layout.buttons) assert.ok(b.width >= 44 && b.height >= 44 && b.x >= 0 && b.right <= width, JSON.stringify(b));
    assert.ok(layout.labels.every(w => w <= 1), 'item and level tools must stay icon-only');
    await page.evaluate(() => { window.__scene.delivery.key('Enter', false); window.__scene.delivery.key('Enter', false); });
    await page.locator('.rotation-tool:not([hidden])').waitFor();
    assert.equal((await load()).length, 1, 'a new piece is placed');
    const before = (await load())[0], point = await ringPoint();
    await page.mouse.move(point.x, point.y); await page.mouse.down();
    for (let deg = 1; deg <= 37; deg++) await page.mouse.move(point.cx + Math.cos(deg * Math.PI / 180) * point.r, point.cy + Math.sin(deg * Math.PI / 180) * point.r);
    const live = (await load())[0];
    assert.ok(Math.abs(live.a - before.a - 37 * Math.PI / 180) < 0.02, JSON.stringify({ before, live }));
    assert.ok(Math.hypot(live.p.x - before.p.x, live.p.y - before.p.y) < 0.01, 'rotation must keep the pivot fixed');
    await page.screenshot({ path: 'test-artifacts/packing-ring-' + width + '.png' });
    await page.mouse.up();
    const rotated = (await load())[0];
    assert.ok(Math.abs(rotated.a - live.a) < 0.001);
    await page.keyboard.press('Control+z');
    assert.ok(Math.abs((await load())[0].a - before.a) < 0.001);
    await page.keyboard.press('Control+Shift+z');
    assert.ok(Math.abs((await load())[0].a - live.a) < 0.001);
    await selectFirst();
    await page.locator('.rotation-hit').focus();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    assert.ok(Math.abs((await load())[0].a - Math.PI / 180) < 0.001, 'keyboard ring can turn one degree');
    await page.keyboard.press('Home');
    await page.getByRole('button', { name: 'Snap rotation to fifteen degrees', exact: true }).click();
    assert.equal(await page.getByRole('button', { name: 'Snap rotation to fifteen degrees', exact: true }).getAttribute('aria-pressed'), 'true');
    const snap = await ringPoint();
    await page.mouse.move(snap.x, snap.y); await page.mouse.down();
    for (let deg = 1; deg <= 38; deg++) await page.mouse.move(snap.cx + Math.cos(deg * Math.PI / 180) * snap.r, snap.cy + Math.sin(deg * Math.PI / 180) * snap.r);
    assert.ok(Math.abs((await load())[0].a - Math.PI / 4) < 0.02);
    await page.mouse.up();
    const previous = (await load())[0];
    const cancelPoint = await ringPoint(Math.PI / 4);
    await page.mouse.move(cancelPoint.x, cancelPoint.y); await page.mouse.down();
    await page.mouse.move(cancelPoint.cx, cancelPoint.cy + cancelPoint.r);
    await page.keyboard.press('Escape');
    await page.mouse.up();
    assert.ok(Math.abs((await load())[0].a - previous.a) < 0.001, 'Escape restores rotation');
    // Right-click during a move returns the original transform, without removing cargo.
    await page.evaluate(() => {
      const s = window.__scene, p = s.delivery.packing()[0].p;
      s.state.pointerDown = true; s.delivery.down(p); s.delivery.move({ x: p.x - 25, y: p.y - 20 });
    });
    const canvas = await page.locator('#game-container canvas').boundingBox();
    await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + 20, { button: 'right' });
    const cancelled = (await load())[0];
    assert.ok(Math.hypot(cancelled.p.x - previous.p.x, cancelled.p.y - previous.p.y) < 0.01, 'right-click cancels movement');
    assert.equal((await load()).length, 1);
    await page.evaluate(() => {
      const s = window.__scene, p = s.delivery.packing()[0].p;
      s.state.pointerDown = true; s.delivery.down(p); s.delivery.move({ x: p.x - 20, y: p.y - 20 });
    });
    await page.keyboard.press('Control+z');
    assert.equal((await load()).length, 1, 'undo during a drag cancels the gesture without undoing an earlier placement');
    assert.ok(Math.hypot((await load())[0].p.x - previous.p.x, (await load())[0].p.y - previous.p.y) < 0.01);
    await selectFirst();
    await page.getByRole('button', { name: 'Return to cargo', exact: true }).click();
    assert.equal((await load()).length, 0);
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    assert.equal((await load()).length, 1);
    await page.getByRole('button', { name: 'Auto-pack', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('#controls [data-key="start"]')?.classList.contains('ready') && !document.querySelector('#controls [data-key="undo"]')?.disabled);
    const packed = await load();
    assert.ok(packed.length > 1);
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    assert.equal((await load()).length, 1, 'Auto-pack must be one undo step');
    await page.getByRole('button', { name: 'Redo', exact: true }).click();
    assert.equal((await load()).length, packed.length);
    await page.getByRole('button', { name: 'View route', exact: true }).click();
    assert.equal(await page.locator('dialog[open]').count(), 1);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Level tools', exact: true }).click();
    assert.equal(await page.locator('dialog.item-settings[open]').count(), 1);
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    assert.equal(await page.getByRole('button', { name: 'Drive', exact: true }).isEnabled(), true);
    await page.getByRole('button', { name: 'Drive', exact: true }).click({ force: true });
    console.log('After Drive click:', width, await page.evaluate(() => ({ phase: window.__scene.state.phase, message: document.getElementById('msg')?.textContent })));
    await page.waitForFunction(() => window.__scene.state.phase === 'run', null, { timeout: 10000 });
    assert.equal(await page.locator('.rotation-tool:not([hidden])').count(), 0);
    assert.equal(await page.locator('#controls [data-key="undo"]').count(), 0);
    await page.keyboard.press('p');
    assert.equal(await page.evaluate(() => window.__scene.state.sim), false);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => window.__scene.state.sim), true);
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Controls', exact: true }).click();
    assert.equal(await page.locator('#controls-help[open]').count(), 1);
    assert.equal(await page.evaluate(() => window.__scene.state.sim), false, 'help pauses the drive');
    await page.getByRole('button', { name: 'Close controls', exact: true }).click();
    console.log('Passed packing and driving controls at', width);
    metrics.push({ width, buttons: layout.buttons, liveAngle: live.a, packed: packed.length });
    await restart();
    await page.screenshot({ path: 'test-artifacts/packing-toolbar-' + width + '.png' });
  }
  // Real glue stock, coating and refund are part of the same history.
  const glueLevel = Array.from({ length: 60 }, (_, i) => i).find(i => jobAt(i).glue);
  assert.notEqual(glueLevel, undefined);
  await restart(glueLevel);
  await page.evaluate(() => {
    const d = window.__scene.delivery;
    d.key('Enter', false); d.key('Enter', false); d.key('g', false); d.key('Enter', false);
  });
  const glued = await load();
  assert.ok(glued.some(p => p.grip));
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  assert.ok(!(await load()).some(p => p.grip));
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  assert.ok((await load()).some(p => p.grip));
  assert.deepEqual(errors, []);
  await writeFile('test-artifacts/packing-controls.json', JSON.stringify(metrics, null, 2));
  console.log('Continuous mouse and touch rotation, fixed pivot, rising clear on release, upright animals, snapping, keyboard, cancellation, toolbar layout, history, Auto-pack, glue and driving controls passed.');
} finally {
  if (browser) await browser.close();
  server.kill();
}

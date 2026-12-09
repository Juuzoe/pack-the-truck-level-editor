import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const ids = ['wheelbarrow','trafficcone','anchor','wrench','umbrella','coatrack','elbowpipe','scrappanel','fallenbranch','crescent','cardoor','aerial','stump','trestle','trident'];
// Image capture is supporting evidence; functional assertions still fail the job.
async function capture(page,file) {
  try { await page.screenshot({ path:file,animations:'disabled',fullPage:false,timeout:5000 }); }
  catch (error) {
    try { await writeFile(file.replace(/\.png$/,'.html'),await page.content()); } catch {}
    console.warn('Screenshot unavailable; saved HTML review instead:',String(error));
  }
}
const labels = ['Wheelbarrow','Traffic cone','Ship anchor','Large wrench','Open umbrella','Coat rack','Elbow pipe','Scrap metal panel','Fallen branch','Crescent ornament','Old car door','Bent TV aerial','Tree stump','Damaged trestle','Trident'];
await mkdir('test-artifacts',{ recursive: true });
const server = spawn(process.execPath,['tools/serve.mjs'],{ stdio: 'inherit' });
let browser;
try {
  for (let attempt=0; attempt<100; attempt++) {
    try { if ((await fetch('http://127.0.0.1:5199/game.html')).ok) break; } catch {}
    await new Promise(resolve => setTimeout(resolve,100));
  }
  browser = await chromium.launch({ headless: true,args: ['--no-sandbox','--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  // The game opens on today's delivery, and the card that introduces its animals would cover the page.
  await page.addInitScript(() => localStorage.setItem('pack-the-truck:animal-tips:v1', JSON.stringify(['tortoise', 'sheep', 'crocodile', 'sloth'])));
  page.setDefaultTimeout(15000); page.setDefaultNavigationTimeout(15000);
  const errors = [];
  page.on('pageerror',error => errors.push(error.message));
  await page.goto('http://127.0.0.1:5199/game.html');
  await page.waitForFunction(() => window.__scene?.state?.phase === 'plan');
  const metrics = await page.evaluate(ids => {
    const scene=window.__scene, result=[];
    const gapSamples = {
      anchor: [[0,-62]], wrench: [[-45,50]], umbrella: [[30,25]],
      coatrack: [[20,8]], elbowpipe: [[20,-20]], crescent: [[20,-15]],
      cardoor: [[-20,-25]], trestle: [[0,20]], trident: [[13,-43],[-13,-43]],
    };
    for (const id of ids) for (const scale of [0.35,1,1.8]) {
      const body=window.__makeShape(id,100,100,scale), m=body.plugin;
      if (!Number.isFinite(body.area) || body.area<=0 || body.parts.length<2) throw new Error(id+' has invalid body');
      for (const part of body.parts) for (const v of part.vertices)
        if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) throw new Error(id+' has invalid vertices');
      for (const [x,y] of gapSamples[id] ?? []) {
        const spot={ x:100+x*scale-m.visualOffset.x,y:100+y*scale-m.visualOffset.y };
        if (scene.matter.query.point([body],spot).length) throw new Error(id+' filled an approved hole');
        const probe=scene.matter.bodies.rectangle(spot.x,spot.y,2*scale,2*scale);
        if (scene.matter.query.collides(probe,[body]).length) throw new Error(id+' hole cannot fit a small parcel');
      }
      result.push({ id,scale,parts:body.parts.length,area:body.area });
    }
    return result;
  },ids);
  assert.equal(metrics.length,45);
  await writeFile('test-artifacts/cargo-metrics.json',JSON.stringify(metrics,null,2));
  console.log('All 45 actual body/scale combinations have finite geometry and open collision gaps.');
  const svgs=await page.evaluate(ids => ids.map(id => window.__animalIcon(id)),ids);
  const cards=svgs.map((svg,i) => '<figure>'+svg+'<figcaption>'+(i+1)+'. '+labels[i]+'</figcaption></figure>').join('');
  await writeFile('test-artifacts/approved-cargo.html','<html><head><style>body{margin:0;padding:24px;background:#fff4df;color:#433027;font-family:Arial}h1{text-align:center}main{display:grid;grid-template-columns:repeat(5,1fr);gap:12px}figure{margin:0;padding:12px;border:2px solid #d6c3a2;border-radius:12px;text-align:center}svg{width:100%;height:210px}figcaption{font-size:16px;font-weight:bold}</style></head><body><h1>Pack the Truck: approved cargo in game</h1><main>'+cards+'</main></body></html>');
  console.log('Saved the 15-object SVG reference sheet.');
  const openEditor=async () => {
    // Today's delivery keeps the other levels out of reach until it is finished, so the list
    // opens from another level.
    if (await page.locator('#levels-open').isDisabled()) {
      await page.evaluate(() => {
        const today = window.__scene.level;
        window.__old = window.__scene.delivery;
        window.__scene.scene.restart({ level: today === 40 ? 41 : 40, quiet: true });
      });
      await page.waitForFunction(() => window.__scene.delivery !== window.__old && window.__scene.state.phase === 'plan');
    }
    await page.locator('#levels-open').click();
    await page.getByRole('button',{ name:'Create',exact:true }).click();
    const edit=page.locator('#levels [data-at^="edit:"]').first();
    if (await edit.count()) await edit.click();
    else await page.getByRole('button',{ name:'Build a level',exact:true }).click();
    await page.locator('#custom-editor').waitFor();
  };
  for (const [width,height] of [[375,810],[1280,900]]) {
    console.log('Checking the editor at width',width);
    await page.setViewportSize({ width,height });
    await openEditor();
    for (const id of ids) assert.equal(await page.locator('[data-at="count-'+id+'"]').count(),1,id);
    for (const id of ['ice','glass','gravityorb','oil','cake','aquarium','bomb','crocodile','sheep','sloth','tortoise'])
      assert.equal(await page.locator('[data-at="count-'+id+'"]').count(),1,id+' missing from editor');
    const setCount=async (id,count) => {
      const input=page.locator('[data-at="count-'+id+'"]');
      await input.fill(String(count));
      await input.dispatchEvent('change');
      // A left-out kind set to none leaves the list.
      if (count === 0 && !(await page.locator('[data-at="count-'+id+'"]').count())) return;
      assert.equal(await page.locator('[data-at="count-'+id+'"]').inputValue(),String(count));
    };
    await setCount('wheelbarrow',80); await setCount('statue',3); await setCount('aquarium',4);
    await setCount('crocodile',2);
    // Animal tips may open on the first animal of a kind.
    const tip=page.getByRole('button',{ name:'Got it',exact:true });
    if (await tip.isVisible()) await tip.click();
    await page.locator('[data-at="truck-length"]').fill('12');
    await page.locator('[data-at="truck-length"]').dispatchEvent('change');
    const saved=await page.evaluate(() => JSON.parse(localStorage.getItem('pack-the-truck:custom-drafts:v2')).drafts[0].spec);
    assert.equal(saved.cargo.find(c=>c.id==='wheelbarrow').count,80);
    assert.equal(saved.cargo.find(c=>c.id==='statue').count,3);
    assert.equal(saved.animals.filter(a=>a==='crocodile').length,2);
    assert.equal(await page.getByRole('button',{ name:'Test drive',exact:true }).isEnabled(),true);
    const dimensions=await page.locator('#custom-editor').evaluate(d => ({ width:d.getBoundingClientRect().width,viewport:innerWidth,scroll:d.scrollWidth,client:d.clientWidth }));
    assert.ok(dimensions.width<=dimensions.viewport);
    assert.ok(dimensions.scroll<=dimensions.client+2,'editor horizontal overflow');
    await page.locator('[data-at="count-wheelbarrow"]').scrollIntoViewIfNeeded();
    await capture(page,'test-artifacts/unlimited-editor-'+width+'.png');
    await page.getByRole('button',{ name:'Close the level editor',exact:true }).click();
    await page.reload(); await page.waitForFunction(() => window.__scene?.state?.phase === 'plan');
    await openEditor();
    assert.equal(await page.locator('[data-at="count-wheelbarrow"]').inputValue(),'80','quantity survives reload');
    assert.equal(await page.locator('[data-at="count-crocodile"]').inputValue(),'2','animal duplicates survive reload');
    console.log('Large quantities and repeated passengers survived reload at',width);
    // Drive all 15 approved objects in a roomy custom truck.
    const all=await page.locator('#custom-editor .custom-count input').evaluateAll(inputs=>inputs.map(input=>input.dataset.at.slice(6)));
    // A kind the editor leaves out (a parcel, a medium carton) shows only while the level has some,
    // so its row goes once it is set to none.
    for (const id of all) if (await page.locator('[data-at="count-'+id+'"]').count()) await setCount(id,ids.includes(id)?1:0);
    await page.locator('[data-at="truck-length"]').fill('30');
    await page.locator('[data-at="truck-length"]').dispatchEvent('change');
    await page.locator('[data-at="truck-height"]').fill('12');
    await page.locator('[data-at="truck-height"]').dispatchEvent('change');
    await page.getByRole('button',{ name:'Test drive',exact:true }).click();
    await page.waitForFunction(() => window.__scene?.state?.phase === 'plan' && !document.querySelector('#custom-editor'));
    await page.getByRole('button',{ name:'Auto-pack',exact:true }).evaluate(b=>b.click());
    await page.waitForFunction(() => document.querySelector('button[aria-label="Drive"]')?.classList.contains('ready'),{ timeout:30000 });
    await page.getByRole('button',{ name:'Drive',exact:true }).evaluate(b=>b.click());
    await page.waitForFunction(() => window.__scene.state.phase==='run');
    const ride=await page.evaluate(() => {
      const scene=window.__scene; let steps=0;
      for (;steps<900 && scene.state.phase==='run';steps++) scene.update(0,1000/60);
      return { steps,failed:scene.failed };
    });
    assert.equal(ride.failed,false);
    console.log('Custom drive passed at',width,JSON.stringify(ride));
    await capture(page,'test-artifacts/approved-cargo-drive-'+width+'.png');
    await page.evaluate(() => localStorage.clear());
    await page.reload(); await page.waitForFunction(() => window.__scene?.state?.phase === 'plan');
  }
  for (const [width,height] of [[375,320],[700,320]]) {
    await page.setViewportSize({ width,height }); await page.goto('http://127.0.0.1:5199/');
    await capture(page,'test-artifacts/cargo-home-'+width+'.png');
  }
  assert.deepEqual(errors,[]);
  await writeFile('test-artifacts/cargo-metrics.json',JSON.stringify(metrics,null,2));
  console.log('All 15 bodies, open collision gaps, quantity persistence and custom drives passed at mobile and desktop sizes.');
} finally {
  if (browser) await browser.close();
  server.kill();
}

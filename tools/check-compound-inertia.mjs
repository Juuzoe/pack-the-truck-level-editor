import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
const require = createRequire(import.meta.url);
const root = '../node_modules/phaser/src/physics/matter-js/lib/';
const M = Object.fromEntries(['body/Body','factory/Bodies','body/Composite','core/Engine','collision/Pair','collision/Query'].map(name => [name.split('/').at(-1), require(root+name+'.js')]));
const cache = {};
const stubs = {
  './core': { M,meta: b=>b.plugin,C: { gold:'#ffcb47',red:'#ee8c7a' } },
  './svg-art': {}, './animals': {}, './animal-bodies': { ANIMAL_BODIES: {} },
  './garage': {}, './cargo-art': {}, '../../shared/levels': { BONUS_POINTS:150 },
  '../../shared/items': { ANIMALS: new Set(['tortoise','sheep','crocodile','sloth']) },
};
function load(file) {
  if (cache[file]) return cache[file];
  const out = { exports:{} }; cache[file]=out.exports;
  const js=ts.transpileModule(readFileSync(file,'utf8'),{ compilerOptions:{ module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022 } }).outputText;
  const imports = id => {
    if (id in stubs) return stubs[id];
    if (id==='./extra-cargo') return load('src/client/truck/extra-cargo.ts');
    if (id==='./ink-art') return load('src/client/truck/ink-art.ts');
    if (id.includes('shared/extra-cargo')) return load('src/shared/extra-cargo.ts');
    if (id.includes('shared/compound-inertia')) return load('src/shared/compound-inertia.ts');
    throw new Error('Unexpected shape dependency '+id);
  };
  vm.runInNewContext(js,{ module:out,exports:out.exports,require:imports,console,Math,Set,Map },{ filename:file });
  return out.exports;
}
const { makeShape }=load('src/client/truck/shapes.ts');
const { EXTRA_CARGO }=load('src/shared/extra-cargo.ts');
const kinds=['box','suitcase','lamp','plant','oil','bonus','barrel','longcrate','ladder','bench','bicycle','armchair','wardrobe','basket','rug','cake','aquarium','ice','glass','statue','gravityorb','bomb',...EXTRA_CARGO.map(d=>d.id)];
for (const kind of kinds) for (const scale of [.35,1,1.8]) {
  const b=makeShape(kind,120,160,scale);
  assert.ok(Number.isFinite(b.inertia)&&b.inertia>0,kind);
  const old=b.inertia,oldMass=b.mass;
  M.Body.setMass(b,.2);
  assert.ok(Math.abs(b.inertia/old-.2/oldMass)<1e-8,kind+' inertia follows mass tuning');
  const moved=makeShape(kind,620,960,scale);
  assert.ok(Math.abs(moved.inertia-old)<1e-5,kind+' inertia is translation invariant');
  const e=M.Engine.create();e.gravity.scale=0;M.Composite.add(e.world,b);
  M.Body.applyForce(b,{ x:b.position.x+20,y:b.position.y },{ x:0,y:.0001 });
  M.Engine.update(e,1000/60);
  assert.ok(Number.isFinite(b.angularVelocity)&&Math.abs(b.angularVelocity)>0,kind+' still responds to torque');
}
const original=M.Pair.update;
M.Pair.update=(pair,...args)=>{original(pair,...args);pair.friction=.65;pair.frictionStatic=.8;pair.restitution=.02;};
const metrics=[];
for (const kind of ['fallenbranch','bicycle']) for (const angle of [0,Math.PI/2,Math.PI]) {
  const e=M.Engine.create({ positionIterations:10,velocityIterations:8,constraintIterations:6,enableSleeping:false });
  const b=makeShape(kind,0,0,kind==='bicycle'?.8:.85);
  M.Body.setMass(b,kind==='bicycle'?.12:.08);b.frictionAir=.002;
  M.Body.setAngle(b,angle);M.Body.setPosition(b,{ x:0,y:190-(b.bounds.max.y-b.position.y)-2 });
  M.Composite.add(e.world,[b,M.Bodies.rectangle(0,200,2000,20,{ isStatic:true })]);
  let still=0,frozen=null;
  for(let i=0;i<1200;i++) {
    if(!b.isStatic) {
      const speed=Math.hypot(b.velocity.x,b.velocity.y);
      if(speed<.5&&Math.abs(b.angularVelocity)<.1)M.Body.setAngularVelocity(b,b.angularVelocity*.93);
      still=speed<.03&&Math.abs(b.angularVelocity)<.001?still+1:0;
      if(still>45){ frozen=i;M.Body.setStatic(b,true); }
    }
    M.Engine.update(e,1000/60);
  }
  assert.ok(frozen!==null&&frozen<360,kind+' must settle instead of jittering at '+angle);
  const p={...b.position};for(let i=0;i<600;i++)M.Engine.update(e,1000/60);
  assert.equal(b.position.x,p.x);assert.equal(b.position.y,p.y);
  M.Body.setStatic(b,false);
  M.Body.applyForce(b,{ x:b.position.x+20,y:b.position.y },{ x:0,y:-.002 });
  M.Engine.update(e,1000/60);
  assert.ok(Math.abs(b.angularVelocity)>0,kind+' can move again after resting');
  metrics.push({kind,angle,frozen});
}
console.log('All '+kinds.length+' cargo shapes passed scale, translation and torque checks. Branch and bicycle idle regressions passed.',JSON.stringify(metrics));

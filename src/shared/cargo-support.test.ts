import assert from 'node:assert/strict';
import { test } from 'node:test';
import { supportedCargo } from './cargo-support.ts';
import { cargoAcceleration, ORIGINAL_PHYSICS } from './physics.ts';

void test('support reaches every layer of a stack but not side contacts or detached clusters', () => {
  const contacts = [{ a:3,b:2,nx:0,ny:-1 },{ a:2,b:1,nx:0,ny:-1 },{ a:4,b:1,nx:1,ny:0 },{ a:6,b:5,nx:0,ny:-1 }];
  assert.deepEqual([...supportedCargo([1],contacts,{x:0,y:1})].sort(),[1,2,3]);
  assert.deepEqual([...supportedCargo([1],contacts.map(c=>({a:c.b,b:c.a,nx:-c.nx,ny:-c.ny})),{x:0,y:1})].sort(),[1,2,3]);
  assert.deepEqual([...supportedCargo([1],[{a:2,b:1,nx:-1,ny:0}],{x:1,y:0})].sort(),[1,2]);
  assert.deepEqual([...supportedCargo([],[{a:2,b:3,nx:0,ny:-1},{a:3,b:2,nx:0,ny:-1}],{x:0,y:1})],[]);
});
void test('airborne cargo keeps frame acceleration without repeated amplified bump lift', () => {
  const settings={...ORIGINAL_PHYSICS,jumpStrength:4,motionStrength:3};
  const air=cargoAcceleration(.1,-.8,0,0,0,0,settings,0,0,0,false);
  assert.deepEqual(air,{x:-.1,y:.8});
  const grounded=cargoAcceleration(.1,-.8,0,0,0,0,settings,0,0,0,true);
  assert.ok(Math.abs(grounded.x+.3)<1e-12);
  assert.equal(grounded.y,3.2);
  const baseline={...settings,jumpStrength:1,motionStrength:1};
  assert.deepEqual(cargoAcceleration(.1,-.8,.002,.01,40,-30,settings,1,2,-1,false),cargoAcceleration(.1,-.8,.002,.01,40,-30,baseline,0,2,-1));
});
void test('a ballistic item above repeated bumps falls back despite extreme jump tuning', () => {
  const simulate=(jumpStrength:number) => {
    let bedY=0,lastBedV=0,worldY=-80,worldV=0;
    for(let i=0;i<240;i++) {
      const nextY=8*Math.sin(i*.35),bedV=nextY-bedY,acc=bedV-lastBedV;
      const response=cargoAcceleration(0,acc,0,0,0,0,{...ORIGINAL_PHYSICS,jumpStrength},0,0,0,false);
      // The relative acceleration contains -bed acceleration; adding bed motion back must
      // leave an airborne object's world trajectory governed by gravity alone.
      worldV+=.278+response.y+acc;worldY+=worldV;
      bedY=nextY;lastBedV=bedV;
      if(worldY>=bedY)return i;
    }
    return -1;
  };
  assert.ok(simulate(1)>0);
  assert.equal(simulate(4),simulate(1));
  assert.equal(simulate(0),simulate(1));
});

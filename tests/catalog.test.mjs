import test from 'node:test';
import assert from 'node:assert/strict';
import buildings from '../data/buildings.json' with {type:'json'};
import walk from '../data/walk.json' with {type:'json'};
import shots from '../data/shots.json' with {type:'json'};
import lock from '../data/assets.lock.json' with {type:'json'};
import {stamps} from '../src/routes.mjs';
import {FieldMatch, flags, readProgress, SAVE} from '../src/missions.mjs';

test('Each destination, gallery frame and stamp leads to a real spawn', () => {
  assert.equal(new Set(buildings.map(b => b.code)).size,40);
  assert.equal(Object.keys(walk.landmarks).length,54);
  assert.equal(shots.length,26);
  assert.deepEqual(shots.map(s => s.walk),walk.shots);
  assert.equal(new Set(stamps).size,8);
  for(const key of [...stamps,...walk.shots,...buildings.map(b => b.code)]){
    const p=walk.landmarks[key];
    assert(p,key);
    assert(p.xy.every(Number.isFinite));
  }
  for(const b of buildings)assert(shots[b.shot-1],b.name);
});

test('The resource lock covers exactly one copy of every referenced file', () => {
  const resources=[lock.art,lock.map,lock.cover,lock.video];
  for(const s of shots)resources.push(s.thumb,s.path);
  for(const c of Object.values(lock.manifest).flat()){
    resources.push(c.url);
    assert.equal(lock.files[c.url].size,c.size);
    assert.equal(lock.files[c.url].hash.slice(0,16),c.hash);
  }
  assert.equal(resources.length,82);
  assert.deepEqual(resources.sort(),Object.keys(lock.files).sort());
  for(const [name,meta] of Object.entries(lock.files)){
    assert.match(name,/^static\/[A-Za-z0-9-]+\.(bin|jpg|webp|mp4)$/);
    assert.match(meta.hash,/^[0-9a-f]{64}$/);
    assert(name.includes(meta.hash.slice(0,16)),name);
    assert(meta.size>0 && Number.isSafeInteger(meta.size));
  }
  const model=lock.manifest['compressed-model'];
  assert.equal(model.reduce((n,part)=>n+part.size,0),lock.model.compressed);
});

test('A flag stops changing hands while both sides have equal numbers', () => {
  const match=new FieldMatch(false);
  const [x,y]=flags[0];
  Object.assign(match.rival,{x,y,wait:10});
  for(let i=0;i<120;i++)match.update(1/60,{x,y});
  assert.equal(match.points[0].owner,0);
  assert.equal(match.points[0].duel,true);
  match.rival.x+=20;
  for(let i=0;i<180;i++)match.update(1/60,{x,y});
  assert.equal(match.points[0].owner,1);
  assert(match.you>0);
  assert.equal(match.personal,1);
  assert.equal(new FieldMatch(true).bots.length,5);
});

test('Malformed progress cannot leak between east and west dorms', () => {
  const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const value={checkpoints:{'31':2,'11':12},flags:-1,squad:15,ride:'7'};
  try{
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
      getItem:key=>key===SAVE?JSON.stringify(value):null
    }});
    const state=readProgress();
    assert.deepEqual(state.checkpoints,{'31':2});
    assert.equal(state.ride,null);
    assert.equal(state.squad,15);
    assert.equal(state.flags,null);
  }finally{
    if(before)Object.defineProperty(globalThis,'localStorage',before);
    else delete globalThis.localStorage;
  }
});

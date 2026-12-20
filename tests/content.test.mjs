import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {matchesPlace} from '../src/places.mjs';
import {makeBike,bikePose} from '../src/bicycle.mjs';
const sites=JSON.parse(fs.readFileSync(new URL('../data/buildings.json',import.meta.url),'utf8'));
test('Actual directory supports gate names, H aliases, teaching blocks, dorms and canteens',()=>{
 const find=raw=>sites.filter(p=>matchesPlace(p,raw)).map(p=>p.code);
 assert.equal(find('').length,40);
 for(const label of ['H栋','h 楼','Ｈ 座','学思苑h栋','H幢','学思苑 H 座','宿舍H','31','西区H栋']){
    assert.deepEqual(find(label),['31'],label);
 }
 assert.deepEqual(find('东门'),['01']);assert.deepEqual(find('正门'),['01']);
 assert.deepEqual(find('操场'),['17']);assert.deepEqual(find('图书馆'),['09']);
 assert.deepEqual(find('西门'),['27']);assert.deepEqual(find('饭堂'),['10','29']);
 assert.deepEqual(find('J1'),['04']);assert.deepEqual(find('宿舍楼').length,11);
 assert.deepEqual(find('zzz'),[]);
});
test('Every frame tube, fork, crank, spoke and pose remains finite',()=>{
 const wheel=makeBike();
 assert.equal(wheel.model.children.length,4);
 for(const part of wheel.model.children){
   const g=part.geometry;
   for(const attr of Object.values(g.attributes))assert(attr.array.every(Number.isFinite),part.name);
   g.computeBoundingSphere();g.computeBoundingBox();
   assert(Number.isFinite(g.boundingSphere.radius)&&g.boundingSphere.radius<1.6);
   assert(g.attributes.position.count>300,part.name);
 }
 for(let i=0;i<360;i++){
   const a=i*Math.PI/180;
   wheel.update({wheel:a*3,pedal:a});
   const pose=bikePose(a,Math.sin(a));
   assert.equal(Object.keys(pose).length,18);
   assert(Object.values(pose).flat().every(Number.isFinite));
 }
});

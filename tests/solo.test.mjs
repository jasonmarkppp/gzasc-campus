import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn,nav,spec,land,unpack} from './ground.mjs';
import {Body,stickMotion} from '../src/body.mjs';
import {Chase,collisionMask} from '../src/chase.mjs';
import {Session,raceStops,SAVE,readProgress,FieldMatch,flags,zoneNames} from '../src/missions.mjs';
import {stamps,createTour} from '../src/routes.mjs';
import {Trail} from '../src/trail.mjs';
const store=new Map();
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
 getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v))
}});
const idle={forward:0,side:0,spin:0,run:false,crouch:false};
function frame(s,p,raw=idle,dt=1/60){
 const n=Math.ceil(dt/.02),t=dt/n;
 for(let j=0;j<n&&s.running;j++){
    p.boosted=s.boost>0;
    p.update(t,s.controls(raw,p,t));s.step(t,p);
 }
}
function race(fps,boost=true,run=true){
 const p=spawn(),s=new Session(spec,nav),dt=1/fps;
 s.start('ride',p);
 for(let i=0;i<fps*65&&s.running;i++){
   if(s.near(p)&&s.stage===0){assert(s.collect(p));assert(p.bike)}
   if(boost&&s.time>5&&!s.cooldown)s.dash();
   frame(s,p,{...idle,forward:1,run},dt);
   assert(!p.wall,'unexpected wall near '+s.key+' at '+p.x+','+p.y);
 }
 return s;
}
test('Full route finishes on a slow phone, at desktop rates, and without sprint',()=>{
 store.clear();
 const runs=[10,15,20,24,30,45,60,75,90,120,144].map(f=>race(f));
 for(const run of runs){
   assert.equal(run.finished.win,true);
   assert.equal(run.splits.length,4);
   assert.deepEqual(run.track,raceStops);
   assert(run.time>26&&run.time<55);
   assert(run.splits.every((x,i)=>!i||x>run.splits[i-1]));
 }
 const base=race(60,false,false);
 assert(base.finished.win);
 assert(readProgress().ride<base.time);
 assert(!base.finished.record);
});
test('Countdown, pickup range, steering, dash lockout, timeout and retry',()=>{
 store.clear();const p=spawn();let end=0;
 const s=new Session(spec,nav,{finish(){end++}});
 s.start('ride',p);const start=[p.x,p.y];
 const w={...idle,forward:1};
 frame(s,p,w,2.99);assert.deepEqual([p.x,p.y],start);
 assert.equal(s.time,0);s.dash();assert.equal(s.boost,0);
 frame(s,p,w,.02);assert(s.time>0&&s.time<.02);
 assert.equal(s.collect(p),false);
 s.dash();frame(s,p,w,.18);const first=s.boost;
 s.dash();assert.equal(s.boost,first);assert(s.follow.key);
 const move={...w,side:1};
 assert.equal(s.controls(move,p,.01),move);assert.equal(s.follow.key,'');
 s.assist=false;assert.equal(s.controls(w,p,.01),w);
 frame(s,p,idle,61);
 assert.equal(s.finished.win,false);assert.equal(s.finished.score,'0 / 4 站');
 assert.equal(s.remaining,0);assert.equal(end,1);
 assert.equal(readProgress().ride,null);
 frame(s,p,idle,1);assert.equal(end,1);
 s.start('ride',p);assert.equal(s.countdown,3);assert.equal(s.stage,0);
 assert(s.assist&&!p.bike);assert.equal(s.cooldown,0);
 s.stop();assert.equal(s.mode,'free');assert(!s.match);assert(!s.finished);
});
test('West H and East A have independent checkpoints, item order and completion',()=>{
 store.clear();
 const p=spawn(),s=new Session(spec,nav);
 for(const dorm of ['31','11']){
   s.start('welcome',p,{dorm});assert.equal(s.timed,false);
   assert(s.collect(p));assert(!s.collect(p));
   p.place(s.spot);assert.equal(s.key,'02');s.collect(p);
   assert.equal(s.stage,2);assert.equal(s.key,'09');s.stop();
 }
 assert.deepEqual(readProgress().checkpoints,{31:2,11:2});
 for(const dorm of ['31','11']){
   s.start('welcome',p,{dorm,resume:true});assert.equal(s.stage,2);
   assert.deepEqual([p.x,p.y],spec.landmarks['02'].xy);
   assert(!s.collect(p));p.place(s.spot);assert(s.collect(p));
   assert.equal(s.key,dorm);p.place(s.spot);assert(s.collect(p));
   assert.equal(s.finished.lines.length,4);assert(s.finished.win);
   assert(!s.collect(p));assert.equal(readProgress().checkpoints[dorm],undefined);
 }
 assert.deepEqual(readProgress().graduated,['31','11']);assert.equal(readProgress().welcome,null);
 s.start('welcome',p,{dorm:'31',resume:true});assert.equal(s.stage,0);
});
test('Read-only storage and malformed old records never block the game',()=>{
 store.set(SAVE,'{x');assert.equal(readProgress().ride,null);
 store.set(SAVE,JSON.stringify({ride:61,flags:-2,squad:201,welcome:{dorm:'11',step:4},graduated:['12']}));
 const a=readProgress();assert.equal(a.ride,null);assert.equal(a.flags,null);
 assert.equal(a.squad,null);assert.equal(a.welcome,null);assert.deepEqual(a.graduated,[]);
 store.set(SAVE,JSON.stringify({welcome:{step:2,dorm:'31'}}));
 assert.deepEqual(readProgress().checkpoints,{'31':2});
 const orig=localStorage.setItem;localStorage.setItem=()=>{throw Error('read only')};
 try{
   const s=new Session(spec,nav),p=spawn();
   s.start('welcome',p);
   for(let n=0;n<4;n++){p.place(s.spot);assert(s.collect(p))}
   assert(s.finished.win);assert.match(s.finished.message,/未能保存/);
 }finally{localStorage.setItem=orig;store.clear()}
});
test('Walking and cycling follow real terrain across the eight stamps and both dorms',()=>{
 for(const bike of [false,true])for(const route of [stamps,['01','02','09','31'],['09','11']]){
   const p=spawn(route[0]),trail=new Trail(nav,spec.landmarks);
   if(bike)assert(p.setBike(true));
   for(const key of route.slice(1)){
     assert(trail.begin(p,key),key);
     for(let j=0;trail.key&&j<23000;j++){
       p.update(.02,trail.drive(p,idle,.02));
       assert(!p.wall,'stuck on '+key);assert(land.at(p.x,p.y));
     }
     assert.equal(trail.reason,'here',key);
     const [x,y]=spec.landmarks[key].xy;
     assert(Math.hypot(x-p.x,y-p.y)<7);
   }
 }
});
test('Smooth analog acceleration, action gating and manual control override',()=>{
 const p=spawn('17'),trail=new Trail(nav,spec.landmarks);
 let prior=0;
 for(let i=0;i<=110;i++){
   const a=stickMotion(0,-i,100),v=p.maxSpeed(a.run)*a.forward;
   assert(v>=prior-1e-9);assert(v-prior<.15);
   if(i<10)assert.equal(v,0);
   if(i===62)assert.equal(v,2.76);
   prior=v;
 }
 assert.equal(prior,6.38);
 const diag=stickMotion(84,84,100);assert(Math.hypot(diag.side,diag.forward)<=1.000001);
 assert(trail.begin(p,'09'));
 trail.drive(p,{...idle,side:1},.02);assert.equal(trail.reason,'manual');
 p.queueJump();p.update(.022,idle);assert(!p.grounded);assert(!p.setBike(true));
 for(let i=0;i<72;i++)p.update(.02,idle);
 assert(p.grounded);assert(p.setBike(true));p.queueJump();assert.equal(p.buffer,0);
 assert.equal(p.maxSpeed(1,true),0);
 const tour=createTour(nav,spec);tour.set('09');tour.refresh(p.x,p.y,true);
 assert(tour.length>0);tour.set('');assert.equal(tour.length,0);assert.equal(tour.bearing(p.x,p.y),null);
});
test('All 54 spawn locations support a stable chase camera, feet and bike',()=>{
 const raw=unpack('cameraMask'),data=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
 const chase=new Chase(collisionMask(data));
 assert.equal(Object.keys(spec.landmarks).length,54);
 for(const code of Object.keys(spec.landmarks)){
   const p=spawn(code);assert(p instanceof Body);chase.start(p);
   for(const bike of [false,true]){
     if(bike)p.setBike(true);
     for(const aspect of [.46,1.3,1.78,2.16]){
       const pose=chase.pose(p);assert(Object.values(pose).flat().every(Number.isFinite));
       const lens=chase.view(p,aspect,performance.now());
       if(lens)assert(Object.values(lens).every(Number.isFinite),code);
       p.update(.02,{...idle,forward:1});chase.step(p,.02);assert(Number.isFinite(p.eye));
       assert(Number.isFinite(p.pedal)&&Number.isFinite(p.wheel));assert(land.at(p.x,p.y));
     }
   }
 }
});
function play(squad,sequence,fps=60){
 const p=spawn(),s=new Session(spec,nav);
 s.start('flags',p,{squad});
 let i=0,delay=0;
 for(let j=0;j<fps*65&&s.running;j++){
   const dt=1/fps;
   if(s.time>0&&!s.cooldown)s.dash();
   const f=s.match.points[s.match.zone];
   if(sequence&&s.target===-1&&(!f||f.owner===1)){
     if((delay-=dt)<=0){s.setZone(zoneNames.indexOf(sequence[(i++)%sequence.length]),p);delay=1}
   }
   frame(s,p,idle,dt);
   for(const b of s.match.bots){assert(land.at(b.x,b.y));assert(Number.isFinite(b.yaw)&&Number.isFinite(b.step))}
 }
 assert.equal(s.time,60);assert(s.finished);assert(s.match.you+s.match.them<=180);
 return s;
}
test('Duel and 3v3 are both winnable, inactivity loses and records stay separate',()=>{
 store.clear();
 for(const squad of [false,true]){
   const idleGame=play(squad,'');assert(!idleGame.finished.win);
   const win=play(squad,squad?'B':'ABC');assert(win.finished.win);
   assert.equal(win.match.bots.length,squad?5:1);
   assert(win.match.personal>0);assert(win.match.personal<=win.match.hits);
   const key=squad?'squad':'flags';assert.equal(readProgress()[key],win.match.you);
   assert(play(squad,squad?'B':'ABC',20).finished.win);
 }
 assert(readProgress().flags>0&&readProgress().squad>0);
});
test('Equal contest freezes capture. Overload, pressure and manual control work',()=>{
 const p=spawn('17');[p.x,p.y]=flags[0];
 const m=new FieldMatch(true);
 for(const b of m.bots)b.wait=10;
 [m.rival.x,m.rival.y]=flags[0];m.points[0].claim=.4;
 for(let j=0;j<100;j++)m.update(.02,p);
 assert(m.points[0].duel);assert.equal(m.points[0].claim,.4);assert.equal(m.points[0].owner,0);
 [m.bots[1].x,m.bots[1].y]=flags[0];
 for(let j=0;j<100;j++)m.update(.02,p);
 assert.equal(m.points[0].owner,1);assert.equal(m.personal,1);assert(m.you>=1);
 const s=new Session(spec,nav);s.start('flags',p,{squad:true});s.setZone(2,p);
 frame(s,p,idle,3.5);assert.equal(s.key,'C');
 frame(s,p,{...idle,side:1},.03);assert.equal(s.target,-1);
 const [x,y]=[p.x,p.y];frame(s,p,{...idle,forward:1},15);
 assert(Math.hypot(p.x-x,p.y-y)<88&&land.at(p.x,p.y));
});

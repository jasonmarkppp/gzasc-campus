import {clamp} from './body.mjs';

const axis=-12.22*Math.PI/180;
const cos=Math.cos(axis),sin=Math.sin(axis);
export const field=(x,y)=>[-3+x*cos-y*sin,-1+x*sin+y*cos];
export const pitchStart={name:'田径场',xy:field(0,-32),aim:[...field(0,4),8.1]};
export const flags=[field(-20,-9),field(0,19),field(20,-9)];
export const zoneNames=['A','B','C'], radius=4.8;
const dist=(p,xy)=>Math.hypot(p.x-xy[0],p.y-xy[1]);

// Coordinates are local to the actual grass pitch. The larger safety margin
// still lets the player circle a point, but avoids losing them behind the stands.
function keepOnPitch(p){
 const x=p.x+3,y=p.y+1,u=x*cos+y*sin,v=y*cos-x*sin;
 if(Math.abs(u)<=29&&Math.abs(v)<=40)return;
 [p.x,p.y]=field(clamp(u,-29,29),clamp(v,-40,40));
 if(p.land){p.ground=p.land.floor(p.x,p.y);p.surface=p.land.material(p.x,p.y)}
}
function runner(team,number,x0,y0,target,pace){
 const [x,y]=field(x0,y0);
 return {team,number,x,y,yaw:-axis+(team===1?0:Math.PI),step:0,speed:0,
   target,pace,wait:0,waitAt:-1,locked:0};
}
export class FieldMatch {
 constructor(squad=false){
   this.squad=!!squad;
   this.points=flags.map((xy,i)=>({xy,name:zoneNames[i],owner:0,claim:0,duel:false,held:0,teal:0,orange:0}));
   this.rival=runner(-1,1,0,35,1,4.7);
   this.bots=[this.rival];
   if(this.squad)this.bots.push(
     runner(1,2,-14,-30,0,4.39),runner(1,3,14,-30,2,4.43),
     runner(-1,2,-18,33,0,4.83),runner(-1,3,18,33,2,4.8));
   this.you=0;this.them=0;this.hits=0;this.personal=0;this.zone=-1;this.clock=0;
 }
 pick(b,p){
   let best=Infinity;
   for(const [i,f] of this.points.entries()){
     if(f.owner===b.team)continue;
     const own=b.team===1?f.teal:f.orange;
     const other=b.team===1?f.orange:f.teal;
     const sent=this.bots.filter(a=>a!==b&&a.team===b.team&&a.target===i).length;
     // Split up when there are spare targets. A tie at a flag invites support.
     const cost=dist(b,f.xy)-(f.owner===-b.team?7:0)+(i===b.waitAt?50:0)
       +(this.squad?Math.max(0,sent-other)*15+Math.max(0,own-other)*13+
         Math.max(0,other-1)*7+(f.duel?-7:0):(dist(p,f.xy)<radius?18:0));
     if(cost<best){b.target=i;best=cost}
   }
   if(b.target===-1)b.wait=.14;
 }
 moveBot(b,dt,p){
   if(b.wait>0){b.wait-=dt;b.speed=0;return}
   if(b.target===-1)this.pick(b,p);
   if(b.target===-1){b.speed=0;return}
   const f=this.points[b.target];
   const close=dist(b,f.xy)<=radius;
   const outnumbered=b.team===1?f.orange>=f.teal:f.teal>=f.orange;
   b.locked=close&&outnumbered?b.locked+dt:0;
   if(f.owner===b.team||b.locked>(this.squad?1.08+.32*b.number+(b.team===1?.15:0):1.1)){
     b.waitAt=b.target;b.target=-1;b.wait=b.locked?.36:.7;b.speed=b.locked=0;return;
   }
   // Six distinct landing positions prevent characters standing in one another.
   const theta=(b.number-1)*2.0944+(b.team===1?.5:1.5472);
   const ex=f.xy[0]+(this.squad?Math.cos(theta)*2.36:0);
   const ey=f.xy[1]+(this.squad?Math.sin(theta)*2.36:0);
   const dx=ex-b.x,dy=ey-b.y,d=Math.hypot(dx,dy);
   const stop=this.squad?.08:1.84;
   if(d<=stop){b.speed=0;return}
   const s=Math.min(d-stop+.001,dt*b.pace);
   b.x+=s*dx/d;b.y+=s*dy/d;b.speed=s/dt;b.yaw=Math.atan2(dx,dy);b.step+=s*Math.PI/1.56;
 }
 update(dt,p,onTake){
   if(!(dt>0)||!Number.isFinite(dt))return;
   keepOnPitch(p);this.zone=-1;
   for(const b of this.bots)this.moveBot(b,dt,p);
   for(const [index,f] of this.points.entries()){
     const player=dist(p,f.xy)<=radius;
     if(player)this.zone=index;
     let teal=Number(player),orange=0;
     for(const b of this.bots)if(dist(b,f.xy)<=radius){
       if(b.team===1)teal++;else orange++;
     }
     f.teal=teal;f.orange=orange;f.duel=!!teal&&teal===orange;
     if(f.duel)continue;
     const k=Math.sign(teal-orange);
     if(k&&k!==f.owner){
       const rate=this.squad?(1+.12*(Math.abs(teal-orange)-1))/(player&&k===1?1.38:1.68):1/(k===1?1.38:1.86);
       f.claim=clamp(f.claim+k*dt*rate,-1,1);
       if(k*f.claim>=1){
         f.owner=k;f.claim=0;f.held=0;
         if(k===1){this.hits++;if(player)this.personal++}
         onTake?.(index,k);
       }
     }else{
       f.claim=Math.sign(f.claim)*Math.max(0,Math.abs(f.claim)-dt*1.6);
     }
   }
   this.clock+=dt;
   while(this.clock>=1-1e-7){
     this.clock-=1;
     for(const f of this.points){
       if(f.owner===1)this.you++;
       if(f.owner===-1)this.them++;
       if(f.owner)f.held++;
     }
   }
 }
}

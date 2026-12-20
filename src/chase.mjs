// Third-person camera and pose timing. Logic is independent of the renderer
// so the complete rig can be tested on every spawn and route offline.
import {clamp,deg} from './body.mjs';
import {motion} from './motion.mjs';
const {min,max,sin,cos,asin,atan2,abs,exp}=Math;
const approach=(a,b,d)=>a+clamp(b-a,-d,d);
const wrap=a=>atan2(sin(a),cos(a));
export function collisionMask(buffer){
 const v=new DataView(buffer);
 if(v.getUint32(0,true)!==0x4356515a)throw Error('跟随镜头的碰撞网格无法读取。');
 const w=v.getUint32(4,true),h=v.getUint32(8,true),x0=v.getFloat32(12,true),y0=v.getFloat32(16,true),z0=v.getFloat32(20,true);
 const masks=new Uint32Array(buffer,24);
 if(masks.length!==w*h*2)throw Error('跟随镜头的碰撞网格不完整。');
 return function solid(x,y,z){
    const i=Math.floor((x-x0)*2),j=Math.floor((y0-y)*2),k=Math.floor((z-z0)/.375);
    if(i<0||i>=w||j<0||j>=h||k<0)return true;
    if(k>=64)return false;
    return (masks[2*(j*w+i)+(k>>5)]&(1<<(k&31)))!==0;
 };
}
export class Chase{
 constructor(solid){this.solid=solid;this.zoom=1}
 start(p,restore=false){
    const heading=this.heading;
    this.walk=this.run=this.roll=this.air=this.rise=this.settle=0;
    this.jump=false;this.mark=p.stride;this.landing=-1;
    this.heading=restore&&Number.isFinite(heading)?heading:p.yaw;
    this.length=Infinity;this.prevTime=null;this.wait=0;this.zoom=restore?this.zoom:1;
    this.raise=0;this.toEye=false;this.hold=0;
 }
 step(p,dt){
    const go=clamp(p.speed/2.31,0,1);
    if(p.speed>.11&&(p.vx||p.vy)){
       const diff=wrap(atan2(p.vx,p.vy)-this.heading);
       const turn=clamp(diff,-dt*11.9,dt*11.9);
       this.heading=wrap(this.heading+turn);
       this.roll=approach(this.roll,clamp(turn/dt/8,-1,1)*go,dt*6);
    }else this.roll=approach(this.roll,0,dt*6);
    this.walk=approach(this.walk,go,dt*(go?7.36:6.08));
    this.run=approach(this.run,p.rush,dt*3.37);
    if(p.grounded&&this.jump){
       this.settle=clamp(-this.rise,0,1);this.landing=p.elapsed;
    }
    this.jump=!p.grounded;
    if(!p.grounded)this.rise=clamp(p.jumpSpeed/4.18,-1,1);
    this.air=approach(this.air,this.jump?min(1,p.jumpHeight*5+.18):0,dt*8.2);
    if(p.elapsed-this.landing>.06)this.settle=approach(this.settle,0,dt*5.72);
    this.mark=p.stride;
    return !!(this.walk||this.run||this.air||this.settle||this.roll);
 }
 rest(p){
    this.walk=this.run=this.roll=this.settle=0;
    if(p.grounded)this.air=0;
 }
 pose(p){
    const a=cos(this.heading),b=sin(this.heading),land=p.land;
    const under=(x,z)=>{
        const u=p.x+x*a-z*b,v=p.y-x*b-z*a;
        if(!land.at(u,v))return 0;
        const diff=land.floor(u,v)-p.ground;
        if(abs(diff)>.275)return 0;
        return clamp(diff,-.098,.195)*(1-this.air);
    };
    return motion({step:this.mark,walk:this.walk,run:this.run,duck:p.duck,
      air:this.air,rise:this.rise,turn:this.roll,under,
      settle:this.settle,breath:sin(1.83*p.elapsed)});
 }
 // Sweep a centre ray and the near-plane edges against both sides of all
 // building surfaces, parked vehicles, the terrain and the tree trunks.
 trace(p,height,pitch,limit){
    const solid=this.solid;
    const sy=sin(p.yaw),cy=cos(p.yaw),cp=cos(pitch),sp=sin(pitch);
    const dx=-sy*cp,dy=-cy*cp,dz=-sp;
    const rx=cy*.136,ry=-sy*.136;
    for(let d=.16;d<=limit+.225;d+=.105){
       const x=p.x+dx*d,y=p.y+dy*d,z=height+dz*d;
       if(solid(x,y,z)||solid(x+rx,y+ry,z)||solid(x-rx,y-ry,z)||solid(x,y,z-.133)||solid(x,y,z+.091))
         return max(0,d-.248);
    }
    return limit;
 }
 view(p,aspect,stamp){
    // The pivot moves slightly down as the camera approaches the back.
    const target=1.544-.355*p.duck+.869*p.jumpHeight;
    const clearance=p.land.headroom(p.x,p.y)-.29;
    const lift=min(clearance,target);
    const y=p.ground+lift;
    const distance=(p.bike?5.36+.59*this.run:4.58+1.43*this.run)/this.zoom;
    const base=clamp(.82*p.pitch-(p.bike?.285:.218),-1.253,min(.762,asin(clamp((lift-.564)/distance,-.88,.94))));
    const dt=this.prevTime===null?0:clamp((stamp-this.prevTime)/1000,0,.066);
    const initial=this.prevTime===null;
    this.prevTime=stamp;
    // A low handrail, car roof or hedge can be cleared by a modest lift.
    // Use the least change which clears the same full set of near-plane rays.
    const test=lift=>min(distance,this.trace(p,y,base-lift,distance));
    let permitted=test(0),best=0;
    if(permitted<distance-.18&&base>-.98){
       for(const a of [.065,.123,.2,.305,.462]){
          if(base-a<-1.235)break;
          const safe=test(a);
          if(safe>permitted+.52+a*2.37){best=a;permitted=safe}
          if(permitted>=distance-.18)break;
       }
    }
    if(best>this.raise||initial){this.raise=best;this.hold=stamp+128}
    else if(stamp>this.hold)this.raise=approach(this.raise,best,dt*1.38+.003);
    if(this.raise!==best){
       const candidate=test(this.raise);
       if(candidate>=permitted-.16)permitted=candidate;
       else this.raise=best;
    }
    const angle=base-this.raise;
    // Instant retraction, damped extension. Never interpolate through a wall.
    if(this.length>permitted||permitted-this.length<.025)this.length=permitted;
    else this.length=approach(this.length,permitted,(1-exp(-dt*6.78))*(permitted-this.length)+.024);
    this.wait=this.length+.025<permitted||this.raise>best;
    const d=this.length;
    this.toEye=d<(this.toEye?1.36:1.025);
    if(this.toEye)return null;
    const sn=sin(p.yaw),cs=cos(p.yaw),width=d*cos(angle);
    const camY=y-sin(angle)*d;
    const near=clamp((4.1-d)/2.66,0,1);
    const k=near*near*(3-2*near);
    // Aim closer to the middle of the body when compressed against a wall.
    // Fit the two angular extrema (shoes and cap) without moving the camera
    // through geometry or unconditionally raising the field of view.
    const bottom=atan2(p.ground+p.jumpHeight-camY-.049,width);
    const top=atan2(p.ground+p.jumpHeight+1.8-.351*p.duck-camY,width);
    const focus=angle+k*((bottom+top)*.5-angle);
    const shift=.078*(1-k)+.026*this.run;
    const trim=clamp(56+clamp((1.28-aspect)*18,0,14)+this.run*2,50,84);
    const frame=max(focus-bottom,top-focus)*deg*2.27;
    return {x:p.x-sn*width,y:camY,z:-p.y+cs*width,
       pitch:focus,fov:clamp(max(trim,frame),50,95),shift};
 }
}

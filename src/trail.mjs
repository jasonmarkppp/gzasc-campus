// Optional "walk the route" control. Feed the usual motion solver the same
// analogue input as the on-screen stick; never teleport or bypass collisions.
import {clamp} from './body.mjs';
const {abs,atan2,cos,sin,hypot,max,min,sqrt}=Math;
const wrap=x=>atan2(sin(x),cos(x));
export class Trail{
 constructor(grid,stops){
    this.grid=grid;this.stops=stops;this.stop();
 }
 stop(){
    this.key='';this.path=[];this.next=0;this.stuck=0;this.retries=0;
    this.manualUntil=0;this.autoYaw=0;this.reason='';
 }
 look(t){if(this.key)this.manualUntil=t+1.6}
 begin(p,key,radius=6.25){
    this.stop();this.radius=radius;
    if(!key||!this.stops[key])return false;
    this.key=key;
    this.autoYaw=p.yaw;
    return this.plan(p);
 }
 plan(p){
    const [x,y]=this.stops[this.key].xy;
    if(hypot(x-p.x,y-p.y)<this.radius){this.finish('here');return false}
    this.path=this.grid.route(p.x,p.y,x,y);
    this.next=1;this.stuck=0;
    if(this.path.length<2){this.finish('unreachable');return false}
    return true;
 }
 finish(reason){
    this.stop();this.reason=reason;
 }
 drive(p,controls,dt){
    if(!this.key)return controls;
    if(controls.forward||controls.side||controls.crouch){
       this.finish('manual');return controls;
    }
    const keep=controls.run,steer=!!controls.spin;
    if(steer)this.look(p.elapsed);
    const [ex,ey]=this.stops[this.key].xy;
    // Only stop near the destination if the remaining short line is clear.
    const toEnd=hypot(ex-p.x,ey-p.y);
    if(toEnd<this.radius&&(this.next===this.path.length-1||this.grid.visible(p.x,p.y,ex,ey))){
       this.finish('here');return controls;
    }
    if(p.speed<.08)this.stuck+=dt;else this.stuck=0;
    if(this.stuck>.375){
       if(++this.retries>2){this.finish('blocked');return controls}
       if(!this.plan(p))return controls;
    }
    let target=this.path[this.next];
    let dist=hypot(target[0]-p.x,target[1]-p.y);
    const reach=clamp(.095+dt*1.4,.115,.255);
    if(this.next<this.path.length-1){
       const after=this.path[this.next+1];
       const visible=dist<1.16&&this.grid.visible(p.x,p.y,...after,true);
       if(visible||dist<reach){
          target=this.path[++this.next];
          dist=hypot(target[0]-p.x,target[1]-p.y);
       }
    }
    const yaw=atan2(target[0]-p.x,target[1]-p.y);
    const turn=wrap(yaw-p.yaw);
    // Camera can be panned independently. Reacquire gently after looking
    // around, with a cap on angular speed at sharp changes of direction.
    if(!steer&&p.elapsed>this.manualUntil){
       const correction=clamp(wrap(yaw-p.yaw),-dt*2.38,dt*2.38);
       p.yaw+=clamp(turn*(1-Math.exp(-dt*5.36)),-abs(correction),abs(correction));
       p.pitch+=(.096-p.pitch)*(1-Math.exp(-dt*2.6));
    }
    const top=p.maxSpeed(keep);
    // Heavier turning load on the bike, slow down on tight corners.
    let v=min(top,sqrt(max(0,dist-.024)*(p.bike?34:43)),dist/max(.062,dt*1.41));
    // Brake before a tight corner. This is a turn with normal inertia.
    const alignment=cos(atan2(p.vx,p.vy)-yaw);
    if(alignment<.62&&p.speed>1.25)v=min(v,1.61);
    const k=v/top,relative=wrap(yaw-p.yaw);
    return {...controls,forward:k*cos(relative),side:k*sin(relative)};
 }
}

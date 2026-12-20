import * as T from 'three';
import {makeBike} from './bicycle.mjs';
import {radius} from './missions.mjs';
const mint=0x36f6c5, tangerine=0xff7043,amber=0xffdc73;
const vec=new T.Vector3();
const two=Math.PI*2;
const plain=(color,opt={})=>new T.MeshBasicMaterial({color,toneMapped:false,side:T.DoubleSide,...opt});
function mesh(parent,shape,mat,x,y,z){
 const node=new T.Mesh(shape,mat);node.position.set(x,y,z);parent.add(node);return node;
}
function band(parent,r,mat,thickness=.1){
 const a=mesh(parent,new T.RingGeometry(r-thickness,r,80),mat,0,.089,0);
 a.rotation.x=-Math.PI/2;return a;
}
function shadow(parent,scale){
 const geo=new T.CircleGeometry(1,22);
 const mat=plain(0x132c29,{opacity:.34,transparent:true,depthWrite:false});
 const node=mesh(parent,geo,mat,0,.026,0);
 node.rotation.x=-Math.PI/2;node.scale.set(.35*scale,.65*scale,1);return node;
}
function zone(){
 const group=new T.Group();
 const mat=plain(amber);
 const tint=plain(amber,{transparent:true,opacity:.16,depthWrite:false});
 const pole=new T.MeshStandardMaterial({color:0xc4d1ce,metalness:.52,roughness:.46});
 const base=plain(0x173638);
 const circle=mesh(group,new T.CircleGeometry(radius,66),tint,0,.037,0);
 circle.rotation.x=-Math.PI/2;
 band(group,radius+.055,base,.225);const trim=band(group,radius,mat,.128);trim.position.y+=.013;
 band(group,radius-.31,mat,.031);
 mesh(group,new T.CylinderGeometry(.055,.066,3.23,12),pole,0,1.61,0);
 mesh(group,new T.CylinderGeometry(.18,.31,.25,16),base,0,.13,0);
 mesh(group,new T.SphereGeometry(.092,10,9),mat,0,3.24,0);
 const cloth=new T.PlaneGeometry(1.75,.99,17,3);
 cloth.translate(.891,2.61,0);
 const flag=mesh(group,cloth,mat,0,0,0);
 flag.rotation.y=.3;
 const foot=shadow(group,.89);foot.scale.set(.13,1.34,1);foot.rotation.order='YXZ';foot.rotation.y=.38;foot.position.set(-.5,.056,-1.24);
 const points=cloth.attributes.position;
 const old=points.array.slice();
 function frame(time,state,i){
   const color=state.owner===1?mint:state.owner===-1?tangerine:amber;
   mat.color.setHex(color);tint.color.setHex(color);
   for(let j=0;j<points.count;j++){
     const x=old[j*3],y=old[j*3+1];
     const phase=time*6.3-x*4.4+i*2+y*.57;
     points.setXYZ(j,x,y+x*.052*Math.cos(phase-.66),.112*x*Math.sin(phase));
   }
   points.needsUpdate=true;
 }
 return {group,frame};
}
function wayfinder(){
 const node=new T.Group(),rim=plain(mint,{transparent:true,opacity:.95,depthWrite:false});
 const outline=plain(0x0d393a,{transparent:true,opacity:.66,depthWrite:false});
 band(node,1,outline,.102);
 const accent=band(node,.98,rim,.055);accent.position.y=.114;
 const field=plain(mint,{transparent:true,opacity:.085,depthWrite:false});
 const gate=mesh(node,new T.CylinderGeometry(.98,.98,1.6,54,1,true),field,0,.789,0);
 return {node,rim,field,gate};
}
function makeTrail(){
 // A single instanced draw with raised double-edged arrows along the actual
 // collision-tested polyline. Small arrows remain readable on steep hills.
 const form=new T.Shape();
 form.moveTo(0,.55);form.lineTo(.57,-.18);form.lineTo(.57,-.5);
 form.lineTo(0,.084);form.lineTo(-.57,-.5);form.lineTo(-.57,-.18);form.closePath();
 const geom=new T.ShapeGeometry(form);geom.rotateX(-Math.PI/2);
 const obj=new T.InstancedMesh(geom,plain(mint,{transparent:true,opacity:.93,depthWrite:false}),48);
 obj.frustumCulled=false;
 const t=new T.Object3D();
 let last='';
 function draw(road,player,land){
   const key=road.length+'-'+Math.round(player.x*1.9)+'/'+Math.round(player.y*1.9)+'/'+road[1]?.join();
   if(key===last)return;
   last=key;
   let n=0,total=0,skip=1.9;
   for(let i=1;i<road.length&&n<48;i++){
     const [x,y]=road[i-1],[u,v]=road[i],dx=u-x,dy=v-y,d=Math.hypot(dx,dy);
     if(d<.001)continue;
     while(skip<d&&n<48&&total+skip<115){
        const a=x+dx*skip/d,b=y+dy*skip/d;
        t.position.set(a,land.floor(a,b)+.115,-b);
        t.rotation.set(0,-Math.atan2(dx,dy),0);t.scale.setScalar(.8+Math.min(.7,(total+skip)/42));
        t.updateMatrix();obj.setMatrixAt(n++,t.matrix);
        skip+=player.bike?3.75:2.72;
     }
     skip-=d;total+=d;
     if(total>115)break;
   }
   obj.count=n;obj.instanceMatrix.needsUpdate=true;
 }
 return {obj,draw,reset(){last='';obj.count=0}};
}
export function missionWorld(stage,player,avatar,session){
 const land=player.land,root=new T.Group();stage.add(root);root.visible=false;
 const slot=document.getElementById('groundLabels');
 const board=document.getElementById('playBoard'),map=document.getElementById('walkMap');
 let safeW=0,safeH=0,mapW=0,mapH=0;
 const masks=new ResizeObserver(()=>{
   safeW=board.offsetLeft+board.offsetWidth+4;safeH=board.offsetTop+board.offsetHeight+4;
   mapW=map.offsetLeft-5;mapH=map.offsetTop+map.offsetHeight+4;
 });
 masks.observe(board);masks.observe(map);
 const marker=wayfinder(),trail=makeTrail();
 root.add(marker.node,trail.obj);
 let zones=[],bike,spotShadow;
 const runners=[],occupied=[];
 const labels=[];
 for(let k=0;k<8;k++){
    const label=document.createElement('span');
    label.className='worldLabel';label.hidden=true;
    slot.append(label);labels.push(label);
 }
 function labelAt(i,x,north,z,txt,cam,team=''){
    const el=labels[i];vec.set(x,z,-north);
    const distance=vec.distanceTo(cam.position);
    vec.project(cam);
    const hidden=vec.z>1||vec.z<0||Math.abs(vec.x)>.994||vec.y<-.79||vec.y>1.16||distance<1.25;
    if(hidden){if(!el.hidden)el.hidden=true;return}
    if(el.textContent!==txt)el.textContent=txt;
    if(el.dataset.team!==team)el.dataset.team=team;
    const edge=Math.max(5,Math.min(18,5400/Math.max(280,window.innerWidth)));
    const xf=Math.min(100-edge,Math.max(edge,(1+vec.x)*50)),yf=Math.max(14,(1-vec.y)*50);
    const px=xf*.01*window.innerWidth;
    let y=yf*.01*window.innerHeight;
    const size=Math.min(19,Math.max(12,window.innerWidth*.0111));
    const span=(txt.length+2)*size*.47;
    // The flag names take priority over the runner tags next to them.
    if(i>=3&&session.match?.squad&&distance>48){el.hidden=true;return}
    for(let k=0;k<4;k++){
       const overlap=occupied.find(q=>Math.abs(px-q.x)<q.span+span&&Math.abs(y-q.y)<size*2.37);
       if(!overlap)break;
       y=overlap.y-size*2.5;
    }
    if(y<54||(px-span<safeW&&y-size*2.3<safeH)||(px+span>mapW&&y-size*2.3<mapH)){el.hidden=true;return}
    occupied.push({x:px,y,span});
    if(el.hidden)el.hidden=false;
    el.style.left=xf+'%';el.style.top=y+'px';
 }
 function reset(){
    root.visible=false;trail.reset();
    for(const r of runners){r.actor.model.visible=false;r.shade.visible=false;r.ring.visible=false}
    for(const n of labels)n.hidden=true;
    for(const z of zones)z.group.visible=false;
    if(bike){bike.visible=false;spotShadow.visible=false}
 }
 function start(){
    reset();root.visible=true;
    marker.node.visible=trail.obj.visible=!session.match;
    if(session.match){
       for(const [i,b]of session.match.bots.entries()){
         if(!runners[i]){
           const ring=band(root,.55,plain(b.team===1?mint:tangerine),.071);
           runners[i]={actor:avatar.makeRival(b.team),shade:shadow(root,1.14),ring};
         }
         runners[i].shade.visible=runners[i].ring.visible=true;
       }
       if(!zones.length)zones=session.match.points.map(({xy},i)=>{
         const z=zone();z.group.position.set(xy[0],land.floor(...xy),-xy[1]);z.group.rotation.y=i*.43;
         root.add(z.group);return z;
       });
       for(const z of zones)z.group.visible=true;
    }else if(session.mode==='ride'&&!bike){
       bike=makeBike().model;root.add(bike);spotShadow=shadow(root,1.35);
    }
    switchStop();
 }
 function switchStop(){
   if(session.match||!session.spot)return;
   const [x,y]=session.spot.xy,h=land.floor(x,y),r=session.range;
   const pickup=session.key==='rack';
   marker.node.position.set(x,h,-y);
   marker.node.scale.set(r,1,r);
   marker.rim.color.setHex(pickup?amber:mint);marker.field.color.copy(marker.rim.color);
   if(bike){
     spotShadow.visible=bike.visible=pickup;
     if(pickup){
       bike.position.set(x,h+.03,-y);bike.rotation.set(0,1.15,-.08);
       spotShadow.position.set(x,h+.039,-y);spotShadow.rotation.order='YXZ';spotShadow.rotation.y=1.15;
     }
   }
   trail.reset();
 }
 function draw(cam,road){
    if(!root.visible)return;
    occupied.length=0;
    if(session.match){
      const {points,bots,squad}=session.match;
      for(const [i,f]of points.entries()){
         const z=zones[i];z.frame(session.time,f,i);
         const [x,y]=f.xy;
         const d=Math.round(Math.hypot(x-player.x,y-player.y));
         labelAt(i,x,y,z.group.position.y+3.7,f.name+'  '+d+' m',cam,f.owner>0?'green':f.owner<0?'orange':'neutral');
      }
      for(const [i,b] of bots.entries()){
        const r=runners[i],h=land.floor(b.x,b.y);
        r.actor.show(b,h);r.shade.position.set(b.x-.13,h+.03,-b.y-.29);
        r.ring.position.set(b.x,h+.06,-b.y);
        labelAt(3+i,b.x,b.y,h+2.18,squad?(b.team===1?'队友':'对手'):'电脑',cam,b.team===1?'green':'orange');
      }
    }else if(session.spot){
       const [x,y]=session.spot.xy;
       const d=Math.round(Math.hypot(x-player.x,y-player.y));
       const caption=session.key==='rack'?'取车':session.spot.name;
       labelAt(0,x,y,marker.node.position.y+(d<12?2.15:3.4),caption,cam,session.key==='rack'?'neutral':'green');
       marker.field.opacity=.074+.016*Math.sin(session.time*4);
       trail.draw(road,player,land);
    }
 }
 return {reset,start,draw,switchStop};
}

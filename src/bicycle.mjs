import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {clamp} from './body.mjs';

// Metres. Local -Z is the student's forward direction. The axle, chainring
// and each foot use the same dimensions so the crank stays under the shoe.
const crankY=.327,crankZ=-.046,crankR=.151;
const {PI,cos,sin,atan2,acos}=Math;
const teal=0x1ee7b5,shade=0x067764,tire=0x1a262c,black=0x243439,
 metal=0xb5bfc0,alloy=0x576a6c,cream=0xf8f5e6,amber=0xffac35;
const Y=new T.Vector3(0,1,0);
export function bikePose(angle,lean){
  const hipH=1.014,hipZ=.109,body=.37;
  const pose={shift:[0,hipH-.91,hipZ],Hips:[0,0,0],Chest:[-body,0,lean*.28],
   Neck:[.19,0,0],Head:[.137,0,-lean*.2],Rucksack:[-.073,0,0]};
  for(const sign of [-1,1]){
    const name=sign===1?'L':'R',a=angle+(sign<0?PI:0);
    const height=crankY+cos(a)*crankR+.102,z=crankZ-sin(a)*crankR+.047-hipZ;
    const d=hipH-height,upper=.406,lower=.408;
    const knee=-acos(clamp((d*d+z*z-upper*upper-lower*lower)/(2*upper*lower),-1,1));
    const thigh=atan2(-z,d)-atan2(lower*sin(knee),upper+lower*cos(knee));
    pose['Thigh'+name]=[thigh,0,sign*.019];
    pose['Calf'+name]=[knee,0,-sign*.026];
    pose['Foot'+name]=[-thigh-knee+.076*sin(a),-.035*sign,0];
    pose['UpperArm'+name]=[body+.466,0,.059*sign];
    pose['LowerArm'+name]=[.758,0,0];
    pose['Hand'+name]=[-.44,0,0];
  }
  return pose;
}
function part(){
 const geometry=[];
 function add(g,hex,x=0,y=0,z=0,ax=0,ay=0,az=0){
    g.rotateX(ax);g.rotateY(ay);g.rotateZ(az);g.translate(x,y,z);
    if(g.index)g=g.toNonIndexed();
    const c=new T.Color(hex),arr=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<arr.length;i+=3)c.toArray(arr,i);
    g.deleteAttribute('uv');g.setAttribute('color',new T.BufferAttribute(arr,3));geometry.push(g);
 }
 function rod(a,b,r,col,r2=r,n=10){
   const v=new T.Vector3(...a),u=new T.Vector3(...b),dir=u.clone().sub(v);
   const g=new T.CylinderGeometry(r2,r,dir.length(),n);
   g.applyQuaternion(new T.Quaternion().setFromUnitVectors(Y,dir.normalize()));
   add(g,col,...v.lerp(u,.5).toArray());
 }
 function ball(pos,size,col){add(new T.SphereGeometry(1,12,8).scale(...size),col,...pos)}
 function rim(y,z,r,t,c,x=0,arc=Math.PI*2,rot=0){
   add(new T.TorusGeometry(r,t,7,42,arc),c,x,y,z,rot,PI/2);
 }
 function mesh(label,rough=.46){
    const g=mergeGeometries(geometry,false);
    for(const piece of geometry)piece.dispose();
    const m=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:rough,metalness:.22}));
    m.receiveShadow=true;m.name=label;return m;
 }
 return {add,ball,rod,rim,mesh};
}
export function makeBike(){
 const bike=new T.Group();bike.name='青柚 · 校园单车';
 const f=part(),w=part(),c=part();
 const wheelY=.337,front=-.61,rear=.474;
 w.rim(0,0,.313,.024,tire);w.rim(0,0,.289,.009,metal);
 w.rim(0,0,.303,.003,cream,.022);w.rim(0,0,.303,.003,cream,-.022);
 w.rod([-.071,0,0],[.071,0,0],.028,alloy);
 for(let j=0;j<24;j++){
    const u=j*PI/12;
    w.rod([j%2?.025:-.025,0,0],[0,.29*cos(u),.29*sin(u)],.00165,metal,.00165,4);
    if(j%12===2)w.rod([0,.16*cos(u),.16*sin(u)],[0,.25*cos(u),.25*sin(u)],.011,amber);
 }
 const backWheel=w.mesh('后轮'),frontWheel=backWheel.clone();
 frontWheel.name='前轮';
 frontWheel.position.set(0,wheelY,front);backWheel.position.set(0,wheelY,rear);
 const hub=[0,crankY,crankZ],top=[0,.818,.094],stem=[0,.816,-.471];
 // Hydroformed step-through tubes, head tube, fork, seat and mudguards.
 f.rod(hub,top,.031,teal,.026);f.rod(top,[0,.938,.126],.017,metal);
 f.rod([0,.51,.01],stem,.035,teal,.032);
 f.rod(hub,[0,.682,-.503],.037,teal,.033);
 f.rod([0,.645,-.523],[0,.91,-.438],.034,shade);
 f.rod([0,.87,-.451],[0,1.078,-.407],.016,metal);
 f.rod([0,.77,.079],[0,.81,.09],.034,black);
 f.ball([0,.926,.125],[.098,.041,.116],tire);
 f.ball([0,.921,.026],[.046,.033,.095],tire);
 f.rod([-.271,1.075,-.407],[.271,1.075,-.407],.015,metal);
 for(const s of [-1,1]){
    const A=[s*.058,wheelY,rear],B=[s*.058,wheelY,front];
    f.rod(A,top,.014,teal);f.rod(A,[s*.053,crankY,crankZ],.017,teal);
    f.rod(B,[s*.033,.646,-.522],.018,teal,.023);
    f.rod(A,[s*.08,.754,.56],.008,alloy);
    f.rod(A,[s*.08,.754,.324],.008,alloy);
    f.rod([s*.187,1.075,-.407],[s*.315,1.078,-.383],.022,tire);
    f.rod([s*.201,1.067,-.408],[s*.291,1.049,-.448],.007,alloy);
    const curve=new T.CatmullRomCurve3([[s*.192,1.075,-.41],[s*.13,.948,-.527],[s*.05,.823,-.556],[s*.017,.626,-.528]].map(v=>new T.Vector3(...v)));
    f.add(new T.TubeGeometry(curve,12,.0035,5,false),black);
    const k=s*.082;
    c.rod([k,0,0],[k,crankR*s,0],.013,alloy);
    c.rod([k,crankR*s,0],[s*.166,crankR*s,0],.016,black);
    c.rod([k,crankR*s,-.015],[s*.162,crankR*s,-.015],.008,amber);
 }
 f.add(new T.BoxGeometry(.177,.023,.314),shade,0,.764,.429);
 f.add(new T.BoxGeometry(.111,.054,.034),0xe43d25,0,.743,.589);
 f.rod([-.078,crankY+.077,crankZ],[-.078,wheelY+.037,rear],.0075,alloy);
 f.rod([-.078,crankY-.076,crankZ],[-.078,wheelY-.036,rear],.0075,alloy);
 c.rim(0,0,.078,.011,black,-.078);
 for(let j=0;j<5;j++)c.rod([-.078,0,0],[-.078,.077*cos(j*1.257),.077*sin(j*1.257)],.008,black);
 f.rod([-.095,crankY,crankZ],[.095,crankY,crankZ],.033,black);
 // The small grille, headlamp, reflector and bell stay readable in 4K.
 f.rod([0,.904,-.45],[0,.904,-.556],.047,tire);
 f.rod([0,.904,-.551],[0,.904,-.567],.041,cream);
 f.ball([.183,1.098,-.409],[.028,.026,.029],amber);
 for(const [z,r]of [[front,.359],[rear,.361]]){
    for(let i=0;i<16;i++){
       const point=j=>[0,wheelY+r*cos(j),z+r*sin(j)];
       f.rod(point((i-8)*.144),point((i-7)*.144),.013,shade,.013,7);
    }
 }
 for(const top of [false,true]){
    const y=top?1.018:.815,x=top?.175:.141,b=top?-.837:-.79;
    for(const s of [-1,1]){
       f.rod([s*x,y,b],[s*x,y,-.59],.008,alloy);
       if(!top)for(let j=0;j<=5;j++)f.rod([s*x,y,-.59-j*.04],[s*.175,1.018,-.59-j*.0494],.004,alloy);
    }
    for(const z of [b,-.59])f.rod([-x,y,z],[x,y,z],.008,alloy);
 }
 f.add(new T.BoxGeometry(.287,.024,.21),black,0,.811,-.691);
 for(let j=-4;j<=4;j++)f.rod([j*.031,.815,-.79],[j*.038,1.018,-.837],.004,alloy);
 f.add(new T.BoxGeometry(.195,.077,.017),teal,0,.926,-.818,-.2);
 f.rod([0,.814,-.69],[0,.812,-.474],.011,metal);
 const crank=c.mesh('踏板'),frame=f.mesh('车架');
 crank.position.set(0,crankY,crankZ);bike.add(frame,backWheel,frontWheel,crank);
 bike.visible=false;
 return {model:bike,update(p){
   frontWheel.rotation.x=backWheel.rotation.x=-p.wheel;crank.rotation.x=-p.pedal;
 }};
}

import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Chase,collisionMask} from './chase.mjs';
import {makeBike,bikePose} from './bicycle.mjs';
import {motion} from './motion.mjs';
import {clone as copyRig} from 'three/addons/utils/SkeletonUtils.js';

// Keep one tiny dynamic shadow separate from the cached multi-kilometre
// static shadow. The light-space depth test also projects onto stairs,
// kerbs, the bridge deck and neighbouring walls at the correct height.
function contact(renderer,stage,rig,model,joints,sun){
 const n=320,s=1.424;
 const rt=new T.WebGLRenderTarget(n,n,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true,generateMipmaps:false});
 rt.texture.name='向导 · 动态日影';
 const cam=new T.OrthographicCamera(-s,s,s,-s,.2,7.6);
 const depth=new T.MeshDepthMaterial({side:T.DoubleSide,depthPacking:T.BasicDepthPacking});
 const map=new T.Matrix4(),pos=new T.Vector3(),black=new T.Color(0);
 const footL=new T.Vector3(),footR=new T.Vector3();
 const uniforms={personMap:{value:rt.texture},personVp:{value:map},personActive:{value:0},
   personPos:{value:pos},personLF:{value:footL},personRF:{value:footR}};
 const code=`
 varying vec3 personWorld;
 uniform sampler2D personMap;
 uniform float personActive;
 uniform mat4 personVp;
 uniform vec3 personPos;
 uniform vec3 personLF;
 uniform vec3 personRF;
 float shoeAO(vec3 d){
    vec3 q=d*vec3(6.9,4.2,6.9);
    return exp(-dot(q,q));
 }
 float silhouette(vec3 p){
   vec3 q=0.5*(personVp*vec4(p,1.)).xyz+0.5;
   if(max(abs(q.x-.5),abs(q.y-.5))>.488||q.z<.02||q.z>.98)return 0.;
   vec2 disc=vec2(1.14/320.,.48/320.);
   float z=1.-q.z+.0018;
   vec4 tap=vec4(
    texture2D(personMap,q.xy+disc.xy).r,
    texture2D(personMap,q.xy-disc.xy).r,
    texture2D(personMap,q.xy+vec2(-disc.y,disc.x)).r,
    texture2D(personMap,q.xy+vec2(disc.y,-disc.x)).r);
   return dot(smoothstep(vec4(z),vec4(z+.00195),tap),vec4(.25));
 }`;
 const shade=`
   if(personActive>.5 && max(max(abs(personWorld.x-personPos.x),abs(personWorld.z-personPos.z)),abs(personWorld.y-personPos.y))<4.5){
      float mask=silhouette(personWorld);
      vec3 sunLit=reflectedLight.directDiffuse+reflectedLight.directSpecular;
      outgoingLight=max(vec3(.0),outgoingLight-sunLit*mask*.905);
      float ao=shoeAO(personWorld-personLF)+shoeAO(personWorld-personRF);
      vec3 below=(personWorld-personPos+vec3(0.,.88,0.))*vec3(2.22,2.91,2.22);
      outgoingLight*=max(.38,1.-.50*ao-.16*exp(-dot(below,below))-.042*mask);
   }
   #include <opaque_fragment>`;
 const materials=new Set();
 stage.traverse(o=>{
   if(!o.isMesh||o.isInstancedMesh||!o.material.isMeshStandardMaterial||materials.has(o.material))return;
   const m=o.material;materials.add(m);
   const old=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey();
   m.customProgramCacheKey=()=>key+'-student-v1';
   m.onBeforeCompile=(shader,...args)=>{
      old(shader,...args);Object.assign(shader.uniforms,uniforms);
      shader.vertexShader='varying vec3 personWorld;\n'+shader.vertexShader.replace('#include <project_vertex>','personWorld=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
      shader.fragmentShader=code+'\n'+shader.fragmentShader.replace('#include <opaque_fragment>',shade);
   };
 });
 const sole=new T.Vector3(0,-.086,-.048);
 return active=>{
   uniforms.personActive.value=+active;
   if(!active)return;
   pos.copy(model.position);pos.y+=.88;
   cam.position.copy(pos).addScaledVector(sun,3.25);cam.lookAt(pos);cam.updateMatrixWorld();
   map.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
   const old=renderer.getRenderTarget(),was=renderer.shadowMap.needsUpdate;
   renderer.shadowMap.needsUpdate=false;
   rig.background=black;rig.overrideMaterial=depth;
   try{
      renderer.setRenderTarget(rt);renderer.render(rig,cam);
      footL.copy(sole).applyMatrix4(joints.FootL.matrixWorld);
      footR.copy(sole).applyMatrix4(joints.FootR.matrixWorld);
   }finally{
      rig.background=null;rig.overrideMaterial=null;
      renderer.setRenderTarget(old);renderer.shadowMap.needsUpdate=was;
   }
 };
}
export async function createStudent({renderer,stage,site,assetBytes,sunDirection}){
 const open=async name=>{
    const b=await assetBytes(document.getElementById(name));
    return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 };
 const [mask,source]=await Promise.all([open('cameraMask'),open('studentModel')]);
 const chase=new Chase(collisionMask(mask));
 const glb=await new GLTFLoader().parseAsync(source,'');
 const rig=new T.Scene(),model=glb.scene;
 rig.name='跟随视角';rig.add(model);
 const mesh=model.getObjectByName('Student');
 if(!mesh?.isSkinnedMesh||mesh.skeleton.bones.length!==17)throw Error('人物骨架缺少数据。');
 mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=true;
 const joints=Object.fromEntries(mesh.skeleton.bones.map(b=>[b.name,b]));
 const neutral=joints.Hips.position.clone();
 const bike=makeBike();model.add(bike.model);
 const uniforms=new Map();
 function makeRival(team=-1){
    // Reuse the actual student skeleton. Share textures but not animation
    // state or jersey attributes with the player.
    const clone=copyRig(model);
    const ownBike=clone.getObjectByName(bike.model.name);
    ownBike.removeFromParent();
    const rival=clone.getObjectByName('Student');
    rival.frustumCulled=false;
    if(!uniforms.has(team)){
    rival.geometry=mesh.geometry.clone();
    const cols=rival.geometry.getAttribute('color');
    for(let i=0;i<cols.count;i++){
      const r=cols.getX(i),g=cols.getY(i),b=cols.getZ(i);
      if(b>r*1.35&&b>g*1.07){
        if(team===1)cols.setXYZ(i,b*.046,Math.min(1,b*3.4),b*1.82);
        else cols.setXYZ(i,Math.min(.99,b*4.2),b*.37,b*.13);
      }
      else if(r>g*1.47&&g>b*1.25)cols.setXYZ(i,r*.34,g*.21,b*.28);
    }
    uniforms.set(team,rival.geometry);
    }else rival.geometry=uniforms.get(team);
    const bones=Object.fromEntries(rival.skeleton.bones.map(j=>[j.name,j]));
    clone.name=team===1?'青队 · 队友':'橙队 · 对手';clone.visible=false;stage.add(clone);
    return {model:clone,show(actor,ground){
       clone.visible=true;clone.position.set(actor.x,ground+.012,-actor.y);clone.rotation.y=-actor.yaw;clone.rotation.z=0;
       const v=actor.speed>0?1:0;
       const a=motion({step:actor.step,walk:v,run:v*.88,breath:Math.sin(actor.step*.43)});
       bones.Hips.position.set(neutral.x+a.shift[0],neutral.y+a.shift[1],neutral.z+a.shift[2]);
       for(const key in bones)bones[key].rotation.set(...a[key]);
    }};
 }
 const contactPass=contact(renderer,site,rig,model,joints,sunDirection);
 rig.visible=false;stage.add(rig);
 function hide(){rig.visible=false;contactPass(false)}
 function update(p,cam,w,h,requestFrame){
    const info=chase.view(p,w/h,performance.now());
    if(chase.wait)requestFrame();
    if(!info){hide();return false}
    rig.visible=true;
    model.position.set(p.x,p.ground+p.jumpHeight+.012,-p.y);
    model.rotation.y=-chase.heading;
    model.rotation.z=p.bike?-.096*chase.roll:0;
    bike.model.visible=p.bike;
    if(p.bike)bike.update(p);
    const state=p.bike?bikePose(p.pedal,chase.roll):chase.pose(p);
    const d=state.shift;
    joints.Hips.position.set(neutral.x+d[0],neutral.y+d[1],neutral.z+d[2]);
    for(const key in joints)joints[key].rotation.set(...state[key]);
    cam.position.set(info.x,info.y,info.z);
    cam.rotation.set(info.pitch,-p.yaw,0,'YXZ');
    cam.fov=info.fov;cam.near=.073;cam.aspect=w/h;cam.far=4950;cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[9]=info.shift;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.updateMatrixWorld();contactPass(true);
    return true;
 }
 return {makeRival,start:(p,restore)=>chase.start(p,restore),step:(p,dt)=>chase.step(p,dt),
    rest:p=>chase.rest(p),hide,update,resetCamera:()=>{chase.length=Infinity;chase.prevTime=null},
    get zoom(){return chase.zoom},set zoom(x){chase.zoom=x}};
}

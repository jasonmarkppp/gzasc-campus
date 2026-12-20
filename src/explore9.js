import * as THREE from 'three';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {pedestrian} from './pedestrian9.js';
import {nearFoliage} from './foliage.js';
import {visibility} from './visibility.js';
import {localLight} from './reflections.js';
import {createStudent} from './student.mjs';
import {groundLight} from './roadlight.js';

const clamp=THREE.MathUtils.clamp;
const turn=()=>new Promise(resolve=>requestAnimationFrame(resolve));
function decode(src){
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(src);
 let text=atob(src),out=new Uint8Array(text.length);
 for(let i=0;i<text.length;i++)out[i]=text.charCodeAt(i);
 return out;
}
import {fetchSceneAssets,readFile,assetBytes} from './assets.js';
import {MeshoptDecoder} from 'meshoptimizer/decoder';
async function picture(source) {
 const hdri=await assetBytes(document.getElementById('daylight'));
 const {data,width,height,type}=new HDRLoader().parse(hdri.buffer);
 const dome=new THREE.DataTexture(data,width,height,THREE.RGBAFormat,type);
 dome.minFilter=THREE.LinearFilter;dome.magFilter=THREE.LinearFilter;
 dome.wrapS=THREE.RepeatWrapping;dome.flipY=true;
 dome.colorSpace=THREE.LinearSRGBColorSpace;dome.needsUpdate=true;
 const s=new THREE.SphereGeometry(4700,32,28);
 const sky=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,depthTest:false,fog:false,uniforms:{daylight:{value:dome}},
  vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:'uniform sampler2D daylight;varying vec3 v;void main(){vec3 d=normalize(v);vec2 uv=vec2(atan(d.z,d.x)*.159154943+.411111111,asin(clamp(d.y,-1.,1.))*.318309886+.5); vec3 c=texture2D(daylight,uv).rgb;float y=dot(c,vec3(.21,.72,.07)); c=max(vec3(.002),mix(vec3(y),c,1.44));c=mix(vec3(.675,.76,.795),c*1.64,smoothstep(-.027,.112,d.y));gl_FragColor=vec4(c,1.); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'});
 const skyDome=new THREE.Mesh(s,sky);skyDome.renderOrder=-10;skyDome.frustumCulled=false;
 const env=new Float32Array(256*128*4),p=new THREE.Color();
 const base=new THREE.Color(0x55634f),low=new THREE.Color(0x89937a);
 const half=THREE.DataUtils.fromHalfFloat;
 // Use the same orientation as the world in Blender. Limit the sun in the
 // environment map because direct shadows come from a separate solar light.
 for(let y=0;y<128;y++){
  const v=Math.sin(((y+.5)/128-.5)*Math.PI);
  for(let x=0;x<256;x++){
   const ix=Math.floor(((x+.5)/256+1-32/360)%1*width),iy=Math.floor((1-(y+.5)/128)*height);
   const t=(iy*width+ix)*4;
   p.setRGB(Math.min(4.1,half(data[t])),Math.min(4.1,half(data[t+1])),Math.min(4.1,half(data[t+2]))).multiplyScalar(2.1);
   if(v<0)p.lerp(low.clone().lerp(base,-v),Math.min(1.,-v*12.));
   env.set([p.r,p.g,p.b,1],(y*256+x)*4);
  }
 }
 const light=new THREE.DataTexture(env,256,128,THREE.RGBAFormat,THREE.FloatType);
 light.mapping=THREE.EquirectangularReflectionMapping;light.needsUpdate=true;
 source.environment=light;source.environmentIntensity=.425;
 source.add(skyDome);source.fog=new THREE.Fog(0xd2dde0,340,2130);
 const hemi=new THREE.HemisphereLight(0xe8f2ff,0xcdc7b5,1.42);
 const sun=new THREE.DirectionalLight(0xfff1db,2.72);
 sun.position.set(.301,.598,.743);
 source.add(hemi,sun,sun.target);
 return {skyDome,sun};
}
async function prepareTextures(scene){
 const sources=new Map();
 scene.traverse(o=>{
  if(!o.isMesh)return;
  const mat=o.material;
  for(const tex of [mat.map,mat.roughnessMap,mat.aoMap]){
   if(!tex?.source?.data?.width)continue;
   tex.anisotropy=4;
   if(!sources.has(tex.source))sources.set(tex.source,{tex,plant:mat.isMeshBasicMaterial});
  }
 });
 const small=(navigator.deviceMemory||8)<=4;
 for(const [source,record]of sources){
  const old=source.data;
  const dim=small?(record.plant?2048:1024):(record.plant?4096:2048);
  if(!globalThis.createImageBitmap||old.width<=dim)continue;
  try{
   const fresh=await createImageBitmap(old,{resizeWidth:dim,resizeHeight:Math.round(old.height*dim/old.width),resizeQuality:'high',premultiplyAlpha:'none',colorSpaceConversion:'none'});
   source.data=fresh;record.tex.needsUpdate=true;
  }catch{}
 }
}
function currentCamera(view){
 let camera=new THREE.PerspectiveCamera(view.fov,16/9,.23,5200);
 camera.position.fromArray(view.eye);
 const target=new THREE.Vector3().fromArray(view.aim);
 camera.lookAt(target);camera.updateMatrixWorld();
 return {camera,target};
}
// Surface detail is evaluated in metres in the model, so it holds its size
// while orbiting, walking or capturing a UHD image. The footprint of a pixel
// cancels small features at distance, avoiding shimmer in a moving camera.
function surfaceFinish(m){
 if(m.userData.groundPass)return;
 const kind=/塑胶/.test(m.name)?'rubber':/水面/.test(m.name)?'water':/沥青/.test(m.name)?'road':
    /广场铺地/.test(m.name)?'stone':/陶板/.test(m.name)?'wall':null;
 if(!kind)return;
 m.userData.groundPass=kind;
 m.customProgramCacheKey=()=>'campusFinishV3-'+kind;
 m.onBeforeCompile=shader=>{
   const vary='varying vec3 vCampusPos;\n';
   shader.vertexShader=vary+shader.vertexShader.replace('#include <project_vertex>',
     'vCampusPos=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
   const noise=`
   float surfaceHash(vec2 p){
     vec3 f=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
     f+=dot(f,f.yzx+19.19);
     return fract((f.x+f.y)*f.z);
   }
   float campusGrain(vec2 p,float scale){
     vec2 cell=p*scale;
     float fade=1.-smoothstep(.17,1.9,max(fwidth(cell.x),fwidth(cell.y)));
     return fade*(surfaceHash(floor(cell))-.5);
   }
   float cellNoise(vec2 p){
     vec2 cell=floor(p),f=fract(p);f=f*f*(3.-2.*f);
     return mix(mix(surfaceHash(cell),surfaceHash(cell+vec2(1.,0.)),f.x),
                mix(surfaceHash(cell+vec2(0.,1.)),surfaceHash(cell+vec2(1.)),f.x),f.y);
   }`;
   shader.fragmentShader=vary+noise+'\n'+shader.fragmentShader;
   const code={
     road:`vec2 street=vCampusPos.xz;
       float roadVariation=cellNoise(street*.54+cellNoise(street*1.23)*.36)-.5;
       float aggregate=campusGrain(street,89.)*.27+campusGrain(street,213.)*.31;
       float chips=smoothstep(.763,.94,cellNoise(street*45.))*(1.-smoothstep(.009,.026,length(fwidth(street))));
       diffuseColor.rgb*=vec3(.99,1.,1.012)*(1.+roadVariation*.13+aggregate+.31*chips);`,
     rubber:`vec2 pSport=vCampusPos.xz;
       float wear=campusGrain(pSport,137.)*.43+campusGrain(pSport,41.7)*.137+campusGrain(pSport,5.81)*.028;
       diffuseColor.rgb*=1.+wear;`,
     stone:`vec2 pStone=vCampusPos.xz;
       float dust=campusGrain(pStone,122.)*.198+campusGrain(pStone,16.)*.049;
       float patina=cellNoise(pStone*1.92)*.062+cellNoise(pStone*6.81)*.032;
       diffuseColor.rgb*=.905+dust+patina;`,
     wall:`vec2 pWall=vec2(vCampusPos.x+.843*vCampusPos.z,vCampusPos.y);
       diffuseColor.rgb*=1.+campusGrain(pWall*vec2(1.,.12),6.25)*.019+campusGrain(pWall,83.)*.108;`,
     water:`vec2 pLake=vCampusPos.xz;
       vec2 current=mat2(.873,.488,-.488,.873)*pLake;
       float drift=cellNoise(current*vec2(.24,.63));
       vec2 rippled=current*vec2(1.98,6.52)+drift*1.47;
       float broad=cellNoise(current*vec2(.76,2.8)+drift);
       float wave=cellNoise(rippled+2.96*broad)-.5;
       float wave2=cellNoise(mat2(.86,.514,-.514,.86)*rippled*1.511+drift*1.82)-.5;
       diffuseColor.rgb*=vec3(.81,.946,.971)*(1.+wave*.096+wave2*.058+campusGrain(pLake,29.)*.093);`
   }[kind];
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+code);
   if(kind==='water')shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
     vec3 ripple=vec3(.038*wave2+.019*(drift-.5),0.,.061*wave+.021*wave2);
     normal=normalize(normal+mat3(viewMatrix)*ripple*(1.-smoothstep(.041,.435,length(fwidth(pLake)))));
   `);
 };
}
async function init({canvas,report,onZoom,onError,onPick,onHeading}){
 const context=canvas.getContext('webgl2',{alpha:false,preserveDrawingBuffer:false,antialias:true,powerPreference:'high-performance'});
 if(!context)throw Error('浏览器没有启用 WebGL 2。可先查看 4K 图册或短片。');
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();onError('显存不足或显示中断。您仍可查看图册和总平图，重新打开页面可恢复三维浏览。')});
 const renderer=new THREE.WebGLRenderer({canvas,context,alpha:false,antialias:true,powerPreference:'high-performance'});
 renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.toneMapping=THREE.ACESFilmicToneMapping;
 renderer.toneMappingExposure=1.035;renderer.setPixelRatio(1);
 const stage=new THREE.Scene();
 await fetchSceneAssets(report);
 const {skyDome:sphere,sun}=await picture(stage);
 const lowPower=(navigator.deviceMemory||8)<=4;
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 renderer.shadowMap.autoUpdate=false;
 sun.castShadow=true;
 const shadowPx=Math.min(renderer.capabilities.maxTextureSize,lowPower?1536:3072);
 sun.shadow.mapSize.set(shadowPx,shadowPx);sun.shadow.intensity=.86;
 sun.shadow.bias=-.000092;sun.shadow.normalBias=.085;
 sun.shadow.camera.near=.1;sun.shadow.camera.far=4300;
 const sunDirection=new THREE.Vector3(.301,.598,.743).normalize();
 let shadowReady=false,shadowRadius=0;
 function shadowSetup(eye,target,dist,force){
  const half=Math.max(135,Math.min(1270,dist*1.02+71));
  if(!force&&shadowReady&&half>shadowRadius*.62&&half<shadowRadius*1.47&&target.distanceTo(sun.target.position)<shadowRadius*.42)return;
  shadowReady=true;shadowRadius=half;
  const ch=sun.shadow.camera;
  ch.left=-half;ch.right=half;ch.bottom=-half;ch.top=half;
  ch.updateProjectionMatrix();
  sun.target.position.copy(target);
  sun.target.position.y=clamp(sun.target.position.y,3,85);
  sun.position.copy(sun.target.position).addScaledVector(sunDirection,1880);
  sun.shadow.normalBias=clamp(.72*half/shadowPx,.037,.27);
  sun.target.updateMatrixWorld();sun.updateMatrixWorld();renderer.shadowMap.needsUpdate=true;
 }
 let bytes=await readFile(report);
 report('载入建筑、道路与植被');await turn();
 let package3d=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes,'');bytes=null;
 const site=package3d.scene;
 const reflectNear=await localLight(assetBytes);
 const elements=[];
 const picking=[],ray=new THREE.Raycaster(),lookDir=new THREE.Vector3();
 let total=0;
 site.traverse(obj=>{
  if(obj.isInstancedMesh){elements.push(obj);total+=obj.count}
  if(obj.isMesh){
   const m=obj.material;
   if(!obj.isInstancedMesh){
    surfaceFinish(m);
    reflectNear(m);
    let id,ptr=obj;
    while(ptr&&!id){
      id=ptr.userData?.code;
      if(!id&&/田径场/.test(ptr.name))id=17;
      if(!id&&/科技广场/.test(ptr.name)&&!/连廊/.test(ptr.name))id=5;
      ptr=ptr.parent;
    }
    if(id){
     obj.userData.campusKey=String(id).padStart(2,'0');
     if(!obj.geometry.boundingBox)obj.geometry.computeBoundingBox();
     picking.push(obj);
    }
   }
   obj.castShadow=!/沥青|水面|铺地|草坪|近山地表/.test(m.name);
   obj.receiveShadow=!m.isMeshBasicMaterial;
   if(m.isMeshBasicMaterial&&m.alphaTest>0){
    m.alphaToCoverage=true;m.alphaTest=.31;
    if(!m.userData.calibrated){
     m.userData.calibrated=true;
     m.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',[
       '#include <color_fragment>',
       'float luma=dot(diffuseColor.rgb,vec3(.213,.715,.072));',
       'diffuseColor.rgb=mix(vec3(luma),diffuseColor.rgb,.78)*vec3(.84,.76,.81);'
      ].join('\n'));
     };
    }
   }
  }
 });
 if(total!==Number(document.querySelector('meta[name=model-instances]').content)||package3d.cameras.length!==26)throw Error('校区模型读取不完整。请从完整交付包中打开。');
 package3d=null;
 report('准备材质与光照');await turn();
 await prepareTextures(site);
 report('载入草地、铺砖和路面细节');
 await groundLight(site,assetBytes,lowPower);
 stage.add(site);stage.updateMatrixWorld(true);
 site.traverse(o=>{o.matrixAutoUpdate=false;o.matrixWorldAutoUpdate=false});
 let camera=new THREE.PerspectiveCamera(),controls,landmark=null,nominal=1,active=false,updating=false,walkKey=null;
 let w=880,h=495,pixels=1,lastDrag=0,requested=0,settleTimer=null;
 const meter=document.getElementById('frameMeter'),meterOpt=document.getElementById('showMeter'),qualityOpt=document.getElementById('motionQuality');
 let quality='auto',lastFrame=0,interval=0,nFrames=0;
 try{
   const value=localStorage.getItem('gzasc.fps.quality');
   if(['auto','fine','lite'].includes(value))quality=value;
   meterOpt.checked=localStorage.getItem('gzasc.fps.display')==='1';
 }catch{}
 meter.hidden=!meterOpt.checked;qualityOpt.value=quality;
 meterOpt.onchange=()=>{
   meter.hidden=!meterOpt.checked;
   try{localStorage.setItem('gzasc.fps.display',meterOpt.checked?'1':'0')}catch{}
 };
 qualityOpt.onchange=()=>{
   quality=qualityOpt.value;
   try{localStorage.setItem('gzasc.fps.quality',quality)}catch{}
 };
 function record(moving){
   const stamp=performance.now(),delta=stamp-lastFrame;lastFrame=stamp;
   if(!moving||!walkKey||delta>520){interval=0;nFrames=0;return}
   interval+=delta;nFrames++;
   if(interval>=640&&nFrames>=4){
      const fps=1000*nFrames/interval;
      if(!meter.hidden)meter.textContent=Math.round(fps)+' FPS　'+canvas.width+' × '+canvas.height+'　'+Math.round(renderer.info.render.triangles/1e4)+' 万面';
      interval=nFrames=0;
   }
 }
 let clickPt=null;
 canvas.addEventListener('pointerdown',event=>{
   if(event.button!==0||!event.isPrimary||!active||walkKey){clickPt=null;return}
   clickPt=[event.clientX,event.clientY,event.pointerId,performance.now()];
 });
 canvas.addEventListener('pointercancel',()=>{clickPt=null});
 canvas.addEventListener('pointermove',event=>{
   if(clickPt&&Math.hypot(event.clientX-clickPt[0],event.clientY-clickPt[1])>5)clickPt=null;
 });
 canvas.addEventListener('pointerup',event=>{
   const click=clickPt;clickPt=null;
   if(!click||click[2]!==event.pointerId||walkKey||!active||performance.now()-click[3]>510)return;
   if(Math.hypot(event.clientX-click[0],event.clientY-click[1])>5)return;
   const box=canvas.getBoundingClientRect();
   ray.setFromCamera({x:2*(event.clientX-box.left)/box.width-1,y:1-2*(event.clientY-box.top)/box.height},camera);
   const pick=ray.intersectObjects(picking,false)[0];
   onPick(pick?.object.userData.campusKey||null);
 });
 const fast=[];
 for(const obj of elements){
  const m=obj.material;
  if(m.name.startsWith('车辆')||/bike|fern|park|verge|grass|azalea/.test(obj.name))fast.push(obj);
 }
 const inProgress=()=>{
  if(!active||updating)return;
  lastDrag=performance.now();schedule();
  clearTimeout(settleTimer);
  settleTimer=setTimeout(()=>{if(active)draw(false)},170);
 };
 report('准备校园向导与跟随镜头');
 const avatar=await createStudent({renderer,stage,site,assetBytes,sunDirection});
 report('准备室外步行地面');
 const walker=await pedestrian({stage,canvas,decode,assetBytes,inProgress,onZoom,avatar});
 report('整理建筑和地形细节');await turn();
 const selectLod=visibility(site);
 report('载入近景枝叶与树干');
 const detail=await nearFoliage(stage,elements,assetBytes,lowPower);
 const vehicleTiles=[],centre=new THREE.Vector3();
 // Cars share a campus-wide instancing group. Cull the far end of the campus
 // while walking without changing either the orbit view or the saved GLB.
 for(const mesh of elements){
   const vehicle=mesh.material.name.startsWith('车辆');
   if(!vehicle&&!/路灯及街具/.test(mesh.material.name))continue;
   mesh.computeBoundingSphere();
   const base=mesh.instanceMatrix.array.slice(),points=[];
   for(let i=0;i<mesh.count;i++){
     centre.fromArray(base,i*16+12).applyMatrix4(mesh.matrixWorld);
     points.push([centre.x,centre.z]);
   }
   vehicleTiles.push({mesh,base,points,vehicle});
 }
 let carKey='';
 function sortCars(motion){
   const pos=camera.position;
   const key=walkKey?[Math.floor(pos.x/24),Math.floor(pos.z/24),motion].join(':'):'orbit';
   if(key===carKey)return;
   carKey=key;
   for(const {mesh,base,points,vehicle}of vehicleTiles){
      const arr=mesh.instanceMatrix.array;
      if(!walkKey){arr.set(base);mesh.count=points.length}
      else{
        let n=0;
        const radius=motion?(vehicle?145:231):585;
        for(let i=0;i<points.length;i++){
          const [x,z]=points[i];
          if((pos.x-x)**2+(pos.z-z)**2>radius*radius)continue;
          arr.set(base.subarray(16*i,16*i+16),16*n++);
        }
        mesh.count=n;
      }
      mesh.instanceMatrix.needsUpdate=true;
   }
 }
 function schedule(){
  if(requested||!active)return;
  requested=requestAnimationFrame(()=>{requested=0;if(active)draw(performance.now()-lastDrag<150)});
 }
 function updateCamera(){
  if(walkKey){walker.update(camera,w,h,sphere,stage);return}
  const d=camera.position.distanceTo(controls.target);
  const pos=camera.position;
  const x=pos.x,y=-pos.z,s=clamp((120-x)/730,0,1),t=clamp((y-20)/160,0,1);
  const minH=.0145*(y+320)+3.5*s*s*(3-2*s)+.002*Math.max(-800-x,0)+t*t*(3-2*t)+.85;
  if(pos.y<minH){pos.y=minH;camera.lookAt(controls.target)}
  sphere.position.copy(pos);sphere.updateMatrixWorld();
  stage.fog.near=145+.69*d;stage.fog.far=1580+d*1.22;
  camera.aspect=w/h;
  // Preserve the vertical angle when extending a preset to a wide viewport.
  // On portrait screens retain its horizontal field until it becomes too steep.
  const retain=Math.min(3.35,Math.max(1,(16/9)/camera.aspect));
  camera.fov=Math.min(88,THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(landmark.fov)*.5)*retain)));
  camera.near=clamp(d*.008,.14,4);camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[9]=2*landmark.shift*(16/9)/retain;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  onZoom(nominal/d,d<=controls.minDistance+.01,d>=controls.maxDistance-.01);
 }
 function draw(moving){
  if(!active||!landmark)return;
  const movingRatio=walkKey?(quality==='fine'?1.14:quality==='lite'?.6:.79):.70;
  const ratio=moving?Math.min(pixels,movingRatio):pixels;
  const sw=Math.max(16,Math.round(w*ratio)),sh=Math.max(9,Math.round(h*ratio));
  if(canvas.width!==sw||canvas.height!==sh)renderer.setSize(sw,sh,false);
  for(const m of fast)m.visible=!!walkKey||!moving;
  updateCamera();
  camera.getWorldDirection(lookDir);
  if(!walkKey)onHeading(THREE.MathUtils.radToDeg(Math.atan2(lookDir.x,-lookDir.z)));
  const cameraMotion=moving&&!!walkKey;
  const changed=detail(camera.position,false,cameraMotion?quality:'',camera,lookDir);
  if(changed&&!cameraMotion)renderer.shadowMap.needsUpdate=true;
  sortCars(moving);
  if(walkKey){
    if(!moving||!shadowReady||camera.position.distanceTo(sun.target.position)>86)
      shadowSetup(camera.position,camera.position,8,false);
  }else if(!moving)shadowSetup(camera.position,controls.target,camera.position.distanceTo(controls.target),false);
  selectLod(camera,cameraMotion?quality:'',renderer.shadowMap.needsUpdate,sh);
  renderer.render(stage,camera);
  record(moving);
 }
 function fit(restore=false){
  if(!landmark)return;
  updating=true;
  clearTimeout(settleTimer);lastDrag=-999;
  controls?.dispose();controls=null;
  if(walkKey){
    walker.point(walkKey,restore===true);shadowReady=false;updating=false;draw(false);return;
  }
  const v=currentCamera(landmark);camera=v.camera;
  controls=new OrbitControls(camera,canvas);controls.target.copy(v.target);
  nominal=Math.max(1.,v.target.distanceTo(camera.position));
  controls.minPolarAngle=.015;controls.maxPolarAngle=1.77;
  controls.minDistance=2.25;controls.maxDistance=Math.max(nominal*1.45,1790);
  controls.enableDamping=false;controls.rotateSpeed=.64;controls.panSpeed=.84;
  controls.zoomSpeed=1.06;controls.screenSpacePanning=true;
  controls.update();controls.addEventListener('change',inProgress);controls.addEventListener('end',()=>{if(active)schedule()});
  shadowReady=false;updating=false;draw(false);
 }
 function resize(fitW,render=true){
  w=Math.max(2,canvas.parentElement?.clientWidth||Math.floor(fitW));
  h=Math.max(2,canvas.parentElement?.clientHeight||Math.round(w*9/16));
  canvas.style.width=w+'px';canvas.style.height=h+'px';
  pixels=Math.min(1.75,Math.max(lowPower?1:1.42,window.devicePixelRatio||1),Math.sqrt((lowPower?1680000:4560000)/(w*h)),3840/Math.max(w,h));
  if(active&&render)draw(false);
 }
 function setView(cam,fitW,key=null){
   if(!key&&walkKey)walker.close();
   walkKey=key;active=true;landmark=cam;resize(fitW,false);fit(true);
 }
 function dolly(factor){
  if(!active)return;
  if(walkKey){walker.dolly(factor);return}
  const v=camera.position.clone().sub(controls.target);
  const dist=clamp(v.length()/factor,controls.minDistance,controls.maxDistance);
  camera.position.copy(controls.target).add(v.setLength(dist));controls.update();inProgress();
 }
 function close(){
  active=false;clearTimeout(settleTimer);controls?.dispose();controls=null;walkKey=null;walker.close();
  if(requested)cancelAnimationFrame(requested);requested=0;
 }
 async function capture(){
   if(!active||!landmark||context.isContextLost())throw Error('无法使用当前三维视图。');
   if(context.getParameter(context.MAX_RENDERBUFFER_SIZE)<3840)throw Error('当前设备可用的画布尺寸不足 4K。');
   clearTimeout(settleTimer);lastDrag=-999;
   if(requested){cancelAnimationFrame(requested);requested=0}
   try{
     // Draw the very same scene from the chosen pose into a full UHD buffer.
     // Crop the projection, not the pixels. The source need not be a 4K screen.
     draw(false);
     const shot=camera.clone();
     if(detail(camera.position,true))renderer.shadowMap.needsUpdate=true;
     // Keep the full body in the frame even on a portrait display.
     if(walkKey&&walker.third){
       const shift=shot.projectionMatrix.elements[9];
       shot.aspect=16/9;shot.updateProjectionMatrix();shot.projectionMatrix.elements[9]=shift;
     }else{
       const xRatio=Math.max(1,camera.aspect/(16/9)),yRatio=Math.max(1,(16/9)/camera.aspect);
       for(const idx of [0,4,8,12])shot.projectionMatrix.elements[idx]*=xRatio;
       for(const idx of [1,5,9,13])shot.projectionMatrix.elements[idx]*=yRatio;
     }
     shot.projectionMatrixInverse.copy(shot.projectionMatrix).invert();
     renderer.setSize(3840,2160,false);
     renderer.render(stage,shot);
     if(context.drawingBufferWidth!==3840||context.drawingBufferHeight!==2160)throw Error('显存不足，无法导出完整 4K 图片。');
     const out=await new Promise((yes,no)=>canvas.toBlob(blob=>blob&&blob.size>12000?yes(blob):no(Error('导出视图失败，请返回三维画面重试。')),'image/jpeg',.982));
     return out;
   }finally{if(active&&!context.isContextLost())draw(false)}
 }
 return {fit,setView,resize,dolly,close,beginActivity:walker.beginActivity,releaseKeys:walker.clear,pause:walker.pause,capture,
    freeze:walker.freeze,thaw:walker.thaw,get third(){return walker.third}};
}
window.startCampus=init;

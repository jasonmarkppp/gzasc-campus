// Shared avatar and first-person controller. Blender (X,Y,Z) -> Three (X,Z,-Y).
import {Body,terrain,clamp,deg,stickMotion} from './body.mjs';
import {gameHUD} from './hud.mjs';
import {navigatorFor} from './routes.mjs';
import {soundscape} from './sound.mjs';
import {Trail} from './trail.mjs';
import {activities} from './activities.mjs';
import {rules,readProgress,squadRule} from './missions.mjs';
import {matchesPlace} from './places.mjs';
window.CampusModes={rules,readProgress,squadRule,matchesPlace};
const byId=id=>document.getElementById(id);
export async function pedestrian({stage,canvas,decode,assetBytes,inProgress,onZoom,avatar=null}){
 const spec=JSON.parse(byId('walking-table').textContent);
 async function unzip(id){
   const bytes=await assetBytes(byId(id));
   const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
   return new Response(stream).arrayBuffer();
 }
 const [fine,cover,ways]=await Promise.all(['walking-height','floorTypes','pathData'].map(unzip));
 const land=terrain(spec,new Uint16Array(fine),new Uint8Array(cover));
 const nav=navigatorFor(spec,land,new Uint8Array(ways)),sound=soundscape();
 const player=new Body(land,sound.step);
 const trail=new Trail(nav,spec.landmarks);
 const hud=gameHUD({player,spec,nav,sound,decode});
 const menu=hud.menu,css=document.body.classList;
 let third=!!avatar&&globalThis.location?.hash!=='#fps',frozen=false;
 const inputType=matchMedia('(pointer:coarse)');let touch=inputType.matches;
 inputType.addEventListener?.('change',e=>{touch=e.matches;byId('fieldNotice').hidden=true;if(station)hint(touch||hasMoved)});
 const valid=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',
    'ShiftLeft','ShiftRight','ControlLeft','ControlRight','KeyX','Space','Escape','KeyE','KeyH','Tab','KeyL','KeyV','KeyQ','KeyB','Digit1','Digit2','Digit3','Numpad1','Numpad2','Numpad3']);
 const continuous=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',
       'ShiftLeft','ShiftRight','ControlLeft','ControlRight','KeyX']);
 let station='',paused=false,frame=0,lastTime=0,drag=null,locked=false,wantsLock=false,saved=null;
 let hasMoved=false,hideHint=0,lastUnlock=-1e5,failedLock=false;
 let follow=false,mouse=null,edgeX=0,edgeY=0,pending=0;
 const down=new Set(),pointers=new Map(),steppers=Array.from(document.querySelectorAll('[data-step]'));
 const stick=byId('joystick'),knob=stick.querySelector('b');
 let analog={side:0,forward:0,run:false,id:null};
 const pressed=k=>{if(down.has(k))return true;for(const code of pointers.values())if(code===k)return true;return false};
 function paint(){
    for(const key of steppers)key.classList.toggle('keyOn',pressed(key.dataset.step));
 }
 function resetAnalog(){
    analog={side:0,forward:0,run:false,id:null};knob.style.transform='';stick.classList.remove('sprint');
 }
 function clean(){
    if(trail.key){trail.stop();hud.markTrail(false)}
    cancelAnimationFrame(frame);frame=lastTime=0;drag=null;down.clear();pointers.clear();resetAnalog();paint();
    player.stop();avatar?.rest(player);mouse=null;edgeX=edgeY=0;
 }
 function hint(hide=false){
    const node=byId('lookHint');
    clearTimeout(hideHint);node.hidden=hide||locked||follow||touch||!station;
    if(node.hidden)return;
    byId('lookHelp').textContent=failedLock?'点击跟随鼠标 · 拖动转向':third?'拖动环顾 · 点击画面控制方向':'点击画面进入第一人称控制';
    if(hasMoved||failedLock)hideHint=setTimeout(()=>{node.hidden=true},4000);
 }
 function ended(){
    clearTimeout(pending);locked=follow=wantsLock=false;mouse=null;edgeX=edgeY=0;
    css.remove('fpsPlay','hudOff','fpsFollow');
 }
 function unlock(){
    const was=document.pointerLockElement===canvas;
    ended();
    if(was&&document.exitPointerLock)try{document.exitPointerLock()}catch{}
 }
 function release(){
    clean();unlock();hint();
 }
 function freeze(){
    if(!station)return;
    frozen=true;cancelAnimationFrame(frame);frame=lastTime=0;
    down.clear();pointers.clear();resetAnalog();paint();drag=null;unlock();hint(true);
 }
 function thaw(){
    if(!frozen)return;
    frozen=false;clean();
    if(station&&!paused){
       hint(hasMoved);
       if(!document.querySelector('dialog[open]')&&(!player.grounded||player.duck||game.timed))wake();
       inProgress();
    }
 }
 function pause(){
    if(!station||paused||frozen||document.querySelector('dialog[open]'))return;
    paused=true;clean();unlock();hud.openMenu();
 }
 function resume(acquire=false){
    if(!station)return;
    paused=false;if(menu.open)menu.close();sound.begin();
    if(acquire&&!touch&&!game.active)lock();else hint(hasMoved);
    canvas.focus?.({preventScroll:true});
    if(!player.grounded||player.duck||game.timed)wake();
    inProgress();
 }
 function fail(){
    if(!station||locked||paused||!wantsLock)return;
    // Embedded WebViews sometimes deny Pointer Lock even on a user click.
    // Track single-pointer motion, and extend the turn while near the edge.
    failedLock=true;wantsLock=false;follow=true;mouse=null;
    clearTimeout(pending);canvas.focus?.({preventScroll:true});css.add('fpsPlay','fpsFollow');hint(true);
    hud.message('鼠标跟随已开启 · 靠近边缘持续转头 · 单击退出',3250);inProgress();
 }
 function lock(){
    if(!station||locked||follow||wantsLock||paused||touch||document.querySelector('dialog[open]'))return;
    sound.begin();wantsLock=true;
    try{
       if(!canvas.requestPointerLock){fail();return}
       const op=canvas.requestPointerLock();
       if(op?.catch)op.catch(fail);
       pending=setTimeout(()=>{if(wantsLock&&document.pointerLockElement!==canvas)fail()},1200);
    }catch{fail()}
 }
 document.addEventListener('pointerlockerror',fail);
 document.addEventListener('pointerlockchange',()=>{
    if(document.pointerLockElement===canvas){
       if(!station||paused||(!wantsLock&&!follow)){unlock();return}
       clearTimeout(pending);css.remove('fpsFollow');locked=true;follow=false;failedLock=false;wantsLock=false;drag=null;mouse=null;edgeX=edgeY=0;
       css.add('fpsPlay');hint(true);hud.message('');
       inProgress();return;
    }
    const lost=locked;
    ended();lastUnlock=performance.now();
    if(lost&&station&&!paused&&!document.querySelector('dialog[open]'))pause();
 });
 document.addEventListener('mousemove',e=>{
    if(follow&&station&&!paused){
       const x=e.clientX,y=e.clientY,w=canvas.clientWidth,h=canvas.clientHeight;
       const edge=(v,b)=>Math.sign(v)*Math.pow(clamp((Math.abs(v)-b)/(1-b),0,1),1.48);
       const prevX=edgeX,prevY=edgeY;
       edgeX=edge(2*x/w-1,.79);edgeY=edge(2*y/h-1,.86);
       if(mouse){
         const k=hud.sensitivity*clamp(2.64/w,.0018,.004);
         let dx=x-mouse.x,dy=y-mouse.y;
         if(Math.abs(dx)<w*.46&&Math.abs(dy)<h*.5){
           if(prevX*dx<0)dx*=.28;
           if(prevY*dy<0)dy*=.28;
           if(dx||dy)trail.look(player.elapsed);
           player.look(dx*k,-dy*k);inProgress();
         }
       }
       mouse={x,y};if(edgeX||edgeY)wake();return;
    }
    if(!station||!locked||paused||document.pointerLockElement!==canvas)return;
    const k=.00212*hud.sensitivity;
    const dx=e.movementX||0,dy=e.movementY||0;
    if(Math.abs(dx)>3200||Math.abs(dy)>2700)return;
    if(dx||dy){trail.look(player.elapsed);player.look(dx*k,-dy*k);inProgress()}
 });
 canvas.addEventListener('pointerleave',()=>{if(follow){mouse=null;edgeX=edgeY=0}});
 function actions(){
    return {
      forward:Number(pressed('KeyW')||pressed('ArrowUp'))-Number(pressed('KeyS')||pressed('ArrowDown'))+analog.forward,
      side:Number(pressed('KeyD'))-Number(pressed('KeyA'))+analog.side,
      spin:Number(pressed('ArrowRight'))-Number(pressed('ArrowLeft')),
      run:pressed('ShiftLeft')||pressed('ShiftRight')||analog.run,
      crouch:pressed('ControlLeft')||pressed('ControlRight')||pressed('KeyX')
    };
 }
 function endTrail(notice=''){
    trail.stop();hud.markTrail(false);
    if(notice)hud.message(notice,1660);
 }
 function toggleTrail(){
    if(!station||paused||frozen)return;
    if(trail.key){endTrail('已恢复手动移动');wake();return}
    const goal=game.active?game.session.key:hud.goal;
    if(!goal){hud.message('按 Esc 可查看打卡路线');return}
    if(game.active?game.session.near(player):goal===hud.near){hud.message('已经到达，按 E 互动');return}
    if(!trail.begin(player,goal)){
      hud.message(trail.reason==='here'?'已经到达，按 E 打卡':'此处暂时没有可用路线，请移到路面再试');return;
    }
    sound.begin();hud.markTrail(true);
    hud.message('前往'+spec.landmarks[goal].name+' · 手动移动即可接管',2450);
    hint(true);wake();
 }
 function followPath(input,dt){
    if(!trail.key)return input;
    if((game.active?game.session.key:hud.goal)!==trail.key){endTrail();return input}
    if(edgeX||edgeY)trail.look(player.elapsed);
    // Split long frames for precise steering, even on slow graphics hardware.
    const actual=trail.drive(player,input,dt);
    if(!trail.key){
       const reason=trail.reason;
       endTrail(reason==='blocked'||reason==='unreachable'?'前方暂时无法通过，请手动绕行':'');
    }
    return actual;
 }
 function tick(stamp){
    frame=0;
    if(!station||paused||frozen||game.done)return;
    if(document.hidden||document.querySelector('dialog[open]')){clean();return}
    const wallDT=Math.max(.001,(stamp-lastTime)/1000);
    const dt=Math.min(wallDT,game.timed?.35:.15);lastTime=stamp;
    const edge=follow&&(edgeX||edgeY);
    if(edge)player.look(edgeX*dt*2.47*hud.sensitivity,-edgeY*dt*1.2*hud.sensitivity);
    let next=false;
    const input=actions(),n=game.timed||trail.key?Math.ceil(dt/.02):1;
    if(game.timed&&wallDT>dt){
       // Keep the match clock and the opponent in sync across long frames.
       let extra=Math.min(wallDT-dt,64);
       while(extra>1e-6&&!game.done){const t=Math.min(.02,extra);game.step(t);extra-=t}
    }
    for(let i=0;i<n&&!game.done;i++){
      const filtered=game.controls(followPath(input,dt/n),dt/n);
      next=player.update(dt/n,filtered);game.step(dt/n);
    }
    if(game.done){inProgress();return}
    const pose=avatar?.step(player,dt);
    if(!hasMoved&&player.walked>.28){hasMoved=true;hint(true);byId('fieldNotice').hidden=true}
    inProgress();
    if((next||edge||pose||trail.key||game.timed)&&!frame)frame=requestAnimationFrame(tick);
 }
 function wake(){
    if(!station||frame||paused||frozen)return;
    lastTime=performance.now();
    frame=requestAnimationFrame(tick);
 }
 function downEvent(code){
    if(code==='Space')game.special();
    else if(code==='KeyQ')game.toggleAssist();
    else if(code==='KeyE')game.act();
    else if(code==='KeyB')game.setBike(!player.bike);
    else if(/^(?:Digit|Numpad)[123]$/.test(code))game.choose(Number(code.at(-1))-1);
    else if(code==='KeyV')changePerspective();
    else if(code==='Tab')hud.toggleMap();
    else if(code==='KeyH'){
       css.toggle('hudOff');inProgress();
    }else if(code==='KeyL')lock();
    else if(continuous.has(code))wake();
 }
 function key(e){
    const code=e.code;
    if(!station||!valid.has(code))return;
    if(e.type==='keyup'){
       if(down.delete(code)){
          paint();if(continuous.has(code))wake();
          if(!code.startsWith('Control'))e.preventDefault();
       }
       return;
    }
    if(e.metaKey||e.altKey||e.isComposing)return;
    if(document.querySelector('dialog[open]')||paused||frozen)return;
    if(e.ctrlKey&&!code.startsWith('Control')&&!pressed('ControlLeft')&&!pressed('ControlRight'))return;
    if(code==='Tab'&&!locked&&!follow&&!css.contains('hudOff')&&!canvas.matches?.(':focus'))return;
    if(code==='Space'&&!locked&&!follow&&e.target?.matches?.('button:focus-visible,a:focus-visible'))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(e.repeat||down.has(code))return;
    if(code==='Escape'){pause();return}
    sound.begin();down.add(code);paint();downEvent(code);
 }
 window.addEventListener('keydown',key,true);window.addEventListener('keyup',key,true);
 function blur(){
    if(frozen)return;
    if(station&&(locked||follow||css.contains('hudOff')||game.timed))pause();
    else if(station){clean();inProgress()}
 }
 window.addEventListener('blur',blur);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)blur()});
 for(const btn of steppers){
    const code=btn.dataset.step;
    btn.addEventListener('pointerdown',e=>{
       if(!station||paused||e.button!==0)return;
       e.preventDefault();sound.begin();btn.setPointerCapture(e.pointerId);
       pointers.set(e.pointerId,code);paint();downEvent(code);
    });
    const drop=e=>{if(pointers.delete(e.pointerId)){paint();wake()}};
    for(const type of ['pointerup','pointercancel','lostpointercapture'])btn.addEventListener(type,drop);
    btn.addEventListener('contextmenu',e=>e.preventDefault());
 }
 function stickUpdate(e){
    const rc=stick.getBoundingClientRect(),r=rc.width/2,dx=e.clientX-rc.left-r,dy=e.clientY-rc.top-r;
    const s=stickMotion(dx,dy,r);
    analog.forward=s.forward;analog.side=s.side;analog.run=s.run;
    knob.style.transform='translate('+s.left+'px,'+s.top+'px)';
    stick.classList.toggle('sprint',analog.run>.35);wake();
 }
 stick.addEventListener('pointerdown',e=>{
    if(!station||paused||analog.id!==null||e.button!==0)return;
    sound.begin();e.preventDefault();analog.id=e.pointerId;stick.setPointerCapture(e.pointerId);stickUpdate(e);
 });
 stick.addEventListener('pointermove',e=>{if(e.pointerId===analog.id)stickUpdate(e)});
 for(const name of ['pointercancel','pointerup','lostpointercapture'])stick.addEventListener(name,e=>{
    if(analog.id!==e.pointerId)return;resetAnalog();wake();
 });
 stick.addEventListener('contextmenu',e=>e.preventDefault());
 canvas.tabIndex=-1;
 canvas.addEventListener('pointerdown',e=>{
    if(!station||paused||frozen||e.button!==0||locked||drag)return;
    if(follow){e.preventDefault();release();hud.message('已退出鼠标跟随 · 可拖动转头',1620);inProgress();return}
    e.preventDefault();sound.begin();canvas.focus?.({preventScroll:true});
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:0,type:e.pointerType};
 });
 canvas.addEventListener('pointermove',e=>{
    if(!station||!drag||drag.id!==e.pointerId||paused||locked)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    drag.moved+=Math.hypot(dx,dy);drag.x=e.clientX;drag.y=e.clientY;
    const k=clamp(2.44/Math.max(300,canvas.clientWidth),.00215,.00575)*hud.sensitivity;
    trail.look(player.elapsed);player.look(-dx*k,dy*k);if(drag.moved>6)hint(true);inProgress();
 });
 const finishDrag=e=>{
   if(e.pointerId!==drag?.id)return;
   const prior=drag;drag=null;
   if(e.type==='pointerup'&&prior.moved<4&&prior.type!=='touch'&&!touch)lock();
 };
 for(const key of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(key,finishDrag);
 canvas.addEventListener('wheel',e=>{if(station&&!paused){e.preventDefault();dolly(Math.exp(clamp(-.00131*e.deltaY,-.4,.4))) }},{passive:false});
 function dolly(q){
   if(!station)return;
   if(third)avatar.zoom=clamp(avatar.zoom*q,.642,1.79);
   else player.zoom=clamp(player.zoom*q,.8,2.5);
   inProgress();
 }
 function syncMode(){
   if(!avatar)return;
   css.toggle('thirdPerson',third&&!!station);
   const current=third?'第三人称':'第一人称',target=third?'第一人称':'第三人称';
   byId('modeLabel').textContent=target;
   byId('changeMode').title='切换到'+target+'（V）';
   byId('changeMode').setAttribute('aria-label','切换到'+target);
   byId('activeMode').textContent=current;
   byId('modePref').checked=third;
   canvas.setAttribute('aria-label','校园'+current+'，拖动画面环顾，按 V 切换视角');
 }
 function changePerspective(){
   if(!avatar||!station||frozen)return;
   third=!third;
   if(!third)avatar.hide();else avatar.resetCamera();
   player.zoom=1;syncMode();hint(hasMoved);inProgress();
   if(!paused)hud.message(third?'第三人称 · 滚轮调节距离':'第一人称 · 滚轮调节视野',1370);
 }
 if(avatar){
   byId('changeMode').onclick=()=>{changePerspective();canvas.focus?.({preventScroll:true})};
   byId('modePref').onchange=()=>{if(third!==byId('modePref').checked)changePerspective()};
 }
 const game=activities({stage,player,avatar,spec,nav,sound,hud,control:{
   focus:()=>canvas.focus({preventScroll:true}),
   jump:()=>{if(trail.key)endTrail();player.queueJump();wake()},
   travelling:()=>!!trail.key,stopTrail:()=>{if(trail.key)endTrail()},
   trail:toggleTrail,wake:()=>{inProgress();wake()},
   finish:()=>{paused=true;clean();unlock();hint(true)},restart:beginActivity
 }});
 hud.setSession(game);
 function beginActivity(mode,options={}){
   if(!station)return;
   clean();unlock();game.clear();
   if(menu.open)menu.close();
   paused=false;frozen=false;
   // A main-menu shortcut always starts at the named stop. Orbit transitions
   // within a visit can still restore the previous walking position.
   if(mode==='free'&&spec.landmarks[options.spawn]){
     station=options.spawn;player.place(spec.landmarks[station]);
   }
   sound.begin();game.install(mode,options);avatar?.start(player,false);
   hasMoved=mode!=='free';syncMode();hud.enter();hint(hasMoved);
   clearTimeout(beginActivity.t);
   if(mode==='free'){
      const tips=byId('fieldNotice');
      tips.textContent=touch?'左手推摇杆移动 · 右手滑动转向':'WASD 移动 · 拖动转向 · B 骑车 · Esc 暂停';
      tips.hidden=false;hint(true);
      beginActivity.t=setTimeout(()=>tips.hidden=true,5300);
   }
   canvas.focus?.({preventScroll:true});inProgress();wake();
 }
 byId('pauseGame').onclick=pause;byId('tourMenu').onclick=pause;
 byId('autoWalk').onclick=()=>{toggleTrail();canvas.focus?.({preventScroll:true})};
 byId('backToGame').onclick=()=>resume(false);
 byId('continueGame').onclick=()=>resume(true);
 byId('chooseSpawn').onclick=()=>{resume(false);byId('findLive').click()};
 byId('flyAway').onclick=()=>{resume(false);byId('walkToggle').click()};
 menu.addEventListener('cancel',e=>{e.preventDefault();if(performance.now()-lastUnlock>180)resume(false)});
 menu.addEventListener('close',()=>{if(paused&&station&&!menu.open)resume(false)});
 for(const id of ['about','lookup','printView'])byId(id).addEventListener('close',()=>{
    if(station&&!paused&&(!player.grounded||player.duck))wake();
 });
 function point(code,restore=false){
   const entry=spec.landmarks[code];if(!entry)throw Error('未找到起点。');
   clean();game.clear();station=code;paused=false;
   if(menu.open)menu.close();
   player.place(entry);
   if(restore&&saved?.code===code){
      Object.assign(player,saved.pose);player.ground=land.floor(player.x,player.y);
      player.surface=land.material(player.x,player.y);
   }
   avatar?.start(player,restore&&saved?.code===code);
   saved=null;hasMoved=false;game.install('free');syncMode();hud.enter();hint();
 }
 function update(camera,w,h,sphere,stage){
   if(!third||!avatar.update(player,camera,w,h,inProgress)){
     camera.position.set(player.x,player.eye,-player.y);
     camera.rotation.set(player.pitch,-player.yaw,player.sway,'YXZ');
     camera.aspect=w/h;camera.near=.082;camera.far=4950;
     const angle=2*Math.atan(1.024/Math.min(1.78,Math.max(1.01,w/h))/player.zoom)*deg;
     camera.fov=clamp(angle+(player.bobbing?player.rush*3.1:0),19.5,92);
     camera.updateProjectionMatrix();camera.updateMatrixWorld();
   }
   sphere.position.copy(camera.position);sphere.updateMatrixWorld();
   stage.fog.near=108;stage.fog.far=1410;
   if(third)onZoom(avatar.zoom,avatar.zoom>=1.789,avatar.zoom<=.643);
   else onZoom(player.zoom,player.zoom>2.499,player.zoom<=.801);
   game.render(camera);hud.update();
 }
 function close(){
    if(station){
       const {x,y,yaw,pitch,zoom}=player;
       saved={code:station,pose:{x,y,yaw,pitch,zoom}};
    }
    station='';clean();game.clear();paused=frozen=false;unlock();hud.leave();hint(true);
    avatar?.hide();css.remove('thirdPerson');
    if(menu.open)menu.close();
 }
 return {point,beginActivity,close,dolly,update,clear:release,pause,resume,freeze,thaw,changePerspective,get third(){return third},
    get active(){return !!station},get paused(){return paused},get locked(){return locked},get following(){return follow}};
}

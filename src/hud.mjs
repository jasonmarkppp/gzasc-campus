import {clamp,deg} from './body.mjs';
import {stamps,createTour} from './routes.mjs';
const el=id=>document.getElementById(id);
const north=29/deg;
const labels=['北','东北','东','东南','南','西南','西','西北'];
const norm=a=>((a%360)+360)%360;
const compassName=a=>labels[Math.round(norm(a)/45)%8];
const put=(node,v)=>{if(node.textContent!==v)node.textContent=v};
const cleanAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const prefKey='gzasc.zq.walk.2';
const color='#9efbd2';
export function gameHUD({player,spec,nav,sound,decode}){
 const tour=createTour(nav,spec);
 const button=el('walkMap'),raster=el('walkRaster'),ctx=raster.getContext('2d',{alpha:false});
 const rose=el('compassTicks'),ticks=rose.getContext('2d');
 const mode=el('walkMode'),name=el('walkName'),warn=el('walkEdge'),image=new Image();
 const spots=spec.landmarks,places=Object.entries(spots);
 const aim=el('goalDirection'),goalName=el('goalName'),goalDist=el('goalDist');
 const check=el('checkIn'),dot=el('objective'),label=el('goalLabel'),progress=el('stampCount');
 const trailButton=el('autoWalk'),trailLabel=el('autoText');
 const stops=el('tourStops'),menu=el('gameMenu');
 const mapMarks=Array.from(el('stampTrack').children);
 const prefs={sensitivity:1,guide:true,audio:true,bob:!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches,stamps:[],chosen:''};
 try{
    const saved=JSON.parse(localStorage.getItem(prefKey));
    if(saved){
      for(const k of ['guide','audio','bob'])if(typeof saved[k]==='boolean')prefs[k]=saved[k];
      if(typeof saved.sensitivity==='number')prefs.sensitivity=clamp(saved.sensitivity,.4,2.05);
      if(Array.isArray(saved.stamps))prefs.stamps=stamps.filter(x=>saved.stamps.includes(x));
      if(stamps.includes(saved.chosen))prefs.chosen=saved.chosen;
    }
 }catch{}
 function save(){try{localStorage.setItem(prefKey,JSON.stringify(prefs))}catch{}}
 const collected=new Set(prefs.stamps),nodes=[];
 let near='',current='',active=false,expanded=false,last='',lastInfo='',tileURL='',lastBearing='',timer=0,latest='',resetTime=0,resetTimer=0;
 let stepsVisible=false,walkingRoute=false,session=null;
 function markTrail(walking){
    walkingRoute=!!walking;
    put(trailLabel,walkingRoute?'停止引路':'沿路线走');
    trailButton.setAttribute('aria-pressed',String(walkingRoute));
    trailButton.title=walkingRoute?'恢复手动移动（Q）':'沿小地图路线前往打卡地点（Q）';
    trailButton.hidden=!tour.key||(!walkingRoute&&near===tour.key);
 }
 function message(text,ms=1920,success=false){
    clearTimeout(timer);warn.classList.toggle('success',success);
    put(warn,text);warn.hidden=!text;latest=text;
    if(text)timer=setTimeout(()=>{warn.hidden=true;latest=''},ms);
 }
 function initMap(){
    if(image.src)return;
    image.onload=()=>{if(tileURL)URL.revokeObjectURL(tileURL);tileURL='';map(true)};
    const jpeg=el('mini-source');
    if(jpeg.dataset.src)image.src=jpeg.dataset.src;
    else {
      tileURL=URL.createObjectURL(new Blob([decode(el('mini-bytes').textContent)],{type:'image/webp'}));
      image.src=tileURL;
    }
 }
 function map(force=false){
   if(!active)return;
   const {x,y,yaw,zoom}=player;
   const px=raster.width,half=px*.5,span=expanded?388:148;
   const sub=session?.active;
   const state=[Math.round(x*3),Math.round(y*3),Math.round(yaw*113),zoom,tour.serial,expanded,sub?session.version():''].join('/');
   if(!force&&state===last)return;
   last=state;
   ctx.fillStyle='#1e3632';ctx.fillRect(0,0,px,px);
   if(image.complete&&image.naturalWidth){
      const per=image.naturalWidth/2020;
      ctx.drawImage(image,(x+1202-span*.5)*per,(478.125-y-span*.5)*per,span*per,span*per,0,0,px,px);
      ctx.fillStyle='rgba(5,21,21,.32)';ctx.fillRect(0,0,px,px);
   }
   const k=px/span,thin=expanded?.69:1;
   const shade=ctx.createRadialGradient(half,half,px*.26,half,half,half);
   shade.addColorStop(0,'rgba(4,17,17,0)');shade.addColorStop(1,'rgba(4,17,17,.48)');
   ctx.fillStyle=shade;ctx.fillRect(0,0,px,px);
   if(sub)session.map(ctx,half,px/span,thin);
   else if(prefs.guide&&tour.key){
     ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
     if(tour.road.length>1){
        ctx.beginPath();ctx.moveTo(half,half);
        for(let i=1;i<tour.road.length;i++){
           const [u,v]=tour.road[i];ctx.lineTo(half+(u-x)*k,half-(v-y)*k);
        }
        ctx.strokeStyle='#15392edb';ctx.lineWidth=17*thin;ctx.stroke();
        ctx.strokeStyle=color;ctx.lineWidth=10*thin;ctx.stroke();
     }
     for(const code of stamps){
       if(!expanded&&code!==tour.key)continue;
       const [u,v]=spots[code].xy,dx=(u-x)*k,dy=(y-v)*k;
       const target=tour.key===code,dist=Math.hypot(dx,dy);
       if(dist<31||(!target&&dist>half-28))continue;
       const r=Math.min(1,(half-30)/dist);
       ctx.beginPath();ctx.arc(half+dx*r,half+dy*r,target?17*thin:10,0,Math.PI*2);
       ctx.fillStyle=target?'#ffda85':collected.has(code)?color:'#fbfbf3';
       ctx.strokeStyle='#0c3027';ctx.lineWidth=6*thin;ctx.fill();ctx.stroke();
     }
     ctx.restore();
   }
   ctx.save();ctx.translate(half,half);ctx.rotate(yaw);
   const fade=ctx.createRadialGradient(0,0,8,0,0,half*.83);
   fade.addColorStop(0,'rgba(168,255,229,.82)');fade.addColorStop(1,'rgba(150,255,223,.018)');
   const angle=Math.atan(1.02/zoom);
   ctx.fillStyle=fade;ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,half*.83,-Math.PI/2-angle,-Math.PI/2+angle);ctx.closePath();ctx.fill();
   ctx.scale(thin,thin);
   ctx.beginPath();ctx.moveTo(0,-36);ctx.lineTo(24,23);ctx.lineTo(0,14);ctx.lineTo(-24,23);ctx.closePath();
   ctx.fillStyle='#eefff9';ctx.lineJoin='round';ctx.lineWidth=7;ctx.strokeStyle='#093d31';ctx.stroke();ctx.fill();ctx.restore();
   ctx.font='bold '+Math.round(41*thin)+'px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=8*thin;
   ctx.strokeStyle='#0f2422';ctx.fillStyle='white';
   const nx=half+Math.sin(north)*(half-34*thin),ny=half-Math.cos(north)*(half-34*thin);
   ctx.strokeText('N',nx,ny);ctx.fillText('N',nx,ny);
 }
 function toggleMap(){
   expanded=!expanded;button.setAttribute('aria-expanded',String(expanded));button.title=expanded?'缩小方位图':'放大方位图';map(true);
 }
 button.addEventListener('click',toggleMap);
 function heading(brg){
   const a=norm((player.yaw-north)*deg),offset=brg==null?null:cleanAngle(brg-player.yaw);
   const serial=[Math.round(a*6),offset==null?'-':Math.round(offset*240)].join('/');
   if(serial===lastBearing)return;
   lastBearing=serial;
   const w=rose.width,h=rose.height,c=.5*w;
   ticks.clearRect(0,0,w,h);ticks.textAlign='center';ticks.lineWidth=2.7;
   for(let v=Math.ceil((a-65)/5)*5;v<a+65;v+=5){
     const x=c+(v-a)*w/125,major=v%15===0,mark=v%45===0;
     ticks.globalAlpha=clamp((1-Math.abs(x-c)/c)*3,0,1);
     ticks.strokeStyle=mark?color:'#fff';ticks.fillStyle='#fff';
     ticks.beginPath();ticks.moveTo(x,68);ticks.lineTo(x,mark?47:major?53:60);ticks.stroke();
     if(major){
        ticks.font=mark?'bold 28px "Microsoft YaHei",Arial':'500 21px Arial';
        ticks.fillText(mark?compassName(v):String(norm(v)),x,37);
     }
   }
   ticks.globalAlpha=1;
   if(offset!=null&&!near){
       const x=c+clamp(offset*deg/125,-.47,.47)*w;
       ticks.fillStyle='#ffe199';ticks.beginPath();ticks.moveTo(x,49);ticks.lineTo(x+8,60);
       ticks.lineTo(x,71);ticks.lineTo(x-8,60);ticks.closePath();ticks.fill();
   }
   put(el('azimuth'),compassName(a)+' '+String(Math.round(a)%360).padStart(3,'0')+'°');
 }
 function nearest(){
    const {x,y}=player;
    let d=Infinity,here='',within=13,s='';
    for(const [code,spot] of places){
       const r=Math.hypot(spot.xy[0]-x,spot.xy[1]-y);
       if(r<d){d=r;here=spot.name}
       if(r<within&&stamps.includes(code)&&!collected.has(code)){within=r;s=code}
    }
    current=d<93?here:x>155?'东区':x>-115?'运动区':'西区';
    put(name,session?.session?.match?'田径场':current);
    near=prefs.guide&&!session?.active?s:'';
    check.hidden=!near;
    trailButton.hidden=!tour.key||(!walkingRoute&&near===tour.key);
    if(near)put(el('checkName'),'打卡 · '+spots[near].name);
    return d;
 }
 function markProgress(){
   const n=collected.size+' / '+stamps.length;
   put(progress,n);put(el('tourTally'),n);
   el('enableGuide').checked=prefs.guide;
   nodes.forEach((node,i)=>{
     const code=stamps[i],done=collected.has(code),next=code===tour.key;
     node.classList.toggle('checked',done);node.setAttribute('aria-pressed',String(next));
     put(node.firstElementChild,done?'✓':String(i+1).padStart(2,'0'));
     node.title=spots[code].name+(done?' · 已打卡':next?' · 当前目标':' · 设为目标');
     mapMarks[i].classList.toggle('done',done);mapMarks[i].classList.toggle('next',next);
   });
   put(label,prefs.guide?'校园打卡':'自由探索');dot.hidden=!prefs.guide;
 }
 function choose(code='',saveIt=true){
   if(collected.has(code)||!stamps.includes(code))code=stamps.find(k=>!collected.has(k))||'';
   prefs.chosen=code;prefs.stamps=Array.from(collected);
   if(saveIt)save();
   tour.set(prefs.guide?code:'');markProgress();
   if(active){update(true);map(true)}
 }
 for(const [i,code]of stamps.entries()){
   const node=document.createElement('button'),n=document.createElement('small');
   node.append(n,document.createTextNode(spots[code].name));stops.append(node);nodes.push(node);
   node.onclick=()=>{
     if(collected.has(code)){put(el('routeHelp'),spots[code].name+'已打卡，可选择其他未到达的地点。');return}
     prefs.guide=true;choose(code);
    put(el('routeHelp'),'目标已设为'+spots[code].name+'。继续探索后，可按 Q 沿路线走到附近。');
   };
 }
 function setReset(){
    resetTime=0;clearTimeout(resetTimer);put(el('resetTour'),'重置进度');
 }
 el('resetTour').onclick=()=>{
   if(!collected.size){put(el('routeHelp'),'还没有打卡记录。');return}
   if(Date.now()-resetTime>4500){
     resetTime=Date.now();put(el('resetTour'),'确定重置？');resetTimer=setTimeout(setReset,4500);return;
   }
   setReset();collected.clear();prefs.guide=true;choose('01');put(el('routeHelp'),'本机的打卡记录已重置。');
 };
 function update(force=false){
    if(!active)return;
    const p=player;
    const key=[Math.round(p.x*2),Math.round(p.y*2)].join('/');
    if(force||lastInfo!==key){
       lastInfo=key;nearest();
       if(!session?.active)tour.refresh(p.x,p.y,force);
       if(tour.key){
          put(goalName,spots[tour.key].name);
          const d=Math.round(tour.length);
          put(goalDist,near===tour.key?'已到达':(tour.road.length<2?'直线 ':'')+d+' m');
       }else{put(goalName,prefs.guide?'全程已完成':current);put(goalDist,'')}
    }
    const brg=session?.active?session.bearing():tour.bearing(p.x,p.y);
    const suppress=brg==null||near===tour.key;
    aim.toggleAttribute('hidden',suppress);
    if(!suppress)aim.style.transform='rotate('+cleanAngle(brg-p.yaw).toFixed(3)+'rad)';
    const posture=p.bike?(p.speed<.03?'停车':'骑行'):!p.grounded?(p.jumpSpeed>0?'起跳':'腾空'):p.duck>.48?'下蹲':p.speed<.03?'站立':p.rush>.35?'跑步':'步行';
    put(el('posture'),posture);put(el('metres'),p.speed.toFixed(1));
    if(p.wall&&!latest&&!stepsVisible){message('前方受阻，试试沿边绕行',1250);stepsVisible=true}
    if(!p.wall)stepsVisible=false;
    heading(brg);map(force);
 }
 function collect(){
    if(!active)return;
    nearest();
    if(!prefs.guide){message('按 Esc 可开启打卡路线');return}
    if(!near){message(tour.key?'靠近'+spots[tour.key].name+'的观察点后可打卡':'已集齐全部 8 个地点');return}
    const code=near,prev=tour.key;
    collected.add(code);
    const done=collected.size===stamps.length;
    sound.begin();sound.cue(done);choose(code===prev?'':prev);
    message(done?'已集齐全部 8 个地点':'已打卡 · '+spots[code].name+'　'+collected.size+' / 8',2450,true);
 }
 check.addEventListener('click',collect);
 const sens=el('sensitivity');
 function applySensitivity(){
    put(el('sensitivityText'),Math.round(100*prefs.sensitivity)+'%');sens.value=Math.round(prefs.sensitivity*100);
 }
 applySensitivity();
 sens.oninput=()=>{prefs.sensitivity=Number(sens.value)/100;applySensitivity();save()};
 el('enableStep').checked=prefs.audio;
 el('enableBob').checked=player.bobbing=prefs.bob;
 if(!prefs.audio)sound.mute(true);
 el('enableStep').onchange=e=>{prefs.audio=e.target.checked;sound.mute(!prefs.audio);save()};
 el('enableBob').onchange=e=>{prefs.bob=player.bobbing=e.target.checked;save()};
 el('enableGuide').onchange=e=>{
    prefs.guide=e.target.checked;choose(prefs.chosen);
    put(el('routeHelp'),prefs.guide?'沿小地图路线前往观察点，按 E 打卡。':'已关闭引导，可自由探索校园。');
 };
 choose(prefs.chosen,false);
 function enter(){
    active=true;initMap();stepsVisible=false;message('');update(true);
 }
 function leave(){
    active=false;expanded=false;button.title='放大方位图';button.setAttribute('aria-expanded','false');message('');setReset();
 }
 function openMenu(){
    setReset();
    put(el('routeHelp'),prefs.guide?'选择站点后，可自由移动，也可按 Q 沿路线走到附近。到达后按 E 打卡。':'已关闭引导，可自由探索校园。');
    if(!menu.open)menu.showModal();menu.scrollTop=0;
 }
 return {setSession(value){session=value},enter,leave,collect,toggleMap,message,openMenu,update,menu,markTrail,get goal(){return tour.key},get near(){return near},get sensitivity(){return prefs.sensitivity},
    get location(){return current},get road(){return tour.road}};
}

"use strict";
const $=s=>document.querySelector(s);
const el=Object.fromEntries(Array.from(document.querySelectorAll('[id]'),e=>[e.id,e]));
const count=shots.length;
const img=el.scene, port=el.viewport;
const limit=(x,a,b)=>Math.max(a,Math.min(b,x));
const asNum=i=>String(i).padStart(2,'0');
const offsetPoint=(e)=>{let r=port.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]};
const landscape=2020, extentH=landscape*9/16;
const [minX,maxY]=[-192-landscape/2,-90+extentH/2];
const state={index:-1,prior:0,scale:1,x:0,y:0,pins:true,ruler:false,points:[],selection:null};
const byCode=new Map(buildings.map(d=>[d.code,d]));
const view={w:1,h:1,base:1,left:0,top:0,picW:1,picH:1};
const clip=(x,last)=>limit(x,-last,last);
const onMap=()=>state.index===2;
const buttons=[];
el.total.textContent=asNum(count);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const clearSelection=()=>{state.points=[];renderMeasurements()};
let live3d=false,asked3d=false,three=null,pending3d=null,walking=false,fromSpace=false;
let preferFoot=!['#orbit','#gallery','#plan'].includes(location.hash);
let inspected=null;
const modelTip='拖动旋转，右键平移，滚轮缩放。点击楼栋查看名称。';
port.append(el.nudge);
function syncMode(){
 const inModel=live3d||asked3d,map=onMap();
 el.modelToggle.setAttribute('aria-pressed',String(inModel));
 el.albums.setAttribute('aria-pressed',String(!map&&!inModel));
 el.plan.setAttribute('aria-pressed',String(map&&!inModel));
 el.nudge.hidden=!live3d;
 document.body.classList.toggle('planMode',map&&!inModel);
 document.body.classList.toggle('waitingSpace',asked3d&&!live3d);
}
function selectFromMesh(key){
 if(!live3d||walking||rendering)return;
 const loc=byCode.get(key);
 if(!loc){el.dismiss.click();return}
 inspected=loc;selectLocation(loc);
 el.desc.textContent='已选中'+loc.name+'，点“环看”或“地面漫游”到达附近。';
}
function compass(angle){
 el.northArrow.style.transform='rotate('+(29-angle)+'deg)';
}
el.drawerToggle.onclick=()=>{
 if(walking)three?.releaseKeys();
 const opened=document.body.classList.toggle('viewStrip');
 el.drawerToggle.setAttribute('aria-expanded',String(opened));
 if(opened)requestAnimationFrame(()=>revealSelection(true));
};
const walkTip='WASD 移动　Shift 跑　空格 跳　X 蹲　V 切视角　Esc 暂停';
const walkTouch='左侧摇杆移动，滑动转头。点“定位”切换地点。';
function toggleFootUI(on){
 walking=on;
 document.body.classList.toggle('onFoot',on);
 el.walkMode.hidden=!on;
 el.walkToggle.setAttribute('aria-pressed',String(on));
 el.walkToggle.querySelector('span').textContent=on?'自由环看':'地面漫游';
 el.walkToggle.title=on?'回到环看视角（P）':'从附近地面观察（P）';
 el.level.title=on?'回到步行起点':live3d?'恢复环看机位':'切换至原始像素显示或适应画面';
 el.fit.title=on?'回到步行起点（0）':'适应窗口（0）';
 el.fit.setAttribute('aria-label',on?'回到步行起点':'适应窗口');
 el.liveScene.setAttribute('aria-label',on?'校园地面漫游，点击锁定鼠标或拖动转头':'可旋转的校园三维模型');
}
function report3d(t,showClose=false){
 if(typeof window.soloLoading==='function')window.soloLoading(t,showClose);
 el.loadMessage.textContent=t;el.liveMsg.hidden=!t;el.exitMsg.hidden=!showClose;
}
function restorePhoto(){
 live3d=false;asked3d=false;
 document.body.classList.remove('inSpace');
 inspected=null;
 syncMode();
 toggleFootUI(false);
 three?.close();
 el.modelToggle.setAttribute('aria-pressed','false');
 el.liveScene.hidden=true;
 el.liveActions.hidden=true;
 img.hidden=false;
 el.desc.textContent=shots[state.index].desc;
 report3d('');
}
function failed3d(msg){
 pending3d=null;
 restorePhoto();report3d(msg,true);
 el.modelToggle.disabled=false;
 el.modelToggle.title=msg;el.orbitHere.hidden=true;
}
function liveScale(scale,high,low){
 el.level.textContent=Math.round(100*scale)+'%';
 el.minus.disabled=low;el.plus.disabled=high;
}
function place3d(focus=null){
 document.body.classList.add('inSpace');
 inspected=null;syncMode();
 state.selection=focus;
 if(focus)selectLocation(focus);else positionLocation();
 el.liveActions.hidden=false;
 toggleFootUI(walking);
 el.desc.textContent=walking?(matchMedia('(pointer:coarse)').matches||innerWidth<740?walkTouch:walkTip):
   focus?'当前环看'+focus.name+'。按 0 复位，点“地面漫游”进入校园。':modelTip;
 el.liveScene.hidden=false;img.hidden=true;
 el.modelToggle.setAttribute('aria-pressed','true');
 const footKey=walking?(focus?.code||shots[state.index].walk):null;
 three.setView(focus?.orbit||shots[state.index].pose,view.base,footKey);
 report3d('');
}
async function toggle3d(){
 if(asked3d||live3d){restorePhoto();reset();return}
 const focus=state.selection;
 if(onMap())show(focus?focus.shot-1:1);
 if(focus)selectLocation(focus);
 reset();
 asked3d=true;el.modelToggle.title='三维校园（R）';syncMode();
 el.modelToggle.setAttribute('aria-pressed','true');
 report3d('正在准备三维浏览');
 try{
  if(document.readyState==='loading')await new Promise(ok=>document.addEventListener('DOMContentLoaded',()=>ok(),{once:true}));
  if(!asked3d)return;
  if(!pending3d)pending3d=window.startCampus({canvas:el.liveScene,report:t=>{if(asked3d)report3d(t)},onZoom:liveScale,onError:failed3d,onPick:selectFromMesh,onHeading:compass});
  three=await pending3d;
  if(!asked3d)return;
  if(onMap()){restorePhoto();reset();return}
  walking=preferFoot;live3d=true;place3d(state.selection);
 }catch(err){
  console.error('校园模型加载失败',err);
  const msg=String(err.message||err);
  failed3d(/[\u4e00-\u9fa5]/.test(msg)?msg:'没能载入三维模型。请在支持 WebGL 2 的最新版浏览器开启图形加速后重试。');
 }
}
el.exitMsg.onclick=()=>report3d('');
el.modelToggle.onclick=()=>{if(!asked3d&&!live3d)toggle3d()};
el.albums.onclick=()=>{
 if(state.index===4&&img.getAttribute('src')===campusFiles.cover){img.src=photoURL(shots[4]);el.save.href=activeURL}
 const shot=inspected?inspected.shot-1:onMap()?(state.selection?state.selection.shot-1:state.prior):state.index;
 const d=state.selection;
 if(asked3d||live3d)restorePhoto();
 show(shot);
 if(d&&shot===d.shot-1)selectLocation(d);
};
el.walkToggle.onclick=()=>{
 if(!live3d)return;
 walking=!walking;preferFoot=walking;
 if(inspected)show(inspected.shot-1,inspected);else place3d(state.selection);
};
el.orbitHere.onclick=()=>{
 preferFoot=false;walking=false;
 if(live3d&&state.selection){const here=state.selection;show(here.shot-1,here)}
 else if(!asked3d)toggle3d()
};
let printUrl=null,rendering=false,noticeTimer=0;
el.capture.onclick=async()=>{
 if(!live3d||rendering)return;
 rendering=true;el.capture.disabled=true;
 clearTimeout(noticeTimer);
 el.captureNotice.textContent='正在渲染 4K 取景…';el.captureNotice.hidden=false;
 const label=walking?el.walkName.textContent:state.selection?.name||shots[state.index].title;
 try{
  three.freeze();
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  const blob=await three.capture();
  if(!live3d)return;
  printUrl=URL.createObjectURL(blob);
  el.printImage.src=printUrl;
  await el.printImage.decode();
  if(el.printImage.naturalWidth!==3840||el.printImage.naturalHeight!==2160)throw Error('当前图像的像素尺寸不符。');
  el.printLabel.textContent=label+' · '+(walking?(three.third?'第三人称':'第一人称'):'三维取景');
  el.savePrint.href=printUrl;el.savePrint.download='广应科肇庆校区-'+label+'-4K.jpg';
  el.printView.showModal();
 }catch(e){
  el.captureNotice.textContent=/[\u4e00-\u9fa5]/.test(e.message)?e.message:'本次取景未完成，请检查浏览器的图形加速设置。';
  noticeTimer=setTimeout(()=>{el.captureNotice.hidden=true;noticeTimer=0},3800);
 }finally{
  if(!noticeTimer)el.captureNotice.hidden=true;
  three.thaw();rendering=false;el.capture.disabled=false;
 }
};
el.printClose.onclick=()=>el.printView.close();
el.printView.addEventListener('close',()=>{
 el.printImage.removeAttribute('src');el.savePrint.removeAttribute('href');
 if(printUrl){const used=printUrl;setTimeout(()=>URL.revokeObjectURL(used),3000);printUrl=null}
});

function readBytes(encoded){
 return typeof Uint8Array.fromBase64==='function'?Uint8Array.fromBase64(encoded):
    (()=>{
       const src=atob(encoded),out=new Uint8Array(src.length);
       for(let i=0;i<src.length;i++)out[i]=src.charCodeAt(i);
       return out;
    })();
}
// Decode the embedded clip on demand. Keep the game in place while the dialog is open.
let filmUrl='';
const movie=el.tourMovie;
el.showFilm.onclick=()=>{
 if(rendering||el.filmPlayer.open)return;
 if(walking)three?.freeze();
 el.filmError.hidden=true;
 if(!filmUrl){
   if(campusFiles.video)filmUrl=campusFiles.video;
   else {
     const packet=document.getElementById('campusClip');
     filmUrl=URL.createObjectURL(new Blob([readBytes(packet.textContent)],{type:'video/mp4'}));packet.textContent='';
   }
   el.saveFilm.href=filmUrl;
 }
 el.filmPlayer.showModal();
 movie.src=filmUrl;
 movie.play().catch(e=>{
    if(el.filmPlayer.open&&e.name==='NotSupportedError')el.filmError.hidden=false;
 });
};
movie.addEventListener('error',()=>{if(el.filmPlayer.open)el.filmError.hidden=false});
el.filmClose.onclick=()=>el.filmPlayer.close();
el.filmPlayer.addEventListener('close',()=>{
 movie.pause();movie.removeAttribute('src');movie.load();
 if(walking)three?.thaw();
});
el.filmPlayer.addEventListener('click',e=>{
 if(e.target!==el.filmPlayer)return;
 const r=el.filmPlayer.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)el.filmPlayer.close();
});
let activeURL='';
function photoURL(shot){
 if(shot.path)return (activeURL=shot.path);
 const bin=readBytes(document.getElementById(shot.src).textContent);
 const last=activeURL;
 activeURL=URL.createObjectURL(new Blob([bin],{type:'image/jpeg'}));
 if(last)setTimeout(()=>URL.revokeObjectURL(last),2000);
 return activeURL;
}
function revealSelection(immediate){
 const b=buttons[state.index],film=el.film;
 if(!b||film.clientWidth<1)return;
 const rect=b.getBoundingClientRect(),edge=film.getBoundingClientRect();
 if(rect.left<edge.left+6||rect.right>edge.right-6)
    film.scrollTo({left:film.scrollLeft+rect.left-edge.left-(film.clientWidth-b.offsetWidth)/2,behavior:immediate||reduced.matches?'instant':'smooth'});
}
function show(i,focus=null){
 i=(i+count)%count;
 if(i===2&&!onMap())fromSpace=live3d||asked3d;
 if(i===2&&(live3d||asked3d))restorePhoto();
 state.selection=null;inspected=null;
 if(i===state.index){
    if(live3d)place3d(focus);
    else reset();
    return
 }
 if(i===2&&state.index>=0)state.prior=state.index;
 state.index=i;syncMode();
 const sh=shots[i];
 el.number.textContent=asNum(i+1);el.title.textContent=sh.title;el.desc.textContent=sh.desc;
 el.frame.textContent='第 '+sh.frame+' 帧';
 el.plan.setAttribute('aria-pressed',String(onMap()));
 el.planUI.hidden=!onMap();
 el.missing.hidden=true;
 img.alt=sh.title+' · 广州应用科技学院肇庆校区室外模型';
 img.classList.remove('reveal');
 const useCover=state.index===4&&document.body.classList.contains('atHome');
 img.src=useCover?campusFiles.cover:photoURL(sh);
 el.save.href=useCover?campusFiles.cover:activeURL;el.save.download=sh.quick?'预览-'+sh.file:sh.file;
 el.save.lastChild.nodeValue=sh.quick?'预览图':'4K 原图';
 el.save.title=sh.quick?'此机位展示的是低分辨率校样':'保存这张无标注的 4K 渲染图';
 buttons.forEach((b,n)=>{b.classList.toggle('current',n===i);if(n===i)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current')});
 revealSelection(false);
 state.points=[];state.ruler=false;
 if(live3d)place3d(focus);else reset();
}
function filmstrip(){
 shots.forEach((shot,i)=>{
    const button=document.createElement('button'),thumb=document.createElement('img');
    button.type='button';button.title=asNum(i+1)+' · '+shot.title;
    button.setAttribute('aria-label',button.title);
    thumb.loading='lazy';thumb.decoding='async';thumb.src=shot.thumb;thumb.alt='';thumb.draggable=false;
    const title=document.createElement('small');
    title.textContent=shot.title;title.setAttribute('aria-hidden','true');
    button.append(thumb,title);
    button.addEventListener('click',()=>{
      if(live3d&&document.body.classList.contains('viewStrip'))el.drawerToggle.click();
      show(i);
    });
    buttons.push(button);el.film.append(button);
 });
 el.film.addEventListener('wheel',e=>{
    const strip=e.currentTarget;
    if(e.ctrlKey||e.metaKey||e.shiftKey||Math.abs(e.deltaX)>=Math.abs(e.deltaY)||strip.scrollWidth<=strip.clientWidth)return;
    const unit=e.deltaMode===1?24:e.deltaMode===2?strip.clientWidth*.8:1;
    e.preventDefault();
    strip.scrollBy({left:e.deltaY*unit,behavior:'instant'});
 },{passive:false});
}
const markers=locations.map(([x,y,name,target,minimum,code])=>{
 const node=document.createElement('button');node.className='pin';node.textContent=name;
 node.type='button';node.title='查看'+shots[target-1].title+' · '+name;
 node.addEventListener('click',()=>code?seeLocation(byCode.get(code)):show(target-1));el.pins.append(node);
 return {u:(x-minX)/landscape,v:(maxY-y)/extentH,label:name,min:minimum,node,code};
});
function seeLocation(d){
 show(d.shot-1);
 selectLocation(d);
}
function selectLocation(d){
 state.selection=d;
 el.locationName.textContent=d.code+'　'+d.name;
 el.locationSpecs.textContent=(d.height?'模型高差 '+d.height.toFixed(1)+' m　':'')+'X '+d.x.toFixed(1)+'　Y '+d.y.toFixed(1)+' m';
 el.goView.querySelector('span').textContent=onMap()?'查看机位 '+asNum(d.shot):'总平定位';
 el.foot.setAttribute('d',d.sil||'');
 if(live3d)positionLocation();else refresh();
}
function locate(d){
 if(!onMap())show(2);
 state.pins=true;state.ruler=false;state.points=[];
 const unit=Math.min(view.w/Math.max(285,(d.extent?.[0]||100)*2.05),view.h/Math.max(210,(d.extent?.[1]||160)*1.94));
 state.scale=limit(unit*landscape/view.base,1.7,8.5);
 state.x=-(d.x+192)*view.base*state.scale/landscape;
 state.y=(d.y+90)*view.base*state.scale/landscape;
 selectLocation(d);
}
function positionLocation(){
 const d=state.selection;
 el.chosen.hidden=!d;
 el.focusDot.hidden=!d||onMap()||live3d||!d.point;
 el.orbitHere.hidden=(live3d&&!inspected)||el.modelToggle.disabled;
 el.orbitHere.lastChild.nodeValue=live3d?'环看':'3D 环看';
 el.silhouette.toggleAttribute('hidden',!d||!onMap()||!d.sil);
 el['ruler-scale'].hidden=!!d&&view.w<780;
 if(!d)return;
 if(onMap()&&d.sil){
   el.silhouette.style.width=view.picW+'px';
   el.silhouette.style.height=view.picH+'px';
   el.silhouette.style.transform=img.style.transform;
 }else if(!onMap()&&d.point){
   const [x,y]=project(...d.point);
   el.focusDot.style.left=x+'px';el.focusDot.style.top=y+'px';
 }
}
for(const item of buildings){
 const b=document.createElement('button'),n=document.createElement('small');
 n.textContent=item.code;b.append(n,document.createTextNode(item.name));
 b.onclick=()=>{
  el.lookup.close();
  if(document.body.classList.contains('atHome')){window.openActivity('free',item.code);return}
  if(live3d)show(item.shot-1,item);
  else if(onMap()&&state.ruler)addToRuler((item.x-minX)/landscape,(maxY-item.y)/extentH,item.label);
  else locate(item);
 };
 el.directory.append(b);
}
const lookupDefault=el.lookupDescription.textContent;
function filterPlaces(){
 let hits=0;
 Array.from(el.directory.children).forEach((b,i)=>{
    b.hidden=!window.CampusModes.matchesPlace(buildings[i],el.query.value);
    if(!b.hidden)hits++;
 });
 el.nothing.hidden=hits>0;
}
el.query.oninput=filterPlaces;
el.query.onkeydown=e=>{
 if(e.key==='Enter'&&!e.isComposing){
    const list=Array.from(el.directory.children).filter(b=>!b.hidden);
    const code=el.query.value.trim().padStart(2,'0');
    const target=list.find(b=>b.querySelector('small').textContent===code)||list[0];
    if(target){e.preventDefault();target.click()}
 }
};
el.find.onclick=el.findLive.onclick=()=>{
 if(walking)three.releaseKeys();
 const pick=onMap()&&state.ruler&&!document.body.classList.contains('atHome'),second=state.points.length===1;
 el.lookupTitle.textContent=pick?(second?'选择终点':'选择起点'):'楼栋定位';
 el.lookupDescription.textContent=pick?
   (second?'起点为'+(state.points[0][2]||'图上所选位置')+'。':'')+'按地点名称选取模型参考点，测量水平直线距离。也可以关闭目录，在总平图上点选。':
   walking?'选择地点后从附近的室外观察点继续步行。按 0 回到选定的起点。':lookupDefault;
 if(document.body.classList.contains('atHome'))el.lookupDescription.textContent='选一个地点，直接从楼外开始漫游。楼位和步行路线为模型示意。';
 el.query.value='';filterPlaces();el.lookup.showModal();el.lookup.scrollTop=0;
 if(matchMedia('(pointer:fine)').matches)el.query.focus({preventScroll:true});
};
el.exitFind.onclick=()=>el.lookup.close();
el.lookup.onclick=e=>{if(e.target===el.lookup){
 const r=el.lookup.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)el.lookup.close();
}};
el.dismiss.onclick=()=>{state.selection=null;inspected=null;if(live3d){positionLocation();el.desc.textContent=modelTip}else refresh()};
el.goView.onclick=()=>onMap()?seeLocation(state.selection):locate(state.selection);
function resize(){
 view.w=port.clientWidth;view.h=port.clientHeight;
 const fit=Math.min(view.w,view.h*16/9);
 state.x*=fit/view.base;state.y*=fit/view.base;view.base=fit;
 revealSelection(true);
 if(live3d){three.resize(view.base);return}
 refresh();
}
function reset(){if(live3d){three.fit();return}state.scale=1;state.x=0;state.y=0;refresh()}
function project(u,v){return [view.left+u*view.picW,view.top+v*view.picH]}
function unproject([x,y]){return [(x-view.left)/view.picW,(y-view.top)/view.picH]}
function refresh(){
 const w=view.base*state.scale,h=w*9/16;
 state.x=clip(state.x,Math.max(0,(w-view.w)*.5));
 state.y=clip(state.y,Math.max(0,(h-view.h)*.5));
 view.left=(view.w-w)/2+state.x;view.top=(view.h-h)/2+state.y;
 view.picW=w;view.picH=h;
 img.style.width=w+'px';img.style.height=h+'px';
 img.style.transform='translate3d('+view.left+'px,'+view.top+'px,0)';
 el.level.textContent=Math.round(state.scale*100)+'%';
 el.minus.disabled=state.scale<=1.00001;el.plus.disabled=state.scale>=23.999;
 port.classList.toggle('grab',state.scale>1.001);
 port.classList.toggle('ruler',state.ruler);
 if(onMap()){renderMap();renderMeasurements()}
 positionLocation();
}
function zoom(level,at=[view.w*.5,view.h*.5]){
 const [u,v]=unproject(at);
 state.scale=limit(level,1,24);
 state.x=at[0]-view.w/2-(u-.5)*view.base*state.scale;
 state.y=at[1]-view.h/2-(v-.5)*view.base*state.scale*9/16;
 refresh();
}
function renderMap(){
 const shown=state.pins&&!state.ruler;
 el.togglePins.setAttribute('aria-pressed',String(shown));
 el.pins.hidden=!shown;
 const px=view.picW/landscape,desired=Math.min(view.w*.19,142);
 let scale=[.5,1,2,5,10,20,25,50,100,200,250,500].filter(a=>a*px<desired).pop()||.5;
 el['scale-span'].textContent=scale+' m';el.line.style.width=px*scale+'px';
 if(!shown)return;
 const rects=[];
 const current=state.selection?.code;
 const order=current?[...markers].sort((a,b)=>Number(b.code===current)-Number(a.code===current)):markers;
 for(const mark of order){
  const [x,y]=project(mark.u,mark.v),node=mark.node;
  const active=!!current&&mark.code===current;
  node.classList.toggle('chosen',active);
  const minW=active?0:mark.min||0;
  if(view.picW<minW||x<-4||x>view.w+4||y<20||y>view.h-5){node.hidden=true;continue}
  const half=mark.label.length*Math.min(16,Math.max(11,innerWidth*.0089))*.515+10;
  const a=[x-half,y-37,x+half,y+4];
  if(a[0]<2||a[2]>view.w-2||(a[1]<66&&(a[0]<255||a[2]>view.w-60))||(current&&a[3]>view.h-73)||rects.some(b=>!(a[0]>=b[2]||a[1]>=b[3]||a[2]<=b[0]||a[3]<=b[1]))){
    node.hidden=true;continue;
  }
  rects.push(a);node.hidden=false;
  node.style.left=x+'px';node.style.top=(y-6)+'px';
 }
}
function renderMeasurements(){
 const pts=state.points;
 el.lookupMode.textContent=state.ruler?'选点':'定位';
 el.clear.hidden=!state.ruler||!pts.length;
 el.tip.hidden=!state.ruler;
 el.measure.setAttribute('aria-pressed',String(state.ruler));
 el.measureLayer.toggleAttribute('hidden',!state.ruler);
 el.measureLayer.style.display=state.ruler?'block':'none';
 el.length.hidden=true;
 if(!state.ruler)return;
 el.tip.textContent=pts.length===0?'点击起点，或用“选点”查找地点':pts.length===1?
    (pts[0][2]?pts[0][2]+'　→　选择终点':'点击终点，或用“选点”查找地点'):
    pts.some(p=>p[2])?((pts[0][2]||'图上起点')+'　→　'+(pts[1][2]||'图上终点')):'再次点选开始新测量';
 const pp=pts.map(([u,v])=>project(u,v));
 const ns='http://www.w3.org/2000/svg';
 const draw=(t,attrs)=>{let elem=document.createElementNS(ns,t);Object.entries(attrs).forEach(([k,v])=>elem.setAttribute(k,v));el.measureLayer.append(elem)};
 el.measureLayer.replaceChildren();
 if(pp.length===2){
   const [[x1,y1],[x2,y2]]=pp;
   draw('line',{x1,y1,x2,y2,stroke:'#162821', 'stroke-width':5});
   draw('line',{x1,y1,x2,y2,stroke:'#a1ffd9'});
   const d=Math.hypot((pts[0][0]-pts[1][0])*landscape,(pts[0][1]-pts[1][1])*extentH);
   el.length.hidden=false;el.length.textContent=d.toFixed(1)+' m';
   el.length.style.left=limit((x1+x2)/2,57,view.w-57)+'px';
   el.length.style.top=limit((y1+y2)/2,100,view.h-36)+'px';
 }
 for(const [cx,cy] of pp)draw('circle',{cx,cy,r:5.6,fill:'#172822',stroke:'#a1ffd9'});
}
function setRuler(enable){
 state.ruler=enable;state.points=[];state.selection=null;
 refresh();
}
function measurePoint(p){
 const [u,v]=unproject(p);
 if(Math.min(u,v)<0||Math.max(u,v)>1)return;
 addToRuler(u,v,'');
}
function addToRuler(u,v,label){
 if(state.points.length===2)state.points=[];
 state.points.push([u,v,label]);
 if(label){
    const outside=state.points.some(p=>{
       const [x,y]=project(...p);
       return x<40||x>view.w-40||y<85||y>view.h-58;
    });
    if(outside){reset();return}
 }
 renderMeasurements();
}
function fitOrPixel(){
 if(Math.abs(state.scale-1)>.01)reset();else zoom(Math.max(1.04,(img.naturalWidth||3840)/view.base));
}
const touches=new Map();
let pan=null,pinch=null,lastTap=null;
const pair=()=>Array.from(touches.values()).slice(0,2);
const spacing=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function center(a,b){return [(a[0]+b[0])/2,(a[1]+b[1])/2]}
port.addEventListener('pointerdown',e=>{
 if(live3d||asked3d)return;
 if(e.button!==0||e.target.closest('button,#mapTools,#chosen'))return;
 const pt=offsetPoint(e);port.setPointerCapture(e.pointerId);touches.set(e.pointerId,pt);
 if(touches.size===1){
    pan={start:pt,x:state.x,y:state.y,swipe:state.scale===1,now:Date.now(),moved:false};
    if(state.scale>1)port.classList.add('drag');
 }else if(touches.size===2){
    const [a,b]=pair();
    pinch={anchor:unproject(center(a,b)),d:spacing(a,b)||1,scale:state.scale};
    pan=null;lastTap=null;
 }
});
port.addEventListener('pointermove',e=>{
 if(!touches.has(e.pointerId))return;
 const pt=offsetPoint(e);touches.set(e.pointerId,pt);
 if(touches.size>=2&&pinch){
    const [a,b]=pair(),[xx,yy]=center(a,b);
    state.scale=limit(pinch.scale*spacing(a,b)/pinch.d,1,24);
    state.x=xx-view.w*.5-(pinch.anchor[0]-.5)*view.base*state.scale;
    state.y=yy-view.h*.5-(pinch.anchor[1]-.5)*view.base*state.scale*9/16;
    refresh();
 }else if(pan){
   if(spacing(pt,pan.start)>4)pan.moved=true;
   if(pan.moved){state.x=pan.x+pt[0]-pan.start[0];state.y=pan.y+pt[1]-pan.start[1];refresh()}
 }
});
function endPointer(e){
 if(!touches.has(e.pointerId))return;
 const pt=offsetPoint(e);touches.delete(e.pointerId);
 port.classList.remove('drag');
 if(e.type==='pointerup'&&pan&&!pinch){
   const [x,y]=pt,[x0,y0]=pan.start,dx=x-x0,dy=y-y0;
   if(!pan.moved&&Math.abs(dx)+Math.abs(dy)<8){
    if(state.ruler)measurePoint(pt);
    else if(lastTap&&Date.now()-lastTap.time<340&&spacing(pt,lastTap.pt)<25){zoom(state.scale>1?1:2.4,pt);lastTap=null}
    else lastTap={pt,time:Date.now()};
   }else if(pan.swipe&&Math.abs(dx)>55&&Math.abs(dx)>1.65*Math.abs(dy)&&Date.now()-pan.now<850&&!state.ruler){
     show(state.index+(dx<0?1:-1));
   }
 }
 if(touches.size<2)pinch=null;
 if(touches.size===1)pan={start:pair()[0],x:state.x,y:state.y,swipe:false,moved:true,now:Date.now()};
 else pan=null;
}
port.addEventListener('pointerup',endPointer);port.addEventListener('pointercancel',endPointer);
port.addEventListener('wheel',e=>{
 if(live3d||asked3d)return;
 if(Math.abs(e.deltaY)<.3||e.target.closest('#mapTools'))return;
 e.preventDefault();
 zoom(state.scale*Math.exp(limit(-.00195*e.deltaY,-.55,.55)),offsetPoint(e));
},{passive:false});
el.plus.onclick=()=>live3d?three.dolly(1.36):zoom(state.scale*1.36);
el.minus.onclick=()=>live3d?three.dolly(1/1.36):zoom(state.scale/1.36);
el.fit.onclick=reset;
el.level.onclick=()=>live3d?three.fit():fitOrPixel();
function stepBy(delta){
 let next=state.index+delta;
 if(live3d&&next===2)next+=delta;
 show(next);
}
$('.prev').onclick=()=>stepBy(-1);
$('.next').onclick=()=>stepBy(1);
el.info.onclick=()=>{if(walking)three?.releaseKeys();el.about.showModal();el.about.scrollTop=0};
el.close.onclick=()=>el.about.close();
el.about.addEventListener('click',e=>{if(e.target===el.about){const r=el.about.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)el.about.close()}});
el.plan.onclick=()=>{
 if(onMap())return;
 const current=state.selection;
 if(current)locate(current);else show(2);
};
function swapPlan(){
 if(!onMap()){el.plan.click();return}
 if(fromSpace&&!el.modelToggle.disabled){const d=state.selection;show(d?d.shot-1:state.prior);if(d)selectLocation(d);toggle3d()}
 else el.albums.click();
}
el.measure.onclick=()=>setRuler(!state.ruler);
el.clear.onclick=clearSelection;
el.togglePins.onclick=()=>{state.pins=state.ruler?true:!state.pins;setRuler(false)};
function fsUI(){
 const active=!!document.fullscreenElement||document.body.classList.contains('focusMode');
 el.full.querySelector('span').textContent=active?'退出全屏':'全屏';
 el.full.setAttribute('aria-label',active?'退出全屏':'全屏');
 el.full.querySelector('use').setAttribute('href',active?'#s-out':'#s-full');
 resize();
}
el.full.onclick=async()=>{
 if(document.fullscreenElement){await document.exitFullscreen();return}
 if(document.body.classList.contains('focusMode')){document.body.classList.remove('focusMode');fsUI();return}
 try{await document.documentElement.requestFullscreen()}
 catch{document.body.classList.add('focusMode');fsUI()}
};
document.addEventListener('fullscreenchange',fsUI);
window.addEventListener('keydown',e=>{
 if(document.body.classList.contains('atHome')||document.querySelector('dialog[open]')||rendering||e.metaKey||e.ctrlKey||e.altKey)return;
 if(document.body.dataset.activity&&!['escape','+','-','=','f'].includes(e.key.toLowerCase())&&!(e.key.toLowerCase()==='c'&&document.body.dataset.activity==='welcome'))return;
 const key=e.key.toLowerCase();
 const ops={arrowright:()=>stepBy(1),arrowleft:()=>stepBy(-1),
 home:()=>show(0),end:()=>show(count-1),r:()=>live3d||asked3d?el.albums.click():el.modelToggle.click(),m:swapPlan,f:()=>el.full.click(),
 g:()=>{if(live3d&&!e.repeat)el.drawerToggle.click()},
 '0':reset,'=':()=>el.plus.click(),'+':()=>el.plus.click(),'-':()=>el.minus.click(),
 'p':()=>{if(live3d&&!e.repeat)el.walkToggle.click()},
 'c':()=>{if(live3d&&!e.repeat)el.capture.click()},
 'escape':()=>{if(walking)three?.pause();else if(live3d||asked3d)toggle3d();else if(state.ruler)setRuler(false);else if(state.selection)el.dismiss.click();else if(document.body.classList.contains('focusMode'))el.full.click();else reset()}};
 if(ops[key]){e.preventDefault();ops[key]()}
});
img.onload=()=>{el.missing.hidden=true;img.classList.add('reveal')};
img.onerror=()=>{el.missing.hidden=false};
// Bootstrap when the route controller and the embedded files are ready.

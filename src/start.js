// The landing menu shares the original atlas, film and WebGL renderer.
const {rules,readProgress,squadRule}=window.CampusModes;
const choices=[...el.gameChoices.querySelectorAll('button')];
const body=document.body;
const coarseInput=matchMedia('(pointer: coarse)');
let currentPlay='free',squad=false,dorm='31',requestID=0,readyToRead=document.readyState!=='loading';
let pendingStart=null;
function chooseMode(btn){for(const b of choices)b.classList.toggle('selected',btn===b)}
function setHome(showHome){
 body.classList.toggle('atHome',showHome);
 el.arrival.hidden=!showHome;
 document.querySelector('main.shell').inert=showHome;
}
function goHome(){
 requestID++;pendingStart=null;
 if(document.pointerLockElement)document.exitPointerLock();
 for(const dlg of document.querySelectorAll('dialog[open]'))dlg.close();
 if(live3d||asked3d)restorePhoto();
 body.classList.remove('hudOff','fpsFollow','fpsPlay','viewStrip');
 el.drawerToggle.setAttribute('aria-expanded','false');
 el.prep.hidden=true;el.cancelLaunch.textContent='返回菜单';el.readyTrack.hidden=false;
 el.gameChoices.inert=false;el.arrival.removeAttribute('aria-busy');
 setHome(true);preferFoot=true;state.selection=null;inspected=null;report3d('');
 chooseMode(choices.find(b=>b.dataset.play===currentPlay)||choices[0]);
}
function loadingStatus(text,error){
 if(el.prep.hidden||!text)return;
 el.launchStatus.textContent=text;
 const portion=text.match(/(\d+)%/);
 const bar=el.readyTrack.firstElementChild;
 if(portion){bar.style.width=(Number(portion[1])*.78)+'%'}
 else if(/展开|道路|建筑/.test(text))bar.style.width='83%';
 else if(/材质|光照|草地/.test(text))bar.style.width='89%';
 else if(/向导|地面|地形/.test(text))bar.style.width='94%';
 if(error){el.readyTrack.hidden=true;el.launchLabel.textContent='三维校园暂时无法打开';el.cancelLaunch.textContent='返回菜单重试'}
}
window.soloLoading=loadingStatus;
async function openActivity(mode,code='01',resume=false){
 if(!rules[mode])return;
 const id=++requestID;
 const entry=byCode.get(code)||byCode.get('01');
 currentPlay=mode;el.prep.hidden=false;el.readyTrack.hidden=false;el.readyTrack.firstElementChild.style.width='4%';
 el.gameChoices.inert=true;el.arrival.setAttribute('aria-busy','true');el.cancelLaunch.textContent='返回菜单';
 el.launchLabel.textContent=rules[mode].title;el.launchStatus.textContent='正在准备'+entry.name;
 const run=async()=>{
  if(id!==requestID)return;
  await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
  if(id!==requestID)return;
  if(asked3d||live3d)restorePhoto();
  preferFoot=true;state.selection=null;
  show(4);state.selection=entry.code!=='01'?entry:null;
  await toggle3d();
  if(id!==requestID||!live3d)return;
  try {
   setHome(false);el.gameChoices.inert=false;el.prep.hidden=true;el.arrival.removeAttribute('aria-busy');
   three.beginActivity(mode,{dorm,resume,squad,spawn:entry.code});
   three.resize(view.base);el.liveScene.focus({preventScroll:true});
  }catch(err){
    console.error(err);goHome();el.prep.hidden=false;loadingStatus('请重新打开完整的单人版文件。',true);
  }
 };
 if(readyToRead)await run();else pendingStart=run;
}
window.openActivity=openActivity;
function chooseDorm(value){
 dorm=value;
 for(const b of el.dormChoice.children)b.setAttribute('aria-pressed',String(b.dataset.dorm===dorm));
 const info=readProgress();
 const can=info.checkpoints[dorm]>0;
 el.briefStart.textContent=can?'继续报到':'开始报到';
 el.briefBack.textContent=can?'重新报到':'返回';
 el.briefBack.dataset.restart=can?'yes':'';
 el.briefBest.hidden=!can&&!info.graduated.includes(dorm);
 el.briefBest.textContent=can?'本机已完成 '+info.checkpoints[dorm]+' / 4 站':'已收集这条路线的报到纪念卡';
}
for(const b of el.dormChoice.children)b.onclick=()=>chooseDorm(b.dataset.dorm);
function chooseSides(value){
 squad=value;
 for(const b of el.squadChoice.children)b.setAttribute('aria-pressed',String((b.dataset.squad==='yes')===squad));
 const data=readProgress(),best=squad?data.squad:data.flags;
 el.briefNote.textContent=squad?squadRule.summary:rules.flags.summary;
 el.briefRoute.lastChild.lastChild.textContent=squad?squadRule.rule:(coarseInput.matches?rules.flags.touch:rules.flags.keys)[2];
 el.briefBest.hidden=best==null;
 el.briefBest.textContent=best==null?'':'本机最高　'+best+' 分';
}
for(const b of el.squadChoice.children)b.onclick=()=>chooseSides(b.dataset.squad==='yes');
function brief(mode){
 currentPlay=mode;
 if(mode==='free'){openActivity('free');return}
 const item=rules[mode],info=readProgress();
 el.briefTitle.textContent=item.title;
 const art=shots[{ride:3,welcome:7,flags:22}[mode]].thumb;
 el.soloDialog.querySelector('.dialogArt').style.backgroundImage='url("'+art+'")';
 el.briefIcon.querySelector('use').setAttribute('href','#solo-'+item.icon);
 el.briefNote.textContent=item.summary;
 el.briefRoute.replaceChildren();
 for(const [k,text] of (coarseInput.matches?item.touch:item.keys).entries()){
    const row=document.createElement('div'),num=document.createElement('b');
    num.textContent='0'+(k+1);row.append(num,document.createTextNode(text));el.briefRoute.append(row);
 }
 el.briefBack.textContent='返回';el.briefBack.dataset.restart='';
 el.briefStart.textContent=mode==='ride'?'开始挑战':'开始夺旗';
 el.dormChoice.hidden=mode!=='welcome';el.squadChoice.hidden=mode!=='flags';
 el.briefBest.hidden=true;
 if(mode==='welcome')chooseDorm(info.welcome?.dorm||dorm);
 if(mode==='ride'&&info.ride!=null){el.briefBest.hidden=false;el.briefBest.textContent='本机最快　'+info.ride.toFixed(2)+' 秒'}
 if(mode==='flags')chooseSides(squad);
 el.soloDialog.showModal();el.soloDialog.scrollTop=0;
}
for(const b of choices){
 const select=()=>chooseMode(b);b.onfocus=select;b.onmouseenter=select;
 b.onclick=()=>{select();brief(b.dataset.play)};
}
el.briefBack.onclick=()=>{el.soloDialog.close();if(el.briefBack.dataset.restart)openActivity('welcome')};
el.briefClose.onclick=()=>el.soloDialog.close();
el.briefStart.onclick=()=>{el.soloDialog.close();openActivity(currentPlay,currentPlay==='flags'?'17':'01',!!el.briefBack.dataset.restart)};
el.cancelLaunch.onclick=goHome;
el.homeGame.onclick=()=>{if(body.dataset.activity)three.pause();else goHome()};
el.menuSolo.onclick=el.scoreMenu.onclick=el.homeAtlas.onclick=goHome;
el.homeLook.onclick=()=>el.find.click();
el.homeMovie.onclick=()=>el.showFilm.click();
if(campusFiles.offline&&!readyToRead){el.homeMovie.disabled=true;el.homeGallery.disabled=true}
el.homeGallery.onclick=()=>{
 setHome(false);
 if(live3d||asked3d)restorePhoto();
 state.selection=null;show(4);el.albums.click();resize();
};
document.querySelectorAll('[data-visit]').forEach(b=>b.onclick=()=>openActivity('free',b.dataset.visit));
for(const b of el.hotPlaces.children)b.onclick=()=>Array.from(el.directory.children)[buildings.findIndex(d=>d.code===b.dataset.fast)].click();
window.addEventListener('keydown',e=>{
 if(!body.classList.contains('atHome')||document.querySelector('dialog[open]')||e.metaKey||e.altKey||e.ctrlKey)return;
 if(!el.prep.hidden){if(e.key==='Escape')goHome();return}
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   const index=choices.findIndex(b=>b.classList.contains('selected'));
   choices[(index+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length].focus();e.preventDefault();
 }else if(e.key==='Enter'&&!e.repeat&&(!e.target.closest('button')||e.target===body)){
   e.preventDefault();choices.find(b=>b.classList.contains('selected'))?.click();
 }
});
function startPage(){
 readyToRead=true;el.homeMovie.disabled=false;el.homeGallery.disabled=false;
 filmstrip();resize();
 new ResizeObserver(resize).observe(port);
 if(pendingStart){show(4);pendingStart();pendingStart=null;return}
 if(['#gallery','#plan','#orbit','#fps'].includes(location.hash)){
   setHome(false);show(location.hash==='#plan'?2:preferFoot?4:0);
   if(location.hash!=='#gallery'&&location.hash!=='#plan')toggle3d();
 }else show(4);
}
setHome(true);
if(readyToRead)startPage();else document.addEventListener('DOMContentLoaded',startPage,{once:true});

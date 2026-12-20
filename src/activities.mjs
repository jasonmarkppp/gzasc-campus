import {Session,rules,squadRule,zoneNames,welcomeActions} from './missions.mjs';
import {createTour} from './routes.mjs';
import {missionWorld} from './world.mjs';
const id=k=>document.getElementById(k);
const put=(el,str)=>{if(el.textContent!==str)el.textContent=str};
const set=(k,s)=>put(id(k),s);
const angle=v=>Math.atan2(Math.sin(v),Math.cos(v));
const team=k=>k===1?'green':k===-1?'orange':'neutral';
const teamColour=k=>k===1?'#75f7c7':k===-1?'#ff927c':'#ffe1a3';
const T=Math.PI*2;
const clock=t=>Math.floor(Math.ceil(t)/60)+':'+String(Math.ceil(t)%60).padStart(2,'0');
const typed=()=>matchMedia('(pointer:coarse)').matches;

export function activities({stage,player:p,avatar,spec,nav,sound,hud,control}){
 const body=document.body,classes=body.classList;
 const board=id('playBoard'),cue=id('missionCue'),rush=id('rush'),interact=id('interact');
 const score=id('scoreSheet'),guide=id('guideTo'),zoneButtons=Array.from(id('flagList').children);
 let tipTimer=0,justScored=false;
 const session=new Session(spec,nav,{note,change,finish,fx:key=>sound.event(key)});
 const world=missionWorld(stage,p,avatar,session);
 const path=createTour(nav,{landmarks:session.places});
 function note(msg,ok=false){
   if(!session.active)return hud.message(msg,1880,ok);
   clearTimeout(tipTimer);cue.hidden=false;cue.dataset.ok=ok?'1':'0';put(cue,msg);
   tipTimer=setTimeout(()=>{cue.hidden=true},1510);
 }
 function change(){
   if(!session.active)return;
   const key=session.key||'';
   if(!key&&session.match){path.set('');return}
   path.set(key);
   if(session.spot)path.refresh(p.x,p.y,true);
   if(!session.match){
     control.stopTrail();
     world.switchStop();
     for(const [i,child]of Array.from(id('progressSteps').children).entries())child.dataset.state=i<session.stage?'done':i===session.stage?'next':'';
   }
 }
 function setBike(on){
   id('fieldNotice').hidden=true;
   if(session.mode==='ride'||session.mode==='flags'){note(session.match?'夺旗赛只能步行或跑步':session.onRide?'骑过光圈，赶去至善楼':'到东门停车点按 E 取车');return}
   if(!p.setBike(on)){note('落地后再试');return}
   control.stopTrail();
   if(on){sound.begin();sound.event('bell')}
   note(on?'已上车，拖动转向 · '+(typed()?'轻点响铃':'按 B 下车'):'已下车',true);
   bikeUI();control.wake();
 }
 function bikeUI(){
   classes.toggle('riding',p.bike);
   id('bikeGame').setAttribute('aria-pressed',String(p.bike));
   put(id('bikeGame').querySelector('span'),p.bike?'下车':'骑车');
   id('bell').hidden=!p.bike||session.mode==='ride';
 }
 function help(mode){
   if(mode==='ride')return typed()?'向前推摇杆跟着箭头跑，在停车点取车':'按住 W 跟线，Shift 奔跑，到停车点按 E 取车';
   if(mode==='welcome')return '模拟路线 · 到达后领取物品，进度保存在本机';
   if(mode==='flags')return typed()?'点 A、B、C 选择目标，进圈占旗':'按 1 / 2 / 3 跑向旗帜，进圈占旗';
   return '';
 }
 function install(mode,options={}){
   justScored=false;
   control.stopTrail();hud.message('');clearTimeout(tipTimer);cue.hidden=true;interact.hidden=true;
   session.start(mode,p,options);
   board.hidden=!session.active;rush.hidden=!session.timed;
   if(mode==='free'){
     delete body.dataset.activity;world.reset();bikeUI();return;
   }
   body.dataset.activity=mode;bikeUI();
   const flags=!!session.match,ride=mode==='ride',item=rules[mode];
   id('miniActivity').textContent=item.title+(flags&&session.match.squad?' · 3v3':'');
   set('otherSide',session.match?.squad?'橙队':'电脑');
   set('gameTitle',item.title+' · 暂停');set('continueGame','继续');
   id('zonePanel').hidden=!flags;id('challengeActions').hidden=flags;id('hopTo').hidden=mode!=='welcome';
   id('timeBar').hidden=!session.timed;
   id('raceScore').hidden=flags;id('progressSteps').hidden=flags;
   id('progressSteps').replaceChildren(...session.track.map(()=>document.createElement('i')));
   id('pausedActivity').hidden=false;put(id('pausedActivity').querySelector('strong'),session.match?.squad?squadRule.summary:item.summary);
   const tips=Array.from(typed()?item.touch:item.keys);
   if(session.match?.squad)tips[2]=squadRule.rule;
   put(id('pausedActivity').querySelector('p'),tips.join(' '));
   id('retrySolo').hidden=false;
   for(const k of ['chooseSpawn','flyAway'])id(k).hidden=true;
   set('rideTip',help(mode));
   world.start();change();
   if(!session.timed)note(session.stage?'已恢复进度，前往'+session.spot.name:'已到东校门，请领取报到单',true);
   if(session.timed)sound.event('tick');
   update();
 }
 function clear(){
    world.reset();path.set('');session.stop();board.hidden=rush.hidden=interact.hidden=cue.hidden=id('soloGuide').hidden=true;
    clearTimeout(tipTimer);
    id('fieldNotice').hidden=true;id('bell').hidden=true;
    delete body.dataset.activity;
    classes.remove('boosting','riding','scored');
    id('pausedActivity').hidden=true;id('retrySolo').hidden=true;
    for(const k of ['chooseSpawn','flyAway'])id(k).hidden=false;
    set('gameTitle','探索已暂停');set('continueGame','继续探索');
    set('rideTip',typed()?'点单车图标骑车或下车。':'按 B 骑车或下车，按 Q 跟随打卡路线。骑行时按空格响铃。');
    if(score.open)score.close();
    justScored=false;
 }
 function rideOrBell(){if(p.bike){sound.begin();sound.event('bell');note('叮铃！',true)}}
 function act(){
   if(justScored)return;
   if(!session.active){id('fieldNotice').hidden=true;hud.collect();control.wake();return}
   if(session.match){note('进入旗圈后会自动占领');return}
   if(session.onRide){rideOrBell();return}
   if(session.collect(p)){bikeUI();control.focus();control.wake()}
 }
 function goTo(){
    if(session.mode!=='welcome'||!session.running)return;
    control.stopTrail();p.place(session.spot);avatar.start(p,false);bikeUI();change();update();
    note('已到达'+session.spot.name,true);control.wake();
 }
 function toggleAssist(){
   if(session.mode==='ride'){
      session.assist=!session.assist;session.follow.stop();
      note(session.assist?'沿路线辅助转向':'已切换为手动转向');update();control.wake();
   }else if(session.match)note('选 A、B 或 C，跑向对应的旗圈');
   else control.trail();
 }
 function choose(index){
   if(!session.match||!session.running)return;
   session.setZone(index,p);control.focus();control.wake();
 }
 function special(){
   if(session.timed){session.dash();control.wake();return}
   if(p.bike){rideOrBell();return}
   control.jump();
 }
 rush.addEventListener('pointerdown',e=>{e.preventDefault();if(e.button===0)special()});
 rush.onclick=e=>{if(e.detail===0)special()};
 id('useTarget').onclick=act;guide.onclick=toggleAssist;id('hopTo').onclick=goTo;
 id('bikeGame').onclick=()=>{setBike(!p.bike);control.focus()};
 id('bell').onclick=rideOrBell;
 for(const [i,button]of zoneButtons.entries())button.onclick=()=>choose(i);
 function step(dt){
    if(session.running)session.step(dt,p);
 }
 function update(){
   if(!session.running)return;
   const flags=session.match,ride=session.mode==='ride',target=session.spot,near=session.near(p);
   const countdown=id('soloGuide');
   countdown.hidden=!session.timed||session.time>.66;
   if(!countdown.hidden)put(countdown,session.countdown?String(Math.ceil(session.countdown)):'出发');
   const low=session.timed&&session.remaining<10;
   board.classList.toggle('hurry',low);
   set('miniClock',session.timed?clock(session.remaining):session.stage+' / 4');
   if(session.timed){
      id('timeBar').firstElementChild.style.width=(100*session.remaining/rules[session.mode].limit).toFixed(2)+'%';
      classes.toggle('boosting',session.boost>0);rush.classList.toggle('charging',session.cooldown>0);
      rush.setAttribute('aria-disabled',String(session.cooldown>0||session.countdown>0));
      put(rush.querySelector('b'),session.cooldown>0?session.cooldown.toFixed(1)+'s':'冲刺');
      rush.style.setProperty('--amount',(100*(1-session.cooldown/(flags?6:7.5))).toFixed(1)+'%');
   }
   if(flags){
     set('teamPoints',String(flags.you));set('cpuPoints',String(flags.them));
     for(const [i,btn]of zoneButtons.entries()){
        const flag=flags.points[i];
        btn.dataset.team=team(flag.owner);
        btn.setAttribute('aria-pressed',String(i===session.target));
        btn.setAttribute('aria-label',zoneNames[i]+' 旗，'+(flag.owner===1?'我方':flag.owner===-1?flags.squad?'橙队':'电脑':'中立'));
        btn.style.setProperty('--pct',(Math.abs(flag.claim)*100).toFixed(2)+'%');
        btn.style.setProperty('--fill',flag.claim>=0?'#42f0b69e':'#ffa588bf');
     }
     const zone=flags.points[flags.zone];
     let notice=typed()?'点旗号自动跑向目标':'按 1 / 2 / 3 跑向旗帜';
     if(zone)notice=zone.duel?'人数相同，争夺暂停':zone.orange>zone.teal?'对手占优，换个旗圈':zone.owner===1?zone.name+' 旗已占领，每秒 +1':('占领 '+zone.name+' 旗　'+Math.floor(Math.max(zone.claim,0)*100)+'%');
     else if(session.target>=0)notice='前往 '+session.key+' 旗　'+Math.round(Math.hypot(p.x-target.xy[0],p.y-target.xy[1]))+' m';
     set('objectiveText',notice);
     return;
   }
   if(target)path.refresh(p.x,p.y);
   set('riderTask',target?.name||'');
   set('riderDist',near?'已到达':(path.road.length<2?'直线 ':'')+Math.round(path.length)+' m');
   const brg=path.bearing(p.x,p.y);
   id('riderArrow').toggleAttribute('hidden',near||brg==null);
   if(brg!=null&&!near)id('riderArrow').style.transform='rotate('+angle(brg-p.yaw).toFixed(3)+'rad)';
   set('objectiveText',ride?(session.stage===0?near?(typed()?'轻点下方「取车」':'按 E 上车，继续前进'):typed()?'向前推摇杆，在停车点取车':'按住 W 前进，Shift 跑步':session.stage===3?'冲向至善楼，别迟到！':'穿过绿色光圈，继续前进'):welcomeActions[session.stage]);
   guide.hidden=!!near&&!ride;id('hopTo').hidden=!!near||ride;id('challengeActions').hidden=guide.hidden&&id('hopTo').hidden;
   guide.setAttribute('aria-pressed',String(ride?session.assist:control.travelling()));
   put(guide.querySelector('span'),ride?(session.assist?'跟线已开':'跟线已关'):control.travelling()?'停止引路':'沿路线走');
   interact.hidden=!(near&&!flags&&(!ride||session.stage===0));
   if(!interact.hidden)put(id('useTarget').querySelector('span'),ride?'取车':' '+welcomeActions[session.stage]);
 }
 function finish(result){
    justScored=true;control.finish();sound.event(result.win?'win':'loss');
    classes.add('scored');classes.remove('boosting');
    set('resultTitle',result.title);set('resultMode',rules[session.mode].title+'　/　肇庆校区');
    set('resultScore',result.score);set('resultMessage',result.message);
    id('splits').replaceChildren();
    for(const [a,b]of result.lines){
       const div=document.createElement('div'),s=document.createElement('b');
       s.textContent=b;div.append(document.createTextNode(a),s);id('splits').append(div);
    }
    set('playAgain',session.mode==='welcome'?'再报到一次':'再来一次');
    id('saveMessage').hidden=true;
    id('resultArt').style.backgroundImage='url("'+id('arrivalArt').src+'")';
    score.showModal();score.scrollTop=0;score.focus({preventScroll:true});
 }
 score.addEventListener('cancel',e=>{e.preventDefault();id('scoreMenu').click()});
 function restart(){
    const mode=session.mode,dorm=session.dorm,squad=!!session.match?.squad;
    if(score.open)score.close();
    control.restart(mode,{dorm,squad});
 }
 id('playAgain').onclick=restart;id('retrySolo').onclick=restart;
 id('saveScore').onclick=async()=>{
   if(!session.finished)return;
   const result=session.finished;
   try{await card(result);set('saveMessage','成绩卡已生成，图片仅保存在本机。')}
   catch{set('saveMessage','无法下载图片，可以直接截屏保存。')}
   id('saveMessage').hidden=false;
 };
 // The same minimap coordinate conversion is used for both game modes.
 function map(ctx,c,k,thin){
   ctx.save();
   const dot=(xy,colour,r,letter=null)=>{
     const dx=(xy[0]-p.x)*k,dy=(p.y-xy[1])*k;
     const d=Math.hypot(dx,dy),scale=Math.min(1,(c-25)/Math.max(1,d));
     const x=c+dx*scale,y=c+dy*scale;
     ctx.beginPath();ctx.arc(x,y,r,0,T);ctx.fillStyle=colour;ctx.fill();
     ctx.strokeStyle='#0c3027';ctx.lineWidth=4;ctx.stroke();
     if(!letter)return;
     ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold '+Math.floor(1.44*r)+'px Arial';ctx.fillStyle='#05201c';ctx.fillText(letter,x,y+1);
   };
   if(session.match){
     for(const f of session.match.points)dot(f.xy,teamColour(f.owner),thin===1?25:16,f.name);
     for(const b of session.match.bots)dot([b.x,b.y],teamColour(b.team),12*thin);
   }else if(session.spot){
     const road=path.road;
     ctx.beginPath();ctx.lineCap='round';ctx.lineJoin='round';
     for(const [x,y]of road)ctx.lineTo(c+(x-p.x)*k,c+(p.y-y)*k);
     ctx.lineWidth=17*thin;ctx.strokeStyle='#15392edb';ctx.stroke();
     ctx.lineWidth=10*thin;ctx.strokeStyle='#8affd9';ctx.stroke();
     dot(session.spot.xy,teamColour(0),18*thin);
   }
   ctx.restore();
 }
 return {install,clear,step,act,special,choose,toggleAssist,setBike,session,
  get active(){return session.active},get timed(){return session.timed},get done(){return justScored},
  controls(input,dt){p.boosted=session.boost>0;return session.controls(input,p,dt)},
  render(cam){if(!session.active||justScored)return;update();world.draw(cam,path.road)},
  map,version:()=>session.match?Math.floor(session.time*15):path.serial,
  bearing:()=>session.spot?session.match?Math.atan2(session.spot.xy[0]-p.x,session.spot.xy[1]-p.y):path.bearing(p.x,p.y):null};
}
async function card(data){
 const c=document.createElement('canvas');c.width=1080;c.height=1440;
 const ctx=c.getContext('2d'),art=id('arrivalArt');
 await art.decode();ctx.drawImage(art,0,0,c.width,675);
 ctx.fillStyle='#0c272a';ctx.fillRect(0,670,1080,770);
 const fade=ctx.createLinearGradient(0,410,0,672);
 fade.addColorStop(0,'#0c272a00');fade.addColorStop(1,'#0c272a');ctx.fillStyle=fade;ctx.fillRect(0,410,1080,268);
 function text(s,x,y,size,color='#f7ffff',weight=560,align='left',max=944){
   ctx.textAlign=align;ctx.fillStyle=color;ctx.font=weight+' '+size+'px "Microsoft YaHei","PingFang SC",sans-serif';ctx.fillText(s,x,y,max);
 }
 text('广州应用科技学院   /   肇庆校区',68,664,33,'#a2facf');
 text(rules[data.mode].title,64,766,76);
 text(data.title,1010,762,42,'#a2facf',640,'right',400);
 text(data.score,64,890,91,'#ffe4a3',720);
 let y=979;
 for(const [a,b] of data.lines){
    ctx.fillStyle='#335354';ctx.fillRect(68,y-45,942,2);
    text(a,68,y+13,35);text(b,1009,y+13,35,'#acf5d1',600,'right');y+=82;
 }
 text('校园漫游   ·   单人挑战       '+new Date().toLocaleDateString('zh-CN'),68,1375,30,'#a4bbb6');
 text('模拟场景',1007,1375,30,'#a4bbb6',500,'right');
 const file=await new Promise(r=>c.toBlob(r,'image/png'));
 if(!file)throw Error('card');
 const a=document.createElement('a'),url=URL.createObjectURL(file);a.href=url;
 a.download='广应科·'+rules[data.mode].title+'·纪念卡.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),8000);
}

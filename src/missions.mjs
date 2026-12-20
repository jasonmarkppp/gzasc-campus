// Model-space anchors. The student's orientation is clockwise from the Y axis.
import {clamp} from './body.mjs';
import {Trail} from './trail.mjs';
export const rules={
 free:{title:'自由漫游'},
 ride:{title:'早八抢单车',icon:'bike',limit:60,
   summary:'离上课还有 60 秒。从东校门跑进校，取车后经过行政中心、科技广场，骑到至善楼。',
   keys:['按住 W 沿线前进，按住 Shift 跑到停车点。','靠近车按 E 上车，穿过两个标记后到课。','空格冲刺。A / D 可切出路线，Q 切换跟线辅助。'],
   touch:['向前推摇杆沿线跑进东门，推到底加速。','在停车点按“取车”，骑过两个标记后到课。','点“冲刺”加速。点“跟线”可切换转向辅助。']},
 welcome:{title:'新生报到',icon:'id',
   summary:'从东校门出发，领卡、借书，最后找到你的宿舍。路线为游戏模拟，实际报到请以学校通知为准。',
   keys:['到达每个地点后按 E 办理，收集四枚印章。','按 Q 沿路线走，按 B 骑车。也可以点“直达”。','任选一个宿舍区。进度只保存在本机。'],
   touch:['到达后点屏幕下方的动作，收集四枚印章。','可沿路线走、骑车，也可点“直达”。','任选一个宿舍区。进度只保存在本机。']},
 flags:{title:'操场夺旗',icon:'flag',limit:60,
   summary:'你是青队，对手是电脑控制的橙队。60 秒内占住旗帜，每面旗每秒得 1 分。高分获胜。',
   keys:['按 1 / 2 / 3 跑向 A / B / C，或用 WASD 自己跑。','进入旗圈并停留，直到换成己方颜色。','按空格冲刺。两人同圈时争夺暂停，换个点再抢。'],
   touch:['点 A / B / C 跑向旗帜，推摇杆可接管。','进入旗圈并停留，直到换成己方颜色。','点“冲刺”。两人同圈时争夺暂停，换个点再抢。']}
};
export const squadRule={
 summary:'你和两名电脑队友对战橙队三人。60 秒内争夺三面旗，每面旗每秒得 1 分。',
 rule:'圈内人多的一队能占旗，平局暂停。空格或点冲刺可加速。'
};
export const SAVE='campus.gzasc-zq.single.v1';
export function readProgress(){
 let obj;
 try{obj=JSON.parse(localStorage.getItem(SAVE)||'null')}catch{}
 const w=obj?.welcome,checkpoints={};
 for(const d of ['31','11']){
   const k=obj?.checkpoints?.[d]??(w?.dorm===d?w.step:null);
   if(Number.isInteger(k)&&k>0&&k<4)checkpoints[d]=k;
 }
 return {ride:Number.isFinite(obj?.ride)&&obj.ride>0&&obj.ride<=60?obj.ride:null,
   squad:Number.isInteger(obj?.squad)&&obj.squad>=0&&obj.squad<=180?obj.squad:null,
   flags:Number.isInteger(obj?.flags)&&obj.flags>=0&&obj.flags<=180?obj.flags:null,
   graduated:['31','11'].filter(key=>Array.isArray(obj?.graduated)&&obj.graduated.includes(key)),
   checkpoints,welcome:w&&Object.hasOwn(checkpoints,w.dorm)?{step:checkpoints[w.dorm],dorm:w.dorm}:null};
}
function save(info){try{localStorage.setItem(SAVE,JSON.stringify(info));return true}catch{return false}}
const dist=(p,xy)=>Math.hypot(p.x-xy[0],p.y-xy[1]);
const drive=(input,v)=>({...input,forward:v,side:0,spin:0,crouch:false});
export const raceStops=['rack','02','05','04'];
export const bikeSpot={name:'东门停车点',xy:[343,-320],aim:[326.625,-254.125,3.8]};
import {FieldMatch,field,pitchStart,flags,zoneNames} from './field.mjs';
export {FieldMatch,pitchStart,flags,radius,zoneNames} from './field.mjs';
export const welcomeActions=['领取报到单','领取校园卡','办理借阅','宿舍签到'];
export const welcomeItems=['报到单','校园卡','借阅证','宿舍钥匙'];
const arrival=(xy,aim)=>({xy,aim:[...aim,8]});
export function slot(key,landmarks){
 if(key==='rack')return bikeSpot;
 if(key==='startField')return pitchStart;
 return landmarks[key];
}
export class Session {
 constructor(spec,nav,events={}){
   this.events=events;this.grid=nav;
   this.places={...spec.landmarks,rack:bikeSpot};
   for(const [i,pos]of flags.entries())this.places[zoneNames[i]]=arrival(pos,field(0,0));
   this.follow=new Trail(nav,this.places);
   this.stop();
 }
 stop(){
   this.mode='free';this.time=0;this.stage=0;this.track=[];this.splits=[];
   this.follow.stop();this.match=null;this.running=false;this.countdown=0;this.finished=null;
   this.boost=0;this.cooldown=0;this.assist=true;this.target=-1;this.saved=true;
 }
 get active(){return this.mode!=='free'}
 get timed(){return !!rules[this.mode].limit}
 get remaining(){return this.timed?Math.max(0,rules[this.mode].limit-this.time):0}
 get key(){return this.match?zoneNames[this.target]:this.track[this.stage]}
 get spot(){return this.places[this.key]}
 get onRide(){return this.mode==='ride'&&this.stage>0}
 get range(){return this.mode==='ride'?(this.stage?7.5:3.55):10}
 near(p){return this.spot&&dist(p,this.spot.xy)<this.range}
 notice(s,good=false){this.events.note?.(s,good)}
 start(mode,p,{dorm='31',resume=false,squad=false}={}){
   this.stop();this.mode=mode;this.dorm=dorm==='11'?'11':'31';this.progress=readProgress();
   if(mode==='free')return;
   if(mode==='flags'){
      this.match=new FieldMatch(squad);p.place(pitchStart);
   }else if(mode==='ride'){
      this.track=raceStops;p.place(this.places['01']);
      const a=this.grid.route(p.x,p.y,...bikeSpot.xy)[1]||bikeSpot.xy;
      p.yaw=Math.atan2(a[0]-p.x,a[1]-p.y);p.pitch=.058;
   }else{
      this.track=['01','02','09',this.dorm];
      const prev=this.progress.checkpoints[this.dorm];
      if(resume&&prev)this.stage=prev;
      else {
         delete this.progress.checkpoints[this.dorm];
         this.progress.welcome=null;this.saved=save(this.progress);
      }
      p.place(this.places[this.track[Math.max(0,this.stage-1)]]);
   }
   this.countdown=this.timed?3:0;
   this.running=true;this.events.change?.();
 }
 setZone(index,p){
   if(!this.match||!this.running||!this.match.points[index])return;
   this.target=index;this.events.change?.();
 }
 dash(){
   if(!this.running||this.countdown>0||!this.timed||this.cooldown>0)return;
   this.boost=this.match?1.75:2.6;this.cooldown=this.match?6:7.5;this.events.fx?.('dash');
 }
 collect(p){
   if(!this.running||this.countdown||this.match)return false;
   if(!this.near(p)){this.notice('沿路线靠近'+this.spot.name);return false}
   if(this.mode==='ride'&&this.stage>0)return false;
   this.advance(p);return true;
 }
 advance(p){
   const n=this.stage++,title=this.places[this.track[n]].name;
   this.splits.push(this.time);this.follow.stop();
   if(this.mode==='ride'){
     if(!n){
       p.setBike(true);this.events.fx?.('bell');
       this.notice('取车成功，向行政中心出发',true);
     }else if(this.stage<this.track.length){this.notice('已通过'+title,true);this.events.fx?.('stamp')}
   }else{
     if(this.stage<4)this.progress.checkpoints[this.dorm]=this.stage;
     else delete this.progress.checkpoints[this.dorm];
     this.progress.welcome=this.stage<4?{dorm:this.dorm,step:this.stage}:null;
     if(this.stage===4&&!this.progress.graduated.includes(this.dorm))this.progress.graduated.push(this.dorm);
     this.saved=save(this.progress);
     if(this.stage<4){this.events.fx?.('stamp');this.notice('已获得'+welcomeItems[n],true)}
   }
   if(this.stage>=this.track.length){this.end(true);return}
   this.events.change?.();
 }
 controls(raw,p,dt){
   if(!this.running)return raw;
   if(this.countdown>0)return {...drive(raw,0),run:false};
   if(this.match){
      if(raw.forward||raw.side){if(this.target!==-1){this.target=-1;this.events.change?.()}}
      // Keeping the player's camera free lets them look at the rival mid-run.
      if(this.target!==-1){
         const [x,y]=this.spot.xy;
         if(Math.hypot(x-p.x,y-p.y)<1.85){this.target=-1;this.events.change?.();return drive(raw,0)}
         const yaw=Math.atan2(x-p.x,y-p.y);
         const d=Math.atan2(Math.sin(yaw-p.yaw),Math.cos(yaw-p.yaw));
         if(!raw.spin)p.yaw+=clamp(d*dt*4,-dt*2.8,dt*2.8);
         return {...raw,side:Math.sin(yaw-p.yaw),forward:Math.cos(yaw-p.yaw),run:1,crouch:false};
      }
      return {...raw,run:raw.crouch?0:1};
   }
   if(this.mode!=='ride')return raw;
   if(this.assist&&raw.forward>.17&&Math.abs(raw.side)<.52&&!raw.spin){
     if(!this.stage&&this.near(p))return drive(raw,0);
     if(!this.follow.key&&!this.follow.begin(p,this.key,Math.max(1.2,this.range-.65)))return raw;
     const assisted=this.follow.drive(p,drive(raw,0),dt);
     const pressure=clamp(raw.forward,0,1);
     return {...assisted,forward:assisted.forward*pressure,side:assisted.side*pressure};
   }
   if(this.follow.key)this.follow.stop();
   return raw;
 }
 step(dt,p){
   if(!this.running)return;
   if(!Number.isFinite(dt)||dt<=0)return;
   if(this.countdown>0){
     const prior=Math.ceil(this.countdown),elapsed=Math.min(dt,this.countdown);
     this.countdown=Math.max(0,this.countdown-elapsed);dt-=elapsed;
     if(prior!==Math.ceil(this.countdown))this.events.fx?.(this.countdown?'tick':'go');
     if(dt<1e-9)return;
   }
   dt=this.timed?Math.min(dt,this.remaining):dt;
   this.boost=Math.max(0,this.boost-dt);this.cooldown=Math.max(0,this.cooldown-dt);
   this.time+=dt;
   if(this.timed&&this.remaining<1e-7)this.time=rules[this.mode].limit;
   if(this.match){
     this.match.update(dt,p,(i,k)=>{
        this.events.fx?.(k===1?'stamp':'rival');
        this.notice((k===1?'我方占领 ':this.match.squad?'橙队占领 ':'电脑占领 ')+zoneNames[i]+' 旗',k===1);
     });
   }else if(this.onRide&&this.near(p))this.advance(p);
   if(this.timed&&this.remaining<.00001&&!this.finished)this.end(false);
 }
 end(win){
   if(!this.running)return;
   const match=this.match,info=this.progress;
   let title,score,message,record=false,lines=[];
   if(match){
     title=match.you>match.them?'夺旗胜利':match.you===match.them?'势均力敌':'惜败一局';
     score=match.you+' : '+match.them;
     const type=match.squad?'squad':'flags';
     lines=[['赛制',match.squad?'3 对 3 · 电脑队友':'1 对 1 · 电脑对手'],['我方夺旗',match.hits+' 次']];
     if(match.squad)lines.push(['亲自参与',match.personal+' 次']);
     lines.push(['本机最高',Math.max(match.you,info[type]||0)+' 分']);
     record=info[type]==null||match.you>info[type];
     if(record){info[type]=match.you;this.saved=save(info)}
     message=match.you>match.them?'稳住两面旗，就是获胜的关键。':'试试抢下对手刚离开的旗帜。';
   }else if(this.mode==='ride'){
     title=win?'赶上早八了！':'上课铃响了';
     score=win?this.time.toFixed(2)+' 秒':this.stage+' / '+this.track.length+' 站';
     lines=this.track.map((k,i)=>[this.places[k].name,this.splits[i]==null?'未到达':this.splits[i].toFixed(2)+' 秒']);
     if(win){
        record=info.ride==null||this.time<info.ride;
        if(record){info.ride=this.time;this.saved=save(info)}
     }
     message=win?'提前 '+this.remaining.toFixed(1)+' 秒抵达至善楼。':'沿线前进，长直路上用冲刺能省下不少时间。';
     if(info.ride!=null)message+=' 本机最快 '+info.ride.toFixed(2)+' 秒。';
   }else{
     title='报到完成';score='欢迎来广应科';
     lines=this.track.map((k,i)=>[this.places[k].name,welcomeItems[i]+'　✓']);
     message='宿舍在'+this.places[this.dorm].name+'，两条报到路线已完成 '+info.graduated.length+' 条。';
   }
   if(!this.saved)message='当前浏览器未能保存记录，可以下载成绩卡留念。';
   else if(record)message='刷新本机纪录！ '+message;
   this.running=false;this.target=-1;this.follow.stop();
   this.finished={mode:this.mode,title,score,lines,message,record,win:match?match.you>match.them:win};
   this.events.finish?.(this.finished);
 }
}

// All sample data is generated locally. No remote assets or autoplay.
export function soundscape(){
 let ctx,bus,noise,muted=false,last=-1,count=0;
 function begin(){
    if(muted)return;
    try{
      if(!ctx){
        const Engine=globalThis.AudioContext||globalThis.webkitAudioContext;
        if(!Engine)return;
        ctx=new Engine({latencyHint:'interactive'});
        bus=ctx.createGain();bus.gain.value=.31;bus.connect(ctx.destination);
        noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.44),ctx.sampleRate);
        const channel=noise.getChannelData(0);
        for(let i=0;i<channel.length;i++)channel[i]=(Math.random()+Math.random()-1)*.94;
      }
      if(ctx.state==='suspended')ctx.resume().catch(()=>{});
    }catch{}
 }
 function mute(value){
    muted=value;
    if(!muted)begin();
    if(bus)bus.gain.setTargetAtTime(muted?0:.31,ctx.currentTime,.014);
 }
 function envelope(time,peak,duration){
   const v=ctx.createGain();
   v.gain.setValueAtTime(.00001,time);
   v.gain.linearRampToValueAtTime(peak,time+.006);
   v.gain.exponentialRampToValueAtTime(.00001,time+duration);
   v.connect(bus);return v;
 }
 function tone(time,f0,f1,amplitude,duration){
   const m=ctx.createOscillator();
   m.frequency.setValueAtTime(f0,time);m.frequency.exponentialRampToValueAtTime(f1,time+duration*.64);
   m.connect(envelope(time,amplitude,duration));m.start(time);m.stop(time+duration+.008);
 }
 function brush(time,hz,q,gain,duration){
   const m=ctx.createBufferSource(),f=ctx.createBiquadFilter();
   f.type='bandpass';f.frequency.value=hz;f.Q.value=q;
   m.buffer=noise;m.playbackRate.value=.93+Math.random()*.14;
   m.connect(f);f.connect(envelope(time,gain,duration));
   m.start(time,.058*Math.random());m.stop(time+duration+.008);
 }
 // Impact frequency, sole scuff, scuff gain, decay.
 const surfaces={1:[82,3270,.53,.233],2:[104,1430,.42,.129],3:[125,1940,.335,.137],
                 4:[86,742,.26,.194],6:[117,1580,.36,.178]};
 function step(kind,amplitude,landing=false){
   if(!ctx||muted||ctx.state!=='running')return;
   const t=ctx.currentTime+.005;
   if(t-last<.065&&!landing)return;
   last=t;count++;
   const [base,hz,g,tail]=surfaces[kind]||surfaces[3];
   const strength=amplitude*(.91+Math.random()*.15)*(landing?1.12:1);
   const freq=base*(count%2?1.056:.98)*(.931+Math.random()*.125);
   tone(t,freq*1.46,freq*.57,.23*strength,landing?.204:.142);
   brush(t,freq*2.37,.8,.74*strength,.154);
   brush(t+.013,hz,.68,g*strength,tail);
   if(kind===1)brush(t+.051,5830,.62,.18*strength,.211);
   if(landing||kind===6)tone(t+.019,freq*.92,freq*.52,.129*strength,.23);
   if(landing)brush(t+.061,hz*.6,.74,.31*strength,.159);
 }
 function cue(finished=false){
   if(!ctx||muted||ctx.state!=='running')return;
   const now=ctx.currentTime+.015;
   (finished?[494,622,740,988]:[622,830]).forEach((f,i)=>tone(now+.093*i,f,f,.115,.46));
 }
 function event(which){
    if(!ctx||muted||ctx.state!=='running')return;
    const t=ctx.currentTime+.006;
    if(which==='stamp'||which==='win')return cue(which==='win');
    if(which==='bell'){
      for(const q of [t,t+.152]){
         for(const [note,gain]of [[1120,.105],[2195,.056],[2825,.027],[4380,.021]])tone(q,note,note*.999,gain,.69);
      }
    }else if(which==='dash'){brush(t,1470,.44,.42,.366);tone(t,247,552,.085,.28)}
    else if(which==='loss'||which==='rival'){tone(t,365,314,.137,.24);tone(t+.12,306,237,.11,.34)}
    else if(which==='go'){tone(t,932,932,.16,.42)}
    else tone(t,584,584,.13,.165);
 }
 return {begin,mute,step,cue,event};
}

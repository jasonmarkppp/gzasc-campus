// Joint rotations are local XYZ (radians). The input phase is integrated
// from actual ground travel, shared by the sound, the feet and the camera.
const {PI,sin,cos,abs,acos,sqrt,min,max,atan2}=Math;
const clamp=(v,a,b)=>max(a,min(v,b)),mix=(a,b,t)=>a+(b-a)*t;
const sm=x=>(x=clamp(x,0,1),x*x*(3-2*x));
function legCurve(c,gait,fast,duck){
 const phase=((c/PI)%2+2)%2;
 const stance=.92-fast*.26+duck*.06;
 const t=phase<stance?phase/stance:1-(phase-stance)/(2-stance);
 const back=phase>=stance;
 const swing=back?sin(PI*t):0;
 const amp=(.389+.064*fast-.147*duck)*gait;
 // Roll the shoe onto the toe before it leaves the ground. The heel and
 // ball have different lever arms from the ankle.
 const tilt=gait*(!back?
     .118*(1-sm(t*6))-(.256+fast*.46)*sm((t-.71)/.29):
     .118-(.375+fast*.46)*sm((t-.262)/.54));
 let lift=sin(abs(tilt))*(tilt>=0?.083:.162)+.091*(cos(tilt)-1);
 lift+=gait*swing*(.097+.181*fast-.038*duck)*(.941+.321*(t-.55));
 const z=amp*(2*(back?sm(t):t)-1)+(.049+fast*.116)*swing*gait;
 return {z,tilt,lift};
}
export function motion({step=0,walk=0,run=0,duck=0,air=0,rise=0,settle=0,breath=0,turn=0,under=null}={}){
 const p={},set=(name,x,y=0,z=0)=>{p[name]=[x,y,z]};
 const cyc=cos(step),sw=sin(step),swing=walk*(1-air),jolt=cos(step*2)*swing;
 const hipBack=duck*.137+settle*.047+.007;
 const bob=.0105*swing*(1-jolt)-.019*settle;
 let h=.892-.305*duck-.105*settle+.002*breath+bob;
 const feet=[];
 for(const s of [-1,1]){
   let {z,tilt,lift}=legCurve(step+(s<0?PI:0),walk,run,duck);
   z+=s*.032*(1-walk);
   z=mix(z,s>0?-.212-.074*rise:.282-.081*rise,air);
   tilt=mix(tilt,s>0?-.209+.06*rise:-.682+.25*rise,air);
   lift=mix(lift,s>0?.156+.064*rise:.231-.032*rise,air);
   const ground=under?under(s*.112,z):0;
   const ankle=.096+lift+ground;
   z-=hipBack;
   feet.push({z,tilt,ankle,s});
   // Limit the pelvis by whichever foot is currently supporting the weight.
   h=min(h,ankle+sqrt(max(.185,.8115*.8115-z*z)));
 }
 const lean=.046+.062*swing+.166*run+.515*duck+.115*air+.222*settle;
 const twist=swing*(cyc*.093+sw*.051)*(1+.52*run)+.131*air;
 const roll=.029*sw*swing-.081*turn;
 p.shift=[-.017*sin(step-.34)*swing+.003,.0+h-.91,hipBack];
 set('Hips',0,0,0);
 set('Chest',-lean,twist,roll);
 set('Neck',lean*.48,-twist*.49,-roll*.36);
 set('Head',lean*.48-.025+.014*breath+.069*duck,-twist*.39-.22*turn,-roll*.51-.023);
 set('Rucksack',-.043-.065*run-.049*air-.052*jolt+.029*sw*swing,-.18*twist,roll*.3);
 for(const {z,tilt,ankle,s}of feet){
   const side=s<0?'R':'L',a=.406,b=.408,d=h-ankle;
   const knee=-acos(clamp((d*d+z*z-a*a-b*b)/(2*a*b),-1,1));
   const thigh=atan2(-z,d)-atan2(b*sin(knee),a+b*cos(knee));
   set('Thigh'+side,thigh,0,.016*s+.037*sin(step)*swing);
   set('Calf'+side,knee);
   set('Foot'+side,tilt-thigh-knee,-s*.072,-.016*s-.033*sin(step)*swing);
   // The arm on the same side as the advancing foot swings backwards.
   const phase=s*cos(step+.27);
   let elbow=.255+.147*swing+.744*run+.643*duck+.029*breath-.095*phase*swing;
   let arm=lean-.167-.42*run-.051*duck-phase*(.439+.286*run)*swing;
   arm=mix(arm,lean-.171+s*.566+rise*.293,air);
   elbow=mix(elbow,.81-.172*s,air);
   set('UpperArm'+side,arm,s*(.029+.055*run),s*(.028+.083*run+.099*duck+.663*air));
   set('LowerArm'+side,elbow,s*(.019+.151*run+.276*duck),-s*(.053+.055*run));
   set('Hand'+side,-.073-.075*run,0,.034*s);
 }
 return p;
}

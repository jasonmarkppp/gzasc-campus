import * as T from 'three';
// These atlas channels multiply the original species' colours. White (00)
// means wood or an already sculpted petal and uses no cut-out.
export function leafAtlas(){
 const n=256,w=n*2,data=new Uint8ClampedArray(w*w*4);
 const smooth=(x,y,t)=>{
   const a=Math.max(0,Math.min(1,(t-x)/(y-x)));return a*a*(3-2*a);
 };
 let seed=58422;
 const next=()=>{seed=Math.imul(seed,1664525)+1013904223|0;return (seed>>>0)/4294967296};
 for(let j=0,i=0;j<w;j++){
   for(let u=0;u<w;u++,i+=4){
      const x=((u+.5)%n/n-.5)*2.06,y=((j+.5)%n/n-.5)*2.06;
      let r=1,g=1,b=1,a=1;
      const grain=(next()+next()-1)*.067;
      if(j<n&&u<n){
         // Folded bougainvillea bracts have a sculpted rim. Use only
         // venation and pigmentation here so the rim remains geometric.
         const vein=1-smooth(.002,.046,Math.abs(y));
         const lines=x-.32*Math.abs(y)+.104*x*y*y+.052*Math.sin(y*2.29);
         const crease=smooth(.879,.998,Math.cos(30*lines))*smooth(.057,.24,Math.abs(y));
         const fade=.882+.073*x-.068*y*y+.151*vein+.078*crease+grain;
         r=fade+.067*vein;g=fade+.055*crease;b=fade;
         if(Math.abs(x)<.045&&Math.abs(y)<.045)r=g=b=1;
      }else if(j<n&&u>=n){
         // Radial overlapping petals on the real flowering twigs.
         const l=Math.hypot(x,y),ang=Math.atan2(y,x);
         const h=ang-.37+.073*Math.sin(3*ang+l*2);
         const edge=.804+.16*Math.cos(5*h)+.038*Math.sin(10*h)+.022*Math.sin(17*h);
         const fold=.5+.5*Math.cos(5*h-1.2*l);
         const cross=.014*Math.cos(39*ang)+.013*Math.sin(22*ang-6*l);
         const value=.57+.255*l+.195*fold+cross+grain;
         r=value;g=value*(.8+.22*fold);b=value*(.89+.09*l);
         a=smooth(-.015,.015,edge-l);
         const core=1-smooth(.03,.21,l);
         const dust=smooth(.56,.97,Math.cos(11*ang+.3))*(1-smooth(.02,.043,Math.abs(l-.165-.038*Math.sin(ang*6))));
         r+=.39*core+.46*dust;g+=.41*core+.77*dust;b+=.24*core;
      }else if(j>=n){
         const variant=u>=n;
         const v=y+Math.sin((x+1)*Math.PI)*.054;
         const blade=Math.pow(Math.max(0,1-x*x),variant?.67:.81);
         const rad=blade*(.92-.136*x+.012*Math.sin(x*69)+.009*Math.cos(x*37));
         const rim=rad-Math.abs(v);
         const mid=1-smooth(.001,.032,Math.abs(v));
         const branch=x-Math.abs(v)*(.54+.09*x)+.034*Math.sin(2.1*v+2*x);
         const nerve=smooth(.908,1,Math.cos(22*branch-1.5*Math.sign(v)))*smooth(0,.43,rim);
         const shine=variant?.062:.015;
         const fold=.745+shine+.089*Math.sin(v*3.8)+.048*x+.14*rim+.17*mid+.095*nerve+grain;
         r=fold*(.927+.13*x)+.156*mid;
         g=fold+.075-.071*Math.abs(v);
         b=fold*(.88+.04*x);
         a=smooth(-.017,.017,rim);
      }
      data[i]=255*r;data[i+1]=255*g;data[i+2]=255*b;data[i+3]=255*a;
   }
 }
 const atlas=new T.DataTexture(new Uint8Array(data.buffer),w,w,T.RGBAFormat,T.UnsignedByteType);
 atlas.magFilter=T.LinearFilter;atlas.minFilter=T.LinearMipMapLinearFilter;
 atlas.generateMipmaps=true;atlas.anisotropy=2;atlas.needsUpdate=true;
 return atlas;
}

import * as T from 'three';
// Real local radiance baked on the CPU against the campus triangle mesh.
// The atlas records incident light in sqrt(RGB) with a scale of 1.5.
// Geometry and normals are in Three's Y-up metre frame.
export async function localLight(assetBytes){
 const bytes=await assetBytes(document.getElementById('localLight'));
 const source=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(source.getUint32(0,true)!==0x4652515a)throw Error('反射贴图格式不正确。');
 const end=8+source.getUint32(4,true);
 const {cols,rows,coords}=JSON.parse(new TextDecoder().decode(bytes.subarray(8,end)));
 const img=await createImageBitmap(new Blob([bytes.subarray(end)],{type:'image/jpeg'}),
    {premultiplyAlpha:'none',colorSpaceConversion:'none'});
 if(img.width!==cols*256||img.height!==rows*128)throw Error('反射贴图缺少部分区域。');
 const atlas=new T.Texture(img);
 atlas.minFilter=T.LinearFilter;atlas.magFilter=T.LinearFilter;atlas.flipY=false;
 atlas.generateMipmaps=false;atlas.needsUpdate=true;
 // Grid address -> two closest outdoor samples, plus their world positions.
 // Select in the plane of the site so tall windows see their own courtyard.
 const w=1024,h=368,n=w*h,x0=-1220,z0=-268,unit=2;
 const primary=new Float32Array(n*4),secondary=new Float32Array(n*4);
 const d0=new Float32Array(n).fill(1e8),d1=new Float32Array(n).fill(1e8);
 coords.forEach(([x,y,z],id)=>{
    const a=(x-x0)/unit,b=(z-z0)/unit;
    for(let j=Math.max(0,Math.floor(b-43));j<Math.min(h,b+43);j++){
       for(let i=Math.max(0,Math.floor(a-43));i<Math.min(w,a+43);i++){
          const d=(a-i-.5)**2+(b-j-.5)**2,u=i+j*w,k=u*4;
          if(d>=d1[u])continue;
          let pool=secondary;
          if(d<d0[u]){
             d1[u]=d0[u];
             secondary[k]=primary[k];secondary[k+1]=primary[k+1];secondary[k+2]=primary[k+2];secondary[k+3]=primary[k+3];
             d0[u]=d;pool=primary;
          }else d1[u]=d;
          pool[k]=x;pool[k+1]=y;pool[k+2]=z;pool[k+3]=id+1;
       }
    }
 });
 const map=values=>{
    const t=new T.DataTexture(values,w,h,T.RGBAFormat,T.FloatType);
    t.minFilter=t.magFilter=T.NearestFilter;t.generateMipmaps=false;t.needsUpdate=true;return t;
 };
 const uniforms={
   localAtlas:{value:atlas},directProbe:{value:map(primary)},secondProbe:{value:map(secondary)},
   probeLayout:{value:new T.Vector2(cols,rows)},
   range2D:{value:new T.Vector4(x0,z0,w*unit,h*unit)}
 };
 const code=String.raw`
 uniform highp sampler2D localAtlas;
 uniform highp sampler2D directProbe;
 uniform highp sampler2D secondProbe;
 uniform vec2 probeLayout;
 uniform vec4 range2D;
 vec3 queryLocal(vec4 p,vec3 ray,vec3 pt,float planeSize){
    float a=max(0.,p.w-1.);
    vec2 anchor=vec2(mod(a,probeLayout.x),floor(a/probeLayout.x));
    vec3 delta=pt-p.xyz;
    // Parallax correction with a broader envelope for high reflections.
    float z=planeSize+max(0.,delta.y)*1.65+max(0.,length(delta.xz)-12.)*.86;
    vec3 corrected=normalize(ray*z+delta);
    vec2 lonlat=vec2(atan(corrected.x,-corrected.z)*.15915494309+.5,.5-asin(clamp(corrected.y,-1.,1.))*.318309886);
    vec2 loc=clamp(lonlat,vec2(.0021,.0042),vec2(.9979,.9958));
    vec3 rc=texture2D(localAtlas,(anchor+loc)/probeLayout).rgb*1.50;
    return rc*rc;
 }
 vec3 campusLight(vec3 pt,vec3 ray,vec3 n,float w,out float valid){
    vec2 anchor=pt.xz+n.xz*(1.-w)*7.;
    vec2 gridUV=(anchor-range2D.xy)/range2D.zw;
    vec4 a=texture2D(directProbe,gridUV);
    vec4 b=texture2D(secondProbe,gridUV);
    vec2 gap=vec2(length(a.xz-anchor),length(b.xz-anchor));
    valid=step(.5,a.w)*(1.-smoothstep(42.,75.,gap.x));
    float planeSize=mix(48.,25.,w);
    vec3 first=queryLocal(a,ray,pt,planeSize);
    vec3 next=queryLocal(b,ray,pt,planeSize);
    float f=step(.5,b.w)*clamp((gap.y-gap.x)*.083,0.,1.);
    return mix(next,first,mix(1.,.5+.5*f,step(.5,b.w)));
 }
 `;
 return function finish(mat){
   if(!/镀膜玻璃|水面/.test(mat.name)||mat.userData.probes)return;
   const water=mat.name.includes('水面');
   mat.userData.probes=true;
   const before=mat.onBeforeCompile.bind(mat);
   mat.customProgramCacheKey=()=>water?'local-water-2':'local-glass-2';
   mat.onBeforeCompile=(shader,...args)=>{
     before(shader,...args);Object.assign(shader.uniforms,uniforms);
     if(!water){
       const vary='varying vec3 vCampusPos;\n';
       shader.vertexShader=vary+shader.vertexShader.replace('#include <project_vertex>','vCampusPos=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
       shader.fragmentShader=vary+shader.fragmentShader;
     }
     shader.fragmentShader=code+shader.fragmentShader;
     const effect=water?
     'float amount=(.16+.58*Fview)*density*(1.-smoothstep(86.,340.,distanceToEye));outgoingLight=mix(outgoingLight*vec3(.75,.89,.94),bounce*vec3(.89,.96,.99),amount);':
     'float amount=(.15+.41*Fview)*density*(1.-smoothstep(82.,290.,distanceToEye));outgoingLight=mix(outgoingLight*.92,bounce*vec3(.73,.874,.97),amount);';
     shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',[
       'vec3 worldNormal=inverseTransformDirection(normal,viewMatrix);',
       'vec3 rayPath=normalize(vCampusPos-cameraPosition);',
       'float distanceToEye=length(vCampusPos-cameraPosition);',
       'float density=0.;',
       'float Fview=pow(1.-clamp(dot(-rayPath,worldNormal),0.,1.),3.6);',
       'vec3 bounce=campusLight(vCampusPos,reflect(rayPath,worldNormal),worldNormal,'+(water?'1.':'0.')+',density);',
       effect,
       '#include <opaque_fragment>'
     ].join('\n'));
   };
 };
}

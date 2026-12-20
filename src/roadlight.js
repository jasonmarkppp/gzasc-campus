import * as T from 'three';
// Preserve the Blender material's world-space scale. The four source PBR
// maps in the HTML are the original 4096² JPEGs, with no network requests.
const files=['asphaltNormal','asphaltRough','grassNormal','paverNormal'];
async function loadMap(id,assetBytes,limited){
   const bytes=await assetBytes(document.getElementById(id));
   const side=limited?1024:2048;
   let bitmap;
   try{
     bitmap=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}),{
       colorSpaceConversion:'none',premultiplyAlpha:'none',resizeWidth:side,resizeHeight:side,resizeQuality:'high'
     });
   }catch{
     const image=new Image();
     const url=URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}));
     try{image.src=url;await image.decode();bitmap=image}finally{URL.revokeObjectURL(url)}
   }
   const tex=new T.Texture(bitmap);
   tex.name=id;tex.wrapS=tex.wrapT=T.RepeatWrapping;
   tex.flipY=false;tex.anisotropy=limited?2:6;tex.colorSpace=T.NoColorSpace;
   tex.needsUpdate=true;
   return tex;
}
export async function groundLight(site,assetBytes,limited){
 if(!document.getElementById('asphaltNormal'))return;
 const maps=[];
 for(const name of files)maps.push(await loadMap(name,assetBytes,limited));
 const [asphalt,rough,grass,paving]=maps;
 const targets=new Set();
 site.traverse(obj=>{
    if(!obj.isMesh||obj.isInstancedMesh||targets.has(obj.material))return;
    const m=obj.material;
    const key=/沥青/.test(m.name)?0:/草坪/.test(m.name)?1:/广场铺地/.test(m.name)?2:-1;
    if(key<0)return;
    targets.add(m);
    const ground=[asphalt,grass,paving][key];
    const factors=[.41,/球场/.test(m.name)?.43:.56,.39];
    const prior=m.onBeforeCompile.bind(m),old=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>old+'-world-normal-'+key;
    m.onBeforeCompile=(shader,...args)=>{
       prior(shader,...args);
       shader.uniforms.siteNormals={value:ground};
       shader.uniforms.detailDepth={value:factors[key]};
       if(key===0)shader.uniforms.streetRough={value:rough};
       const uv=key===2?'vAoMapUv':'vMapUv';
       shader.fragmentShader='uniform sampler2D siteNormals;\nuniform float detailDepth;\n'+(key===0?'uniform sampler2D streetRough;\n':'')+shader.fragmentShader;
       // A world-oriented normal is robust at nearly vertical kerbs,
       // where an ordinary UV tangent frame of planar UVs would be singular.
       const snippet=[
        '#include <normal_fragment_maps>',
        'vec3 geoGround=inverseTransformDirection(normal,viewMatrix);',
        'vec2 tangentSlope=texture2D(siteNormals,'+uv+').rg*2.-1.;',
        'float relief=detailDepth*smoothstep(.51,.94,geoGround.y);',
        'vec3 fineGround=vec3(tangentSlope.x,0.,-tangentSlope.y);',
        'normal=normalize(normal+mat3(viewMatrix)*fineGround*relief);',
        key===0?'roughnessFactor=clamp(.388+.53*texture2D(streetRough,vMapUv).r,.5,.9);':'',
       ].join('\n');
       shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',snippet);
    };
 });
}

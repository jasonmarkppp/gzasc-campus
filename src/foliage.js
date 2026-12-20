import * as T from 'three';
import {leafAtlas} from './leaf-atlas.js';

// The 4K canopy atlas is appropriate at campus scale. At eye level swap in
// the native branches and foliage, without doubling trunks or casting two shadows.
export async function nearFoliage(stage,groups,assetBytes,lowPower) {
  const compressed=await assetBytes(document.getElementById('branchData'));
  const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
  const packed=await new Response(stream).arrayBuffer();
  const header=new DataView(packed),bytes=header.getUint32(4,true);
  if(header.getUint32(0)!==0x504c4e54||bytes>100000)throw Error('读取植物网格失败。');
  const offset=8+bytes;
  const definitions=new Map(JSON.parse(new TextDecoder().decode(new Uint8Array(packed,8,bytes))).map(v=>[v.name,v]));
  const meshes=new Map(),lods=[];
  const matrix=new T.Matrix4(),loc=new T.Vector3();
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.82,metalness:0,
    map:leafAtlas(),alphaTest:.33,alphaToCoverage:true});
  mat.shadowSide=T.DoubleSide;
  mat.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 plantPoint; varying float plantWood;\n'+s.vertexShader.replace('#include <begin_vertex>',[
      '#include <begin_vertex>',
      'plantPoint=position;',
      'plantWood=1.-step(.0015,distance(uv,vec2(64./255.)));'
    ].join('\n'));
    s.fragmentShader=`varying vec3 plantPoint;
     varying float plantWood;
     float woodHash(vec2 p){
        vec3 x=fract(p.xyx*vec3(.1031,.1077,.0986));
        x+=dot(x,x.yzx+13.45);
        return fract((x.x+x.y)*x.z);
     }
     float woodNoise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(woodHash(i),woodHash(i+vec2(1,0)),f.x),
                   mix(woodHash(i+vec2(0,1)),woodHash(i+1.),f.x),f.y);
     }
    `+s.fragmentShader;
    s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      if(plantWood>.7){
        vec2 p=vec2(atan(plantPoint.z,plantPoint.x)*.214,plantPoint.y);
        float fib=woodNoise(p*vec2(17.,3.1));
        float grain=woodNoise(p*vec2(91.,9.)+fib*2.79);
        float lichen=woodNoise(p*vec2(9.5,6.2));
        float f=1.-smoothstep(.004,.05,length(fwidth(plantPoint)));
        diffuseColor.rgb*=mix(vec3(.93),vec3(.658+.36*fib+.413*grain),f);
        diffuseColor.rgb+=f*vec3(.024,.034,.016)*smoothstep(.66,.97,lichen);
      }
    `);
    s.fragmentShader=s.fragmentShader.replace('#include <lights_fragment_end>',[
      '#include <lights_fragment_end>',
      'reflectedLight.indirectDiffuse += diffuseColor.rgb*vec3(0.032,0.055,0.028);'
    ].join('\n'));
  };
  function makeGeometry(spec){
    if(meshes.has(spec.name))return meshes.get(spec.name);
    const g=new T.BufferGeometry();
    const vertices=new Uint16Array(packed,offset+spec.coord,spec.v*3);
    const xyz=new Float32Array(vertices.length);
    for(let i=0;i<vertices.length;i++)xyz[i]=spec.min[i%3]+spec.size[i%3]*vertices[i]/65535;
    g.setAttribute('position',new T.BufferAttribute(xyz,3));
    g.setAttribute('normal',new T.BufferAttribute(new Int8Array(packed,offset+spec.normal,spec.v*3),3,true));
    g.setAttribute('color',new T.BufferAttribute(new Uint8Array(packed,offset+spec.color,spec.v*3),3,true));
    g.setAttribute('uv',new T.BufferAttribute(new Uint8Array(packed,offset+spec.uv,spec.v*2),2,true));
    const I=spec.wide?Uint32Array:Uint16Array;
    g.setIndex(new T.BufferAttribute(new I(packed,offset+spec.index,spec.f*3),1));
    g.computeBoundingSphere();
    meshes.set(spec.name,g);
    return g;
  }
  for(const far of groups){
    if(!far.material.isMeshBasicMaterial||!far.material.alphaTest)continue;
    const label=[far.name,far.parent?.name,far.geometry.name].join(' ');
    const key=label.match(/(?:tree|bloom|acacia|bush|azalea|fern|grass|bougain)\d+/)?.[0];
    const spec=definitions.get(key);
    if(!spec)continue;
    const tree=/tree|bloom|acacia/.test(key);
    const small=/grass|fern/.test(key);
    const flowers=/bougain/.test(key);
    const limit=(tree?55:small?13:flowers?34:26)*(lowPower?.75:1);
    const cap=Math.min(far.count,Math.ceil(2500000/spec.f));
    const near=new T.InstancedMesh(makeGeometry(spec),mat,cap);
    near.name='近景 · '+key;
    near.castShadow=near.receiveShadow=true;
    near.frustumCulled=false;
    near.count=0;
    near.visible=false;
    near.matrixAutoUpdate=false;
    near.matrix.copy(far.matrixWorld);
    near.instanceMatrix.setUsage(T.DynamicDrawUsage);
    stage.add(near);
    let medium=null;
    if(spec.medium){
       medium=new T.InstancedMesh(makeGeometry(spec.medium),mat,far.count);
       medium.name='中景 · '+key;
       medium.castShadow=medium.receiveShadow=true;
       medium.frustumCulled=false;medium.count=0;medium.visible=false;
       medium.matrixAutoUpdate=false;medium.matrix.copy(far.matrixWorld);
       medium.instanceMatrix.setUsage(T.DynamicDrawUsage);stage.add(medium);
    }
    far.computeBoundingSphere();
    const positions=new Float32Array(far.count*3);
    for(let i=0;i<far.count;i++){
      far.getMatrixAt(i,matrix);loc.setFromMatrixPosition(matrix).applyMatrix4(far.matrixWorld);
      positions[3*i]=loc.x;positions[3*i+1]=loc.y+(tree?3.7:.64);positions[3*i+2]=loc.z;
    }
    lods.push({far,near,medium,positions,orig:far.instanceMatrix.array.slice(),cap,limit,spec,tree,flowers,chosen:new Set(),reduced:new Set(),serial:''});
  }
  if(!lods.length||[...definitions.keys()].some(key=>!meshes.has(key)))throw Error('近景植被与浏览模型不匹配。请重新打开完整图集。');
  let lastCell='';
  const sight=new T.Frustum(),broad=new T.Matrix4(),view=new T.PerspectiveCamera();
  let dirty=false;
  return function update(p,highRes=false,motion='',camera=null,dir=null){
    const key=[Math.floor(p.x/3),Math.floor(p.y/3),Math.floor(p.z/3),highRes,motion,
      motion?Math.round(Math.atan2(dir.x,dir.z)*7):0,motion?Math.round(dir.y*6):0,motion?Math.round(camera.fov/8):0].join('#');
    if(key===lastCell)return false;
    lastCell=key;
    if(motion){
       view.fov=Math.min(123,camera.fov+19);view.aspect=camera.aspect;view.far=112;
       view.updateProjectionMatrix();
       sight.setFromProjectionMatrix(broad.multiplyMatrices(view.projectionMatrix,camera.matrixWorldInverse));
    }
    const candidates=[];
    for(const row of lods){
      const {positions,tree,limit}=row;
      row.chosen.clear();row.reduced.clear();
      const span=limit*(highRes?1.26:motion==='lite'?.47:motion==='auto'?.66:1);
      for(let i=0;i<positions.length;i+=3){
        const dx=positions[i]-p.x;if(Math.abs(dx)>span)continue;
        const dy=positions[i+1]-p.y,dz=positions[i+2]-p.z,d2=dx*dx+dy*dy+dz*dz;
        if(d2>=span*span)continue;
        if(motion){
          loc.fromArray(positions,i);
          const r=tree?8:3;
          let inside=true;
          for(const plane of sight.planes)if(plane.distanceToPoint(loc)<-r){inside=false;break}
          if(!inside)continue;
        }
        candidates.push({row,i:i/3,d2,rank:d2/(tree?4.9:row.flowers?1.24:1)});
      }
    }
    candidates.sort((a,b)=>a.rank-b.rank);
    let budget=motion==='lite'?280000:motion==='auto'?(lowPower?380000:680000):motion==='fine'?1550000:(lowPower?1080000:2400000)*(highRes?1.65:1);
    const hero=highRes?13.3:motion==='lite'?3.35:motion==='auto'?4.3:7.4;
    for(const {row,i,d2} of candidates){
      if(row.medium&&(d2>hero*hero||budget<row.spec.f)){
        if(budget>=row.spec.medium.f){row.reduced.add(i);budget-=row.spec.medium.f}
        continue;
      }
      if(row.chosen.size>=row.cap||row.spec.f>budget)continue;
      row.chosen.add(i);budget-=row.spec.f;
    }
    let any=false;
    for(const row of lods){
      const {orig,far,near,medium,chosen,reduced}=row;
      const serial=Array.from(chosen).sort((a,b)=>a-b).join(',')+'/'+Array.from(reduced).sort((a,b)=>a-b).join(',');
      if(serial===row.serial)continue;
      any=true;row.serial=serial;
      let a=0,b=0,c=0;
      for(let i=0;i<orig.length;i+=16){
        const view=orig.subarray(i,i+16);
        if(chosen.has(i/16))near.instanceMatrix.array.set(view,16*b++);
        else if(reduced.has(i/16))medium.instanceMatrix.array.set(view,16*c++);
        else far.instanceMatrix.array.set(view,16*a++);
      }
      far.count=a;near.count=b;
      near.visible=b>0;
      far.instanceMatrix.needsUpdate=true;
      near.instanceMatrix.needsUpdate=true;
      if(medium){
         medium.count=c;medium.visible=c>0;
         medium.instanceMatrix.needsUpdate=true;
      }
    }
    if(motion){dirty=dirty||any;return false}
    const need=dirty||any;dirty=false;return need;
  };
}

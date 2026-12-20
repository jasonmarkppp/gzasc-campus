import * as T from 'three';
// Retain the complete input geometry on disk. During motion share all vertex
// attributes and select index ranges by projected triangle area. For large
// ground meshes, test terrain patches against the camera planes separately.
const limits=[.001,.004,.015,.05,.16,.48,1.45,4.5],limit2=limits.map(v=>4*v*v);
function proxy(source,index){
 const g=new T.BufferGeometry();
 for(const k in source.attributes)g.setAttribute(k,source.attributes[k]);
 g.setIndex(index);g.boundingSphere=source.boundingSphere;g.boundingBox=source.boundingBox;
 return g;
}
function levels(source){
 const a=source.index.array,p=source.attributes.position.array;
 const tri=a.length/3;
 if(tri<40)return null;
 if(!source.boundingBox)source.computeBoundingBox();
 if(!source.boundingSphere)source.computeBoundingSphere();
 const groups=new Uint8Array(tri),tally=new Uint32Array(limits.length+1);
 // Squared cross product is proportional to area squared. A narrow but
 // very long border still protects an outline, so give it extra weight.
 for(let f=0,k=0;k<a.length;k+=3,f++){
    const i=a[k]*3,j=a[k+1]*3,l=a[k+2]*3;
    const x=p[j]-p[i],y=p[j+1]-p[i+1],z=p[j+2]-p[i+2];
    const u=p[l]-p[i],v=p[l+1]-p[i+1],w=p[l+2]-p[i+2];
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
    const len2=Math.max(x*x+y*y+z*z,u*u+v*v+w*w);
    const area=nx*nx+ny*ny+nz*nz+Math.max(0,len2-1.21)*.009;
    let b=0;while(b<limit2.length&&area>limit2[b])b++;
    groups[f]=b;tally[b]++;
 }
 const offset=new Uint32Array(tally.length);
 let t=0;
 for(let k=tally.length-1;k>=0;k--){offset[k]=t;t+=3*tally[k]}
 const sorted=new a.constructor(a.length);
 for(let k=0,f=0;k<a.length;k+=3,f++){
    const b=groups[f],s=offset[b];offset[b]=s+3;
    sorted[s]=a[k];sorted[s+1]=a[k+1];sorted[s+2]=a[k+2];
 }
 const index=new T.BufferAttribute(sorted,1);
 const lod=[source];
 for(let b=1;b<tally.length;b++){
   const g=proxy(source,index);g.setDrawRange(0,offset[b]);lod.push(g);
 }
 return lod;
}
function chunks(mesh,source,scale){
 const p=source.attributes.position.array,a=source.index.array;
 const byTile=new Map(),xyz=new T.Vector3();
 for(let k=0;k<a.length;k+=3){
    const i=3*a[k],j=3*a[k+1],l=3*a[k+2];
    const u=Math.floor((p[i]+p[j]+p[l])/(scale*3));
    const v=Math.floor((p[i+2]+p[j+2]+p[l+2])/(scale*3));
    const key=u*65536+v;
    let seg=byTile.get(key);
    if(!seg){seg={box:new T.Box3(),indices:[],selected:false};byTile.set(key,seg)}
    seg.indices.push(a[k],a[k+1],a[k+2]);
    seg.box.expandByPoint(xyz.fromArray(p,i));
    seg.box.expandByPoint(xyz.fromArray(p,j));
    seg.box.expandByPoint(xyz.fromArray(p,l));
 }
 const index=new T.BufferAttribute(new a.constructor(a.length),1);
 index.setUsage(T.DynamicDrawUsage);
 const g=proxy(source,index),segments=Array.from(byTile.values());
 for(const seg of segments){
   seg.box.applyMatrix4(mesh.matrixWorld).expandByScalar(2);
   seg.indices=new a.constructor(seg.indices);
 }
 return frustum=>{
   let change=false;
   for(const seg of segments){
     const accept=frustum.intersectsBox(seg.box);
     if(accept!==seg.selected){seg.selected=accept;change=true}
   }
   if(change){
     let len=0;
     for(const seg of segments)if(seg.selected){
       index.array.set(seg.indices,len);len+=seg.indices.length;
     }
     g.setDrawRange(0,len);index.clearUpdateRanges();if(len)index.addUpdateRange(0,len);index.needsUpdate=true;
   }
   return g;
 };
}
export function visibility(root){
 const solid=[],byGeometry=new Map(),size=new T.Vector3();
 const frustum=new T.Frustum(),matrix=new T.Matrix4();
 root.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.geometry.index||mesh.material.isMeshBasicMaterial)return;
    const source=mesh.geometry,m=mesh.material.name;
    if(!source.boundingSphere)source.computeBoundingSphere();
    if(!source.boundingBox)source.computeBoundingBox();
    const balcony=m.startsWith('阳台');
    if(mesh.isInstancedMesh&&!balcony)return;
    if(mesh.isInstancedMesh)mesh.computeBoundingBox();
    const box=(mesh.isInstancedMesh?mesh.boundingBox:source.boundingBox).clone().applyMatrix4(mesh.matrixWorld);
    box.getSize(size);
    const span=Math.max(size.x,size.z);
    const part=!mesh.isInstancedMesh&&span>342&&source.index.count>9100;
    const split=part?chunks(mesh,source,span>2500?290:129):null;
    if(!part&&!byGeometry.has(source))byGeometry.set(source,levels(source));
    solid.push({mesh,box,source,split,balcony,span,lod:byGeometry.get(source)});
 });
 let restored=false;
 return (camera,kind,shadows,resolution)=>{
    if(!kind||shadows){
       if(!restored){
          for(const ob of solid){ob.mesh.visible=true;ob.mesh.geometry=ob.source}
          restored=true;
       }
       return;
    }
    restored=false;
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const ratio=(2*Math.tan(camera.fov*Math.PI/360)/resolution)**2;
    const eye=camera.position;
    const density=kind==='lite'?3:kind==='fine'?.45:1.16;
    for(const ob of solid){
       const {mesh,box,lod,source,split,balcony}=ob;
       if(!frustum.intersectsBox(box)){mesh.visible=false;continue}
       if(split){mesh.geometry=split(frustum);mesh.visible=mesh.geometry.drawRange.count>0;continue}
       mesh.visible=true;
       if(!lod)continue;
       const distance=box.distanceToPoint(eye);
       if(balcony&&distance>(kind==='fine'?760:kind==='lite'?320:465)){mesh.visible=false;continue}
       const threshold=distance*distance*ratio*density*(balcony?2.25:.88);
       let end=0;
       while(end<limits.length&&threshold>limits[end])end++;
       mesh.geometry=end?lod[end]:source;
       mesh.visible=mesh.geometry.drawRange.count>0;
    }
 };
}

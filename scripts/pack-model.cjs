'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const zlib=require('node:zlib'),crypto=require('node:crypto'),sharp=require('sharp');
const meta=require('../data/assets.lock.json').model;
const cache=path.join(__dirname,'../dist/model');
const hash=data=>crypto.createHash('sha256').update(data).digest('hex');
const four=n=>(n+3)&~3;
async function pack(){
 fs.mkdirSync(cache,{recursive:true});
 const {MeshoptEncoder:enc,MeshoptDecoder:dec}=await import('meshoptimizer');
 await Promise.all([enc.ready,dec.ready]);
 if(!process.argv[2])throw Error('用法  npm run model:check -- "肇庆校区·浏览版.glb"');
 const source=fs.readFileSync(process.argv[2]);
 assert.equal(hash(source),meta.input,'请输入交付包内原始浏览版 GLB');
 const h=source.readUInt32LE(12),g=JSON.parse(source.subarray(20,20+h)),bin=source.subarray(28+h);
 assert.equal(g.buffers.length,1);
 assert.equal(g.bufferViews.length,g.accessors.length+6);
 const final=[],views=[],extensions=['EXT_meshopt_compression','EXT_texture_webp'];
 let size=0,unpacked=0;
 function append(data){
    const start=size;
    final.push(data);size+=data.length;
    if(four(size)>size){final.push(Buffer.alloc(four(size)-size));size=four(size)}
    return start;
 }
 for(let k=0;k<g.bufferViews.length;k++){
    const v=g.bufferViews[k];
    const bytes=bin.subarray(v.byteOffset,v.byteOffset+v.byteLength);
    if(k<6){
       const im=g.images[k];
       assert.equal(im.bufferView,k);
       let data=bytes;
       // These are the exact runtime target dimensions in prepareTextures().
       // The tree atlas retains its alpha and its full 4k resolution.
       if(k!==1){
         const s=sharp(bytes).resize({width:k===0?4096:2048,withoutEnlargement:true});
         data=await s.webp({quality:k===0?93:91,alphaQuality:100,effort:5,smartSubsample:true}).toBuffer();
         im.mimeType='image/webp';
         for(const t of g.textures)if(t.source===k){
           t.extensions={...t.extensions,EXT_texture_webp:{source:k}};
           delete t.source;
         }
       }
       const imageInfo=await sharp(data).metadata();
       assert.equal(imageInfo.width,k<2?4096:2048);
       assert.equal(imageInfo.height,k===0?4096:2048);
       if(k===0)assert(imageInfo.hasAlpha);
       console.log(im.name,imageInfo.width,imageInfo.height,data.length);
       views.push({buffer:0,byteOffset:append(data),byteLength:data.length});
       continue;
    }
    const a=g.accessors[k-6];
    assert.equal(a.bufferView,k);
    const stride=bytes.length/a.count,mode=v.target===34963?'INDICES':'ATTRIBUTES';
    assert([2,4,8,12,16].includes(stride));
    const coded=Buffer.from(enc.encodeGltfBuffer(new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength),a.count,stride,mode,0));
    const again=new Uint8Array(bytes.length);
    dec.decodeGltfBuffer(again,a.count,stride,coded,mode);
    assert(bytes.equals(again),'mesh changed in view '+k);
    const byteOffset=append(coded);
    const def={buffer:0,byteOffset,byteLength:coded.length,byteStride:stride,count:a.count,mode};
    views.push({...v,buffer:1,byteOffset:unpacked,extensions:{EXT_meshopt_compression:def}});
    unpacked=four(unpacked+bytes.length);
 }
 g.bufferViews=views;
 g.buffers=[{byteLength:size},{byteLength:unpacked,extensions:{EXT_meshopt_compression:{fallback:true}}}];
 g.extensionsRequired=[...new Set([...(g.extensionsRequired||[]),...extensions])];
 g.extensionsUsed=[...new Set([...g.extensionsUsed,...extensions])];
 const data=Buffer.from(JSON.stringify(g)),header=Buffer.alloc(20+four(data.length)+8,32);
 header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(header.length+size,8);
 header.writeUInt32LE(four(data.length),12);header.write('JSON',16);data.copy(header,20);
 header.writeUInt32LE(size,header.length-8);header.write('BIN\0',header.length-4);
 const packed=Buffer.concat([header,...final]);
 assert.equal(packed.length,header.length+size);
 const gzip=zlib.gzipSync(packed,{level:9});
 assert(zlib.gunzipSync(gzip).equals(packed));
 const result={input:meta.input,bytes:packed.length,compressed:gzip.length,sha:hash(packed),gzipSha:hash(gzip),
     bitIdenticalViews:g.accessors.length,meshCount:g.meshes.length,cameras:g.cameras.length,instances:meta.instances};
 fs.writeFileSync(path.join(cache,'model.bin'),gzip);
 fs.writeFileSync(path.join(cache,'model.json'),JSON.stringify(result,null,2));
 for(const key of ['bitIdenticalViews','meshCount','cameras'])assert.equal(result[key],meta[key],key);
 console.log('Verified mesh data',result);
 console.log('Matches release GLB:',result.sha===meta.sha,'/ gzip:',result.gzipSha===meta.gzipSha);
}
pack().catch(e=>{console.error(e);process.exitCode=1});

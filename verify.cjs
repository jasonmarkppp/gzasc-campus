// Validate both releases without a server, network or browser cache.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),
  crypto=require('node:crypto'),vm=require('node:vm'),zlib=require('node:zlib');
const sharp=require('sharp');
const bundle=require('esbuild');
const root=__dirname,site=path.join(root,'site'),staticFile=name=>fs.readFileSync(path.join(site,name));
const catalog=require('./data/assets.lock.json'),build=require('./manifest.json');
const offline=path.join(root,'dist','index.html');
const sum=data=>crypto.createHash('sha256').update(data).digest('hex');
function same(data,ref,tag){assert.equal(data.length,ref.length,tag+' size');assert.equal(sum(data),sum(ref),tag+' SHA-256')}
function getConst(html,name){
 const start='const '+name+'=',i=html.indexOf(start);assert(i>=0,name);
 return JSON.parse(html.slice(i+start.length,html.indexOf('\n',i)).trim().replace(/;$/,''));
}
function extract(s,id){
 const k=s.indexOf('id="'+id+'"');assert(k>0,id);
 const first=s.indexOf('>',k)+1,last=s.indexOf('</script>',first);
 assert(first>k&&last>first,id);return s.slice(first,last);
}
const fromURL=uri=>Buffer.from(uri.slice(uri.indexOf(',')+1),'base64');
function glb(raw){
 assert.equal(raw.readUInt32LE(),0x46546c67);assert.equal(raw.readUInt32LE(4),2);
 assert.equal(raw.readUInt32LE(8),raw.length);
 return JSON.parse(raw.subarray(20,20+raw.readUInt32LE(12)).toString('utf8'));
}
async function run(){
 const fileList=fs.readdirSync(site,{recursive:true}).map(f=>f.replaceAll('\\','/')).filter(n=>fs.statSync(path.join(site,n)).isFile());
 assert.deepEqual(fileList.sort(),Object.keys(build.files).sort());
 for(const [name,d] of Object.entries(build.files)){
   const b=staticFile(name);
   assert.equal(b.length,d.size,name);assert.equal(sum(b),d.hash,name);
   if(catalog.files[name])assert.equal(d.hash,catalog.files[name].hash,name);
 }
 assert.deepEqual(fileList.sort(),[...Object.keys(catalog.files),'_headers','index.html',build.viewer].sort());
 const html=staticFile('index.html').toString('utf8');
 const payload=fs.readFileSync(offline);
 const firstBin=payload.indexOf(Buffer.from('<script type="application/octet-stream" id="mini-bytes">'));
 assert(firstBin>150000);
 const head=payload.subarray(0,firstBin).toString('utf8');
 const viewer=staticFile(build.viewer);
 assert(head.includes(viewer.toString()),'engine differs');
 for(const notice of ['LICENSE','node_modules/three/LICENSE','node_modules/meshoptimizer/LICENSE.md']){
   const terms=fs.readFileSync(path.join(root,notice),'utf8').trim();
   assert(terms && viewer.toString('utf8').includes(terms),'Missing license: '+notice);
 }
 assert(html.includes('src="'+build.viewer+'"'));
 const jshead=s=>s.slice(s.lastIndexOf('<script>')+8,s.lastIndexOf('</script>'));
 new vm.Script(jshead(html));new vm.Script(jshead(head));new vm.Script(viewer.toString());
 assert.equal(jshead(html).slice(jshead(html).indexOf('"use strict";')),jshead(head).slice(jshead(head).indexOf('"use strict";')));
 for(const src of [html,head]){
   const ids=Array.from(src.matchAll(/\bid="([\w-]+)"/g),m=>m[1]);assert.equal(new Set(ids).size,ids.length);
   for(const key of ['arrival','gameChoices','briefStart','squadChoice','dormChoice','playBoard','scoreSheet','walkMode','walkMap','tourMovie','bikeGame','joystick','capture','liveScene'])assert(ids.includes(key),key);
   assert.equal(Array.from(src.matchAll(/<button data-play="(?:ride|welcome|flags|free)"/g)).length,4);
   assert(!/<(?:script|video|img|link|source)\b[^>]*(?:src|href)="https?:/i.test(src));
   assert(!/\b(?:new WebSocket|RTCPeerConnection|EventSource\s*\()/.test(src));
   assert(!/file:\/\/|localhost:|127\.0\.0\.1:|__SPLASH__|__INSTANCES__|__MODEL_SIZE__|<!--solo-/.test(src));
 }
 assert(!/<(?:script|video|img|link|source)\b[^>]*(?:src|href)="(?:\/?static\/|\.\/)/i.test(head));
 const embedded=new Map(),marker=Buffer.from('<script type="application/octet-stream" id="'),close=Buffer.from('</script>');
 for(let i=firstBin;i>=0;){
   const k=payload.indexOf('">',i+marker.length),key=payload.toString('ascii',i+marker.length,k);
   const end=payload.indexOf(close,k+2);
   assert(k>i&&end>k&&!embedded.has(key));embedded.set(key,payload.subarray(k+2,end));
   i=payload.indexOf(marker,end+close.length);
 }
 assert(payload.subarray(-50).toString('ascii').trim().endsWith('</body></html>'));
 const packet=k=>{assert(embedded.has(k),k);return Buffer.from(embedded.get(k).toString('ascii'),'base64')};
 for(const [key,file] of [['buildings','buildings'],['locations','locations'],['shots','shots']]){
   assert.deepEqual(getConst(html,key),require('./data/'+file+'.json'));
 }
 assert.deepEqual(JSON.parse(extract(html,'walking-table')),require('./data/walk.json'));
 assert.deepEqual(JSON.parse(extract(html,'asset-index')),catalog.manifest);
 const cfg=getConst(head,'campusFiles');assert(cfg.offline&&cfg.video==='');
 same(fromURL(cfg.cover),staticFile(catalog.cover),'starting-image');
 const art=head.match(/id="arrivalArt"[^>]*src="(data:image\/webp;base64,[^"]+)"/)[1];
 same(fromURL(art),staticFile(build.cover),'title art');
 same(packet('campusClip'),staticFile(catalog.video),'MP4');
 same(packet('mini-bytes'),staticFile(catalog.map),'minimap');
 const photos=getConst(head,'shots'),urls=getConst(html,'shots');
 assert.equal(photos.length,26);
 for(const [i,shot] of photos.entries()){
   assert.equal(shot.path,'');assert(shot.thumb.startsWith('data:image/jpeg;base64,'));
   same(fromURL(shot.thumb),staticFile(urls[i].thumb),'thumb'+i);
   const raw=packet(shot.src);same(raw,staticFile(urls[i].path),shot.title);
   const m=await sharp(raw).metadata();assert.deepEqual([m.width,m.height],[3840,2160],shot.title);
 }
 const places=getConst(head,'buildings');assert.equal(places.length,40);
 const table=JSON.parse(extract(head,'walking-table'));assert.deepEqual(table,JSON.parse(extract(html,'walking-table')));
 for(const place of places)assert(table.landmarks[place.code]);
 assert.equal(Object.keys(table.landmarks).length,54);
 const manifest=JSON.parse(extract(head,'asset-index'));
 assert.deepEqual(manifest,JSON.parse(extract(html,'asset-index')));
 const sizes=Object.values(manifest).flat();
 assert.equal(embedded.size,sizes.length+photos.length+2);
 for(const o of sizes){
   const data=packet('packed-'+path.basename(o.url));
   same(data,staticFile(o.url),o.url);assert.equal(data.length,o.size);assert(sum(data).startsWith(o.hash));
 }
 const modelSize=Number(head.match(/name="model-size" content="(\d+)"/)[1]);
 // Load the production decoder with a minimal resource table. Throws on any
 // attempted network fallback. This tests the actual multi-chunk binary reader.
 const result=bundle.buildSync({entryPoints:[path.join(root,'src/assets.js')],bundle:true,platform:'node',format:'cjs',write:false});
 const resource={getElementById(id){
   if(id==='asset-index')return {id,textContent:JSON.stringify(manifest)};
   if(embedded.has(id))return {id,get textContent(){return embedded.get(id).toString('ascii')}};
   if(manifest[id])return {id};
   throw Error('unknown resource '+id);
 },querySelector(selector){assert.equal(selector,'meta[name=model-size]');return {content:String(modelSize)}}};
 const mod={exports:{}};
 new Function('document','window','module','exports','require','fetch',result.outputFiles[0].text)(resource,{DecompressionStream},mod,mod.exports,require,()=>{throw Error('network')});
 let calls=0;
 await mod.exports.fetchSceneAssets(()=>calls++);
 assert.equal(calls,Object.keys(manifest).length);
 const raw=Buffer.from(await mod.exports.readFile(()=>{}));assert.equal(raw.length,modelSize);
 assert.equal(sum(raw),catalog.model.sha);
 const campus=glb(raw);assert.equal(campus.cameras.length,catalog.model.cameras);assert.equal(campus.meshes.length,catalog.model.meshCount);
 assert(!campus.images?.some(x=>x.uri&&!x.uri.startsWith('data:')));
 for(const [k,chunks]of Object.entries(manifest)){
   if(k==='compressed-model')continue;
   const b=Buffer.from(await mod.exports.assetBytes({id:k}));
   same(b,Buffer.concat(chunks.map(c=>staticFile(c.url))),k);
   if(k==='studentModel'){
     const student=zlib.gunzipSync(b);
     assert.equal(sum(student),'a9f1ca353d402810cc06a938e273ef22a839132916e191b8f7b2cdd6037ecd4c');
     const body=glb(student);
     assert.equal(body.skins[0].joints.length,17);
   }
 }
 console.log('Verified',fileList.length,'static files,',embedded.size,'embedded packets,',photos.length,'4K images, MP4,',places.length,'destinations,',Object.keys(table.landmarks).length,'spawns');
 console.log('Production offline decoder yielded',raw.length,'GLB bytes and',campus.cameras.length,'cameras. No asset request.');
 console.log('Standalone SHA-256',sum(payload));
}
run().catch(e=>{console.error(String(e.stack||e).slice(0,850));process.exitCode=1});

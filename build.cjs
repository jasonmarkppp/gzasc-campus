// Build the split web edition and a self-contained offline HTML from the same inputs.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {root:base, lock:catalog, readAsset:files, sha}=require('./scripts/assets.cjs');
const bundle=require('esbuild');
const source=path.join(base,'src'),dist=path.join(base,'site'),out=path.join(base,'dist');
const read=f=>fs.readFileSync(f,'utf8'),src=f=>read(path.join(source,f));
const q=value=>JSON.stringify(value).replaceAll('<','\\u003c');
const places=require('./data/buildings.json'), locations=require('./data/locations.json');
const shots=require('./data/shots.json'), table=require('./data/walk.json'), walk=q(table);
const landmarks=table.landmarks;
assert(shots.length===26&&places.length===40&&landmarks['31'].name.endsWith('H'));
const byName=new Map(),web=process.argv.includes('--web');
function store(name,buffer){
 const disk=path.join(dist,name);
 if(!fs.existsSync(disk)||fs.statSync(disk).size!==buffer.length||sha(fs.readFileSync(disk))!==sha(buffer))fs.writeFileSync(disk,buffer);
 byName.set(name,{size:buffer.length,hash:sha(buffer)});
}
const dataURL=(name,mime)=>'data:'+mime+';base64,'+files(name).toString('base64');
// Both editions carry the project's MIT terms and all runtime dependency notices.
const licenses=['LICENSE','node_modules/three/LICENSE','node_modules/meshoptimizer/LICENSE.md'].map(p=>read(path.join(base,p))).join('\n');
function run(){
 fs.mkdirSync(path.join(dist,'static'),{recursive:true});fs.mkdirSync(out,{recursive:true});
 const js=bundle.buildSync({entryPoints:[path.join(source,'explore9.js')],bundle:true,write:false,platform:'browser',
  format:'iife',target:'es2021',minify:true,charset:'utf8',legalComments:'none',
  banner:{js:'/*\n'+licenses+'\n*/'}
 }).outputFiles[0].contents;
 const jsName='static/solo-'+sha(js).slice(0,16)+'.js';
 const artName=catalog.art, art=files(artName);
 const manifest=catalog.manifest;
 const chunks=Object.values(manifest).flat();
 for(const name of Object.keys(catalog.files))store(name,files(name));
 store(jsName,Buffer.from(js));
 store('_headers',fs.readFileSync(path.join(base,'data','_headers')));
 function build(offline){
    const still=offline?'data:image/webp;base64,'+art.toString('base64'):artName;
    const list=shots.map(s=>({...s,thumb:offline?dataURL(s.thumb,'image/jpeg'):s.thumb,path:offline?'':s.path}));
    const pins=Object.keys(manifest).map(k=>'<script type="application/octet-stream" id="'+k+'"></script>').join('\n');
    const config={offline,video:offline?'':catalog.video,cover:offline?dataURL(catalog.cover,'image/webp'):catalog.cover};
    const engine=offline?'<script>\n'+Buffer.from(js).toString()+'\n</script>':'<script src="'+jsName+'"></script>';
    assert(!Buffer.from(js).toString().includes('</script>'));
    const info='<script type="application/json" id="asset-index">'+q(manifest)+'</script>\n<script type="application/json" id="walking-table">'+walk+'</script>';
    const data='const campusFiles='+q(config)+';\nconst buildings='+q(places)+';\nconst locations='+q(locations)+';\nconst shots='+q(list)+';';
    const html=src('atlas.html').replace('__MODEL_SIZE__',String(catalog.model.bytes))
      .replace('__INSTANCES__',String(catalog.model.instances))
      .replace('/*__FPS__*/',()=>src('hud.css')+'\n'+src('solo.css')+'\n'+src('play.css'))
      .replace('<!--solo-home-->',()=>src('home.html').replace('__SPLASH__',still))
      .replace('<!--solo-hud-->',()=>src('play.html'))
      .replace('<!--solo-data-->',()=>pins+'\n'+info+'\n<script type="application/octet-stream" id="mini-source" '+(offline?'':'data-src="'+catalog.map+'"')+'></script>\n'+engine)
      .replace('/*__DATA__*/',()=>data)
      .replace('/*__BEHAVIOR__*/',()=>src('atlas.js')+'\n\n'+src('start.js'));
    assert(!html.includes('__SPLASH__')&&!html.includes('<!--solo-')&&!html.includes('localhost:')&&!html.includes('file:///'));
    if(!offline)return store('index.html',Buffer.from(html));
    const target=path.join(out,'index.html');
    const tmp=target+'.part',fd=fs.openSync(tmp,'w');
    try {
       fs.writeSync(fd,html.slice(0,html.lastIndexOf('</body>')));
       const blob=(id,name)=>fs.writeSync(fd,'<script type="application/octet-stream" id="'+id+'">'+files(name).toString('base64')+'</script>\n');
       blob('mini-bytes',catalog.map);
       for(const chunk of chunks)blob('packed-'+path.basename(chunk.url),chunk.url);
       for(const s of shots)blob(s.src,s.path);
       blob('campusClip',catalog.video);
       fs.writeSync(fd,'</body></html>\n');
    }finally{fs.closeSync(fd)}
    fs.renameSync(tmp,target);console.log('Offline',fs.statSync(target).size,'bytes');
 }
 build(false);
 if(!web)build(true);
 const previous=path.join(base,'manifest.json');
 if(fs.existsSync(previous))for(const stale of Object.keys(JSON.parse(read(previous)).files)){
    if(!byName.has(stale)&&/^static\/(arrival|solo)-[a-f0-9]{16}\.(webp|js)$/.test(stale)){
       const f=path.resolve(dist,stale);
       if(path.dirname(f)===path.resolve(dist,'static')&&fs.existsSync(f))fs.unlinkSync(f);
    }
 }
 const report={viewer:jsName,cover:artName,files:Object.fromEntries(byName),startup:chunks.reduce((bytes,c)=>bytes+c.size,0)};
 fs.writeFileSync(previous,JSON.stringify(report,null,2));
 console.log('Static files',byName.size,'bytes',Array.from(byName.values()).reduce((s,o)=>s+o.size,0),'engine',js.length,'art',art.length);
}
try{run()}catch(e){console.error(e.message);process.exitCode=1}

import {MeshoptDecoder} from 'meshoptimizer/decoder';
const payloads=new Map();
const assetManifest=JSON.parse(document.getElementById('asset-index').textContent);
const errText='校园资源下载中断，请点击重试。';
// Only retained during a download, including any manual retry in the same tab.
const inProgress=new Map();
export async function fetchSceneAssets(report){
 if(!window.DecompressionStream)throw Error('请使用支持 WebGL 2 和流式解压的新版浏览器。');
 if(document.getElementById('mini-bytes')){
    // Embedded edition: decode one section at a time, retain the source for
    // retry and never ask the network for any game asset.
    const blocks=Object.entries(assetManifest);
    let loaded=0;
    payloads.clear();
    for(const [key,segments] of blocks){
      const packet=new Uint8Array(segments.reduce((n,e)=>n+e.size,0));
      let off=0;
      for(const seg of segments){
        const tag=document.getElementById('packed-'+seg.url.split('/').pop());
        if(!tag)throw Error('离线资源不完整，请重新打开完整文件。');
        const src=tag.textContent;
        if(Uint8Array.fromBase64){
          const bytes=Uint8Array.fromBase64(src);
          if(bytes.length!==seg.size)throw Error('离线资源长度异常。');
          packet.set(bytes,off);
        }else{
          let end=off;
          // Decode multiples of four base64 characters without a huge temporary array.
          for(let n=0;n<src.length;n+=262144){
            const piece=atob(src.slice(n,n+262144));
            for(let i=0;i<piece.length;i++)packet[end++]=piece.charCodeAt(i);
          }
          if(end-off!==seg.size)throw Error('离线资源长度异常。');
        }
        off+=seg.size;
        if(seg.size>1500000)await new Promise(r=>setTimeout(r,0));
      }
      payloads.set(key,packet);
      report('读取校区模型　'+Math.round(++loaded*100/blocks.length)+'%');
    }
    return;
 }
 const jobs=Object.entries(assetManifest).flatMap(([id,p])=>p.map(o=>{
    if(!inProgress.has(o.url))inProgress.set(o.url,{...o,id,offset:0,verified:false});
    return inProgress.get(o.url);
 }));
 const total=jobs.reduce((sum,o)=>sum+o.size,0);
 let loaded=jobs.reduce((sum,o)=>sum+o.offset,0),last=-1,lastUpdate=0,cancelled=false;
 const retrying=new Set(),controllers=new Set();
 const units=v=>(v/1048576).toFixed(1);
 function update(force=false){
    const pct=Math.min(100,Math.floor(loaded*100/total));
    const now=performance.now();
    if(!force&&(pct===last||now-lastUpdate<120))return;
    last=pct;lastUpdate=now;
    report((retrying.size?'正在续传':'加载三维校园')+'　'+pct+'%　'+units(loaded)+' / '+units(total)+' MB');
 }
 async function download(job){
   if(job.verified)return;
   if(!job.data)job.data=new Uint8Array(job.size);
   const bytes=job.data;
   function reset(){loaded-=job.offset;job.offset=0}
   let stalls=0,failures=0;
   while(!cancelled){
     const ctrl=new AbortController();
     controllers.add(ctrl);
     const start=job.offset;
     let timer;
     function keep(){clearTimeout(timer);timer=setTimeout(()=>ctrl.abort(),30000)}
     try{
        keep();
        const response=await fetch(job.url,{
            signal:ctrl.signal,cache:start?'no-store':failures?'reload':'default',
            headers:start?{Range:'bytes='+start+'-'}:{}
        });
        if(response.status===416)reset();
        if(!response.ok)throw Error('HTTP '+response.status);
        if(response.status===206){
           const expected='bytes '+start+'-'+(job.size-1)+'/'+job.size;
           if(response.headers.get('Content-Range')!==expected){reset();throw Error('range')}
        }else if(start){
           // A proxy may ignore Range. Treat a 200 response as a full replacement.
           reset();
        }
        const reader=response.body.getReader();
        while(true){
           const {value,done}=await reader.read();
           if(done)break;
           if(job.offset+value.byteLength>bytes.length){reset();throw Error('size')}
           keep();bytes.set(value,job.offset);job.offset+=value.byteLength;loaded+=value.byteLength;
           if(!cancelled)update();
        }
        if(job.offset!==bytes.length)throw Error('size');
        if(window.crypto?.subtle){
            const hash=await crypto.subtle.digest('SHA-256',bytes);
            const short=Array.from(new Uint8Array(hash).subarray(0,8),v=>v.toString(16).padStart(2,'0')).join('');
            if(short!==job.hash){reset();throw Error('digest')}
        }
        job.verified=true;
        if(retrying.delete(job)&&!cancelled)update(true);
        return;
     }catch(e){
        ctrl.abort();
        if(job.offset===job.size)reset();
        if(cancelled)return;
        failures++;
        stalls=job.offset>start?0:stalls+1;
        if(stalls>=7||failures>=24){
           cancelled=true;
           for(const other of controllers)other.abort();
           throw Error(errText);
        }
        retrying.add(job);update(true);
     }finally{clearTimeout(timer);controllers.delete(ctrl)}
     await new Promise(ok=>setTimeout(ok,Math.min(6000,400*2**stalls)));
   }
 }
 let current=0;
 async function worker(){
   while(!cancelled&&current<jobs.length)await download(jobs[current++]);
 }
 payloads.clear();update(true);
 const workers=Array.from({length:5},worker);
 try{await Promise.all(workers)}catch(e){await Promise.allSettled(workers);throw e}
 if(cancelled)throw Error(errText);
 for(const id of Object.keys(assetManifest)){
   const list=jobs.filter(job=>job.id===id);
   if(list.length===1)payloads.set(id,list[0].data);
   else{
     const data=new Uint8Array(list.reduce((s,p)=>s+p.size,0));
     let pos=0;
     for(const a of list){data.set(a.data,pos);pos+=a.size;a.data=null}
     payloads.set(id,data);
   }
 }
 inProgress.clear();update(true);
}
export async function assetBytes(el){
 const part=payloads.get(el.id);
 if(!part)throw Error(errText);
 payloads.delete(el.id);
 return part;
}
export async function readFile(report){
 const packed=await assetBytes(document.getElementById('compressed-model'));
 const bytes=new Uint8Array(Number(document.querySelector('meta[name=model-size]').content));
 report('正在展开三维模型');
 const reader=new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
 let p=0;
 for(;;){
   const {value,done}=await reader.read();
   if(done)break;
   bytes.set(value,p);p+=value.length;
 }
 if(p!==bytes.length)throw Error(errText);
 await MeshoptDecoder.ready;
 return bytes.buffer;
}

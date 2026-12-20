// Local-only preview of the hashed web release. Content-addressed URLs
// support Range to exercise the same video/scene resume path as production.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const types={'.html':'text/html; charset=utf-8','.jpg':'image/jpeg','.webp':'image/webp','.mp4':'video/mp4','.bin':'application/octet-stream','.js':'text/javascript; charset=utf-8'};
const port=Number(process.env.SOLO_PORT||8937);
const server=http.createServer((request,res)=>{
 const fail=code=>{res.writeHead(code);res.end()};
 if(!['GET','HEAD'].includes(request.method))return fail(405);
 const url=request.url.split('?')[0],page=url==='/'||url==='/index.html';
 if(!page&&!/^\/static\/[A-Za-z0-9-]+\.(webp|jpg|bin|mp4|js)$/.test(url))return fail(404);
 const file=path.join(__dirname,'site',page?'index.html':url.slice(1));
 if(!fs.existsSync(file))return fail(404);
 const size=fs.statSync(file).size;
 res.setHeader('Content-Type',types[path.extname(file)]);
 res.setHeader('Cache-Control',page?'no-store':'public, max-age=31536000, immutable');
 res.setHeader('Accept-Ranges','bytes');res.setHeader('X-Content-Type-Options','nosniff');
 let start=0,end=size-1;
 if(request.headers.range){
  const cap=request.headers.range.match(/^bytes=(\d+)-(\d*)$/);
  if(!cap)return fail(416);
  start=Number(cap[1]);end=cap[2]?Math.min(end,Number(cap[2])):end;
  if(start>end||start<0)return fail(416);
  res.statusCode=206;res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size);
 }
 res.setHeader('Content-Length',end-start+1);
 if(request.method==='HEAD')return res.end();
 const data=fs.createReadStream(file,{start,end});data.on('error',()=>res.destroy());res.on('close',()=>data.destroy());data.pipe(res);
});
server.listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/'));

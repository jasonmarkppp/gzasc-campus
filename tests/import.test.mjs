import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {pipeline} from 'node:stream/promises';
import yazl from 'yazl';
import importer from '../scripts/import-assets.cjs';
import assets from '../scripts/assets.cjs';

const a='static/scene-00.bin',b='static/photo.jpg';
const files=Object.fromEntries([[a,'mesh'],[b,'shot']].map(([name,s])=>[
  name,{size:s.length,hash:assets.sha(s)}
]));
function workspace(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gzasc-assets-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return {dir,out:path.join(dir,'assets'),zip:path.join(dir,'输入 包.zip')};
}
async function archive(file,items){
  const zip=new yazl.ZipFile();
  const done=pipeline(zip.outputStream,fs.createWriteStream(file));
  for(const [name,text] of items)zip.addBuffer(Buffer.from(text),name);
  zip.end();
  await done;
}
test('The importer accepts a nested Chinese ZIP and ignores scripts and unrelated files',async t=>{
  const {zip,out}=workspace(t);
  const root='校园/网页部署/';
  await archive(zip,[[root+a,'mesh'],[root+b,'shot'],[root+'static/view.js','ignore'],['private.txt','ignore']]);
  assert.equal(await importer.importAssets(zip,out,files),2);
  assert.deepEqual(fs.readdirSync(out),['static']);
  assert.deepEqual(fs.readdirSync(path.join(out,'static')).sort(),['photo.jpg','scene-00.bin']);
  assert.equal(fs.readFileSync(path.join(out,a),'utf8'),'mesh');
});
test('Missing, duplicate and corrupted ZIP entries leave previous assets intact',async t=>{
  const {zip,out}=workspace(t);
  await archive(zip,[[a,'mesh'],[b,'shot']]);
  await importer.importAssets(zip,out,files);
  for(const [pattern,extra] of [[/缺少/,[]],[/重复/,[[a,'mesh']]],[/校验失败/,[[b,'fake']]],[/大小不匹配/,[[b,'bad']]]]){
    await archive(zip,[[a,'mesh'],...extra]);
    await assert.rejects(importer.importAssets(zip,out,files),pattern);
    assert.equal(fs.readFileSync(path.join(out,b),'utf8'),'shot');
    assert.deepEqual(fs.readdirSync(out),['static']);
  }
});
test('An unpacked delivery, site directory or static directory also works',async t=>{
  const {dir,out}=workspace(t);
  const site=path.join(dir,'校园','网页部署');
  const input=path.join(site,'static');
  fs.mkdirSync(input,{recursive:true});
  fs.writeFileSync(path.join(site,a),'mesh');
  fs.writeFileSync(path.join(site,b),'shot');
  for(const folder of [dir,path.dirname(site),site,input]){
    assert.equal(await importer.importAssets(folder,out,files),2);
    assert.equal(fs.readFileSync(path.join(out,b),'utf8'),'shot');
  }
});

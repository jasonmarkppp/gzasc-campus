// Include only verified site files, then read back each compressed entry.
const fs = require('node:fs');
const path = require('node:path');
const {pipeline} = require('node:stream/promises');
const {buffer} = require('node:stream/consumers');
const assert = require('node:assert/strict');
const {ZipFile} = require('yazl');
const {openPromise} = require('yauzl');
const {root, sha, lock} = require('./assets.cjs');
const manifest = require('../manifest.json');

async function run() {
  const names = ['index.html', '_headers', manifest.viewer, ...Object.keys(lock.files).sort()];
  assert.match(manifest.viewer,/^static\/solo-[a-f0-9]{16}\.js$/);
  assert.deepEqual([...names].sort(),Object.keys(manifest.files).sort());
  const target = path.join(root,'dist','网页发布包.zip');
  const temp = target + '.part';
  const zip = new ZipFile();
  const writing = pipeline(zip.outputStream,fs.createWriteStream(temp));
  zip.on('error', e => zip.outputStream.destroy(e));
  for (const name of names) {
    zip.addFile(path.join(root,'site',name),name,{compress: !/\.(webp|jpg|bin|mp4)$/.test(name)});
  }
  zip.end();
  await writing;
  const unpack = await openPromise(temp);
  const found = [];
  try {
    for await (const entry of unpack.eachEntry()) {
      const ref = manifest.files[entry.fileName];
      assert.equal(entry.uncompressedSize, ref.size);
      const data = await buffer(await unpack.openReadStreamPromise(entry));
      assert.equal(sha(data), ref.hash, entry.fileName);
      found.push(entry.fileName);
    }
    assert.deepEqual(found, names);
  } finally {
    unpack.close();
  }
  fs.renameSync(temp, target);
  console.log('网页发布包已校验，包含 ' + names.length + ' 个文件。输出到 dist/网页发布包.zip');
}
run().catch(error => {console.error(error);process.exitCode=1;});

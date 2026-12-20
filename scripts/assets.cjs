// Only the binary resources listed in the versioned lock file may be imported.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const lock = require('../data/assets.lock.json');

const root = path.resolve(__dirname, '..');
const assets = path.join(root, 'assets');
const sha = data => createHash('sha256').update(data).digest('hex');

function checkFile(name, data, files = lock.files) {
  const meta = Object.hasOwn(files, name) && files[name];
  if (!meta || !/^static\/[A-Za-z0-9-]+\.(bin|webp|jpg|mp4)$/.test(name)) {
    throw new Error('资源未登记 ' + name);
  }
  if (data.length !== meta.size || sha(data) !== meta.hash) {
    throw new Error('资源校验失败 ' + name + '，请检查交付包版本或重新下载。');
  }
  return data;
}

function readAsset(name) {
  if (!Object.hasOwn(lock.files, name)) throw new Error('资源未登记 ' + name);
  const file = path.join(assets, name);
  if (!fs.existsSync(file)) {
    throw new Error('缺少 ' + name + '。请先执行 npm run assets -- "交付包路径"。');
  }
  return checkFile(name, fs.readFileSync(file));
}

function readGroup(key) {
  if (!Object.hasOwn(lock.manifest, key)) throw new Error('未知资源组 ' + key);
  return Buffer.concat(lock.manifest[key].map(c => readAsset(c.url)));
}

module.exports = {root, assets, lock, sha, checkFile, readAsset, readGroup};

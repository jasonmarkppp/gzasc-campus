// Import a site ZIP, a complete delivery ZIP or an extracted directory.
// Ignore every HTML/JS file. No paths from the archive are used for output.
const fs = require('node:fs');
const path = require('node:path');
const {buffer} = require('node:stream/consumers');
const {openPromise} = require('yauzl');
const {assets, lock, checkFile} = require('./assets.cjs');

async function fromZip(input, files, save) {
  const zip = await openPromise(input, {strictFileNames: true});
  try {
    for await (const entry of zip.eachEntry()) {
      const match = /(?:^|\/)(static\/[A-Za-z0-9-]+\.(?:bin|webp|jpg|mp4))$/.exec(entry.fileName);
      if (!match || !Object.hasOwn(files, match[1])) continue;
      const name = match[1];
      if (entry.uncompressedSize !== files[name].size || entry.isEncrypted()) {
        throw new Error('文件大小不匹配或已加密 ' + name);
      }
      const stream = await zip.openReadStreamPromise(entry);
      save(name, await buffer(stream));
    }
  } finally {
    zip.close();
  }
}

function fromDirectory(input, files, save) {
  const roots = [input, path.join(input, '网页部署')];
  // Some unzip tools add an outer directory named after the ZIP.
  for (const entry of fs.readdirSync(input, {withFileTypes: true})) {
    if (entry.isDirectory()) roots.push(path.join(input, entry.name, '网页部署'));
  }
  const first = Object.keys(files)[0];
  const folder = roots.map(p => path.join(p, 'static')).concat(input)
    .find(p => fs.existsSync(path.join(p, path.basename(first))));
  if (!folder) throw new Error('未找到匹配版本的 static 文件夹，请指定交付包 ZIP 或网页部署目录。');
  for (const name of Object.keys(files)) {
    const file = path.join(folder, path.basename(name));
    if (!fs.existsSync(file)) continue;
    if (fs.statSync(file).size !== files[name].size) throw new Error('文件大小不匹配 ' + name);
    save(name, fs.readFileSync(file));
  }
}

async function importAssets(input, output = assets, files = lock.files) {
  if (!input) throw new Error('用法  npm run assets -- "完整交付.zip 或解压后的目录"');
  const info = fs.statSync(input);
  const names = Object.keys(files);
  const received = new Set();
  fs.mkdirSync(output, {recursive: true});
  const temp = fs.mkdtempSync(path.join(output, '.import-'));
  function save(name, data) {
    if (received.has(name)) throw new Error('压缩包中有重复资源 ' + name);
    checkFile(name, data, files);
    fs.writeFileSync(path.join(temp, path.basename(name)), data, {flag: 'wx'});
    received.add(name);
  }
  try {
    if (info.isDirectory()) fromDirectory(input, files, save);
    else await fromZip(input, files, save);
    const missing = names.filter(n => !received.has(n));
    if (missing.length) throw new Error('交付包缺少 ' + missing.length + ' 个资源，例如 ' + missing[0]);
    // Leave the previous installation untouched if any incoming file failed verification.
    fs.mkdirSync(path.join(output, 'static'), {recursive: true});
    for (const name of names) {
      fs.renameSync(path.join(temp, path.basename(name)), path.join(output, name));
    }
    return received.size;
  } finally {
    fs.rmSync(temp, {recursive: true, force: true});
  }
}

module.exports = {importAssets};
if (require.main === module) {
  importAssets(process.argv[2]).then(count => console.log('已导入 ' + count + ' 个资源，全部通过 SHA-256 校验。'))
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}

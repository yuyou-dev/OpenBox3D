// Independent integrity check. This is a drift report, not a digital signature or a license.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, lstatSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const root=fileURLToPath(new URL('../../',import.meta.url));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const hex=/^[\da-f]{64}$/;
const read=path=>{
  let f=root;
  for(const name of path.split('/')){
    assert(name && !name.startsWith('.') && !name.includes('\\') && name!=='node_modules',path);
    f=join(f,name);
    assert(!lstatSync(f).isSymbolicLink(),'Linked path: '+path);
  }
  assert(lstatSync(f).isFile(),path);
  return readFileSync(f);
};
const data=read('docs/upstream.json');
const manifest=JSON.parse(data);
assert.equal(manifest.schema,'openbox3d-core');
assert.equal(manifest.contract,2);
assert.match(manifest.sourceRevision,/^[0-9a-f]{40}$/);
assert.match(manifest.profileSha256,hex);
assert.equal(sha(JSON.stringify(manifest.files,null,2)+'\n'),manifest.treeSha256,'Source inventory differs');
const lock=read('package-lock.json');
assert.equal(sha(lock),manifest.lockSha256,'Dependency lock differs');
const pkg=JSON.parse(read('package.json')),contract=JSON.parse(lock).packages[''];
assert.equal(pkg.name,'openbox3d');
for(const field of ['name','version','license','dependencies','devDependencies','engines'])assert.deepEqual(pkg[field],contract[field],field);
assert.equal(pkg.license,'MIT');
assert.equal(JSON.parse(lock).version,pkg.version);
const license=read('LICENSE');
assert.deepEqual(license,read('docs/Classic-MIT.txt'),'Check the original MIT notice');
assert.deepEqual(license,read('plugins/openbox3d/LICENSE'),'Check the plugin license');
for(const file of ['plugin.json','.codex-plugin/plugin.json']){
  const plugin=JSON.parse(readFileSync(join(root,'plugins/openbox3d',file)));
  assert.equal(plugin.version,pkg.version,file);
  assert.equal(plugin.license,pkg.license,file);
}
const seen=new Set(), counts={};
for(const {source,path,sourceSha256,sha256,method,bytes,license} of manifest.files){
  assert.equal(path,'app/'+source);
  const expected=/^public\/(hdri|textures)\//.test(source) ? 'CC0-1.0 · Poly Haven'
    : source==='src/dieline/hero.js' ? 'MIT · Classic' : pkg.license;
  assert.equal(license,expected,'Check source license: '+path);
  assert.match(sourceSha256,hex);
  assert(!seen.has(path),'Duplicate source: '+path);
  seen.add(path);
  assert(['copy','metadata','edition','closure'].includes(method),path);
  if(method==='copy')assert.equal(sourceSha256,sha256,path);
  counts[method]=(counts[method]||0)+1;
  if(process.argv.includes('--assets') && !path.startsWith('app/public/'))continue;
  const actual=read(path);
  assert.equal(sha(actual),sha256,'Source changed: '+path);
  assert.equal(actual.length,bytes,path);
}
const allowed=new Set([...seen,...manifest.editionFiles]);
// Edition-owned assets are also shipped verbatim by the static build.
const editionAssets={
  'app/public/showcase/umbra.webp':'66fd476114243b30894334f58188b2cbb0a248e1cf1b0e72792a253497081d09',
  'app/public/showcase/flux.webp':'3c7a020dd96f31ebc0c29ff4058ad217f11e9f0d32199b4c07ed34fcb91ee7f8',
  'app/public/showcase/nova.webp':'b55b26e311669f78dd29a17d41d4e4c190b41908d915af12046e08ac3ffac67f',
  'app/public/showcase/cocoa.webp':'9a54f424e5ea63aa011be7ec7a01d4b735922ca672a5d5c1d7a8f0707e659113',
  'app/public/showcase/mist.webp':'fb5d3727def2aa2af1c202c12725beaa3735ab3b94e1991d25613f1302465d97',
  'app/public/showcase/tea.webp':'1c7bd734468452b6c7b485ec0d43d151ff294dc3ebaf99789c7922da489543d9',
  'app/public/THIRD-PARTY-NOTICES.txt':'7439e66f9a3f115cababd811a517700238a9815a7c9337a664c50a9b42919daf',
  'app/public/brand/mark.svg':'37526a1428a59d1c8dc4e84f572201c22ec41f95e3bb77fd38fdd59aceb7030c'
};
for(const path of Object.keys(editionAssets))assert(allowed.has(path),'Missing public asset: '+path);
for(const path of manifest.editionFiles){
  const actual=read(path);
  if(path.startsWith('app/public/'))assert.equal(sha(actual),editionAssets[path],'Check public asset: '+path);
}
function inspect(dir){
  for(const item of readdirSync(join(root,dir),{withFileTypes:true})){
    const path=dir+'/'+item.name;
    assert(!item.isSymbolicLink(),'Linked path: '+path);
    if(item.isDirectory())inspect(path);
    else if(item.name!=='.DS_Store' || dir.startsWith('app/public'))assert(item.isFile() && allowed.has(path),'Unlisted product file: '+path);
  }
}
for(const dir of ['app/src','app/server','app/scripts','app/tests','app/public'])inspect(dir);
for(const entry of ['src/main.jsx','src/App.jsx','src/dieline/geom.js','src/render3d/fold.js','server/index.mjs','server/agent-mcp.mjs'])
  assert(seen.has('app/'+entry),'Missing product entry: '+entry);
console.log(JSON.stringify({core:manifest.version,revision:manifest.sourceRevision,files:seen.size,counts,
  treeSha256:manifest.treeSha256,manifestSha256:sha(data)},null,2));

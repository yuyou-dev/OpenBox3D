import assert from 'node:assert/strict';
import {readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {join, relative, sep} from 'node:path';
import {groupAsset, sha256} from '../app/scripts/community.mjs';

const group = groupAsset();
assert(['active','disabled'].includes(group.state), 'Check the community invitation');
const examples = ['umbra','flux','nova','tea','mist','cocoa'].map(id => 'examples/'+id+'.boxproj');

for (const mode of ['local','pages']) {
  const root = 'dist/'+mode+'/';
  const base = mode === 'pages' ? '/OpenBox3D/' : '/';
  const files = readdirSync(root,{recursive:true,withFileTypes:true}).flatMap(entry => {
    assert(!entry.isSymbolicLink(), 'Unexpected link in '+root);
    if (!entry.isFile()) return [];
    return [relative(root,join(entry.parentPath,entry.name)).split(sep).join('/')];
  }).sort();
  const verify = (name, source) => {
    assert(files.includes(name),'Missing '+root+name);
    assert.equal(sha256(readFileSync(root+name)),sha256(readFileSync(source)),root+name);
  };
  verify('LICENSE.txt','LICENSE');
  verify('THIRD-PARTY-NOTICES.txt','app/public/THIRD-PARTY-NOTICES.txt');
  assert.deepEqual(files.filter(f=>f.startsWith('group/')),group.bytes ? [group.name] : []);
  if (group.bytes) verify(group.name,'docs/community/wecom-group.png');
  for (const file of examples) {
    if (mode === 'pages') verify(file,file);
    else assert(!files.includes(file),'Unexpected local copy of '+file);
  }

  const html = readFileSync(root+'index.html','utf8');
  const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(match=>match[1]);
  assert(assets.some(url=>url.endsWith('.js')),'Missing script in '+root);
  for (const url of assets) assert(url.startsWith(base) && files.includes(url.slice(base.length)),root+' → '+url);

  const sums = files.map(file => sha256(readFileSync(root+file))+'  '+file+'\n').join('');
  writeFileSync('dist/'+mode+'.sha256', sums);
  console.log(mode+' · '+files.length+' files · SHA-256 of checksums '+sha256(sums));
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, unlinkSync, utimesSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {groupState, startOfDay} from '../src/config/community.js';
import {communityImage, groupAsset, sha256} from '../scripts/community.mjs';

// A one-pixel PNG, not an invitation. All writes, including CLI runs, stay in a temporary checkout.
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
const permanent = {enabled:true,updated:'2026-12-15',validBefore:null,sha256:sha256(png)};
const begin = '<!-- openbox3d:community -->', end = '<!-- /openbox3d:community -->';
const block = [begin,'Old copy',end].join('\n');
const read = file => readFileSync(file,'utf8');

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(),'community-'));
  t.after(()=>rmSync(root,{force:true,recursive:true}));
  for (const dir of ['app/scripts','app/src/config','docs/community','docs/zh-CN']) mkdirSync(join(root,dir),{recursive:true});
  for (const file of ['scripts/community.mjs','src/config/community.js']) {
    copyFileSync(new URL('../'+file,import.meta.url),join(root,'app',file));
  }
  writeFileSync(join(root,'package.json'),'{"type":"module"}');
  const directory = join(root,'docs/community');
  const en = join(root,'README.md'), zh = join(root,'docs/zh-CN/README.md');
  const image = join(directory,'wecom-group.png'), config = join(directory,'group.json');
  const write = patch => writeFileSync(config,JSON.stringify({...permanent,updated:'2000-01-01',...patch}));
  write({});
  writeFileSync(image,png);
  writeFileSync(en,'# Example\n\n'+block+'\n\nEnd\n');
  writeFileSync(zh,'# 示例\r\n\r\n'+block.replaceAll('\n','\r\n')+'\r\n\r\n末尾');
  function run(command,status=0) {
    const result = spawnSync(process.execPath,[join(root,'app/scripts/community.mjs'),command],{cwd:root,encoding:'utf8'});
    assert.equal(result.status,status,result.stderr || result.stdout);
    return result.stdout + result.stderr;
  }
  return {root,directory,en,zh,image,config,run,write};
}

test('a permanent group image has no scheduled cutoff and temporary invitations use an exclusive date',()=>{
  const limited={...permanent,validBefore:'2026-12-22'};
  const now=startOfDay(limited.validBefore);
  assert.equal(groupState(permanent,startOfDay('2056-12-22')),'active');
  assert.equal(groupState(limited,now-1),'active');
  assert.equal(groupState(limited,now),'expired');
  assert.equal(groupState(limited,startOfDay('2026-12-14')),'pending');
  for (const validBefore of [undefined,'','2027-02-29','2026-12-14']) {
    assert.equal(groupState({...limited,validBefore},now),'invalid');
  }
});

test('only current, reviewed PNG bytes enter the client',t=>{
  const {directory,write,image,config} = fixture(t);
  const now = startOfDay('2026-12-15');
  const asset = () => groupAsset(directory,now);
  write(permanent);
  assert.deepEqual(asset().bytes,png);
  assert.equal(asset().name,'group/openbox3d-'+permanent.sha256.slice(0,16)+'.png');
  for (const [settings,state] of [
    [{enabled:false},'disabled'],[{enabled:'false'},'invalid'],[{updated:'2027-01-01'},'pending'],
    [{validBefore:'2026-12-15'},'expired'],[{validBefore:'2027-02-29'},'invalid'],[{sha256:'f'.repeat(64)},'invalid']
  ]) {
    write(settings);
    assert.equal(asset().state,state);
    assert.equal(asset().bytes,undefined);
  }
  writeFileSync(image,'not a PNG');
  write({sha256:sha256('not a PNG')});
  assert.equal(asset().state,'invalid');
  unlinkSync(image);
  assert.equal(asset().state,'missing');
  writeFileSync(config,'{');
  assert.equal(asset().state,'invalid');
  unlinkSync(config);
  assert.equal(asset().state,'invalid');
});

test('the client plugin follows the same settings without running the README command on import',t=>{
  const {directory,en,write} = fixture(t);
  const before = read(en);
  for (const enabled of [true,false]) {
    write({enabled,privateNote:'not-for-the-client'});
    const plugin = communityImage(directory), files = [];
    const settings = JSON.parse(plugin.config().define.__OPENBOX3D_GROUP__);
    assert.equal(settings.privateNote,undefined);
    assert.equal(settings.state,enabled?'active':'disabled');
    plugin.generateBundle.call({emitFile:file=>files.push(file)});
    assert.deepEqual(files,enabled?[{type:'asset',fileName:settings.name,source:png}]:[]);
    assert.equal(read(en),before);
  }
});

test('sync changes only the two sections and check is read-only before and after sync',t=>{
  const {en,zh,run,config,image,write} = fixture(t);
  const original = [read(en),read(zh),read(config)];
  assert.match(run('check',1),/sync/);
  assert.deepEqual([read(en),read(zh),read(config)],original);
  run('sync');
  const english = read(en), chinese = read(zh);
  assert.ok(english.startsWith('# Example\n\n'+begin+'\n## Community\n'));
  assert.match(english,/Enterprise support.*Commercial use requires neither membership/);
  assert.match(chinese,/企业支持.*商用无需入群或购买服务/);
  assert.ok(english.endsWith(end+'\n\nEnd\n'));
  assert.ok(chinese.startsWith('# 示例\r\n\r\n'+begin+'\r\n## 交流与反馈\r\n'));
  assert.ok(chinese.endsWith(end+'\r\n\r\n末尾'));
  assert.doesNotMatch(chinese,/(?<!\r)\n/);
  for (const [text,path,security] of [[english,'docs/community/','.github/'],[chinese,'../community/','../../.github/']]) {
    assert.equal(text.split('wecom-group.png').length,2);
    assert.ok(text.includes('src="'+path+'wecom-group.png"'));
    assert.ok(text.includes('('+security+'SECURITY.md)'));
    assert.ok(text.includes('https://github.com/yuyou-dev/OpenBox3D/issues/new/choose'));
    assert.match(text,/2000-01-01/);
    assert.doesNotMatch(text,/Expires|到期|permanent|永久/);
  }
  utimesSync(en,100,100);
  run('sync');
  run('check');
  assert.equal(statSync(en).mtimeMs,100000);
  assert.equal(read(config),original[2]);
  assert.deepEqual(readFileSync(image),png);
  write({validBefore:'2999-12-01'});
  run('check',1);
  run('sync');
  run('check');
  assert.match(read(en),/2999-12-01 at 00:00 UTC\+8/);
  assert.match(read(zh),/2999-12-01 00:00 到期（台北时间）/);
});

test('unavailable invitations are removed, feedback remains and a deliberate shutdown passes check',t=>{
  const {run,en,zh,image,config,write} = fixture(t);
  for (const [state,change] of [
    ['expired',()=>write({validBefore:'2001-01-01'})],
    ['pending',()=>write({updated:'2999-01-01'})],
    ['invalid',()=>write({sha256:'0'.repeat(64)})],
    ['invalid',()=>writeFileSync(config,'{')],
    ['missing',()=>unlinkSync(image)],
    ['disabled',()=>write({enabled:false})]
  ]) {
    write({});
    writeFileSync(image,png);
    run('sync');
    assert.match(read(en),/wecom-group/);
    change();
    assert.ok(run('sync').includes(state));
    for (const file of [en,zh]) {
      assert.doesNotMatch(read(file),/wecom-group|<img|Updated|扫码|Enterprise support|企业支持/);
      assert.match(read(file),/issues\/new\/choose/);
      assert.match(read(file),/SECURITY\.md/);
    }
    assert.ok(run('check',state==='disabled'?0:1).includes(state));
  }
});

test('invalid markers in either file and unsupported commands leave both documents alone',t=>{
  const {en,zh,run} = fixture(t);
  const before = read(en);
  for (const malformed of [begin,end+'\n'+begin,block+'\n'+end,block+'\n'+block,
    block+'\n![stale](../community/wecom-group.png)']) {
    writeFileSync(zh,malformed);
    assert.match(run('sync',1),/markers/);
    assert.match(run('check',1),/markers/);
    assert.equal(read(zh),malformed);
    assert.equal(read(en),before);
  }
  writeFileSync(zh,block);
  writeFileSync(en,block+'\n'+begin);
  run('sync',1);
  assert.equal(read(zh),block);
  assert.match(run('unknown',1),/Usage/);
});

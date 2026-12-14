import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, mkdtempSync, mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { zipSync } from 'fflate';
import { root,checkPrivatePath } from '../server/config.mjs';
import { startService } from '../server/service.mjs';
import { createWorkspace } from '../server/workspace.mjs';
import { syncLinks } from '../src/design/links.js';
import { validateProject } from '../src/projects/validate.js';

function sample() {
  return {
    schema:'box3d-project', version:1, meta:{name:'春涧'},
    box:{tpl:'ste', L:80, W:40, H:120},
    design:{layers:[
      {id:1, kind:'text', panelId:'front', finish:'foil', content:'春涧'},
      {id:'1', kind:'text', panelId:'back', content:'春涧'},
      {id:2, kind:'text', sourceId:1, finish:'emboss', embDir:'up', name:'盲压', visible:true},
      {id:3, kind:'image', imgSrc:'/preset/layer-19.png'}
    ]}
  };
}

test('portable admission keeps sparse fields, typed IDs and missing legacy images without fetching them', () => {
  const doc = sample();
  const before = structuredClone(doc);
  assert.equal(validateProject(doc), doc);
  assert.deepEqual(doc, before);
  const canvas = createCanvas(32, 16);
  for (const type of ['image/png','image/jpeg','image/webp']) {
    doc.design.layers[3].imgSrc = canvas.toDataURL(type);
    assert.doesNotThrow(() => validateProject(doc));
  }
  const bytes = canvas.toBuffer('image/png');
  doc.design.layers[3].imgSrc = 'data:image/png;base64,' + bytes.subarray(0, 30).toString('base64') + 'A'.repeat(8_388_608);
  assert.doesNotThrow(() => validateProject(doc));
  doc.design.layers[3].imgSrc += '@';
  assert.throws(() => validateProject(doc), /PNG/);
  bytes.writeUInt32BE(20000, 16);
  doc.design.layers[3].imgSrc = 'data:image/png;base64,' + bytes.toString('base64');
  assert.throws(() => validateProject(doc), /16 MP/);
  for (const change of [
    doc => doc.version = 2,
    doc => doc.design.seq = '2',
    doc => doc.design.seq = -1,
    doc => doc.design.layers[0].font = [],
    doc => doc.design.layers[3].crop = [0,0,-1,1],
    doc => doc.design.layers[3].crop = [0.1,0.2,0.95,0.6],
    doc => doc.design.layers[3].crop = [0,0,1,0],
    doc => doc.box.W = -1,
    doc => doc.box.tpl = 'unknown',
    doc => doc.box.ovr = {'0-1':[1, NaN]},
    doc => doc.design.layers[1].id = 1,
    doc => doc.design.layers[0].sourceId = 2,
    doc => doc.design.layers[1].panelId = 'unknown',
    doc => doc.design.layers[0].kind = 'layout',
    doc => doc.design.layers[0].opacity = 2,
    doc => doc.design.layers[3].imgSrc = 'https://example.invalid/no',
    doc => doc.design.layers[3].imgSrc = '/preset/../other.png',
    doc => doc.meta.thumbnail = '//example.invalid/image.png',
    doc => doc.design.layers[0].color = 'url(//example.invalid)'
  ]) {
    const broken = sample();
    change(broken);
    assert.throws(() => validateProject(broken));
  }
});

test('materialized linked artwork uses the exact source and keeps independent plate identity', () => {
  const layers = sample().design.layers;
  layers[0].content = '春山';
  const result = syncLinks(layers);
  assert.deepEqual(result[2], {...layers[0], ...layers[2]});
  assert.equal(result[1].content, '春涧');
  assert.ok(!layers[2].content);
  assert.deepEqual(syncLinks(result), result);
  assert.deepEqual(syncLinks(result.slice(1)), [layers[1], layers[3]]);
});

test('bound page rejects stale heartbeats, concurrent tasks, dirty saves, switch and expiry', () => {
  let clock = 1;
  const ws = createWorkspace(() => clock);
  const page = {sessionId:'tab-1', projectId:'a', revision:'x', seq:1, dirty:false, saving:false, visible:true};
  const client = {id:'cli'};
  ws.heartbeat(page);
  const binding = ws.bind({...page, taskId:'task-a'}, client);
  const target = {bindingId:binding.bindingId, id:'a', revision:'x'};
  assert.throws(() => ws.bind({...page, taskId:'task-b'}, client), {code:'IN_USE'});
  assert.throws(() => ws.writable(target, {id:'wrong'}), {code:'UNBOUND'});
  ws.heartbeat({...page, seq:3, dirty:true});
  assert.ok(ws.heartbeat({...page, seq:2}).ignored);
  assert.throws(() => ws.writable(target, client), {code:'DIRTY'});
  ws.heartbeat({...page, seq:4, saving:true});
  assert.throws(() => ws.writable(target, client), {code:'DIRTY'});
  ws.heartbeat({...page, seq:5, visible:false});
  assert.throws(() => ws.writable(target, client), {code:'BACKGROUND'});
  ws.heartbeat({...page, seq:6, projectId:'b'});
  ws.heartbeat({...page, seq:7});
  assert.throws(() => ws.writable(target, client), {code:'UNBOUND'});
  ws.bind({...page, taskId:'task-b'}, client);
  clock += 15_000;
  assert.equal(ws.context().sessions.length, 0);
});

test('library ownership rejects foreign, public and redirected data folders before writing', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'openbox3d-owner-'));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  const directory = join(dir, 'data'), dist = join(dir, 'dist'), alias = join(dir, 'alias');
  mkdirSync(dist);
  writeFileSync(join(dist, 'index.html'), 'Test');
  symlinkSync(dist, alias, 'junction');
  const start = (folder = directory) => startService({directory:folder, dist, port:0});
  await assert.rejects(start(dist), /public build/);
  for (const folder of ['app/public','node_modules','dist-pages','dist','.git']) {
    assert.throws(()=>checkPrivatePath(join(root,folder,'new-library')),/public build/);
  }
  assert.doesNotThrow(()=>checkPrivatePath(join(root,'data')));
  const publicAlias=join(dir,'media');
  symlinkSync(join(root,'app/public'),publicAlias,'junction');
  await assert.rejects(start(join(publicAlias,'new-library')), /public build/);
  await assert.rejects(start(join(alias, 'library')), /public build/);
  assert.deepEqual(readdirSync(dist), ['index.html']);
  mkdirSync(directory);
  const finder = join(directory, '.DS_Store'), marker = join(directory, '.openbox3d.json');
  writeFileSync(finder, '');
  writeFileSync(join(directory, 'personal'), 'mine');
  await assert.rejects(start(), /empty folder/);
  assert.ok(!existsSync(marker));
  rmSync(join(directory, 'personal'));
  writeFileSync(marker, '{"service":"other","schema":1}');
  await assert.rejects(start(), /empty folder/);
  rmSync(marker);
  const app = await start();
  app.close();
  assert.ok(existsSync(finder));
  assert.ok(existsSync(marker));
  rmSync(join(directory, 'exports'), {recursive:true});
  symlinkSync(dist, join(directory, 'exports'), 'junction');
  await assert.rejects(start(), /empty folder/);
  assert.deepEqual(readdirSync(dist), ['index.html']);
});

test('disk API handles same names, compare-and-swap, no-op, previous, media and loopback boundaries', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'openbox3d-test-'));
  const dist = join(dir, 'dist'), directory = join(dir, 'library');
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  await assert.rejects(startService({directory, dist, port:0}), /npm run build/);
  mkdirSync(dist);
  writeFileSync(join(dist, 'index.html'), 'OpenBox3D');
  const app = await startService({directory, dist, port:0});
  t.after(() => app.close());
  await assert.rejects(startService({directory, dist, port:0}), /locked/);
  const send = (path, method = 'GET', data, headers) => fetch(app.status.url + path, {
    method, headers:{'Content-Type':'application/json', ...headers},
    body:Buffer.isBuffer(data) ? data : JSON.stringify(data)
  });
  assert.equal(await (await send('/')).text(), 'OpenBox3D');
  const identity = await (await send('/api/agent/status')).json();
  assert.equal(identity.service, 'openbox3d');
  assert.equal(identity.token, undefined);
  assert.equal((await send('/api/projects', 'POST', {project:sample()}, {Origin:'https://example.invalid'})).status, 403);
  assert.equal((await send('/api/agent/mcp', 'POST', {})).status, 403);
  assert.equal((await send('/api/projects', 'POST', {})).status, 422);
  const create = async () => (await send('/api/projects', 'POST', {project:sample()})).json();
  const first = await create(), second = await create();
  assert.notEqual(first.project.meta.id, second.project.meta.id);
  const id = first.project.meta.id, url = '/api/projects/' + id;
  assert.equal((await (await send('/api/projects')).json()).projects.length, 2);
  const unchanged = await (await send(url, 'PUT', first)).json();
  assert.deepEqual(unchanged, first);
  const padded = structuredClone(first);
  padded.project.meta.name = '  ' + padded.project.meta.name + '  ';
  assert.deepEqual(await (await send(url, 'PUT', padded)).json(), first);
  assert.equal((await send(url, 'PUT', second)).status, 409);
  const next = structuredClone(first);
  next.project.meta.name = '山';
  const results = await Promise.all([send(url, 'PUT', next), send(url, 'PUT', next)]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const current = await (await send(url)).json();
  assert.notEqual(current.revision, first.revision);
  assert.deepEqual(await (await send(url + '/previous')).json(), first);
  const zip = Buffer.from(zipSync({'OpenBox3D-diagnostics.json':Buffer.from(JSON.stringify({
    schema:'openbox3d-delivery', version:1, production:'unverified', projectId:id,
    revision:current.revision, signedOff:false, items:[], status:'failed'
  }))}, {level:0}));
  const save = revision => send('/api/exports/' + id + '?name=茶.zip&revision=' + revision, 'POST', zip, {'Content-Type':'application/zip'});
  assert.equal((await save(first.revision)).status, 409);
  const archive = await (await save(current.revision)).json();
  assert.equal(archive.name, '茶.zip');
  assert.deepEqual(Buffer.from(await (await send(archive.url)).arrayBuffer()), zip);
  assert.equal((await (await send('/api/exports/' + id)).json()).exports.length, 1);
  app.close();
  const other = await startService({directory, dist, port:0});
  try {
    assert.notEqual(other.status.instanceId, identity.instanceId);
    assert.deepEqual(await (await fetch(other.status.url + url)).json(), current);
  } finally { other.close(); }
});

test('a replaced build prompts a restart and leaves the project API available',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'openbox-rebuild-'));
  const directory=join(dir,'data'), dist=join(dir,'dist');
  let app;
  t.after(()=>{ app?.close(); rmSync(dir,{recursive:true,force:true}); });
  mkdirSync(dist);
  writeFileSync(join(dist,'index.html'),'Original');
  app=await startService({directory,dist,port:0});
  const send=path=>fetch(app.status.url+path);
  writeFileSync(join(dist, 'index.html'), 'New build');
  const stale = await send('/?project=example');
  assert.equal(stale.status, 503);
  assert.match(await stale.text(), /npm start/);
  rmSync(join(dist, 'index.html'));
  assert.equal((await send('/index.html')).status, 503);
  assert.equal((await send('/api/projects')).status,200);
  app.close();
  writeFileSync(join(dist,'index.html'),'New build');
  app=await startService({directory,dist,port:0});
  assert.equal(await (await send('/')).text(),'New build');
});

test('withdrawing an indexed image does not stop the service or lose new saves', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'openbox3d-withdraw-'));
  const dist = join(dir, 'dist'), directory = join(dir, 'data');
  mkdirSync(dist);
  writeFileSync(join(dist, 'index.html'), 'Workbench');
  const image = join(dist, 'community.png');
  writeFileSync(image, 'size test');
  const app = await startService({directory, dist, port:0});
  t.after(() => {app.close(); rmSync(dir, {recursive:true, force:true});});
  const send = (path, init) => fetch(app.status.url + path, init);
  assert.equal((await send('/community.png')).status, 200);
  rmSync(image);
  assert.equal((await send('/community.png')).status, 404);
  assert.equal((await send('/community.png', {method:'HEAD'})).status, 404);
  writeFileSync(image, 'different image bytes');
  assert.equal((await send('/community.png')).status, 503);
  assert.equal(await (await send('/')).text(), 'Workbench');
  const saved = await (await send('/api/projects', {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({project:sample()})
  })).json();
  const current = await (await send('/api/projects/'+saved.project.meta.id)).json();
  assert.deepEqual(current, saved);
});

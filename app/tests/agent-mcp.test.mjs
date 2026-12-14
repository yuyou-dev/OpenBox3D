import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { connectMcp } from '../server/client.mjs';
import { root, sha, version, writeJSON } from '../server/config.mjs';
import { startService } from '../server/service.mjs';
import { toolInventory } from '../server/mcp.mjs';
import { batchZip, buildDelivery } from '../src/export/delivery.js';
import { MATS } from '../src/dieline/templates.js';

async function fixture(t) {
  const scope = mkdtempSync(path.join(tmpdir(), 'openbox3d-mcp-'));
  const dist = path.join(scope, 'dist'), directory = path.join(scope, 'data');
  mkdirSync(dist);
  writeFileSync(path.join(dist, 'index.html'), 'Test');
  writeJSON(path.join(scope, 'connection.json'), {service:'openbox3d', protocol:1, workspace:root, dataDirectory:directory, version});
  const app = await startService({directory, dist, port:0});
  let connection;
  t.after(async () => {
    await connection?.close();
    app.close();
    rmSync(scope, {recursive:true, force:true});
  });
  connection = await connectMcp(undefined, scope);
  const {url} = app.status;
  const api = async (name, body, method = 'POST') => {
    const response = await fetch(url + '/api/' + name, {method, headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
    const result = await response.json();
    if (!response.ok) throw Error(result.error);
    return result;
  };
  const heartbeat = values => api('agent/sessions', {dirty:false, saving:false, visible:true, view:'design', ...values});
  return {...connection, api, heartbeat, url, scope};
}

test('SDK stdio discovers real tools, creates, binds and verifies a precise two-plate revision', async t => {
  const {call, tools, api, heartbeat, url} = await fixture(t);
  const status = await call('box3d_status');
  assert.equal(status.url, url);
  assert.equal(status.client.pluginVersion, version);
  assert.deepEqual(tools.map(x => x.name), toolInventory().map(x => x.name));
  for (const {annotations} of tools) {
    assert.equal(annotations.openWorldHint, false);
    assert.equal(typeof annotations.readOnlyHint, 'boolean');
    assert.equal(typeof annotations.destructiveHint, 'boolean');
  }
  const {geometry} = await call('box3d_catalog', {tpl:'ste', box:{L:80,W:40,H:120}});
  assert.equal(geometry.panels.find(p => p.panelId === 'front').up, 'top');
  const input = {action:'create', example:'tea', name:'春涧'};
  const review = await call('box3d_prepare', {...input, reviewOnly:true});
  assert.ok(!review.planId);
  assert.deepEqual((await call('box3d_projects')).projects, []);
  const {planId, digest} = await call('box3d_prepare', input);
  await assert.rejects(call('box3d_apply', {planId, digest:'wrong'}), {code:'PLAN'});
  const created = await call('box3d_apply', {planId, digest});
  assert.deepEqual(await call('box3d_apply', {planId, digest}), created);
  const {id, revision} = created;
  const first = await call('box3d_project', {id});
  assert.deepEqual(first.plates.map(p => p.key), ['foil', 'emboss-up']);
  assert.ok(!JSON.stringify(first).includes('data:image'));
  assert.ok((await call('box3d_inspect', {id})).images.some(i => i.dpi >= 300));
  const sessionId = randomUUID(), page = {sessionId, projectId:id, revision};
  await heartbeat(page);
  const {bindingId} = await call('box3d_bind', {sessionId, projectId:id, taskId:'check'});
  const change = {action:'edit', bindingId, id, revision, updates:[{id:1,patch:{content:'春山'}}]};
  const inspect = () => call('box3d_context', {bindingId});
  const prepare = args => call('box3d_prepare', {...change,...args});
  await assert.rejects(prepare({updates:[{id:2, patch:{content:'wrong'}}]}), {code:'LINKED'});
  await assert.rejects(prepare({updates:[{id:1, patch:{content:'春涧'}}]}), {code:'NO_CHANGE'});
  await assert.rejects(prepare({preserve:{layerIds:[2]}}), {code:'PROTECTED'});
  const protectedIds = first.layers.slice(2).map(l => l.id);
  const staged = await prepare({preserve:{layerIds:protectedIds}});
  assert.deepEqual(staged.summary.change.updated.map(l => l.id), [1,2]);
  await heartbeat({...page,dirty:true});
  const apply = () => call('box3d_apply', {planId:staged.planId,digest:staged.digest});
  await assert.rejects(apply(), {code:'DIRTY'});
  await heartbeat(page);
  const saved = await apply();
  assert.equal((await inspect()).acknowledgement.state, 'pending');
  assert.equal((await heartbeat({...page,dirty:true})).conflict, true);
  assert.equal((await inspect()).acknowledgement.state, 'conflict');
  const ack = {...page, revision:saved.revision, lastAppliedPlanId:saved.planId, lastAppliedRevision:saved.revision};
  await heartbeat({...ack, visible:false});
  assert.equal((await inspect()).acknowledgement.state, 'pending');
  await heartbeat(ack);
  assert.equal((await inspect()).acknowledgement.state, 'synced');
  for (const [state, flags] of [['editing',{dirty:true}],['editing',{saving:true}],['background',{visible:false}]]) {
    await heartbeat({...ack,...flags});
    const {acknowledgement} = await inspect();
    assert.equal(acknowledgement.state,state);
    assert.equal(acknowledgement.planId,saved.planId);
  }
  await heartbeat(ack);
  await assert.rejects(prepare({}), {code:'STALE'});
  const revised = await call('box3d_project', {id});
  assert.deepEqual(revised.layers.slice(2), first.layers.slice(2));
  assert.ok(revised.layers.slice(0,2).every(l => l.content === '春山'));
  const drop = await prepare({revision:saved.revision,updates:[],remove:[2]});
  assert.deepEqual(drop.summary.plates.map(p => p.key), ['foil']);
  const commit = await call('box3d_apply',{planId:drop.planId, digest:drop.digest});
  await heartbeat({...ack, revision:commit.revision, lastAppliedPlanId:commit.planId,lastAppliedRevision:commit.revision});
  assert.deepEqual((await call('box3d_project', {id})).plates.map(p => p.key), ['foil']);
  const request = {id,bindingId,revision:commit.revision};
  const job = await call('box3d_export', request);
  assert.equal((await call('box3d_export', request)).requestId, job.requestId);
  await api('agent/exports/' + job.requestId + '/fail',{sessionId});
  assert.equal((await inspect()).exportRequest.state, 'failed');
  await api('agent/sessions/' + sessionId + '/binding', undefined, 'DELETE');
  await assert.rejects(inspect(), {code:'UNBOUND'});
});

test('separate client, project copy, verified PDF archive, replay and late manual save', async t => {
  const {call, api, heartbeat, url, scope} = await fixture(t);
  const second = await connectMcp(undefined, scope);
  t.after(() => second.close());
  const prepare = body => call('box3d_prepare', body);
  const apply = ({planId,digest}, client = call) => client('box3d_apply', {planId,digest});
  const plan = await prepare({action:'create', name:'Same name', tpl:'ste'});
  await assert.rejects(apply(plan,second.call), {code:'PLAN'});
  const {id,revision} = await apply(plan);
  const sessionId = randomUUID(), tab = {sessionId, projectId:id, revision};
  await heartbeat(tab);
  const bind = {sessionId, projectId:id, taskId:'qa'};
  const {bindingId} = await call('box3d_bind',bind);
  await assert.rejects(second.call('box3d_bind',bind), {code:'IN_USE'});
  await assert.rejects(second.call('box3d_context',{bindingId}), {code:'UNBOUND'});
  const selection = {id,revision,bindingId};
  const copy = await apply(await prepare({action:'copy',...selection}));
  assert.notEqual(copy.id,id);
  const saved = await call('box3d_projects');
  assert.equal(saved.projects.length,2);
  assert.ok(saved.projects.every(p => p.name === 'Same name'));
  const {requestId} = await call('box3d_export',selection);
  const endpoint = url + '/api/exports/' + id + '?' + new URLSearchParams({requestId,revision,name:'Review.zip'});
  const upload = bytes => fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/zip'},body:bytes});
  const {project} = await api('projects/' + id, undefined, 'GET');
  const stock = MATS.find(m => m.id === project.box.matId);
  const batch = await buildDelivery({...project.box,layers:[]}, stock, {projectId:id,revision,targets:['structure']});
  assert.equal(batch.report.status,'complete');
  const bytes = batchZip(batch).bytes;
  const bad = structuredClone(batch);
  bad.files[0].bytes[15] ^= 1;
  assert.equal((await upload(batchZip(bad).bytes)).status,422);
  assert.equal((await upload(bytes)).status,201);
  assert.equal((await upload(bytes)).status,409);
  const job = (await call('box3d_context',{bindingId})).exportRequest;
  assert.equal(job.state,'archived');
  const checked = await call('box3d_exports',{id});
  assert.equal(checked.exports.length,1);
  const [zip] = checked.exports;
  assert.equal(zip.current,true);
  assert.equal(zip.requestId,requestId);
  assert.equal(zip.sha256,sha(bytes));
  assert.equal(sha(Buffer.from(await (await fetch(zip.url)).arrayBuffer())),zip.sha256);
  assert.equal(checked.report.items[0].sha256,sha(batch.files[0].bytes));
  const pending = await prepare({action:'edit',...selection,name:'Agent attempt'});
  project.meta.name = 'Manual change';
  const manual = await api('projects/' + id, {project,revision}, 'PUT');
  await assert.rejects(apply(pending),{code:'STALE'});
  assert.equal((await call('box3d_project',{id})).revision,manual.revision);
  const historical = await call('box3d_exports',{id,key:zip.key});
  assert.equal(historical.exports[0].current,false);
  assert.equal(historical.report.revision,revision);
});

test('project summaries only return intended fields, never imported preview data',async t=>{
  const {api,call}=await fixture(t);
  const preview={imagePreview:'data:image/png;base64,YWJjZA=='};
  const project={schema:'box3d-project',version:1,meta:{name:'Label'},
    box:{tpl:'ste',L:80,W:40,H:120,importMetadata:preview},
    appearance:{material:{importMetadata:preview}},
    design:{layers:[{id:1,kind:'text',panelId:'front',content:'ABC',importMetadata:preview}]}};
  const created=await api('projects',{project});
  const id=created.project.meta.id;
  for(const result of [await call('box3d_projects'),await call('box3d_project',{id})])
    assert.doesNotMatch(JSON.stringify(result),/importMetadata|imagePreview|YWJjZA/);
  assert.deepEqual((await api('projects/'+id,undefined,'GET')).project.box.importMetadata,preview);
});

test('an existing stdio client cannot apply a prepared change after switching or removing the profile',async t=>{
  for (const action of ['switch','remove']) {
    const {call,api,scope}=await fixture(t)
    const file=path.join(scope,'connection.json')
    const {planId,digest}=await call('box3d_prepare',{action:'create',example:'tea',name:'Old selection'})
    if(action==='remove')rmSync(file)
    else writeJSON(file,{service:'openbox3d',protocol:1,workspace:root,dataDirectory:path.join(scope,'other'),version})
    await assert.rejects(call('box3d_apply',{planId,digest}),/reopen the task/)
    assert.deepEqual((await api('projects',undefined,'GET')).projects,[])
  }
})

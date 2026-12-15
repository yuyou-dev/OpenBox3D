import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolveObjectURL } from 'node:buffer';
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { downloadLiveExport, liveRequest } from '../src/live/library.js';
import { persistLiveDraft, clearLiveDraft, readLiveDraft } from '../src/live/drafts.js';
import { atomic, openLibrary, read } from '../src/live/storage.js';
import { bundledCatalogs } from '../src/live/catalogs.js';
import { materialSource } from '../src/materials/library.js';
import { deliveryBatches, runDeliveryBatch } from '../src/export/batch.js';

const sha = data => createHash('sha256').update(data).digest('hex');
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const project = (id='demo',name='茶盒') => ({
  schema:'box3d-project', version:1, meta:{id,name,updatedAt:'2026-01-01',thumbnail:png},
  box:{tpl:'ste',L:90,W:60,H:120,glue:14},
  design:{layers:[{kind:'image',id:1,x:0,y:0,w:10,h:10,imgSrc:png}],seq:2},
  extension:{proof:'keep'}
});

function browserStore(t) {
  const saved = {location:globalThis.location,indexedDB:globalThis.indexedDB};
  globalThis.indexedDB = new IDBFactory();
  globalThis.location = new URL('https://localhost/demo/');
  t.after(()=>{
    for (const [key,value] of Object.entries(saved)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
}

const write = (body, revision, method='PUT') => ({
  method, headers:{'Content-Type':'application/json',...(revision && {'If-Match':String(revision)})},
  ...(body && {body:JSON.stringify(body)})
});
async function request(path,init,status=200) {
  const response = await liveRequest(path,init);
  assert.ok(response instanceof Response);
  const data = await response.json();
  assert.equal(response.status,status,data.error);
  assert.equal(data.ok,response.ok);
  return data;
}

test('Live keeps portable artwork and thumbnails, preserves no-op revisions and atomically rejects stale writers',async t=>{
  browserStore(t);
  const path = '/api/projects/demo', doc = project();
  const first = await request(path,write(doc));
  const {project:saved} = await request(path);
  assert.equal(first.revision,sha(JSON.stringify(saved,null,2)));
  assert.deepEqual(saved.design,doc.design);
  assert.equal(saved.extension.proof,'keep');
  assert.deepEqual((await request('/api/projects')).projects,[{meta:doc.meta,box:doc.box,revision:first.revision}]);
  const same = await request(path,write({...doc,meta:{...doc.meta,updatedAt:'later'}},first.revision));
  assert.ok(same.unchanged);
  assert.deepEqual(same.meta,doc.meta);
  assert.equal(same.revision,first.revision);
  await request(path,write(doc),428);
  await request(path,write(project('wrong'),first.revision),400);
  const race = await Promise.all(['A','B'].map(name=>liveRequest(path,write(project('demo',name),first.revision))));
  assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
  const winner = await request(path);
  assert.ok(['A','B'].includes(winner.project.meta.name));
  assert.notEqual(first.revision,winner.revision);
  const db = await openLibrary(location.pathname);
  try {
    assert.equal((await read(db,'backup','demo')).revision,first.revision);
    await assert.rejects(atomic(db,['projects'],[],table=>{
      table('projects').delete('demo');
      throw Error('interrupted');
    }),/interrupted/);
  } finally { db.close(); }
  assert.equal((await request(path)).revision,winner.revision);
});

test('trash and restore preserve the original copy without reviving old revisions or overwriting another project',async t=>{
  browserStore(t);
  const path='/api/projects/demo', first=await request(path,write(project()));
  await request(path+'/trash',write(null,null,'POST'),428);
  const {trashId}=await request(path+'/trash',write(null,first.revision,'POST'));
  const restore='/api/projects/trash/'+trashId+'/restore';
  await request(path,undefined,404);
  await request(path,write(project(),first.revision),409);
  assert.equal((await request('/api/projects/trash')).projects[0].trashId,trashId);
  const other=await request(path,write(project('demo','另一个工程')));
  await request(restore,{method:'POST'},409);
  assert.equal((await request(path)).project.meta.name,'另一个工程');
  await request(path,write(null,other.revision,'DELETE'));
  const race=await Promise.all([liveRequest(restore,{method:'POST'}),liveRequest(restore,{method:'POST'})]);
  assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
  const restored=await request(path);
  assert.notEqual(first.revision,restored.revision);
  assert.equal(restored.project.meta.name,'茶盒');
  await request(path,write(project(),first.revision),409);
  assert.equal((await request('/api/projects/trash')).projects.length,2);
});

test('scoped paths, unavailable storage and malformed rows are handled without returning a false empty library',async t=>{
  browserStore(t);
  await request('/api/projects/demo',write(project()));
  const db=await openLibrary(location.pathname);
  try {
    await atomic(db,['projects'],[],table=>{table('projects').add({broken:true},'bad');});
  } finally { db.close(); }
  const first=await request(new Request(new URL('/api/projects',location)));
  assert.deepEqual(first.unreadable,['bad.json']);
  assert.equal(first.projects.length,1);
  assert.equal((await request('/api/materials/paper-coated-gloss')).referencesComplete,false);
  globalThis.location = new URL('https://localhost/other/');
  assert.equal((await request('/api/projects')).projects.length,0);
  globalThis.location = new URL('https://localhost/demo/index.html?lang=en');
  assert.equal((await request('/api/projects')).projects.length,1);
  await request('https://example.invalid/api/projects',undefined,400);
  await request('/api/unavailable',undefined,404);
  await assert.rejects(liveRequest('/api/projects',{signal:AbortSignal.abort()}),{name:'AbortError'});
  globalThis.indexedDB=undefined;
  await request('/api/projects',undefined,503);
});

test('asset digests are content addressed, and Live project writes require portable embedded images',async t=>{
  browserStore(t);
  const bytes=Buffer.from(png.split(',')[1],'base64');
  const data=await request('/api/project/assets',{method:'POST',body:new Blob([bytes],{type:'image/png'})});
  assert.equal(data.asset.key,sha(bytes)+'.png');
  const res=await liveRequest(data.asset.url);
  assert.equal(res.headers.get('Content-Type'),'image/png');
  assert.deepEqual(Buffer.from(await res.arrayBuffer()),bytes);
  await request('/api/project/assets/content?key=wrong',undefined,400);
  await request('/api/project/assets',{method:'POST',body:'not an image'},400);
  const doc=project();
  doc.design.layers[0].imgSrc=data.asset.url;
  await request('/api/projects/demo',write(doc),400);
  await request('/api/projects/demo',write({...project(),meta:{...doc.meta,thumbnail:'//example.invalid/image'}}),400);
  assert.equal((await request('/api/projects')).projects.length,0);
});

test('material versions, source usage, immutable presets and deleted history survive custom edits',async t=>{
  browserStore(t);
  const path='/api/materials/custom', paper={name:'棉纸',category:'paper'};
  const {material}=await request(path,write(paper));
  const doc=project();
  doc.appearance={materialSources:{paper:materialSource(material)}};
  await request('/api/projects/demo',write(doc));
  const race=await Promise.all(['A','B'].map(name=>liveRequest(path,write({...paper,name},1))));
  assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
  const latest=await request(path);
  assert.deepEqual(latest.revisions,[1,2]);
  assert.deepEqual(latest.references,[{id:'demo',name:'茶盒',revisions:[1]}]);
  assert.equal(latest.referencesComplete,true);
  await request('/api/materials/paper-coated-gloss',write(paper),400);
  await request(path,write(null,1,'DELETE'),409);
  assert.equal((await request(path,write(null,2,'DELETE'))).deleted,true);
  await request(path,undefined,404);
  assert.equal((await request(path+'?revision=1')).material.name,'棉纸');
  assert.equal((await request('/api/materials')).materials.some(m=>m.id==='custom'),false);
  assert.equal((await request(path,write(paper,2))).material.revision,3);
});

test('both bundled material catalogs verify raw digests and directory imports cannot rewrite identities',async t=>{
  browserStore(t);
  const raw={};
  for (const version of ['1.0.0','1.1.0']) {
    const dir='app/public/material-catalog/'+version+'/';
    const manifest=raw[dir+'manifest.json']=readFileSync(dir+'manifest.json','utf8');
    for (const {path} of JSON.parse(manifest).entries) raw[dir+path]=readFileSync(dir+path,'utf8');
  }
  const releases=await bundledCatalogs(raw);
  assert.equal(releases.length,2);
  const route='/api/materials/catalogs/import';
  const upload=(body,status)=>request(route,write(body,null,'POST'),status);
  for (const {manifest,files,materials} of releases) {
    assert.equal(materials.length,manifest.entries.length);
    assert.equal((await upload({manifest,files})).imported,true);
    assert.equal((await upload({manifest,files})).imported,false);
  }
  const {manifest,files,materials:[m]}=releases[1];
  const detail='/api/materials/'+m.id+'?provider='+encodeURIComponent(m.provider);
  const {material}=await request(detail+'&digest='+encodeURIComponent(m.digest));
  assert.equal(material.revision,m.revision);
  await request(detail,write(material),400);
  const changed=structuredClone(manifest),entry=changed.entries[0];
  const amended={...files,[entry.path]:files[entry.path]+' '};
  await upload({manifest:changed,files:amended},400);
  entry.digest='sha256:'+sha(amended[entry.path]);
  await upload({manifest:changed,files:amended},409);
  entry.path='../invalid.json';
  await upload({manifest:changed,files:amended},400);
  assert.equal((await request('/api/materials/catalogs')).catalogs.length,2);
  const copy=structuredClone(manifest), bytes=Buffer.from([0,255,196,10,17]);
  copy.provider.id='sample-publisher';
  const asset={id:'swatch',path:'assets/swatch.bin',digest:'sha256:'+sha(bytes)};
  copy.assets=[asset,{...asset}];
  const payload={manifest:copy,files:{...files,[asset.path]:{encoding:'base64',data:bytes.toString('base64')}}};
  assert.match((await upload(payload,400)).error,/文件重复/);
  assert.equal((await request('/api/materials/catalogs')).catalogs.length,2);
  copy.assets.pop();
  assert.equal((await upload(payload)).imported,true);
  assert.equal((await upload(payload)).imported,false);
  assert.equal((await request('/api/materials/catalogs')).catalogs.length,3);
});

test('native batch history stores exact files, partial diagnostics and current project revisions',async t=>{
  browserStore(t);
  const {revision}=await request('/api/projects/demo',write(project()));
  const save=async (body,name,params)=>{
    const url='/api/exports?'+new URLSearchParams({name,...params});
    return (await request(url,{method:'POST',body},201)).artifact;
  };
  const bytes=Uint8Array.of(37,80,68,70,45,0,255);
  const batch=await runDeliveryBatch({
    projectId:'demo',revision,kind:'complete',save,
    jobs:[
      ['test.pdf',async ({output})=>output(new Blob([bytes]),'test.pdf')],
      ['missing.dxf',async ()=>{throw Error('local detail');}]
    ],
    report:async ({output})=>output(new Blob([JSON.stringify({schema:'box3d-delivery-report',missingImageLayerIds:[1]})]),'report.json')
  });
  assert.equal(batch.files.length,2);
  const {artifacts}=await request('/api/exports?projectId=demo');
  const [saved]=deliveryBatches(artifacts);
  assert.deepEqual(saved.failures,[{name:'missing.dxf'}]);
  assert.match(saved.warning,/缺图 1/);
  assert.equal(saved.revision,revision);
  const [file,report]=saved.files;
  assert.ok(report.batch.final);
  assert.equal(Object.hasOwn(file,'path'),false);
  assert.equal((await request('/api/exports?projectId=other')).artifacts.length,0);
  const res=await liveRequest(file.url);
  assert.equal(res.headers.get('Content-Type'),'application/pdf');
  assert.match(res.headers.get('Content-Disposition'),/attachment/);
  assert.deepEqual(new Uint8Array(await res.arrayBuffer()),bytes);
  const json=await (await liveRequest(report.url)).json();
  assert.equal(json.exportAllowed,false);
  assert.ok(!JSON.stringify(json).includes('local detail'));
  const params=new URLSearchParams({name:'new.json',batchId:batch.id,batchKind:'complete',projectId:'demo',revision,batchFinal:'1'});
  await request('/api/exports?'+params,{method:'POST',body:'{}'},400);
  await request('/api/projects/demo',write(project('demo','新版'),revision));
  await request('/api/exports?'+params,{method:'POST',body:JSON.stringify(json)},409);
  assert.equal((await request('/api/exports')).artifacts.length,2);
  assert.deepEqual(new Uint8Array(await (await liveRequest(file.url)).arrayBuffer()),bytes);
});

test('standalone artifact downloads resolve the stored blob on demand and release its URL',async t=>{
  browserStore(t);
  const {artifact}=await request('/api/exports?name=demo.dxf',{method:'POST',body:'0\nEOF'},201);
  const before=globalThis.document;
  t.after(()=>{ if (before===undefined) delete globalThis.document; else globalThis.document=before; });
  let clicked,release;
  const timer=globalThis.setTimeout;
  t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>{
    if (ms===1000) { release=fn; return; }
    return timer(fn,ms,...args);
  });
  globalThis.document={createElement:tag=>{
    assert.equal(tag,'a');
    return {click(){clicked=this;}};
  }};
  await downloadLiveExport(artifact);
  assert.equal(clicked.download,artifact.name);
  assert.equal(await resolveObjectURL(clicked.href).text(),'0\nEOF');
  release();
  assert.equal(resolveObjectURL(clicked.href),undefined);
  await assert.rejects(downloadLiveExport({...artifact,bytes:1}),/大小/);
  await assert.rejects(downloadLiveExport({...artifact,url:'//example.invalid/file'}),/无效/);
});

test('each tab retains its own draft, coalesces drag frames and ignores stale cleanup tokens',async t=>{
  browserStore(t);
  const other=await import('../src/live/drafts.js?second-tab');
  const doc=project();
  let snapshots=0;
  const a=persistLiveDraft(doc.meta,()=>{snapshots++;return project('demo','旧稿');});
  const b=persistLiveDraft(doc.meta,()=>{snapshots++;return project('demo','新稿');});
  await clearLiveDraft('demo',a);
  assert.equal(snapshots,1);
  assert.equal((await readLiveDraft('demo')).project.meta.name,'新稿');
  const c=other.persistLiveDraft(doc.meta,()=>project('demo','另一页'));
  await other.readLiveDraft('demo');
  await clearLiveDraft('demo',b);
  const draft=await readLiveDraft('demo');
  assert.equal(draft.token,c);
  assert.equal(draft.baseUpdatedAt,doc.meta.updatedAt);
  assert.equal(draft.project.meta.name,'另一页');
  await clearLiveDraft('demo',c);
  assert.equal(await other.readLiveDraft('demo'),null);
});

test('draft failures identify the token and retain the last readable snapshot until a successful save',async t=>{
  browserStore(t);
  const doc=project('interrupted');
  const early=persistLiveDraft(doc.meta,()=>doc);
  assert.equal((await readLiveDraft(doc.meta.id)).token,early);
  let failed;
  const latest=persistLiveDraft(doc.meta,()=>{throw Error('failed snapshot');},(token,error)=>{failed={token,error};});
  assert.equal((await readLiveDraft(doc.meta.id)).token,early);
  assert.equal(failed.token,latest);
  assert.match(failed.error.message,/snapshot/);
  await clearLiveDraft(doc.meta.id,latest);
  assert.equal(await readLiveDraft(doc.meta.id),null);
});

test('an out-of-space write cannot leave a false receipt or commit only its backup',async t=>{
  browserStore(t);
  const path='/api/projects/demo';
  const first=await request(path,write(project()));
  const put=IDBObjectStore.prototype.put;
  t.mock.method(IDBObjectStore.prototype,'put',function(...args){
    if (this.name==='projects') throw new DOMException('quota','QuotaExceededError');
    return put.apply(this,args);
  });
  const failed=await request(path,write(project('demo','编辑'),first.revision),507);
  assert.match(failed.error,/便携工程/);
  assert.equal((await request(path)).revision,first.revision);
  const db=await openLibrary(location.pathname);
  try { assert.equal(await read(db,'backup','demo'),undefined); }
  finally { db.close(); }
});

test('Live rejects invalid crop, mask, panel and material through the shared editor validator',async t=>{
  browserStore(t);
  const first=await request('/api/projects/demo',write(project()));
  for (const patch of [{crop:[.8,0,.5,1]},{maskMode:'unknown'},{panelId:'no-such-face'}]) {
    const bad=project();
    Object.assign(bad.design.layers[0],patch);
    await request('/api/projects/demo',write(bad,first.revision),400);
  }
  const bad=project();
  bad.box.matId='unknown';
  await request('/api/projects/demo',write(bad,first.revision),400);
  const current=await request('/api/projects/demo');
  assert.equal(current.revision,first.revision);
  assert.deepEqual(current.project.design,project().design);
});

test('interrupted first edits can be recovered as independent copies without losing newer drafts',async t=>{
  browserStore(t);
  const {recoverUnfiledDraft}=await import('../src/live/drafts.js');
  const doc=project('new','未入库');
  const token=persistLiveDraft(doc.meta,()=>doc);
  await readLiveDraft('new');
  const [row]=(await request('/api/projects')).unfiled;
  assert.equal(row.token,token);
  assert.equal(row.name,'未入库');
  await assert.rejects(recoverUnfiledDraft(row,async()=>{throw Error('no room');}),/no room/);
  assert.equal((await readLiveDraft('new')).token,token);
  assert.equal(await recoverUnfiledDraft(row,async()=>false),false);
  const next=persistLiveDraft(doc.meta,()=>project('new','新版'));
  await readLiveDraft('new');
  await assert.rejects(recoverUnfiledDraft(row,()=>assert.fail()),/刷新/);
  const [current]=(await request('/api/projects')).unfiled;
  assert.equal(current.token,next);
  let copy;
  await recoverUnfiledDraft(current,async read=>{
    copy=await read();
    assert.notEqual(copy.meta.id,'new');
    assert.equal(copy.meta.name,'新版（恢复草稿）');
    await request('/api/projects/'+copy.meta.id,write(copy));
    return true;
  });
  assert.equal(await readLiveDraft('new'),null);
  const result=await request('/api/projects');
  assert.equal(result.unfiled,undefined);
  assert.equal(result.projects[0].meta.id,copy.meta.id);
  persistLiveDraft(copy.meta,()=>copy);
  await readLiveDraft(copy.meta.id);
  assert.equal((await request('/api/projects')).unfiled,undefined);
});

test('a blocking tab reports how to finish the upgrade without clearing old data',async t=>{
  browserStore(t);
  const {storageScope}=await import('../src/config/storage.js');
  const old=await new Promise((resolve,reject)=>{
    const req=indexedDB.open(storageScope+'library:/demo/',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('keep').put('intact','sentinel');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  try { await assert.rejects(openLibrary(),/关闭其他旧版标签页/); }
  finally {old.close();}
  const db=await openLibrary();
  try { assert.equal(await read(db,'keep','sentinel'),'intact'); }
  finally {db.close();}
});

test('interop discovery and portable project readers advertise one schema',async()=>{
  const {INTEROP_CAPABILITIES}=await import('../src/interop/capabilities.js');
  const {PROJECT_SCHEMA}=await import('../src/projects/projects.js');
  assert.equal(INTEROP_CAPABILITIES.projects.schema,PROJECT_SCHEMA);
});

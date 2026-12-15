import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { registerProjectApi } from '../server/project-api.mjs';

test('权威修订、校验、首次/最新删除恢复及故障安全', async () => {
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'box3d-project-test-'));
  process.env.OPENBOX3D_DATA_DIR=directory;
  let handler, failure=''; const server=http.createServer((req,res)=>handler(req,res,()=>{res.writeHead(404);res.end();}));
  registerProjectApi({middlewares:{use:fn=>handler=fn}}, {directory, beforeWrite: async file => { if(failure && file.includes(failure)) throw Error('injected'); }});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${server.address().port}/api/projects`;
  const doc=(name='彩盒')=>({schema:'box3d-project',version:1,meta:{id:'sample',name,updatedAt:'forged'},box:{tpl:'rte',L:80,W:40,H:120,glue:14},design:{layers:[]}});
  const put=(body,revision)=>fetch(`${base}/sample`,{method:'PUT',headers:{'Content-Type':'application/json',...(revision?{'If-Match':revision}:{})},body:JSON.stringify(body)});
  const read=async()=> (await fetch(`${base}/sample`)).json();
  const trash=revision=>fetch(`${base}/sample/trash`,{method:'POST',headers:revision?{'If-Match':revision}:{}});
  const del=revision=>fetch(`${base}/sample`,{method:'DELETE',headers:revision?{'If-Match':revision}:{}});
  try {
    const reserved=doc();
    reserved.meta.id='trash';
    assert.equal((await fetch(base+'/trash',{method:'PUT',body:JSON.stringify(reserved)})).status,400);
    assert.deepEqual((await (await fetch(base)).json()).projects,[]);
    const first=await (await put(doc())).json(); assert.ok(first.revision);
    const unchanged = doc();
    unchanged.meta.updatedAt = 'different';
    unchanged._storageNonce = 'ignored';
    failure = 'sample.json'; // 写入备份或原件都会失败。
    const repeated = await (await put(unchanged, first.revision)).json();
    failure = '';
    assert.equal(repeated.unchanged, true);
    assert.equal(repeated.revision, first.revision);
    assert.deepEqual(repeated.meta, first.meta);
    assert.equal((await put(unchanged, 'stale')).status, 409);
    assert.equal((await put(unchanged)).status, 428);
    assert.equal((await put(doc('overwrite'))).status,428);
    assert.equal((await del()).status,428);
    assert.equal((await trash()).status,428);
    const results=await Promise.all([put(doc('A'),first.revision),put(doc('B'),first.revision)]);
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
    assert.equal((await del(first.revision)).status,409);
    let current=await read();
    for(const bad of [{...doc(),box:{...doc().box,L:-5}},{...doc(),box:{...doc().box,tpl:'unknown'}},{...doc(),design:{layers:[null]}}]) {
      assert.equal((await put(bad,current.revision)).status,400);
      assert.deepEqual(await read(),current);
    }
    for(const stage of ['.bak','sample.json']) {
      failure=stage; assert.equal((await put(doc('failure'),current.revision)).status,500); failure=''; assert.deepEqual(await read(),current);
    }
    failure='.trash'; assert.equal((await del(current.revision)).status,500); failure=''; assert.deepEqual(await read(),current);
    assert.equal((await trash(first.revision)).status,409);
    const deleted=await (await trash(current.revision)).json(); assert.ok(deleted.trashId);
    assert.equal((await fetch(`${base}/sample`)).status,404);
    const restored=await (await fetch(`${base}/trash/${deleted.trashId}/restore`,{method:'POST'})).json();
    assert.equal(restored.project.meta.name,current.project.meta.name);
    assert.notEqual(restored.revision,current.revision);
    assert.equal((await fetch(`${base}/trash/${deleted.trashId}/restore`,{method:'POST'})).status,409);
    assert.equal((await put(doc(),current.revision)).status,409);
    await del(restored.revision);
    const fresh=await (await put(doc('首次保存'))).json();
    const once=await (await del(fresh.revision)).json();
    assert.equal((await (await fetch(`${base}/trash/${once.trashId}/restore`,{method:'POST'})).json()).project.meta.name,'首次保存');
  } finally { server.closeAllConnections(); await new Promise(resolve=>server.close(resolve)); await fs.rm(directory,{recursive:true,force:true}); }
});

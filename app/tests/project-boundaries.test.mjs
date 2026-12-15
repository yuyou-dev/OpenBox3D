import test from 'node:test';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {readAssetBytes} from '../server/asset-api.mjs';
import {readPrintAsset} from '../server/print/image-budget.mjs';
import assert from 'node:assert/strict';
import {createDesign,geometryOf,preflightOfProject} from '../src/agent/design.js';
import {projectStateOf} from '../src/projects/projects.js';
import {assertProject} from '../src/projects/validate.js';
import {isLocalProjectAssetUrl} from '../src/assets/assets.js';

test('离线文档检查只接受本机相对内容地址，不把外部地址认作已入库', () => {
  const path = '/api/project/assets/content?key=' + 'a'.repeat(64) + '.png';
  assert.equal(isLocalProjectAssetUrl(path), true);
  for (const ref of ['https://example.invalid' + path, path + '&copy=1', path + '.svg', 'file:' + path])
    assert.equal(isLocalProjectAssetUrl(ref), false);
});

test('未知结构有保留原件和继续处理的提示，拒绝导入不改变源文档', () => {
  const doc = sample();
  doc.box.tpl = 'unavailable-fixture';
  const original = structuredClone(doc);
  assert.throws(() => assertProject(doc), /未知盒型.*保留原文件.*创建它的版本/);
  assert.deepEqual(doc, original);
});

function sample() {
  return createDesign({name:'裁片范围',tpl:'ste',layers:[{kind:'shape',panelId:'front',x:42,y:25,w:10,h:15,finish:'foil'}]});
}

test('读取与 Agent 预检都拒绝无效的裁片、遮罩和面绑定，不改动输入',async()=>{
  for(const [patch,pattern] of [
    [{kind:'image',imgSrc:'data:image/png;base64,YQ==',crop:[1.5,0,1,1]},/crop/],
    [{maskMode:'invalid'},/maskMode/],[{panelId:'missing'},/不存在的面板/],[{scope:'invalid'},/scope/]
  ]) {
    const p=sample();
    Object.assign(p.design.layers[0],patch);
    const before=structuredClone(p);
    await assert.rejects(projectStateOf(p),pattern);
    assert.throws(()=>preflightOfProject(p),pattern);
    assert.deepEqual(p,before);
  }
});
test('已有整版标记优先于历史面 ID。无绑定 v1 图层坐标不变',async()=>{
  for(const layer of [{scope:'sheet',panelId:'legacy-name'},{}]) {
    const p=sample();
    delete p.design.layers[0].panelId;
    Object.assign(p.design.layers[0],layer);
    const before=structuredClone(p);
    assert.deepEqual((await projectStateOf(p)).layers,p.design.layers);
    assert.deepEqual(p,before);
  }
});
test('未知纸张不套用第一款纸厚，非法手动节点或线型无法丢失在输出中',()=>{
  for(const [patch,err] of [[{matId:'missing'},/未知结构基材/],[{ovr:{'1-2':['1',2]}},/ovr/],[{typeOvr:{2:'dash'}},/typeOvr/]]) {
    const p=sample();p.box.parameterValues={};
    Object.assign(p.box,patch);
    assert.throws(()=>assertProject(p),err);
    assert.throws(()=>geometryOf(p),err);
  }
});

test('坏图片不得当成成功导入或备份，已有项目仍能打开并替换图片',async t=>{
  const {downloadProject}=await import('../src/projects/projects.js');
  const doc=sample(), layer=doc.design.layers[0];
  Object.assign(layer,{kind:'image',imgSrc:'data:image/png;base64,AA=='});
  const source=structuredClone(doc);
  const previous=globalThis.Image;
  globalThis.Image=class {set src(url){queueMicrotask(()=>this.onerror());}};
  t.after(()=>{if(previous===undefined)delete globalThis.Image;else globalThis.Image=previous;});
  const error=new RegExp('#'+layer.id+'.*图片.*原文件已保留');
  await assert.rejects(projectStateOf(doc,'design',{importing:true}),error);
  const state=await projectStateOf(doc);
  assert.equal(state.layers[0].imgSrc,layer.imgSrc);
  await assert.rejects(downloadProject(state,doc.meta),error);
  assert.deepEqual(doc,source);
});

test('无法校验的草稿不遮挡已保存版本，也不在打开时清除草稿', async t=>{
  const {openProjectWithDraft}=await import('../src/projects/projects.js');
  const saved=sample(), invalid=structuredClone(saved);
  invalid.design.layers[0].panelId='unavailable-fixture';
  const alerts=[],original=globalThis.fetch;
  t.after(()=>{globalThis.fetch=original;delete globalThis.localStorage;delete globalThis.window;});
  globalThis.fetch=async (_,init)=>{
    assert.equal(init,undefined);
    return Response.json({ok:true,revision:'abc',project:saved});
  };
  globalThis.window={alert:msg=>alerts.push(msg)};
  for (const text of ['{',JSON.stringify({project:invalid})]) {
    globalThis.localStorage={getItem:()=>text};
    assert.deepEqual(await openProjectWithDraft(saved.meta.id),saved);
    assert.match(alerts.at(-1),/未能恢复草稿.*已保存版本/);
  }
  assert.equal(alerts.length,2);
});

test('相同图稿只合并同时写入的请求，再次导入可恢复丢失的素材',async t=>{
  const {uploadDataImage}=await import('../src/assets/assets.js');
  const image='data:image/png;base64,AQID',original=globalThis.fetch;
  let writes=0;
  t.after(()=>{globalThis.fetch=original;});
  globalThis.fetch=async (input,init)=>{
    if (input===image) return original(input);
    assert.equal(input,'/api/project/assets');
    assert.equal(init.method,'POST');
    writes++;
    return Response.json({ok:true,asset:{url:'same-image'}});
  };
  await Promise.all([uploadDataImage(image),uploadDataImage(image)]);
  assert.equal(writes,1);
  assert.equal(await uploadDataImage(image),'same-image');
  assert.equal(writes,2);
});

test('恢复的同大小素材不能冒充原图，重新导入后可读', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'asset-check-'));
  t.after(() => fs.rm(dir,{recursive:true,force:true}));
  const original = Buffer.from('original');
  const key = createHash('sha256').update(original).digest('hex') + '.png';
  const file = path.join(dir,'assets',key);
  await fs.mkdir(path.dirname(file));
  await fs.writeFile(file,'modified');
  await assert.rejects(readAssetBytes(dir,key), /摘要不符/);
  await assert.rejects(readPrintAsset(dir,key), { status:422 });
  await fs.writeFile(file,original);
  assert.deepEqual(await readAssetBytes(dir,key), original);
  assert.deepEqual(await readPrintAsset(dir,key), original);
});

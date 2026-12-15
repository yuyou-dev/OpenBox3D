import test from 'node:test';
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

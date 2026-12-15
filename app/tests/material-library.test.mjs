import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import connect from 'connect';
import { BUILTIN_MATERIALS, definitionOf, materialEditPatch, inspectMaterials } from '../src/materials/library.js';
import { MATERIAL_FIELDS, DEFAULT_MATERIAL, parameterSpecs, assertMaterialParameters } from '../src/materials/parameters.js';
import { createDesign, editDesign } from '../src/agent/design.js';
import { layerNameOf } from '../src/design/layers.js';
import { designDiff } from '../server/agent-plans.mjs';
import { registerMaterialsApi } from '../server/materials/api.mjs';

test('材质参数目录完整、输入严格，内置预设有完整可移植定义', () => {
  for (const s of Object.values(MATERIAL_FIELDS)) {
    assert.ok(s.label && s.description && s.consumer && s.scope);
    assertMaterialParameters({ [s.key]: s.default });
  }
  for (const m of BUILTIN_MATERIALS) {
    assertMaterialParameters(m.parameters, m.category);
    assert.equal(Object.keys(m.parameters).length, parameterSpecs(m.category).length);
  }
  assert.throws(() => assertMaterialParameters({ foilRoughness3d: 9 }, 'foil'), /parameters.foilRoughness3d/);
  assert.throws(() => assertMaterialParameters({ roughness: .1 }, 'foil'), /不属于/);
  assert.throws(() => assertMaterialParameters({ foilColor3d: '#abcdef' }, 'paper'), /不属于/);
});
test('材质实例快照与库解耦，局部操作只修改指定图层并保留工程身份', () => {
  const gold = definitionOf({ id: 'custom-gold', name: '柔金', category: 'foil', parameters: { foilRoughness3d: .3 } });
  const original = createDesign({ name: '隔离目标', tpl: 'rte', layers: [1, 2].map(i => ({ kind: 'shape', x: 10 * i, y: 10, w: 5, h: 5, finish: 'foil' })) });
  const changed = editDesign(original, { materials: [{ target: { scope: 'layers', layerIds: [1] }, category: 'foil', definition: gold }] });
  assert.equal(changed.meta.id, original.meta.id);
  assert.deepEqual(changed.design.layers[1], original.design.layers[1]);
  assert.equal(changed.design.layers[0].finishMaterial.source.revision, 1);
  gold.parameters.foilRoughness3d = .6;
  assert.equal(changed.design.layers[0].finishMaterial.parameters.foilRoughness3d, .3);
  assert.equal(changed.design.layers[0].finishMaterial.source.snapshot.foilRoughness3d, .3);
  const state = { ...DEFAULT_MATERIAL, layers: changed.design.layers, fx: { foil: false } };
  assert.equal(inspectMaterials(state).layers[0].previewEnabled, false);
  assert.throws(() => materialEditPatch({ ...state, layers: [{ ...state.layers[0], locked: true }] }, { category: 'foil', parameters: {}, target: { scope: 'layers', layerIds: [1] } }), /锁定/);
});
test('叠加工艺复用关联层，文字和位置修改保持对齐，删除源元素连同工艺清理', () => {
  const source = createDesign({ name: '关联文字', tpl: 'rte', layers: [{ kind: 'text', x: 60, y: 30, size: 8, content: 'TITLE', color: '#123456' }] });
  const overlay = { category: 'emboss', target: { scope: 'layers', layerIds: [1] }, mode: 'overlay', parameters: { embDepth: .25, embEdgeWidth3d: .5 } };
  const first = editDesign(source, { materials: [overlay] });
  assert.equal(first.design.layers.length, 2);
  assert.deepEqual(first.design.layers[0], source.design.layers[0]);
  assert.equal(first.design.layers[1].finishLink.sourceLayerId, 1);
  assert.equal(editDesign(first, { materials: [overlay] }).design.layers.length, 2);
  const moved = editDesign(first, { updates: [{ id: 1, patch: { x: 75, content: 'NEW TITLE' } }] });
  assert.equal(moved.design.layers[1].x, 75); assert.equal(moved.design.layers[1].content, 'NEW TITLE');
  assert.equal(layerNameOf(first.design.layers[1]), 'TITLE · 关联版');
  assert.equal(layerNameOf(moved.design.layers[1]), 'NEW TITLE · 关联版');
  const detached = editDesign(moved, { unlinkFinishLayerIds: [2] });
  assert.equal(layerNameOf(detached.design.layers[1]), 'NEW TITLE');
  const named = editDesign(first, { updates: [{ id: 2, patch: { name: '头版压纹' } }] });
  const changed = editDesign(named, { updates: [{ id: 1, patch: { content: '春 山' } }] });
  assert.equal(layerNameOf(changed.design.layers[1]), '头版压纹');
  assert.equal(changed.design.layers[1].content, '春 山');
  assert.equal(moved.design.layers[1].finishMaterial.parameters.embDepth, .25);
  assert.equal(editDesign(moved, { remove: [1] }).design.layers.length, 0);
});
test('真实材质 API：更新修订、竞争、只读预设、删除后历史和工程引用保留', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'box3d-materials-'));
  const app = connect(), server = http.createServer(app);
  registerMaterialsApi({ middlewares: app }, { directory: path.join(dir, 'materials'), projectDirectory: path.join(dir, 'projects') });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const request = async (route, method = 'GET', body, revision) => {
    const response = await fetch(origin + '/api/materials' + route, { method, headers: { 'Content-Type': 'application/json', ...(revision ? { 'If-Match': String(revision) } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, ...await response.json() };
  };
  try {
    const initial = { name: '团队哑金', category: 'foil', parameters: { foilRoughness3d: .3 } };
    const first = await request('/team-gold', 'PUT', initial);
    assert.equal(first.material.revision, 1);
    assert.equal((await request('/' + BUILTIN_MATERIALS[0].id + '?revision=999')).status,404);
    const attempts = await Promise.all([.4, .5].map(n => request('/team-gold', 'PUT', { ...initial, parameters: { foilRoughness3d: n } }, 1)));
    assert.deepEqual(attempts.map(a => a.status).sort(), [200, 409]);
    assert.equal((await request('/team-gold?revision=1')).material.parameters.foilRoughness3d, .3);
    assert.equal((await request('/' + BUILTIN_MATERIALS[0].id, 'PUT', initial)).status, 400);
    assert.equal((await request('/team-gold', 'DELETE', null, 2)).ok, true);
    assert.equal((await request('/team-gold')).status, 404);
    assert.equal((await request('/team-gold?revision=1')).material.revision, 1);
    assert.equal((await request('')).materials.some(m => m.id === 'team-gold'), false);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); await fs.rm(dir, { recursive: true, force: true }); }
});

test('持续修改：独立遮罩替换、锁定、解除关联与真实工艺差异', () => {
  const source = createDesign({ name: '遮罩关联', tpl: 'rte', layers: [{ kind:'shape', x:60,y:10,w:20,h:20 }] });
  const mask = { imgSrc:'data:image/png;base64,AAAA',imgW:10,imgH:10,pxw:10,maskMode:'alpha' };
  const operation = { category:'foil', target:{scope:'layers',layerIds:[1]},mode:'overlay',coverageImage:mask,parameters:{foilRoughness3d:.3} };
  const first = editDesign(source,{materials:[operation]});
  const next = editDesign(first,{materials:[{...operation,coverageImage:{...mask,imgW:20}}]});
  assert.equal(next.design.layers.length,2); assert.equal(next.design.layers[1].imgW,20);
  assert.deepEqual(designDiff(source,first).processChanges,[{id:2,from:'none',to:'foil'}]);
  assert.throws(()=>editDesign(first,{updates:[{id:2,patch:{x:80}}]}),/跟随/);
  const detached=editDesign(first,{unlinkFinishLayerIds:[2],updates:[{id:2,patch:{x:80}}]});
  assert.equal(detached.design.layers[1].x,80); assert.equal(detached.design.layers[1].finishLink,undefined);
  const locked=editDesign(first,{updates:[{id:2,patch:{locked:true}}]});
  assert.throws(()=>editDesign(locked,{materials:[operation]}),/锁定/);
  const removed=editDesign(first,{remove:[1]});
  assert.deepEqual(designDiff(first,removed).removedLayers,[1,2]);
  const hidden=editDesign(first,{previewEffects:{foil:false}});
  assert.deepEqual(hidden.design.layers,first.design.layers); assert.deepEqual(designDiff(first,hidden).processChanges,[]);
  assert.equal(hidden.appearance.fx.foil,false);
});

test('缺少 appearance 的旧工程仍可普通编辑和显式开启效果', () => {
  const old=createDesign({name:'旧工程',tpl:'rte'});delete old.appearance;
  assert.equal(editDesign(old,{name:'继续设计'}).meta.id,old.meta.id);
  assert.deepEqual(editDesign(old,{previewEffects:{holo:true}}),old);
  const hidden=editDesign(old,{previewEffects:{holo:false}});
  assert.equal(hidden.appearance.fx.holo,false);
  assert.equal(editDesign(hidden,{previewEffects:{holo:true}}).appearance.fx.holo,true);
});

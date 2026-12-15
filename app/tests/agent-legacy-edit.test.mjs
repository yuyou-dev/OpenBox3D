import test from 'node:test';
import assert from 'node:assert/strict';
import { createDesign, editDesign } from '../src/agent/design.js';
import { finishPatch } from '../src/materials/catalog.js';
import { DEFAULT_MATERIAL } from '../src/materials/parameters.js';
import { projectContentKey, projectStateOf } from '../src/projects/projects.js';
import { createSaveSession } from '../src/projects/saveSession.js';
import { printPlanOf } from '../src/export/printPlan.js';
import { designDiff, preparePlan } from '../server/agent-plans.mjs';

globalThis.location = { search: '' };
const { store } = await import('../src/state/store.js');
const rect = panelId => ({ kind: 'shape', w: 10, h: 10, placement: { panelId } });
const overlay = (...layerIds) => ({ category: 'emboss', mode: 'overlay', target: { scope: 'layers', layerIds } });
const linked = () => createDesign({ tpl: 'ste', name: '旧稿', layers: [{ ...rect('front'), finish: 'foil' }], materials: [overlay(1)] });
const plates = state => printPlanOf(state).plates.map(p => [p.process, p.layerIds]);

test('删原图并新增面内或绝对坐标图层，旧稿缺失或过期的 seq 不会让新图接管旧工艺', () => {
  for (const seq of [1, 3, undefined]) {
    const doc = linked();
    if (seq === undefined) {
      delete doc.design.seq;
      doc.design.layers[0].id = doc.design.layers[1].finishLink.sourceLayerId = 2;
      doc.design.layers[1].id = 1;
    } else doc.design.seq = seq;
    const before = structuredClone(doc);
    const ids = doc.design.layers.map(l => l.id);
    for (const layer of [rect('back'), { kind: 'shape', x: 190, y: 55, w: 8, h: 8, panelId: 'back' }]) {
      const next = editDesign(doc, { remove: [ids[0]], layers: [layer] });
      const diff = designDiff(doc, next);
      assert.deepEqual(diff.removedLayers, ids);
      assert.deepEqual(diff.actualAddedLayerIds, [3]);
      assert.deepEqual(diff.updatedLayers, []);
      assert.deepEqual(plates(next.design), []);
      assert.equal(next.design.layers[0].panelId, 'back');
      assert.deepEqual(doc, before);
    }
  }
});

test('删层后一次叠加多版，新增工艺的 ID 也不能复用同次删除的原稿和关联版', () => {
  const doc = createDesign({ tpl: 'ste', name: '组合', layers: [rect('front'), rect('back'), rect('back')], materials: [overlay(2)] });
  doc.design.seq = 0;
  const next = editDesign(doc, { remove: [2], materials: [overlay(1, 3)] });
  assert.deepEqual(designDiff(doc, next).removedLayers, [2, 4]);
  assert.deepEqual(plates(next.design), [['emboss-up', [0, 5]]]);
  assert.deepEqual(next.design.layers.slice(-2).map(l => l.finishLink.sourceLayerId), [1, 3]);
  assert.throws(() => editDesign(doc, { remove: [2], materials: [overlay(4)] }), /不存在/);
});

test('锁定和保留对级联删除生效，显式解除关联可独立保留原有遮罩', () => {
  const doc = linked();
  doc.design.seq = 1;
  const change = { remove: [1], layers: [rect('front')] };
  for (const id of [1, 2]) {
    const locked = structuredClone(doc);
    locked.design.layers[id - 1].locked = true;
    assert.throws(() => editDesign(locked, change), /锁定/);
    for (const key of ['layerIds', 'logoLayerIds']) {
      assert.throws(() => editDesign(doc, { ...change, preserve: { [key]: [id] } }), /保留/);
    }
  }
  const coverageImage = { imgSrc: 'data:image/png;base64,AAAA', imgW: 20, imgH: 20, maskMode: 'alpha' };
  const masked = editDesign(doc, { materials: [{ ...overlay(1), coverageImage }] });
  assert.deepEqual(plates(editDesign(masked, change).design), []);
  const detached = editDesign(masked, { ...change, unlinkFinishLayerIds: [2] });
  const { finishLink, ...mask } = masked.design.layers[1];
  assert.equal(finishLink.mode, 'placement');
  assert.deepEqual(detached.design.layers[0], mask);
  assert.deepEqual(plates(detached.design), [['emboss-up', [2]]]);
});

test('改稿整体撤销和重做恢复原稿、关联工艺、图层次序和下一可用 ID', async () => {
  const doc = linked();
  delete doc.design.seq;
  const next = editDesign(doc, { remove: [1], layers: [rect('back')] });
  const before = await projectStateOf(doc), after = await projectStateOf(next);
  store.reset(before);
  store.acceptAgent(after);
  assert.deepEqual(store.histDepth(), [1, 0]);
  store.undo();
  assert.deepEqual(store.get().layers, before.layers);
  assert.equal(store.get().seq, before.seq);
  assert.deepEqual(plates(store.get()), [['foil', [1]], ['emboss-up', [2]]]);
  store.redo();
  assert.deepEqual(store.get().layers, after.layers);
  assert.equal(store.get().seq, after.seq);
  assert.deepEqual(plates(store.get()), []);
});

test('旧稿缺省普通印刷和基础属性，重选默认值不新建计划，混合修改保留实际差异', async () => {
  const doc = createDesign({ tpl: 'ste', name: '旧稿', layers: [rect('front')] });
  const layer = doc.design.layers[0];
  delete layer.finish;
  delete layer.visible;
  delete layer.rot;
  doc.meta.thumbnail = 'cover';
  const patch = { finish: 'none', visible: true, locked: false, rot: 0, opacity: 1, scaleX: 1, scaleY: 1 };
  const updates = [{ id: 1, patch }];
  assert.deepEqual(editDesign(doc, { updates, preserve: { layerIds: [1] } }), doc);
  const agent = { run: async (command, input) => ({ project: command === 'edit' ? editDesign(doc, input) : doc }) };
  await assert.rejects(preparePlan(agent, { action: 'edit', id: doc.meta.id, updates }), /无需生成计划/);
  const changed = editDesign(doc, { updates: [{ id: 1, patch: { ...patch, opacity: 0 } }] });
  assert.deepEqual(designDiff(doc, changed).layerChanges, [{ id: 1, fields: ['opacity'] }]);
  assert.deepEqual(changed.design.layers[0].placement, layer.placement);
  assert.equal(changed.meta.thumbnail, '');
  assert.equal(editDesign(changed, { updates }).design.layers[0].opacity, 1);
});

test('旧稿重复选择默认参数不补齐整个外观，真实改值、局部覆盖与开启预览仍有效', () => {
  const doc = linked();
  delete doc.appearance;
  const parameters = { foilRoughness3d: DEFAULT_MATERIAL.foilRoughness3d };
  const defaults = { category: 'foil', target: { scope: 'finish-default' }, parameters };
  assert.deepEqual(editDesign(doc, { materials: [defaults, overlay(1)] }), doc);
  const changed = editDesign(doc, { materials: [{ ...defaults, parameters: { foilRoughness3d: .5 } }] });
  assert.equal(changed.appearance.material.foilRoughness3d, .5);
  assert.equal(editDesign(changed, { materials: [defaults] }).appearance.material.foilRoughness3d, parameters.foilRoughness3d);
  // 同一数值作为局部绝对覆盖仍要保存，不能跟着工程默认值变化。
  const local = { ...defaults, target: { scope: 'layers', layerIds: [1] } };
  const patched = editDesign(doc, { materials: [local] });
  assert.deepEqual(patched.design.layers[0].finishMaterial.parameters, parameters);
  assert.equal(patched.appearance, undefined);
  const hidden = editDesign(doc, { previewEffects: { emb: false } });
  assert.deepEqual(editDesign(hidden, { materials: [overlay(1)] }).appearance, { fx: { emb: true } });
});

test('材质重选旧稿普通印刷不置脏、不保存、不破坏重做，换箔仍改变分版', async t => {
  const doc = createDesign({ tpl: 'ste', name: '普通印刷', layers: [rect('front')] });
  delete doc.design.layers[0].finish;
  store.reset(await projectStateOf(doc));
  store.set(s => finishPatch(s, 1, 'foil'), { historyFx: true });
  store.undo();
  const events = [], session = createSaveSession({
    meta: doc.meta, getState: store.get, keyOf: projectContentKey,
    persistDraft: () => events.push('draft'), clearDraft: () => events.push('clear'),
    save: async () => { events.push('write'); return doc; },
    onStatus: status => events.push(status), onSaved: () => events.push('saved')
  });
  const unsubscribe = store.subscribe(session.changed);
  t.after(() => { unsubscribe(); session.dispose(); });
  const before = store.get();
  store.set(s => finishPatch(s, 1, 'none'), { historyFx: true });
  await session.commit();
  assert.equal(store.get(), before);
  assert.equal(session.dirty(), false);
  assert.deepEqual(events, []);
  assert.deepEqual(store.histDepth(), [0, 1]);
  store.redo();
  assert.deepEqual(plates(store.get()), [['foil', [1]]]);
  assert.equal(session.dirty(), true);
});

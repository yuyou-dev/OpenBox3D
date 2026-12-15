import test from 'node:test';
import { createCanvas } from '@napi-rs/canvas';
import { duplicateLayerPatch } from '../src/design/layers.js';
import { layerDomId } from '../src/design/identity.js';
import assert from 'node:assert/strict';
import { createDesign, editDesign } from '../src/agent/design.js';
import { projectContentKey, projectStateOf, sameEditableContent } from '../src/projects/projects.js';
import { createSaveSession } from '../src/projects/saveSession.js';
import { materialEditPatch } from '../src/materials/library.js';
import { finishPatch } from '../src/materials/catalog.js';
import { previewPropsOf } from '../src/render3d/previewProps.js';
import { manufacturingInputKey } from '../src/manufacturing/materialProfile.js';
import { printPlanOf } from '../src/export/printPlan.js';
import { preparePlan } from '../server/agent-plans.mjs';

globalThis.location = { search: '' };
const { store, remoteEditorState } = await import('../src/state/store.js');
const overlay = { category: 'emboss', mode: 'overlay', direction: 'up', target: { scope: 'layers', layerIds: [1] } };
const project = () => createDesign({
  name: '春涧绿茶', tpl: 'ste',
  layers: [{ kind: 'text', content: '春 涧', font: 'Noto Sans SC', size: 10, finish: 'foil', placement: { panelId: 'front' } }],
  materials: [overlay]
});
const patchLayer = (id, patch) => store.set(s => ({
  layers: s.layers.map(l => l.id === id ? { ...l, ...patch, heroPreset: undefined } : l)
}));

test('同结构对话保留平移缩放和有效点选，失效图层与新刀版不能沿用旧选区',async()=>{
  const before=createDesign({name:'点选',tpl:'ste',layers:[{kind:'shape',x:25,y:35,w:10,h:10,panelId:'front'}],materials:[overlay]});
  const loaded=await projectStateOf(before),canvas=createCanvas(5,5);
  const picked={panelId:'front',sheetMm:[30,40],layerIds:[2,1]};
  store.reset({...loaded,picked,sel:1,fitNonce:3,k:5.56,tx:-210,ty:60});
  const state=store.get();
  const changed=await projectStateOf(editDesign(before,{updates:[{id:1,patch:{color:'#339977'}}],remove:[2]}));
  const edit=remoteEditorState(state,changed,canvas);
  assert.deepEqual(edit.picked,{...picked,layerIds:[1]});
  assert.equal(edit.sel,1);
  store.acceptAgent(edit);
  store.undo();
  assert.deepEqual(['fitNonce','k','tx','ty'].map(k=>store.get()[k]),[3,5.56,-210,60]);
  const moved=remoteEditorState(state,{...changed,L:changed.L+8});
  assert.equal(moved.sel,null);
  assert.equal(moved.picked,null);
  assert.equal(moved.fitNonce,changed.fitNonce);
  const removed=remoteEditorState(state,{...changed,layers:[]},canvas);
  assert.equal(removed.sel,null);
  assert.deepEqual(removed.picked.layerIds,[]);
  const [layer]=changed.layers;
  const newLayer={...layer,id:'1'};
  for (const patch of [{panelId:'back'},{visible:false},{opacity:0},{x:40}]) {
    const next=remoteEditorState(state,{...changed,layers:[{...layer,...patch},newLayer]},canvas);
    assert.equal(next.sel,null);
    assert.deepEqual(next.picked,{...picked,layerIds:[]});
  }
  assert.notEqual(layerDomId(1),layerDomId('1'));
  store.reset({...edit,layers:[layer,newLayer]});
  store.set({sel:'1'});
  assert.equal(store.get().picked,null);
  assert.equal(store.get().sel,'1');
  assert.equal(remoteEditorState(store.get(),{...changed,layers:[newLayer]}).sel,'1');
});
const titles = () => store.get().layers.map(l => l.content);
const plates = () => printPlanOf(store.get()).plates.map(p => [p.process, p.layerIds]);

test('关联工艺层不能改字或微移，归一化后不新增撤销、草稿和保存', async t => {
  const doc = project();
  store.reset({ ...await projectStateOf(doc), sel: 2 });
  const original = store.get(), events = [];
  const session = createSaveSession({
    getState: store.get, keyOf: projectContentKey, meta: doc.meta,
    persistDraft: () => events.push('draft'), clearDraft: () => events.push('clear'),
    save: async () => { events.push('write'); return doc; },
    onStatus: status => events.push(status), onSaved: () => events.push('saved')
  });
  const unsubscribe = store.subscribe(session.changed);
  t.after(() => { unsubscribe(); session.dispose(); });
  patchLayer(2, { content: '春山' });
  assert.equal(sameEditableContent(original, store.get()), true);
  assert.deepEqual(store.histDepth(), [0, 0]);
  assert.equal(session.dirty(), false);
  patchLayer(2, { x: original.layers[1].x + 1 });
  assert.equal(store.get().layers, original.layers);
  assert.deepEqual(store.histDepth(), [0, 0]);
  await session.commit();
  assert.deepEqual(events, []);
  assert.throws(() => editDesign(doc, { updates: [{ id: 2, patch: { content: '春山' } }] }), /跟随/);
});

test('复制关联版保留工艺但独立于原稿，撤销重做不增加关联', async () => {
  store.reset({ ...await projectStateOf(project()), sel: 2 });
  const linked = store.get().layers[1];
  store.set(duplicateLayerPatch);
  const copy = store.get().layers[2];
  assert.equal(copy.id, store.get().sel);
  assert.equal(copy.finishLink, undefined);
  assert.equal(copy.finish, 'emboss');
  assert.deepEqual(copy.finishMaterial, linked.finishMaterial);
  assert.deepEqual([copy.x, copy.y], [linked.x, linked.y]);
  assert.deepEqual(store.histDepth(), [1, 0]);
  store.undo();
  assert.equal(store.get().layers.length, 2);
  store.redo();
  patchLayer(1, { content: '春山' });
  assert.deepEqual(titles(), ['春山', '春山', '春 涧']);
  store.set(s => ({ layers: s.layers.filter(l => l.id !== 1) }));
  assert.deepEqual(store.get().layers.map(l => l.id), [copy.id]);
});

test('独立副本保留覆盖图和位置，避开同名编号，不修改锁定的原层', () => {
  const image = { id: '2', kind: 'image', finish: 'uv', locked: true, x: 1, y: 2, w: 3, h: 4,
    img: createCanvas(3, 4), finishLink: { sourceLayerId: 1, mode: 'placement' } };
  const state = { layers: [{ id: 1 }, image], sel: '2', seq: 2 };
  const result = duplicateLayerPatch(state);
  assert.equal(result.sel, 3);
  assert.equal(result.seq, 4);
  const { finishLink, ...source } = image;
  assert.deepEqual(result.layers.at(-1), { ...source, id: 3, locked: false });
  assert.equal(image.locked, true);
  assert.equal(image.finishLink.sourceLayerId, 1);
  assert.equal(duplicateLayerPatch({ ...state, sel: 2 }), null);
});

test('源文字联动一次，重复应用不破坏重做，解除后独立改字', async () => {
  store.reset(await projectStateOf(JSON.parse(JSON.stringify(project()))));
  const before = projectContentKey(store.get());
  patchLayer(1, { content: '春山' });
  assert.deepEqual(titles(), ['春山', '春山']);
  assert.deepEqual(store.histDepth(), [1, 0]);
  store.undo();
  assert.deepEqual(titles(), ['春 涧', '春 涧']);
  store.set(s => finishPatch(s, 1, 'foil'), { historyFx: true, historyMaterial: true });
  store.set(s => materialEditPatch(s, overlay), { historyFx: true });
  store.set(s => ({ layers: structuredClone(s.layers), sel: 2 }));
  assert.equal(store.get().sel, 2);
  assert.equal(projectContentKey(store.get()), before);
  assert.deepEqual(store.histDepth(), [0, 1]);
  store.redo();
  assert.deepEqual(titles(), ['春山', '春山']);
  patchLayer(2, { finishLink: undefined });
  store.historyBoundary();
  patchLayer(2, { content: '独立稿' });
  assert.deepEqual(titles(), ['春山', '独立稿']);
  store.undo();
  assert.equal(store.get().layers[1].finishLink, undefined);
  store.undo();
  assert.equal(store.get().layers[1].finishLink.sourceLayerId, 1);
});

test('锁定源或关联层都拒绝联动改字与级联删除，解锁后可删除并整组撤销', async () => {
  for (const id of [1, 2]) {
    const doc = project();
    doc.design.layers[id - 1].locked = true;
    store.reset(await projectStateOf(doc));
    const before = store.get().layers;
    patchLayer(1, { content: '不能写入' });
    assert.match(store.get().editError, /锁定/);
    store.set({ editError: '' });
    store.set({ layers: before.slice(1), sel: null, H: 180, fx: { emb: false } }, { historyFx: true });
    assert.match(store.get().editError, /锁定/);
    assert.equal(store.get().H, doc.box.H);
    assert.equal(store.get().fx.emb, true);
    assert.equal(store.get().layers, before);
    assert.deepEqual(store.histDepth(), [0, 0]);
    patchLayer(id, { locked: false });
    store.historyBoundary();
    store.set({ layers: store.get().layers.slice(1) });
    assert.deepEqual(store.get().layers, []);
    store.undo();
    assert.deepEqual(plates(), [['foil', [1]], ['emboss-up', [2]]]);
  }
});

test('旧稿缺省、空和部分工艺开关仍可预览，重复应用不生成历史或回写原稿', async () => {
  for (const fx of [undefined, {}, { emb: false }]) {
    const doc = project();
    if (fx) doc.appearance.fx = fx;
    else delete doc.appearance;
    const original = JSON.stringify(doc);
    store.reset(await projectStateOf(doc));
    const before = store.get();
    const props = previewPropsOf(before, { t: .3 }, { g: {} });
    assert.equal(props.embOn, fx?.emb === false ? '0' : '1');
    assert.equal(props.foilOn, '1');
    assert.deepEqual(before.fx, fx || {});
    assert.equal(manufacturingInputKey(before), manufacturingInputKey({ ...before, fx }));
    store.set({ fx: { ...before.fx } }, { historyFx: true });
    store.set(s => finishPatch(s, 1, 'foil'), { historyFx: true });
    assert.equal(store.get(), before);
    assert.deepEqual(store.histDepth(), [0, 0]);
    assert.equal(JSON.stringify(doc), original);
  }
});

test('预览不动分版，真实换箔、改顺序与删除单版可撤销', async () => {
  store.reset(await projectStateOf(project()));
  const before = plates();
  store.set(s => ({ fx: { ...s.fx, emb: false } }), { historyFx: true });
  assert.deepEqual(plates(), before);
  store.set(s => finishPatch(s, 1, 'silver'), { historyFx: true });
  assert.deepEqual(plates(), [['silver', [1]], ['emboss-up', [2]]]);
  store.undo();
  store.set(s => ({ layers: [...s.layers].reverse() }));
  assert.deepEqual(store.get().layers.map(l => l.id), [2, 1]);
  store.historyBoundary();
  store.set(s => ({ layers: s.layers.filter(l => l.id !== 2) }));
  assert.deepEqual(plates(), [['foil', [1]]]);
  store.undo();
  assert.deepEqual(plates(), before);
  store.undo();
  assert.deepEqual(store.get().layers.map(l => l.id), [1, 2]);
});

test('独立遮罩仅跟随摆放，同位置替换遮罩仍是有效修改', () => {
  const mask = { imgSrc: 'data:image/png;base64,AAAA', imgW: 10, imgH: 10, maskMode: 'alpha' };
  store.reset({ layers: [{ id: 1, kind: 'shape', finish: 'none', x: 4, y: 2, w: 20, h: 15, visible: true }], seq: 2 });
  store.set(s => materialEditPatch(s, { ...overlay, coverageImage: mask }), { historyFx: true });
  patchLayer(1, { x: 6 });
  assert.equal(store.get().layers[1].x, 6);
  assert.equal(store.get().layers[1].imgSrc, mask.imgSrc);
  store.historyBoundary();
  patchLayer(2, { x: 10 });
  patchLayer(2, { imgSrc: 'data:image/png;base64,BBBB' });
  assert.equal(store.get().layers[1].x, 6);
  assert.equal(store.get().layers[1].imgSrc, 'data:image/png;base64,BBBB');
  store.undo();
  assert.equal(store.get().layers[1].imgSrc, mask.imgSrc);
});

test('对话同值更新保留面内定位、封面与保存时间，修改实际坐标才解除定位', () => {
  const doc = project();
  doc.meta.updatedAt = '2026-01-01T00:00:00Z';
  doc.meta.thumbnail = 'cover';
  const { x, size, content } = doc.design.layers[0];
  const next = editDesign(doc, { updates: [{ id: 1, patch: { x, size, content } }] });
  assert.deepEqual(next, doc);
  const moved = editDesign(doc, { updates: [{ id: 1, patch: { x: x + 1 } }] });
  assert.equal(moved.design.layers[0].placement, undefined);
  assert.equal(moved.design.layers[1].x, x + 1);
  assert.equal(moved.meta.thumbnail, '');
});

test('对话预检先检查修订，同值写入在分配计划之前停止', async () => {
  const doc = project();
  const agent = {
    async run(command, input) {
      if (command === 'check' && input.revision !== 'current') throw Error('修订冲突');
      if (command === 'get') return { project: doc };
      if (command === 'edit') return { project: editDesign(doc, input) };
    }
  };
  const edit = { action: 'edit', id: doc.meta.id, updates: [{ id: 1, patch: { content: '春 涧' } }] };
  await assert.rejects(preparePlan(agent, { ...edit, revision: 'old' }), /修订冲突/);
  await assert.rejects(preparePlan(agent, { ...edit, revision: 'current' }), /无需生成计划/);
});

test('替换为当前工艺和重复开启缺省预览不改稿，重选已有方向保留跟随', async () => {
  for (const finish of ['texture','sanding','flock','thermal','luminous','emboss']) {
    const doc = createDesign({name:'同值替换', tpl:'ste', layers:[
      {kind:'shape',finish,w:10,h:10,placement:{panelId:'front'}}
    ]});
    store.reset(await projectStateOf(doc));
    const before = store.get();
    store.set(s => finishPatch(s, 1, finish === 'emboss' ? 'emboss-up' : finish), {historyFx:true});
    assert.equal(store.get(), before);
    assert.deepEqual(store.histDepth(), [0,0]);
    const key = finish === 'emboss' ? 'emb' : finish;
    assert.deepEqual(editDesign(doc,{previewEffects:{[key]:true}}),doc);
    const hidden = {...before,fx:{...before.fx,[key]:false}};
    assert.equal(finishPatch(hidden,1,finish === 'emboss' ? 'emboss-up' : finish).fx[key],true);
  }
});

test('关联工艺改普通印刷须先解除，移除该版不会在四色中留下副本', async () => {
  const doc=project();
  const patch={id:2,patch:{finish:'none'}};
  assert.throws(()=>editDesign(doc,{updates:[patch]}),/remove.*unlinkFinishLayerIds/);
  const state=await projectStateOf(doc);
  assert.throws(()=>finishPatch(state,2,'none'),/解除关联/);
  const detached=editDesign(doc,{unlinkFinishLayerIds:[2],updates:[patch]});
  assert.equal(detached.design.layers[1].finish,'none');
  assert.equal(detached.design.layers[1].finishLink,undefined);
  assert.deepEqual(editDesign(doc,{remove:[2]}).design.layers,doc.design.layers.slice(0,1));
});

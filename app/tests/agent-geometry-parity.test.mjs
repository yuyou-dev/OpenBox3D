import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog, createDesign, buildDesign, templateInfo, editDesign, geometryOf, inspectProject, thicknessOf } from '../src/agent/design.js';
import { featuredIds } from '../src/catalog/assortment.js';
import { placeLayer } from '../src/design/panelPlacement.js';
import { cartonTuckRootCutOf } from '../src/dieline/cartonProfiles.js';
import { geomOf } from '../src/dieline/geom.js';
import { manufacturingMaterialOf } from '../src/manufacturing/materialProfile.js';
import { projectFieldsOf } from '../src/projects/projects.js';
import { BLEED_SPEC, BOX_CATALOG, SELECTABLE_CATALOG, reviewOnly, stocksOf } from '../src/catalog/boxCatalog.js';
import { filterBoxCatalog } from '../src/catalog/filter.js';
import { MATS, TPLS } from '../src/dieline/templates.js';
import { featureSpecsOf, featureValuesOf } from '../src/dieline/featureParameters.js';
import { dimensionPatch, structureParameterPatch, substratePatch } from '../src/dieline/parameterChanges.js';
import { changeTemplate, initialBox } from '../src/dieline/templateChange.js';
import { draftOutputOf } from '../src/export/delivery.js';

const sample = (tpl, parameterValues = {}) => createDesign({ name: tpl, tpl, box: { parameterValues } });
function compare(project) {
  const state = projectFieldsOf(project);
  const t = manufacturingMaterialOf(state).t;
  assert.equal(thicknessOf(project), t);
  const view = geomOf(state, t), agent = geometryOf(project);
  for (const key of ['segs', 'holes', 'panels', 'sbb']) assert.deepEqual(agent[key], view[key]);
  return view;
}

test('模塑结构的壁厚来自专用参数，工程未附制造档案也不能回落到目录纸厚', () => {
  const project = sample('fitment-molded-pulp');
  assert.equal(thicknessOf(project), 1.5);
  compare(project);
  const changed = editDesign(project, { box: { parameterValues: { pulpThickness: 1.8 } } });
  assert.equal(thicknessOf(changed), 1.8);
  compare(changed);
});

test('天地盖分件按各自刀版左上角定位，不推定装配后的阅读方向或跨件连续性', () => {
  const project = buildDesign({name:'旧稿',tpl:'rigid-lid-base'});
  project.box.parameterValues={rigidProduction:1}; // 旧整纸稿隐含两张内贴与七块内托
  const g = compare(project);
  const parts = inspectProject(project).geometry.panels.filter(p => p.productionKind);
  assert.equal(parts.length, 11);
  for (const { panelId, bounds: [x, y], local } of parts) {
    assert.equal(local?.basis, 'sheet', panelId);
    const layer = placeLayer({ kind: 'shape', w: 5, h: 3, placement: { panelId, anchor: 'top-left' } }, g);
    assert.ok(Math.abs(layer.x - x) < 1e-8 && Math.abs(layer.y - y) < 1e-8);
    assert.equal(layer.rot, 0);
  }
  assert.throws(() => placeLayer({ kind: 'shape', w: 5, h: 3, placement: { panelId: 'lid-wrap', across: ['lid-liner'] } }, g), /连续压线/);
  assert.throws(() => placeLayer({placement:{panelId:'x'}}, {panels:[{panelId:'x',pts:[[0,0],[1,1]]}]}), /阅读方向/);
});

test('七个精选结构和 80 × 40 × 120 直插盒三种短切均进入真实刀线', () => {
  assert.equal(featuredIds.length, 7);
  for (const tpl of featuredIds) compare(sample(tpl));
  const paths = new Set();
  for (const [tuckRootCutMode, tuckRootCut, expected] of [['auto', 0, 3], ['manual', 5, 5], ['manual', 0, 0]]) {
    const project = sample('ste', { tuckRootCutMode, tuckRootCut });
    const { L, W, H } = project.box;
    assert.deepEqual([L, W, H], [80, 40, 120]);
    assert.equal(cartonTuckRootCutOf(project.box), expected);
    const g = compare(project);
    assert.deepEqual([g.cutN, g.creaseN], [expected ? 22 : 18, 12]);
    paths.add(g.cutPath);
  }
  assert.equal(paths.size, 3);
});

// 界面函数与 Agent 入口逐款比对。新增盒型自动纳入，不需另写适配。
test('全部盒型在界面与 Agent 中使用同一默认值、范围、基材和刀版', () => {
  const same = (project, state, at) => {
    const t = manufacturingMaterialOf(state).t, view = geomOf(state, t), agent = geometryOf(project);
    for (const key of ['segs', 'holes', 'panels', 'sbb']) assert.deepEqual(agent[key], view[key], at);
  };
  for (const entry of BOX_CATALOG) {
    const tpl = entry.tplId, base = buildDesign({ name: tpl, tpl }), state = { ...initialBox(tpl), layers: [] };
    const t = manufacturingMaterialOf(state).t, info = reviewOnly(entry) ? templateInfo(tpl) : catalog({ tpl, box: {} });
    same(base, state, tpl);
    for (const key of ['name', 'aliases', 'summary', 'useCases', 'productClass']) assert.deepEqual(info[key], entry[key], `${tpl}.${key}`);
    assert.deepEqual(info.materials.map(m => m.id), stocksOf(tpl).map(m => m.id), tpl);
    const delivery = reviewOnly(entry) ? inspectProject(base).delivery : info.delivery;
    assert.deepEqual(delivery.outputPolicy, draftOutputOf(state, geomOf(state, t)), tpl);
    if (!reviewOnly(entry)) assert.deepEqual(editDesign(createDesign({ name: tpl, tpl: 'ste' }), { tpl }).box.parameterValues,
      changeTemplate({ ...initialBox('ste'), layers: [] }, tpl).box.parameterValues, tpl);

    const check = (box, patch, at) => {
      if (patch.parameterError) assert.throws(() => editDesign(base, { box }), at);
      else same(editDesign(base, { box }), { ...state, ...patch }, at);
    };
    const reject = box => assert.throws(() => editDesign(base, { box }), `${tpl} ${JSON.stringify(box)}`);
    for (const p of [...info.parameters.dimensions, ...info.parameters.construction]) {
      for (const value of [p.minimum, p.maximum]) check({ [p.key]: value }, dimensionPatch(state, p, value, t), `${tpl}.${p.key}=${value}`);
      reject({ [p.key]: p.maximum + 1 });
    }
    for (const p of featureSpecsOf(tpl)) for (const value of [p.minimum, p.maximum]) {
      const values = { ...featureValuesOf(state), [p.key]: value, ...(p.key === 'tuckRootCut' && { tuckRootCutMode: 'manual' }) };
      check({ parameterValues: { [p.key]: value } }, structureParameterPatch(state, { parameterValues: values }, t), `${tpl}.${p.key}=${value}`);
    }
    for (const { id: matId } of MATS) {
      if (stocksOf(tpl).some(m => m.id === matId)) check({ matId }, substratePatch(state, matId), `${tpl}:${matId}`);
      else reject({ matId });
    }
    reject({ bleed: BLEED_SPEC.maximum + 1 });
  }
});

test('Agent 与界面搜索同一目录，点名精装盒不再退回卡纸盒', () => {
  for (const query of ['精装', '磁吸', '天地盖', '硬盒', '手提袋', 'fefco-0201']) {
    assert.deepEqual(catalog({ query }).templates.map(e => e.tpl), filterBoxCatalog(BOX_CATALOG, { query }).map(e => e.tplId), query);
  }
  const allowed=['rigid-lid-base','rigid-drawer','rigid-book-magnetic'];
  const category = 'rigid-set-up-box', rigid = BOX_CATALOG.filter(e => e.productClass === category && !allowed.includes(e.tplId));
  assert.deepEqual(catalog({ category }).templates.map(t=>[t.tpl,t.level,t.productionAllowed]), allowed.map(t=>[t,'L1',false]));
  assert.equal(catalog({scope:'featured'}).categories.find(c=>c.id===category).total,allowed.length);
  const available = catalog().templates.map(e=>e.id);
  const archive = catalog({scope:'archive'}).templates.map(e=>e.id);
  assert.deepEqual(available.sort(), SELECTABLE_CATALOG.map(e=>e.tplId).sort());
  const carton = createDesign({ name:'彩盒', tpl:'ste' });
  for (const {tplId:tpl} of rigid) {
    assert.ok(!archive.includes(tpl));
    const held=rigid.find(e=>e.tplId===tpl);
    for(const q of [tpl,held.name,...held.aliases]){
      assert.deepEqual(catalog({query:q}).templates,[]);
      assert.match(catalog({query:q}).reason,/暂停新建/);
      assert.deepEqual(catalog({needs:{use:'需要'+q}}).matches,[]);
    }
    assert.throws(()=>catalog({tpl}),/暂停新建/);
    assert.throws(()=>catalog({tpl,box:{}}),/暂停新建/);
    assert.throws(()=>createDesign({name:tpl,tpl}),/暂停新建/);
    assert.throws(()=>editDesign(carton,{tpl}),/暂停新建/);
    assert.throws(()=>changeTemplate(initialBox('ste'),tpl),/暂停新建/);
    const doc = editDesign(buildDesign({tpl,name:tpl}),{name:'历史校对副本',overwrite:false});
    const inspection = inspectProject(doc);
    assert.equal(inspection.parameters.selection.status,'review-only');
    assert.equal(inspection.parameters.selection.productionAllowed,false);
    const {rigidReviewNote,printBleedMm}=inspection.delivery.outputPolicy;
    assert.ok(rigidReviewNote, tpl);
    assert.deepEqual(inspection.geometry.printableProcesses,[],tpl);
    assert.match(inspection.geometry.processScope,/禁止投产/);
    assert.ok(catalog({query:tpl}).reason.includes(rigidReviewNote),tpl);
    const {code}=TPLS.find(t=>t.id===tpl);
    assert.ok(catalog({query:code}).reason.includes(rigidReviewNote),code);
    assert.equal(printBleedMm,null);
    assert.equal(inspection.delivery.pressEligible,false);
  }
  for (const entry of SELECTABLE_CATALOG) {
    const { matches, others } = catalog({ scope: 'featured', needs: { use: entry.name } });
    assert.ok([...matches.flatMap(g => g.variants), ...others?.templates || []].some(v => v.tpl === entry.tplId), entry.name);
  }
  for(const [use,id] of [['精装抽屉礼盒','rigid-drawer'],['磁吸精装酒盒','rigid-book-magnetic'],['rigid-drawer','rigid-drawer']]){
    const result=catalog({needs:{use}});
    assert.ok(result.others.templates.some(t=>t.tpl===id&&t.level==='L1'&&!t.productionAllowed),use);
  }
  for (const needs of [{use:'精装抽屉礼盒带孔'},{use:'折叠磁吸精装酒盒'},{use:'rigid-drawer-ribbon'},{printerTemplates:rigid.map(e=>e.tplId)}]) {
    const result=catalog({needs});
    assert.deepEqual(result.matches,[]);
    assert.match(result.reason,/暂停新建/);
    assert.equal(result.alternative,undefined);
    assert.equal(result.others,undefined);
  }
  assert.equal(catalog({ needs: { use: '未收录的用途' } }).others, undefined);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {canEditLineTypes} from '../src/ui/lineEditing.js';
import {changeTemplate, initialBox} from '../src/dieline/templateChange.js';
import {rigidManufacturingView} from '../src/dieline/rigidProduction.js';
import {geomOf} from '../src/dieline/geom.js';
import {parameterSpecOf} from '../src/dieline/parameterSpecs.js';
import {dimensionPatch, substratePatch} from '../src/dieline/parameterChanges.js';
import {previewKeysOf} from '../src/dieline/previewParameters.js';
import {pageBoxes} from '../src/export/pdf.js';
import {projectBoxOf} from '../src/projects/validate.js';
import {layout,compileMoonFan,applyMoonFanPose} from '../src/dieline/customMoonFanTemplates.js';

test('尺寸只收完整数值，保留小数并按盒型边界重算刀版', () => {
  for (const tpl of ['ste','rte','fefco-0202']) {
    const box = {...initialBox(tpl), layers:[]};
    const [length] = parameterSpecOf(tpl).dimensions;
    const patch = n => dimensionPatch(box, length, n, .45);
    for (const x of ['', null, NaN, Infinity]) assert.equal(patch(x), null);
    assert.equal(patch(1).L, length.minimum);
    assert.equal(patch(9999).L, length.maximum);
    if (tpl === 'fefco-0202') continue;
    const next = {...box, ...patch(120.5)};
    assert.equal(next.L, 120.5);
    assert.equal(box.L, 80);
    const width = b => { const [min,,max] = geomOf(b,.45).sbb; return max-min; };
    assert.equal(width(next) - width(box), 81);
  }
});

test('换纸重算厚度但不替换自定出血，PDF 两侧各保留工程原值', () => {
  for (const bleed of [0, 1, 3.5, 5]) {
    const box = {...initialBox('ste'), matId:'sbs350', bleed, layers:[]};
    const next = {...box, ...substratePatch(box, 'sbs400')};
    assert.equal(next.matId, 'sbs400');
    assert.equal(next.bleed, bleed);
    const page = pageBoxes(next, geomOf(next, .5));
    assert.equal(page.b, bleed);
    assert.equal(page.Wmm, 256.5 + 2 * bleed);
    assert.equal(page.Hmm, 233.5 + 2 * bleed);
  }
});

test('把手工裁切节点移出毛坯后，PDF 仍留足四周页边，不截断刀线',()=>{
  const box={tpl:'ste',L:80,W:40,H:120,glue:14,bleed:3};
  const g=geomOf(box,.45), shifted=geomOf({...box,ovr:{'0-1':[-7,0]}},.45);
  assert.equal(shifted.sbb[0],g.sbb[0]-7);
  assert.ok(shifted.vbb[0]<=shifted.sbb[0]);
  const page=pageBoxes(box,shifted);
  assert.equal(page.ox,shifted.segs[0].pts[1][0]-3);
  assert.equal(page.Wmm,pageBoxes(box,g).Wmm+7);
  assert.deepEqual(geomOf(box,.45).sbb,g.sbb);
});

test('扇匣可重新计算成品或沿用旧板芯；开合不污染缓存、纸张或另一份工程',()=>{
  const box={tpl:'custom-moon-fan',L:320,W:160,H:44,bleed:3,glue:0};
  const legacy=projectBoxOf(box);
  const old=layout(legacy),current=layout(box);
  assert.equal(old.dimensions.boardDiameterMm,320);
  assert.equal(current.dimensions.diameterMm,320);
  assert.ok(current.dimensions.boardDiameterMm<320);
  assert.equal(current.parts.length,106);
  const copy=layout(box),neutral=compileMoonFan(box,2);
  const open={fanOpen:100,caddyOpen:100,wrapFinish:0};
  applyMoonFanPose(copy.pcs,open);
  assert.ok(Math.abs(copy.finishing.lids[0].level-current.finishing.lids[0].level-45)<1e-10);
  assert.ok(Math.abs(current.caddies[0].nominalProductDiameterMm-62.61619375674885)<1e-10);
  const invalid={fanOpen:50,caddyOpen:10};
  assert.doesNotThrow(()=>applyMoonFanPose([],invalid));
  assert.throws(()=>applyMoonFanPose(copy.pcs,invalid),/完全展开/);
  assert.deepEqual(copy.parts,current.parts);
  assert.equal(copy.finishing.enabled,false);
  assert.equal(current.finishing.enabled,true);
  assert.equal(compileMoonFan({...box,parameterValues:open},2),neutral);
  assert.ok(Object.isFrozen(neutral.parts[0]));
  const g=geomOf(box,2);
  assert.equal(geomOf({...box,parameterValues:open},2),g);
  assert.throws(()=>geomOf({...box,parameterValues:{fanOpen:50,caddyOpen:30}},2),/完全展开/);
  assert.notEqual(geomOf({...box,parameterValues:{other:42}},2),g);
  assert.notEqual(previewKeysOf('ste',open).parameterKey,previewKeysOf('ste').parameterKey);
});

test('换型、还原或切换分件后，旧线型编辑状态不能锁死禁编刀版的显示', () => {
  const state = {...initialBox('drawer'), layers:[], editMode:true, dielineDisplay:'none'};
  const canEdit = (s, g) => s.editMode && canEditLineTypes(s, g);
  const drawer = geomOf(state, .45);
  assert.ok(canEdit(state, drawer));
  for (const tpl of ['fefco-0205', 'paper-bag-floral-panels', 'ste']) {
    const {box,g} = changeTemplate(state, tpl);
    assert.equal(canEdit({...state,...box}, g), false, tpl);
  }
  assert.throws(()=>changeTemplate(state,'rigid-rope-handle'), /暂停新建/);
  const legacyRope = {...state,...initialBox('rigid-rope-handle')};
  assert.equal(canEdit(legacyRope,geomOf(legacyRope,2)),false);
  assert.equal(canEdit(state, {...drawer,displayOnly:true}), false);
  const rigid = {...initialBox('rigid-lid-base'),parameterValues:{},editMode:true}; // 旧分件稿
  assert.ok(canEdit(rigid, geomOf(rigid, 2)));
  const wrapped = {...rigid, parameterValues:{...rigid.parameterValues,rigidProduction:1}};
  const g = geomOf(wrapped, 2);
  for (const side of ['paper','board']) assert.equal(canEdit(wrapped, rigidManufacturingView(g, side)), false);
  assert.equal(state.dielineDisplay, 'none');
  assert.ok(canEdit(state, drawer));
});

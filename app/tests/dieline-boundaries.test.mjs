import test from 'node:test';
import assert from 'node:assert/strict';
import {geomOf} from '../src/dieline/geom.js';
import {previewKeysOf} from '../src/dieline/previewParameters.js';
import {pageBoxes} from '../src/export/pdf.js';
import {projectBoxOf} from '../src/projects/validate.js';
import {layout,compileMoonFan,applyMoonFanPose} from '../src/dieline/customMoonFanTemplates.js';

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

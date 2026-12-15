import test from 'node:test';
import assert from 'node:assert/strict';
import { createDesign, editDesign, geometryOf, inspectProject, thicknessOf } from '../src/agent/design.js';
import { featuredIds } from '../src/catalog/assortment.js';
import { placeLayer } from '../src/design/panelPlacement.js';
import { cartonTuckRootCutOf } from '../src/dieline/cartonProfiles.js';
import { geomOf } from '../src/dieline/geom.js';
import { manufacturingMaterialOf } from '../src/manufacturing/materialProfile.js';
import { projectFieldsOf } from '../src/projects/projects.js';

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
  const project = sample('rigid-lid-base', { rigidProduction: 1 });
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

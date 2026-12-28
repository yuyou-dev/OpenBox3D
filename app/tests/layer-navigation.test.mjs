import test from 'node:test';
import assert from 'node:assert/strict';
import { geomOf } from '../src/dieline/geom.js';
import { defaultParameterValuesOf } from '../src/dieline/parameterSpecs.js';
import { designOverviewOf } from '../src/design/overview.js';
import { layerNavigation, layerLocation, panelIdentity } from '../src/design/layerNavigation.js';
const state = tpl => ({ tpl, ...defaultParameterValuesOf(tpl), bleed: 3, ovr: {}, typeOvr: {} });
const s = {...state('rigid-lid-base'),parameterValues:{}}, g = geomOf(s, .5), overview = designOverviewOf(s, .5, g);
const layer = (id, panelId, name='纹样') => ({ id, panelId, name, kind: 'shape', x: 0, y: 0, w: 10, h: 10, visible: true });
test('已命名的关联文字可按保留的层名和现用文案找到', () => {
  const layers = [
    { ...layer(1,'lid-top','正面标题'), kind:'text', content:'春 山' },
    { ...layer(2,'lid-top','春 涧 · 关联版'), kind:'text', content:'春 山', finishLink:{sourceLayerId:1,mode:'artwork'} }
  ];
  const ids = query => layerNavigation(g,layers,overview,query).rows.map(row=>row.layer.id);
  assert.deepEqual(ids('春 山'),[2,1]);
  assert.deepEqual(ids('春 涧'),[2]);
  assert.deepEqual(ids('正面标题'),[1]);
});
test('face navigation preserves stacking and geometry while separating sheet, bound and stale layers', () => {
  const layers = [layer(1,'base-bottom'), layer(2,'lid-top'), {...layer(3, 'lid-top'),scope:'sheet'},layer(4,'deleted-face')];
  const before = JSON.stringify({layers,g});
  const nav = layerNavigation(g,layers,overview);
  assert.deepEqual(nav.rows.map(r=>r.layer.id),[4,3,2,1]);
  assert.deepEqual(nav.sheet.map(r=>r.layer.id),[3]);
  assert.deepEqual(nav.unbound.map(r=>r.layer.id),[4]);
  assert.equal(nav.groups.find(p=>p.name==='盒盖').count,1);
  assert.equal(nav.groups.find(p=>p.name==='盒底').count,1);
  assert.equal(layerLocation(g,layers[1],overview).label,'盒盖 · 顶面');
  assert.equal(JSON.stringify({layers,g}),before);
});
test('search uses actual face metadata, names and IDs, never assigns a face from the artwork name', () => {
  const layers = [layer(1,'base-bottom','盒盖顶面装饰'),layer(2,'lid-top','长名称纹样')];
  const nav = layerNavigation(g,layers,overview,'lid-top');
  assert.deepEqual(nav.rows.map(r=>r.layer.id),[2]);
  assert.equal(layerLocation(g,layers[0],overview).label,'盒底 · 底面');
  assert.equal(layerNavigation(g,layers,overview,'不存在').rows.length,0);
});
test('legacy inferred faces remain explicitly marked, empty faces remain browsable', () => {
  const location=layerLocation(g,layer(1,undefined),overview);
  assert.equal(location.inferred,true);
  assert.equal(layerNavigation(g,[],overview).groups.flatMap(p=>p.faces).length,g.panels.length);
});
test('assembled components and cartons retain distinct names', () => {
  const panel={panelId:'a--front',componentId:'a',label:'左抽屉 · 正面'};
  assert.deepEqual(panelIdentity({panels:[panel],labels:[]},panel),{part:'左抽屉',face:'正面',label:'左抽屉 · 正面'});
  const carton=geomOf(state('rte'),.5);
  assert.equal(panelIdentity(carton,carton.panels.find(p=>p.panelId==='side-left')).label,'盒身 · 左侧');
});

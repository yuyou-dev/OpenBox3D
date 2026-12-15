import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import * as THREE from 'three';
import { createDesign, editDesign } from '../src/agent/design.js';
import { inspectMaterials, materialEditPatch } from '../src/materials/library.js';
import { synchronizeFinishLinks } from '../src/materials/links.js';
import { bakeRelief } from '../src/materials/reliefBake.js';
import { DEFAULT_MATERIAL } from '../src/materials/parameters.js';
import { materialDetailView, withReliefLighting } from '../src/materials/inspectionViews.js';

test('新灰度高度采用独立 alpha 覆盖，25/50/75%灰度按毫米线性还原', async () => {
  const old = globalThis.document; globalThis.document = { createElement: () => createCanvas(1, 1) };
  try {
    for (const gray of [64, 128, 192]) {
      const image = createCanvas(32, 32), g = image.getContext('2d'); g.fillStyle = `rgb(${gray},${gray},${gray})`; g.fillRect(0, 0, 32, 32);
      const imgSrc = image.toDataURL('image/png');
      const project = createDesign({ name: '灰度浮雕', tpl: 'rte', layers: [{ kind: 'image', x: 50, y: 10, w: 10, h: 10, imgSrc, maskMode: 'luminance-alpha' }],
        materials: [{ category: 'emboss', target: { scope: 'layers', layerIds: [1] }, mode: 'overlay', parameters: { embHeightSource3d: 'luminance', embDepth: .4 } }] });
      const layers = synchronizeFinishLinks(project.design.layers), effect = layers.find(l => l.finish === 'emboss');
      assert.equal(effect.maskMode, 'alpha'); assert.equal(layers[0].maskMode, 'luminance-alpha');
      effect.img = await loadImage(imgSrc);
      const paperCanvas = createCanvas(128, 128); paperCanvas.getContext('2d').fillRect(0,0,128,128);
      const result = bakeRelief({ layers: [effect], panels: [], W: 128, H: 128, S: 8, ox: 48, oy: 8, defaults: DEFAULT_MATERIAL, paperCanvas, paperStrength: 0 });
      assert.ok(Math.abs(result.heights[56 * 128 + 56] - .4 * gray / 255) < 1e-6);
      const legacy = { ...effect, maskMode: 'luminance-alpha' };
      assert.equal(inspectMaterials({ ...DEFAULT_MATERIAL, layers: [legacy] }).layers[0].warnings.length, 1);
      assert.equal(legacy.maskMode, 'luminance-alpha', '读取旧工程只警告，不迁移数据');
    }
  } finally { globalThis.document = old; }
});

test('关联灰度高度继承工程默认，Agent 与界面连续改图均保留独立 alpha，局部轮廓优先', async () => {
  const priorLocation = globalThis.location; globalThis.location = { search: '' };
  try {
    const { store } = await import('../src/state/store.js');
    for (const [globalSource, localSource] of [['luminance', undefined], ['outline', undefined], ['luminance', 'outline']]) {
      const expected = globalSource === 'luminance' && localSource !== 'outline' ? 'alpha' : 'luminance-alpha';
      const image = { kind:'image', x:50, y:10, w:10, h:10, imgSrc:'data:image/png;base64,AAAA', maskMode:'luminance-alpha' };
      const defaults = { category:'emboss', target:{scope:'finish-default'}, parameters:{embHeightSource3d:globalSource} };
      const overlay = { category:'emboss', target:{scope:'layers',layerIds:[1]}, mode:'overlay', parameters:localSource ? {embHeightSource3d:localSource} : {} };
      const created = createDesign({name:'继承灰度关联',tpl:'rte',layers:[image],materials:[defaults,overlay]});
      const effectOf = layers => layers.find(l => l.finish === 'emboss');
      assert.equal(effectOf(created.design.layers).maskMode, expected);
      assert.equal(effectOf(created.design.layers).finishMaterial.parameters.embHeightSource3d, localSource, '没有将继承值伪装成局部覆盖');
      const edited = editDesign(created,{updates:[{id:1,patch:{x:52,imgSrc:'data:image/png;base64,BBBB',crop:[0,0,.8,1]}}]});
      assert.equal(effectOf(edited.design.layers).maskMode, expected);
      assert.equal(effectOf(edited.design.layers).imgSrc, 'data:image/png;base64,BBBB');
      assert.deepEqual(effectOf(edited.design.layers).crop, [0,0,.8,1]);

      // 真实 UI store 先改默认、叠加工艺，再改原图；材质消费者与 store 同步均被覆盖。
      store.reset({layers:[{...image,id:1,finish:'none'}],seq:2});
      store.set(state => materialEditPatch(state, defaults));
      store.set(state => materialEditPatch(state, overlay));
      store.set(state => ({layers:state.layers.map(l => l.id === 1 ? {...l,x:54,imgSrc:'data:image/png;base64,CCCC'} : l)}));
      assert.equal(effectOf(store.get().layers).maskMode, expected);
      assert.equal(effectOf(store.get().layers).imgSrc, 'data:image/png;base64,CCCC');
      assert.equal(store.get().layers[0].maskMode, 'luminance-alpha', '源图稿覆盖方式不随工艺改变');
      if (globalSource === 'outline') {
        store.set(state => materialEditPatch(state, {...defaults,parameters:{embHeightSource3d:'luminance'}}));
        assert.equal(effectOf(store.get().layers).maskMode, 'alpha', '同一 patch 的新工程默认立即生效');
      }
    }
  } finally { globalThis.location = priorLocation; }
});

test('局部检查镜头跟随真实面板变换，不改变工程或几何', () => {
  const root = new THREE.Group(), mesh = new THREE.Mesh(new THREE.BoxGeometry(100, 80, 2));
  mesh.geometry.translate(50, 40, 1); mesh._previewSize = [100, 80]; mesh.userData.panel = { panelId: 'lid' };
  mesh.rotation.x = -Math.PI / 2; mesh.position.set(10, 20, 30); root.add(mesh);
  const view = materialDetailView(root, [{ panelId: 'lid', finish: 'emboss', w: 70, h: 60 }]);
  assert.equal(view.panelId, 'lid'); assert.equal(view.spanMm, 44);
  assert.ok(view.target.distanceTo(new THREE.Vector3(60, 22, -10)) < 1e-8);
  assert.ok(view.position.y > view.target.y); assert.equal(view.vertices, 24);
  assert.deepEqual(mesh.position.toArray(), [10,20,30]);
  assert.equal(materialDetailView(root, []), null);
  mesh.geometry.dispose(); mesh.material.dispose();
});

 test('验纹灯仅是临时观察，失败时也恢复灯光与曝光', () => {
  const scene = new THREE.Scene(), light = new THREE.DirectionalLight(); scene.add(light); scene.environmentIntensity = .9;
  const engine = { scene, renderer: { toneMappingExposure: 1.3 } }, detail = { target: new THREE.Vector3(), position: new THREE.Vector3(5,0,10), normal: new THREE.Vector3(0,0,1), up: new THREE.Vector3(0,1,0) };
  assert.throws(() => withReliefLighting(engine, detail, lighting => { assert.equal(lighting.keyPosition[2],35); assert.equal(light.visible,false); throw Error('capture failed'); }), /capture failed/);
  assert.equal(light.visible,true); assert.equal(scene.children.length,1); assert.equal(scene.environmentIntensity,.9); assert.equal(engine.renderer.toneMappingExposure,1.3); light.dispose();
});

test('扫光特写将刀版中心反算回旋转面，拒绝错误的面、隐藏层和整版歧义',()=>{
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(32,60,1).translate(16,30,.5));
  mesh.userData.panel={panelId:'side-right'};
  mesh._previewSize=[32,60];mesh._previewMap=(x,y)=>[10+y,20+x];
  const panels=[{panelId:'side-right',up:'right',pts:[[10,20],[70,20],[70,52],[10,52]]}];
  const layers=[{kind:'image',id:9,x:30,y:25,w:20,h:10,finish:'uv',panelId:'side-right'},{id:10,scope:'sheet'},{id:11,visible:false}];
  const get=focus=>materialDetailView(mesh,layers,focus,panels);
  const view=get({layerId:9,spanMm:15});
  assert.equal(view.panelId,'side-right');assert.equal(view.spanMm,15);
  assert.deepEqual(view.sheetMm,[40,30]);
  assert.deepEqual(view.target.toArray(),[10,30,1]);assert.equal(view.up.y,1);
  assert.deepEqual(get({panelId:'side-right',u:.5,v:0}).target.toArray(),[16,60,1]);
  assert.throws(()=>get({layerId:9,panelId:'front'}),/不符/);
  assert.throws(()=>get({layerId:10}),/跨面/);
  assert.throws(()=>get({layerId:11}),/可见/);
  assert.throws(()=>get({panelId:'front'}),/无法/);
  delete mesh._previewMap; // Old DTOs can still be viewed at their centre.
  assert.ok(get({panelId:'side-right'}));
  assert.throws(()=>get({panelId:'side-right',u:.9}),/定位/);
  assert.throws(()=>get({layerId:9}),/定位/);
  mesh.geometry.dispose();mesh.material.dispose();
});

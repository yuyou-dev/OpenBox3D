import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { normalizeMaterial, MATERIAL_PRESETS, materialToStorePatch, exportMaterialJson, importMaterialJson } from '../src/materials/presets.js';
import { surfacePatch, paperPatch, filmPatch, finishPatch, FINISHES } from '../src/materials/catalog.js';
import { bakeAtlas } from '../src/render3d/bake.js';
import { supportsAiArtwork } from '../src/design/scope.js';

test('旧材质缺字段恢复有限值，旧虹彩强度与材质导入导出兼容', () => {
  for (const input of [{}, {filmClearcoatRoughness3d:null}, ...MATERIAL_PRESETS]) {
    const m = normalizeMaterial(input);
    for (const v of Object.values(m)) if (typeof v === 'number') assert.ok(Number.isFinite(v));
    assert.deepEqual(importMaterialJson(exportMaterialJson(m)).material, m);
  }
  assert.equal(normalizeMaterial({iridescence3d:0.35}).holoStrength3d,0.35);
  assert.equal(normalizeMaterial({}).filmClearcoatRoughness3d,0.5);
});
test('换纸覆膜不携带盒型、图稿或灯光；局部工艺只修改指定图层并启用正确通道', () => {
  const p=surfacePatch('black-card','matte');
  assert.deepEqual(Object.keys(p).filter(k=>['tpl','L','layers','fx','expo3d','matId'].includes(k)),[]);
  const original={layers:[{id:1,finish:'none',content:'标志'},{id:2,finish:'foil',locked:true}],fx:{foil:true,suv:false,emb:false}};
  for (const f of FINISHES) {
    const patch=finishPatch(original,1,f.id);
    assert.equal(patch.layers[1],original.layers[1]);
    assert.equal(original.layers[0].finish,'none');
    assert.equal(patch.layers[0].content,'标志');
  }
  assert.equal(finishPatch(original,1,'uv').fx.suv,true);
  assert.equal(finishPatch(original,1,'emboss-down').fx.emb,true);
  assert.throws(()=>finishPatch(original,2,'uv'),/锁定/);
  assert.throws(()=>finishPatch(original,9,'foil'),/选择/);
  assert.ok(supportsAiArtwork('rte')); assert.ok(!supportsAiArtwork('custom-moon-fan'));
});
test('真实图集：镭射覆盖与金箔强度独立，普通金箔不串色', () => {
  const previous=globalThis.document;
  globalThis.document={createElement:()=>createCanvas(1,1)};
  try {
    const shape=(id,x,finish)=>({id,kind:'shape',x,y:2,w:6,h:6,visible:true,finish,color:'#333',scope:'sheet'});
    const b=bakeAtlas({layers:[shape(1,2,'foil'),shape(2,12,'holo')],panels:[],sbb:[0,0,22,12],bleed:0,paperId:'coated-white',filmId:'none',embDepth:.3,embDir:'up',grainStrength:0,iridescence:0,holoStrength:.9});
    const pixel=(x,y)=>[...b.metalC.getContext('2d').getImageData((x+2)*8,(y+2)*8,1,1).data];
    assert.equal(pixel(5,5)[0],0); assert.equal(pixel(5,5)[2],255);
    assert.ok(pixel(15,5)[0]>=228); assert.ok(pixel(15,5)[2]>=214);
    assert.equal(pixel(21,11)[0],0);
  } finally { globalThis.document=previous; }
});
test('材质及局部工艺分别可撤销重做，观察变化不进入保存签名', async () => {
  globalThis.location={search:''};
  const {store}=await import('../src/state/store.js');
  assert.deepEqual(store.get().fx,{foil:true,suv:true,gloss:true,emb:true,holo:true});
  const {projectContentKey,makeProject,projectStateOf}=await import('../src/projects/projects.js');
  store.reset({layers:[{id:1,kind:'shape',x:10,y:10,w:10,h:10,finish:'none',visible:true}],seq:2});
  const before=materialToStorePatch(store.get()),signature=projectContentKey(store.get());
  store.set({view:'three',fold:74,sel:1,k:1.1}); assert.equal(projectContentKey(store.get()),signature);
  store.set(surfacePatch('black-card','matte'),{historyMaterial:true});
  assert.equal(store.get().paper3d,'black-card');store.undo();assert.deepEqual(materialToStorePatch(store.get()),before);store.redo();assert.equal(store.get().paper3d,'black-card');
  store.historyBoundary();store.set(finishPatch(store.get(),1,'uv'),{historyFx:true});assert.equal(store.get().fx.suv,true);store.undo();assert.equal(store.get().layers[0].finish,'none');store.redo();assert.equal(store.get().layers[0].finish,'uv');
  store.set({embDir:'down'},{historyMaterial:true}); store.undo(); assert.equal(store.get().embDir,'up'); store.redo(); assert.equal(store.get().embDir,'down');
  const restored=await projectStateOf(makeProject(store.get()));assert.equal(restored.paper3d,'black-card');assert.equal(restored.layers[0].finish,'uv');assert.equal(restored.fx.suv,true);
});

test('纸张与覆膜分类独立应用，保留另一类别的自定义值', () => {
  const custom = { ...surfacePatch('black-card', 'matte'), paperTint3d: '#123456', grainStrength: .81, filmSheen3d: .27 };
  const filmOnly = { ...custom, ...filmPatch('gloss') };
  assert.equal(filmOnly.paperTint3d, '#123456');
  assert.equal(filmOnly.grainStrength, .81);
  assert.equal(filmOnly.film3d, 'gloss');
  const paperOnly = { ...custom, ...paperPatch('kraft-natural') };
  assert.equal(paperOnly.film3d, 'matte');
  assert.equal(paperOnly.filmSheen3d, .27);
  assert.equal(paperOnly.paperTint3d, '');
});

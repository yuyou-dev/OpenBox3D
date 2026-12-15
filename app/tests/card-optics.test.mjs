import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createCanvas} from '@napi-rs/canvas';
import * as THREE from 'three';
import {bakeAtlas,draftAtlas} from '../src/render3d/bake.js';
import {makeAtlasTextures,applyFaceMaterial,disposeTextures} from '../src/render3d/materials.js';
import {materialSamplerBudget} from '../src/render3d/samplerBudget.js';
import {DEFAULT_MATERIAL,assertMaterialParameters} from '../src/materials/parameters.js';
import {normalizeMaterial} from '../src/materials/presets.js';
import {createDesign,editDesign} from '../src/agent/design.js';
import {projectStateOf} from '../src/projects/projects.js';
const shape=(id,x,finish,parameters={})=>({id,kind:'shape',x,y:2,w:8,h:8,visible:true,finish,scope:'sheet',opacity:1,finishMaterial:{parameters}});
const args={layers:[shape(1,2,'foil'),shape(2,12,'uv')],panels:[],sbb:[0,0,24,14],paperId:'coated-white',filmId:'none',grainStrength:1,grainScale:20,embDepth:.3,embOn:true};
function withCanvas(fn){const old=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};try{return fn();}finally{globalThis.document=old;}}
const bake=(p={},extra={})=>bakeAtlas({...args,...extra,materialParameters:{...DEFAULT_MATERIAL,paperOptics3d:'fiber',...p}});
const pixel=(b,x,y)=>((y+2)*b.S*b.W+(x+2)*b.S)*4;
test('pinned optics source and legacy material fallback remain compatible',async()=>{
 const root=new URL('../vendor/card-optics/1.0.0/',import.meta.url),m=JSON.parse(await fs.readFile(new URL('MANIFEST.json',root)));
 for(const f of m.files)assert.equal(createHash('sha256').update(await fs.readFile(new URL(f.path,root))).digest('hex'),f.sha256);
 assert.equal(normalizeMaterial({}).paperOptics3d,'legacy');assert.throws(()=>assertMaterialParameters({foilSubstrate3d:2},'foil'));
 const p=createDesign({name:'optics',tpl:'rte'}),q=editDesign(p,{materials:[{category:'paper',target:{scope:'surface'},parameters:{paperOptics3d:'fiber'}},{category:'foil',target:{scope:'finish-default'},parameters:{foilSubstrate3d:.7}},{category:'uv',target:{scope:'finish-default'},parameters:{uvTexture3d:.8}}]});
 // Direct material edits use the same persisted appearance serializer.
 const state=await projectStateOf(q);assert.equal(state.paperOptics3d,'fiber');assert.deepEqual(q.box,p.box);
});
test('fiber, foil retention and UV texture are deterministic optical-only changes',()=>withCanvas(()=>{
 const a=bake(),same=bake(),b=bake({foilSubstrate3d:1,uvTexture3d:1});assert.deepEqual(a.normalData,same.normalData);
 assert.notDeepEqual(a.normalData,b.normalData);assert.notDeepEqual(a.coatData,b.coatData);
 assert.deepEqual(a.dispC.toBuffer('image/png'),b.dispC.toBuffer('image/png'));
 for(const key of ['maskFoil','maskUv','colorC'])assert.deepEqual(a[key].toBuffer('image/png'),b[key].toBuffer('image/png'));
 const outside=pixel(a,23,12);assert.deepEqual(a.normalData.slice(outside,outside+4),b.normalData.slice(outside,outside+4));
 const emboss=shape(3,2,'emboss',{embModel3d:'heightfield',embDepth:.2});
 const r=bake({}, {layers:[...args.layers,emboss]}),s=bake({foilSubstrate3d:0,uvTexture3d:0},{layers:[...args.layers,emboss]});assert.deepEqual(r.relief.heights,s.relief.heights);assert.deepEqual(r.relief.displacementHeights,s.relief.displacementHeights);
 const legacy=bake({paperOptics3d:'legacy'},{layers:[...args.layers,emboss]});assert.deepEqual(r.relief.heights,legacy.relief.heights);assert.deepEqual(r.relief.displacementHeights,legacy.relief.displacementHeights);
}));
test('local zero overrides, alpha and preview switches keep channels isolated',()=>withCanvas(()=>{
 const local=[shape(1,2,'foil',{foilSubstrate3d:0}),shape(2,12,'uv',{uvTexture3d:0})];
 const a=bake({foilSubstrate3d:1,uvTexture3d:1},{layers:local}),b=bake({foilSubstrate3d:0,uvTexture3d:0},{layers:local});assert.deepEqual(a.normalData,b.normalData);assert.deepEqual(a.coatData,b.coatData);
 const off=bake({uvTexture3d:1},{suvOn:false}),none=bake({uvTexture3d:0},{suvOn:false});assert.deepEqual(off.coatData,none.coatData);
 const overlap=bake({foilSubstrate3d:0},{layers:[shape(1,2,'foil'),shape(2,2,'uv')]}),retain=bake({foilSubstrate3d:1},{layers:[shape(1,2,'foil'),shape(2,2,'uv')]});assert.notDeepEqual(overlap.normalData,retain.normalData,'transparent UV keeps underlying foil retention');
 const i=pixel(a,5,5);assert.equal(a.sheenC.getContext('2d').getImageData(7*a.S,7*a.S,1,1).data[0],0,'foil removes fibre sheen');assert.ok(i>0);
}));
test('half-float normals and separate coating fit texture limits and dispose once',()=>withCanvas(()=>{
 const a=bake(),t=makeAtlasTextures(a),m=new THREE.MeshPhysicalMaterial();assert.equal(t.normal.type,THREE.HalfFloatType);assert.equal(t.normalCoat.type,THREE.HalfFloatType);assert.equal(t.normal.generateMipmaps,true);
 applyFaceMaterial(m,{paperId:'coated-white',filmId:'none',holoStrength:1},{...t},{check:'art',localMaterials:true});assert.equal(m.clearcoatNormalMap,t.normalCoat);assert.ok(materialSamplerBudget(m).totalSamplers<=16);
 let n=0;t.normal.addEventListener('dispose',()=>n++);disposeTextures(t);assert.equal(n,1);
}));

test('分帧与可转移缓冲保留高度场、箔面和覆膜的同步结果',async t=>{
 const {computePaperOptics}=await import('../src/render3d/computePaperOptics.js');
 const old=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};
 t.after(()=>{globalThis.document=old;});
 const input={...args,layers:[...args.layers,shape(3,4,'emboss',{embModel3d:'heightfield'})],materialParameters:{paperOptics3d:'fiber'}};
 const a=bakeAtlas(input),partial=draftAtlas(input);let steps=0;
 const b=await bakeAtlas(input,{yieldFrame:async()=>{steps++;},
  computeOptics:async data=>{
    // @napi-rs/canvas owns its ImageData buffers. Transfer a JS pixel copy
    // like the browser does, while transferring the actual height array.
    for(const [key,value] of Object.entries(data)) {
      if(value instanceof Uint8ClampedArray)data[key]=value.slice();
    }
    const transfer=Object.values(data).filter(ArrayBuffer.isView).map(v=>v.buffer);
    assert.ok(transfer.length>1);
    const input=structuredClone(data,{transfer});
    assert.ok(transfer.every(buffer=>buffer.byteLength===0));
    return computePaperOptics(input);
  }});
 assert.ok(steps>0);assert.equal(partial.normalData,undefined);
 assert.deepEqual(partial.innerUV,b.innerUV);assert.deepEqual(partial.atlasSbb,b.atlasSbb);
 assert.deepEqual(a.normalData,b.normalData);assert.deepEqual(a.coatData,b.coatData);
 assert.deepEqual(a.relief.displacementHeights,b.relief.displacementHeights);
 for(const key of ['roughC','sheenC','colorC'])assert.deepEqual(a[key].toBuffer('image/png'),b[key].toBuffer('image/png'));
});

test('GLB 导出副本将半浮点法线解码为字节并保留上下方向',async()=>{
 const {normalForGLB}=await import('../src/render3d/gltfExport.js');
 withCanvas(()=>{
  const data=Uint16Array.from([.5,.5,1,1,.25,.75,.5,1],THREE.DataUtils.toHalfFloat);
  const source=new THREE.DataTexture(data,1,2,THREE.RGBAFormat,THREE.HalfFloatType);
  source.flipY=true;
  const map=normalForGLB(source);
  assert.equal(map.flipY,true);
  assert.deepEqual([...map.image.getContext('2d').getImageData(0,0,1,2).data],[128,128,255,255,64,191,128,255]);
  assert.equal(source.image.data[0],THREE.DataUtils.toHalfFloat(.5));
  map.dispose();source.dispose();
 });
});

test('取消烘焙立即终止纸纹 worker，不重试已失效的输入',async t=>{
 const {previewBaker}=await import('../src/render3d/previewBake.js');
 const old={document:globalThis.document,Worker:globalThis.Worker,requestAnimationFrame:globalThis.requestAnimationFrame};
 t.after(()=>Object.assign(globalThis,old));
 globalThis.document={createElement:()=>createCanvas(1,1)};
 globalThis.requestAnimationFrame=fn=>queueMicrotask(fn);
 const ctrl=new AbortController();let stops=0;
 globalThis.Worker=class {
  postMessage(){ctrl.abort();}
  terminate(){stops++;}
 };
 const run=previewBaker(ctrl.signal);
 await assert.rejects(run({...args,materialParameters:{paperOptics3d:'fiber'}}),{name:'AbortError'});
 assert.equal(stops,1);
});

test('低分辨率草图沿用最终 UV 边界和角点',()=>withCanvas(()=>{
 const input={...args,sbb:[0,0,112.15,18.3],materialParameters:{paperOptics3d:'fiber'}};
 const draft=draftAtlas(input),final=bakeAtlas(input);
 assert.equal(draft.W,768);assert.ok(draft.W<final.W);
 assert.deepEqual(draft.atlasSbb,final.atlasSbb);assert.deepEqual(draft.innerUV,final.innerUV);
}));

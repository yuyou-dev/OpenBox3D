import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import * as T from 'three';
import {createCanvas} from '@napi-rs/canvas';
import {normalizeRig,normalizeLights,scenePreset,exportSceneJson,importSceneJson,rigToStorePatch,storeToRig} from '../src/render3d/rig.js';
import {setupStudio} from '../src/render3d/lighting.js';
import {applyFaceMaterial,applyCoreMaterial,makeAtlasTextures,disposeTextures} from '../src/render3d/materials.js';
import {bakeAtlas,paintFilmChannels} from '../src/render3d/bake.js';
import {boxPreviewContextOf} from '../src/render3d/previewContext.js';
import {previewPropsOf} from '../src/render3d/previewProps.js';
import {materialSamplerBudget} from '../src/render3d/samplerBudget.js';
import {BoxEngine} from '../src/render3d/engine.js';
import {createDesign} from '../src/agent/design.js';
import {projectStateOf,makeProject,saveProject,readProject,downloadProject,projectContentKey} from '../src/projects/projects.js';
import {assertProject} from '../src/projects/validate.js';
import {setOutputSink} from '../src/export/download.js';
import {registerProjectApi} from '../server/project-api.mjs';

const area={id:'front-area',name:'正面条灯',type:'area',on:true,intensity:4,color:'#fff8ed',areaWidth:30,areaHeight:100,position:[-36.90092734139386,131.53770054306358,145.6375791163596],target:[-.010898590087890625,154.191,39.83468246459961],roll:0,shadow:false};
const diffuse={id:'paper-back',type:'directional',intensity:1,color:'#ffffff',colorLinear:[1.0865166099283976,1.0621701012049194,1.0218635419245699],position:[.1021728515625,159.859,-439.06541442871094],target:[.1021728515625,159.859,-39.06541442871094],shadow:false};
const key={id:'key',type:'directional',intensity:1.5,color:'#ffffff',shadow:true,on:true};
const modern=()=>normalizeRig({...scenePreset('neutral-proof'),id:'',lights:[key,area,diffuse]});
const near=(a,b,tolerance=1e-10)=>assert.ok(Math.abs(a-b)<tolerance,`${a} != ${b}`);
function studioContext(t) {
 const old=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};t.after(()=>{globalThis.document=old;});
 t.mock.method(T.PMREMGenerator.prototype,'fromScene',()=>new T.WebGLRenderTarget(4,4));
 const scene=new T.Scene(),studio=setupStudio({},scene);t.after(()=>studio.dispose());return{scene,studio};
}
function atlas(coat=0) {
 const b={W:8,H:8,optical:true,directionalSampling:{}};
 for(const name of ['colorC','normalFull','normalPaper','roughC','metalC','ccC','ccRC','dispC','checkerC','maskFoil','maskUv','maskGloss','sheenC'])b[name]=createCanvas(8,8);
 const ctx=b.ccC.getContext('2d');ctx.fillStyle=`rgb(${coat},${coat},${coat})`;ctx.fillRect(0,0,8,8);
 b.normalData=new Uint16Array(8*8*4);b.coatData=new Uint16Array(8*8*4);b.relief={heights:new Float32Array(64)};
 return{baked:b,tex:makeAtlasTextures(b)};
}
const appearance={paperId:'coated-white',filmId:'none'},flags={areaLights:1,check:'art',heightfield:true,hasSurfaceRelief:true,embDepth:.12};

test('旧场景与areaIntensity代理数据不迁移；新灯精确姿态/线性色通过v3与store来回',async()=>{
 const fixture=createDesign({tpl:'rte',name:'室内校色'});
 assert.deepEqual(normalizeRig(fixture.scene).lights,fixture.scene.lights);
 for(const id of ['lab-default','neutral-proof','card-showcase','card-dark-craft']){
  const old=scenePreset(id),result=importSceneJson(exportSceneJson(old));assert.equal(JSON.parse(exportSceneJson(old)).version,2);assert.equal(result.rig.schemaVersion,undefined);assert.deepEqual(result.rig,old);
 }
 const proxy=normalizeLights([{id:'legacy',type:'directional',areaIntensity:2,areaWidth:180,areaHeight:90}])[0];assert.equal(proxy.type,'directional');assert.equal(proxy.areaIntensity,2);assert.equal(proxy.position,undefined);
 const rig=modern(),text=exportSceneJson(rig);assert.equal(JSON.parse(text).version,3);assert.equal(rig.schemaVersion,3);assert.deepEqual(importSceneJson(text).rig,rig);
 assert.deepEqual(storeToRig(rigToStorePatch(rig)).lights,rig.lights);assert.deepEqual(rig.lights[2].colorLinear,diffuse.colorLinear);
 assert.deepEqual(rig.lights[1].position,area.position);assert.deepEqual(rig.lights[1].target,area.target);assert.equal(rig.lights[1].areaIntensity,0);
 const oldV1={lights:{key:{intensity:2}}},importedV1=importSceneJson(JSON.stringify({schema:'box3d-scene-rig',version:1,rig:oldV1}));assert.equal(importedV1.ok,true);assert.deepEqual(importedV1.rig,normalizeRig(oldV1));
});

test('不支持的精确pose/非有限颜色/未来版本被拒绝，作用域导入保留其它场景参数',()=>{
 for(const bad of [{...area,position:[0,0,0],target:[0,0,0]},{...area,position:[NaN,1,2]},{...diffuse,shadow:true},{...diffuse,type:'point'},{...diffuse,colorLinear:[1,-.1,1]}])assert.throws(()=>normalizeLights([bad]));
 assert.throws(()=>normalizeRig({schemaVersion:4}),/场景版本/);
 assert.equal(importSceneJson(JSON.stringify({schema:'box3d-scene-rig',version:4,rig:{}})).ok,false);
  assert.equal(importSceneJson(JSON.stringify({schema:'box3d-scene-rig',version:3,rig:{lights:[{type:'unsupported-light'}]}})).ok,false);
 const invalid=importSceneJson(JSON.stringify({schema:'box3d-scene-rig',version:3,rig:{lights:[{...area,target:area.position}]}}));assert.equal(invalid.ok,false);assert.match(invalid.error,/坐标/);
 const base=scenePreset('neutral-proof'),scoped=importSceneJson(JSON.stringify({schema:'box3d-scene-rig',version:3,scope:['lights'],rig:{lights:[area]}}),base);
 assert.deepEqual(scoped.rig.environment,base.environment);assert.deepEqual(scoped.rig.tone,base.tone);assert.equal(scoped.rig.lights[0].type,'area');
 const p=createDesign({name:'bad-scene',tpl:'rte'});p.scene={schemaVersion:4};assert.throws(()=>assertProject(p),/scene.*场景版本/);
});

test('正式工程保存API、下载boxproj与重开保留v3灯光，不改变图层/材料/盒型',async()=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'box3d-area-lights-'));let handler;
 const server=http.createServer((req,res)=>handler(req,res,()=>{res.writeHead(404);res.end();}));registerProjectApi({middlewares:{use:fn=>handler=fn}},{directory});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin=`http://127.0.0.1:${server.address().port}`,oldFetch=globalThis.fetch;globalThis.fetch=(url,options)=>oldFetch(new URL(url,origin),options);
 try{
  const project=createDesign({name:'灯光保存测试',tpl:'rte'}),source=structuredClone(project);project.scene=modern();
  const state=await projectStateOf(project),content=projectContentKey(state);assert.notEqual(projectContentKey({...state,...rigToStorePatch(scenePreset('neutral-proof'))}),content);
  await saveProject(state,project.meta);const reopened=await readProject(project.meta.id),restored=makeProject(await projectStateOf(reopened),reopened.meta);
  assert.deepEqual(restored.scene.lights,project.scene.lights);assert.equal(restored.scene.schemaVersion,3);
  for(const field of ['box','design','appearance'])assert.deepEqual(restored[field],source[field]);
  let output;setOutputSink(async blob=>{output=JSON.parse(await blob.text());});await downloadProject(await projectStateOf(reopened),reopened.meta);
  assert.deepEqual(output.scene,restored.scene);assertProject(output);output.meta.id='area-import-copy';await saveProject(await projectStateOf(output),output.meta);
  assert.deepEqual((await readProject('area-import-copy')).scene,restored.scene);
 }finally{globalThis.fetch=oldFetch;setOutputSink(null);server.closeAllConnections();await new Promise(r=>server.close(r));await fs.rm(directory,{recursive:true,force:true});}
});

test('真实studio创建RectAreaLight，旧proxy保持方向光；精确姿态/滚转/颜色就地更新且LTC不随studio回收',t=>{
 const {scene,studio}=studioContext(t),proxy={id:'proxy',type:'directional',areaIntensity:2};studio.setLights([key,area,diffuse,proxy]);
 const lights=studio.lightsById(),light=lights.get(area.id);assert.equal(light.isRectAreaLight,true);assert.equal(light.castShadow,false);assert.equal(studio.areaLightCount(),1);assert.equal(studio.requestedShadowSamples(),5);
 assert.deepEqual(light.position.toArray(),area.position);assert.deepEqual([light.width,light.height,light.intensity],[30,100,4]);
 const expected=new T.Quaternion(.09817860305466303,-.16612826468824252,.01662505816631538,.9810636926392061);near(Math.abs(light.quaternion.dot(expected)),1);
 const diffuseLight=lights.get(diffuse.id);assert.deepEqual(diffuseLight.color.toArray(),diffuse.colorLinear);assert.deepEqual(diffuseLight.target.position.toArray(),diffuse.target);assert.ok(diffuseLight.target.parent);
 const proxyObjects=[];scene.traverse(l=>{if(l.userData.labLightRole==='softbox-proxy')proxyObjects.push(l);});assert.equal(proxyObjects.length,1);assert.equal(proxyObjects[0].isDirectionalLight,true);near(proxyObjects[0].intensity,1.3);
 const ltc=T.UniformsLib.LTC_FLOAT_1;assert.ok(ltc);let ltcDisposals=0,lightDisposals=0;ltc.addEventListener('dispose',()=>ltcDisposals++);light.addEventListener('dispose',()=>lightDisposals++);
 const rolled={...area,roll:35,areaWidth:45,position:[-20,130,150]};studio.setLights([key,rolled,diffuse,proxy]);assert.equal(studio.lightsById().get(area.id),light);assert.equal(light.width,45);
 const expectedRolled=new T.RectAreaLight();expectedRolled.position.fromArray(rolled.position);expectedRolled.lookAt(new T.Vector3(...rolled.target));expectedRolled.rotateZ(T.MathUtils.degToRad(35));near(Math.abs(light.quaternion.dot(expectedRolled.quaternion)),1);
 studio.setLights([key,rolled,diffuse,proxy]);near(Math.abs(light.quaternion.dot(expectedRolled.quaternion)),1);
 studio.updateHelpers();const helper=scene.getObjectByName('Box3DLightHelpers');assert.ok(helper.children.some(x=>x.userData.lightId===area.id));
 studio.setLights([key,{...rolled,on:false},diffuse,proxy]);assert.equal(studio.areaLightCount(),0);
 studio.setLights([key,{...rolled,intensity:0},diffuse,proxy]);assert.equal(studio.areaLightCount(),1,'visible zero-intensity area still consumes LTC');
 const other=setupStudio({},new T.Scene());other.setLights([area]);assert.equal(T.UniformsLib.LTC_FLOAT_1,ltc);other.dispose();assert.equal(ltcDisposals,0);
 studio.setLights([key,{...rolled,type:'directional'},diffuse,proxy]);assert.equal(lightDisposals,1);assert.equal(light.parent,null);assert.equal(studio.lightsById().get(area.id).isDirectionalLight,true);assert.equal(studio.areaLightCount(),0);assert.equal(T.UniformsLib.LTC_FLOAT_1,ltc);
 studio.updateHelpers();studio.setLights([key,diffuse,proxy]);
 const oldTarget=diffuseLight.target;studio.setLights([]);assert.equal(oldTarget.parent,null);assert.equal(studio.requestedShadowSamples(),0);
});

test('面积灯只省略逐像素全零coat；同canvas变为单像素1或膜后按纹理version恢复，全通道源保持',t=>{
 const oldDocument=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};t.after(()=>{globalThis.document=oldDocument;});
 const {baked,tex}=atlas(0),material=new T.MeshPhysicalMaterial(),ctx=baked.ccC.getContext('2d'),source=baked.ccC.toBuffer('image/png');
 try{
  applyFaceMaterial(material,appearance,tex,{...flags,areaLights:0});assert.equal(material.clearcoat,1);assert.equal(material.clearcoatNormalMap,tex.normalCoat);
  let reads=0;const read=ctx.getImageData.bind(ctx);ctx.getImageData=(...args)=>{reads++;return read(...args);};
  applyFaceMaterial(material,appearance,tex,flags);assert.equal(material.clearcoat,0);assert.equal(material.userData.zeroClearcoatOmitted,true);assert.equal(material.clearcoatNormalMap,null);assert.equal(material.normalMap,tex.normal);assert.equal(material.displacementMap,tex.disp);
  applyFaceMaterial(material,appearance,tex,flags);assert.equal(reads,1);assert.deepEqual(baked.ccC.toBuffer('image/png'),source);
  ctx.fillStyle='rgb(1,0,0)';ctx.fillRect(0,0,1,1);tex.cc.needsUpdate=true;applyFaceMaterial(material,appearance,tex,flags);assert.equal(material.clearcoat,1);assert.equal(material.clearcoatMap,tex.cc);assert.equal(material.clearcoatNormalMap,tex.normalCoat);assert.equal(reads,2);
  paintFilmChannels(baked,'gloss');tex.cc.needsUpdate=true;applyFaceMaterial(material,{...appearance,filmId:'gloss'},tex,flags);assert.equal(material.clearcoat,1);
  baked.hasSuv=true;baked.maskUv.getContext('2d').fillRect(2,2,2,2);paintFilmChannels(baked,'none',{filmClearcoat:0,uvClearcoat:.7});tex.cc.needsUpdate=true;applyFaceMaterial(material,appearance,tex,flags);assert.equal(material.clearcoat,1,'real UV coverage stays active');
  paintFilmChannels(baked,'none',{filmClearcoat:0,uvClearcoat:0});tex.cc.needsUpdate=true;applyFaceMaterial(material,appearance,tex,flags);assert.equal(material.clearcoat,0);
  applyFaceMaterial(material,appearance,tex,{...flags,areaLights:0});assert.equal(material.clearcoat,1);assert.equal(material.clearcoatNormalMap,tex.normalCoat);
  const unknown=new T.Texture();applyFaceMaterial(material,appearance,{...tex,cc:unknown},flags);assert.equal(material.clearcoat,1,'unknown coverage cannot be omitted');unknown.dispose();
  assert.match(material.customProgramCacheKey(),/:physical-tbn-v1:stable-ltc-v1$/);
 }finally{disposeTextures(tex);material.dispose();}
});

test('LTC固定两采样器，16单元保留有效coat/UV和所有工艺，仅降低合法阴影样本',()=>{
 const {tex}=atlas(255),material=new T.MeshPhysicalMaterial();
 try{
  applyFaceMaterial(material,appearance,tex,flags);
  const off=materialSamplerBudget(material),one=materialSamplerBudget(material,{areaLights:1}),two=materialSamplerBudget(material,{areaLights:2});
  assert.equal(one.ltcSamplers,2);assert.equal(one.fragmentSamplers-off.fragmentSamplers,2);assert.deepEqual(one,two);assert.equal(one.shadowSamples,3);assert.equal(one.totalSamplers,16);assert.equal(one.supported,true);assert.equal(material.clearcoatMap,tex.cc);
  material.transmission=.5;material.emissiveMap=new T.Texture();const all=materialSamplerBudget(material,{areaLights:2});assert.equal(all.shadowSamples,1);assert.equal(all.totalSamplers,16);assert.equal(all.supported,true);
  assert.equal(materialSamplerBudget(material,{areaLights:2,maxTextures:32}).shadowSamples,5);assert.equal(materialSamplerBudget(material,{areaLights:2,maxTextures:12}).supported,false);
  assert.equal(materialSamplerBudget(material,{areaLights:2,shadowSamples:0}).shadowSamples,0);material.emissiveMap.dispose();
 }finally{disposeTextures(tex);material.dispose();}
});

test('正式engine灯光更新立即重算全部分件预算，关闭恢复；真实膜/UV不被零覆盖优化吞掉',t=>{
 const {scene,studio}=studioContext(t),globalAtlas=atlas(255),partAtlas=atlas(0),faceMat=new T.MeshPhysicalMaterial(),partMat=new T.MeshPhysicalMaterial();
 const engine=Object.assign(Object.create(BoxEngine.prototype),{ready:true,props:{lightsSpec:JSON.stringify([key]),paper:'coated-white',film:'none',check:'art'},studio,scene,faceMat,_tex:globalAtlas.tex,baked:{hasSurfaceRelief:true,relief:{},localMaterials:true},partTextures:{resources:()=>[{material:partMat,tex:partAtlas.tex,baked:{hasSurfaceRelief:true,relief:{},localMaterials:true}}]},renderer:{capabilities:{maxTextures:16}}});
 try{
  studio.setLights([key]);engine.applyFlags();assert.equal(engine.lightingBudget.shadowSamples,5);
  engine.update({...engine.props,lightsSpec:JSON.stringify([key,area])});assert.equal(engine.lightingBudget.areaLights,1);assert.equal(engine.lightingBudget.shadowSamples,3);assert.equal(faceMat.clearcoat,1);assert.equal(partMat.clearcoat,0);
  assert.equal(scene.getObjectByName('Box3DStudio').children.filter(l=>l.castShadow&&l.visible).length,3);
  paintFilmChannels(globalAtlas.baked,'none',{filmClearcoat:0});globalAtlas.tex.cc.needsUpdate=true;engine.applyFlags();assert.equal(engine.lightingBudget.shadowSamples,5);
  engine.update({...engine.props,lightsSpec:JSON.stringify([key,{...area,on:false}])});assert.equal(engine.lightingBudget.areaLights,0);assert.equal(partMat.clearcoat,1);assert.equal(faceMat.clearcoat,1);
  engine.update({...engine.props,lightsSpec:JSON.stringify([{...key,on:false},{...area,on:false}])});assert.equal(engine.lightingBudget.shadowSamples,0);assert.ok([...studio.lightsById().values()].every(l=>Number.isFinite(l.intensity)));
  engine.update({...engine.props,lightsSpec:JSON.stringify([key])});assert.equal(engine.lightingBudget.shadowSamples,5);
 }finally{disposeTextures(globalAtlas.tex);disposeTextures(partAtlas.tex);faceMat.dispose();partMat.dispose();}
});

test('精确灯位拖拽绕自身target保距离，回传position而非失效的旧球坐标字段',()=>{
 const light={...area,position:[0,0,10],target:[0,0,0]},camera=new T.OrthographicCamera(-10,10,10,-10,.1,1000);camera.position.z=20;camera.lookAt(0,0,0);camera.updateMatrixWorld();let patch,applied;
 const engine=Object.assign(Object.create(BoxEngine.prototype),{camera,_ltDrag:{id:area.id,x0:0,y0:0},_ndcOf:()=>new T.Vector2(.3,0),props:{lightsSpec:JSON.stringify([light]),onLightEdit:(id,value)=>{assert.equal(id,area.id);patch=value;}},studio:{lightPositionOf:()=>light.position,setLights:value=>{applied=JSON.parse(value);},updateHelpers(){}}});
 engine.lightDragMove({clientX:10,clientY:0});assert.deepEqual(Object.keys(patch),['position']);near(new T.Vector3(...patch.position).length(),10);near(patch.position[0],3);assert.deepEqual(applied[0].target,light.target);assert.deepEqual(light.position,[0,0,10]);
});

test('面光下覆膜强度拖动即时恢复和省略coat，不等待延迟重烘',async t=>{
 const {scene,studio}=studioContext(t),project=createDesign({name:'film-fast-path',tpl:'rte'});
 const state={...await projectStateOf(project),paperOptics3d:'legacy',film3d:'none',filmClearcoat3d:0},m={t:.45};
 const context=boxPreviewContextOf(state,m),props=previewPropsOf(state,m,context);
 const baked=bakeAtlas({panels:context.g.panels,sbb:context.g.sbb,layers:[],paperId:'coated-white',filmId:'none',filmClearcoat:0,grainStrength:0,bleed:3,maxTextureEdge:64});
 const tex=makeAtlasTextures(baked),faceMat=new T.MeshPhysicalMaterial();
 const engine=Object.assign(Object.create(BoxEngine.prototype),{ready:true,props,studio,scene,faceMat,_tex:tex,baked,renderer:{capabilities:{maxTextures:16}}});
 try{
  studio.setLights([key,area]);engine.applyFlags();assert.equal(faceMat.clearcoat,0);
  for(const amount of [.7,0]){
   const next={...state,filmClearcoat3d:amount};engine.update(previewPropsOf(next,m,boxPreviewContextOf(next,m)));
   assert.equal(baked.ccC.getContext('2d').getImageData(0,0,1,1).data[0],Math.round(amount*255));
   assert.equal(faceMat.clearcoat,amount?1:0);assert.equal(faceMat.clearcoatMap,amount?tex.cc:null);
   assert.equal(faceMat.userData.zeroClearcoatOmitted,!amount);
   assert.equal(engine.lightingBudget.areaLights,1);assert.ok(engine.lightingBudget.materials.every(r=>r.budget.supported));
  }
 }finally{clearTimeout(engine._bt);disposeTextures(tex);faceMat.dispose();}
});

test('面积光共线法线修复与物理TBN/采样别名组合，关灯恢复旧shader且不改全局Three chunk',()=>{
 const {tex}=atlas(255),material=new T.MeshPhysicalMaterial(),chunk=T.ShaderChunk.lights_physical_pars_fragment;
 const compile=()=>{const shader={fragmentShader:'#include <lights_physical_pars_fragment>\n#include <normalmap_pars_fragment>\n#include <clearcoat_pars_fragment>'};material.onBeforeCompile(shader);return shader.fragmentShader;};
 try{
  applyFaceMaterial(material,appearance,tex,{...flags,areaLights:0});const before=compile(),key=material.customProgramCacheKey();
  applyFaceMaterial(material,appearance,tex,flags);const enabled=compile();
  assert.match(enabled,/vec3 basisDelta = V - N \* dot\( V, N \)/);assert.match(enabled,/scaleT/);assert.match(material.customProgramCacheKey(),/:stable-ltc-v1$/);
  assert.equal(material.clearcoatMap,tex.cc);assert.equal(material.clearcoatNormalMap,tex.normalCoat);
  applyFaceMaterial(material,appearance,tex,{...flags,areaLights:0});assert.equal(compile(),before);assert.equal(material.customProgramCacheKey(),key);
  assert.equal(T.ShaderChunk.lights_physical_pars_fragment,chunk);
 }finally{disposeTextures(tex);material.dispose();}
});

test('纸艺侧光保留主灯能量，单样本居中，渐进偏移不写入灯位',t=>{
 const {studio}=studioContext(t),rig=scenePreset('paper-sidelight');
 assert.equal(rig.environment.source,'studio_small_08');
 studio.setLights(rig.lights);studio.setControls({shadowSoftness:rig.shadow.softness});
 studio.setShadowSampleBudget(1);
 const light=studio.lightsById().get('key'),center=studio.lightPositionOf('key');
 assert.deepEqual(light.position.toArray(),center);
 const points=new Set();
 for(let i=0;i<16;i++){
  studio.placeShadowSample(i);points.add(light.position.toArray().join(','));
  assert.deepEqual(studio.lightPositionOf('key'),center);near(light.intensity,2.1);
 }
 assert.equal(points.size,16);studio.placeShadowSample(null);
 assert.deepEqual(light.position.toArray(),center);
 studio.setShadowSampleBudget(5);near(light.intensity,2.1/5);
});

test('近灯与远灯沿光轴覆盖同一只盒子和落点，光距改变只影响半影',t=>{
 const {studio}=studioContext(t);
 studio.setShadowSampleBudget(1);
 const lightSpec={...key,azimuth:90,elevation:52};
 studio.setLights([{...lightSpec,distance:235}]);
 studio.setShadowBounds(108,58,105);
 const light=studio.lightsById().get('key');
 for (const distance of [50,118,408,2000]){
  studio.setLights([{...lightSpec,distance}]);
  light.updateMatrixWorld();light.target.updateMatrixWorld();light.shadow.updateMatrices(light);
  for(const y of [0,105])for(const z of [-29,29]){
   const q=new T.Vector3(54,y,z).applyMatrix4(light.shadow.matrix);
   assert.ok(q.toArray().every(v=>v>=0&&v<=1),`灯距 ${distance}，y=${y}，z=${z}，投影 ${q.toArray()}`);
  }
 }
});

test('承影面依据各投影实际尺度与采样面积过滤，不增加材质采样器',t=>{
 const {studio,scene}=studioContext(t), material=studio.catcher.material;
 const rig=scenePreset('paper-sidelight'), light=rig.lights.find(l=>l.shadow);
 studio.setLights(rig.lights);
 studio.setControls({shadowSoftness:20});
 studio.setShadowBounds(108,58,105);
 const shader={uniforms:{},fragmentShader:T.ShaderLib.shadow.fragmentShader};
 material.onBeforeCompile(shader);
 assert.ok(shader.fragmentShader.includes('groundVisibility'));
 assert.ok(!shader.fragmentShader.includes('#include <shadowmask_pars_fragment>'));
 assert.ok(!shader.fragmentShader.includes('uniform sampler'));
 const {box3dSource:{value:source},box3dGround:{value:maps}}=shader.uniforms;
 scene.onBeforeRender();
 assert.equal(source.x,105);
 near(source.y,22/light.distance/Math.sqrt(5));
 assert.equal(maps.length,5);
 for (const scale of maps) {
   near(scale.x,1/310);near(scale.y,1/310);
   assert.ok(scale.z>0 && scale.w>0);
 }
 studio.setShadowSampleBudget(1);
 scene.onBeforeRender();
 near(source.y,22/light.distance);
 studio.placeShadowSample(2);
 scene.onBeforeRender();
 near(source.y,22/light.distance/4);
 assert.ok(source.z>0);
 studio.placeShadowSample(null);
 studio.setControls({shadowSoftness:0});
 studio.setShadowBounds(230,90,125);
 scene.onBeforeRender();
 assert.deepEqual(source.toArray(),[125,0,0]);
 near(maps[0].x,1/(230*2.6));
});

test('切回房间复用环境目标，退出时统一释放',async t=>{
 const {studio,scene}=studioContext(t);
 assert.equal(await studio.setEnvironment('room-neutral'),true);
 const room=scene.environment,target=T.PMREMGenerator.prototype.fromScene.mock.calls.at(-1).result;
 let disposed=0;target.addEventListener('dispose',()=>disposed++);
 await studio.setEnvironment('procedural');assert.notEqual(scene.environment,room);
 await studio.setEnvironment('room-neutral');assert.equal(scene.environment,room);assert.equal(disposed,0);
 studio.dispose();assert.equal(disposed,1);
});

test('斜视内翼纸芯的对数深度在 MSAA 覆盖区内插值，顶点与片元声明匹配',()=>{
  const core=new T.MeshStandardMaterial(),main=T.ShaderLib.standard;
  const shader={vertexShader:main.vertexShader,fragmentShader:main.fragmentShader};
  applyCoreMaterial(core,'coated-white');
  core.onBeforeCompile(shader);
  for(const source of Object.values(shader))assert.match(source,/centroid varying float vFragDepth;/);
  assert.ok(!main.vertexShader.includes('centroid varying'));
  core.dispose();
});

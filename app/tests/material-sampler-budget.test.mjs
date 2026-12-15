import test from 'node:test';
import assert from 'node:assert/strict';
import {MeshPhysicalMaterial,Texture,ShaderLib,ShaderChunk,DirectionalLight} from 'three';
import {atlasSamplerAliases,installAtlasSamplerSharing,materialSamplerBudget,setShadowSamples} from '../src/render3d/samplerBudget.js';
function material(){
 const m=new MeshPhysicalMaterial({clearcoat:1,iridescence:1,sheen:1,transmission:.55});
 for(const key of ['map','normalMap','roughnessMap','metalnessMap','clearcoatMap','clearcoatRoughnessMap','emissiveMap','sheenColorMap','displacementMap'])m[key]=new Texture();
 m.clearcoatNormalMap=m.normalMap;m.iridescenceMap=m.iridescenceThicknessMap=m.metalnessMap;
 return m;
}
const expand=source=>source.replace(/#include <(\w+)>/g,(_,name)=>expand(ShaderChunk[name]));

test('真实Three physical GLSL移除重复sampler声明，保留所有通道的分量/UV采样',()=>{
 const m=material(),shader={fragmentShader:ShaderLib.physical.fragmentShader};installAtlasSamplerSharing(m);m.onBeforeCompile(shader);
 const expanded=expand(shader.fragmentShader);
 assert.equal(atlasSamplerAliases(m).length,3);
 for(const old of ['clearcoatNormalMap','iridescenceMap','iridescenceThicknessMap'])assert.doesNotMatch(expanded,new RegExp(`uniform\\s+sampler2D\\s+${old}\\s*;`));
 assert.match(expanded,/#define clearcoatNormalMap normalMap/);
 assert.match(expanded,/#define iridescenceMap metalnessMap/);
 assert.match(expanded,/#define iridescenceThicknessMap metalnessMap/);
 assert.match(expanded,/texture2D\( iridescenceMap, vIridescenceMapUv \).r/);
 assert.match(expanded,/texture2D\( iridescenceThicknessMap, vIridescenceThicknessMapUv \).g/);
 assert.match(expanded,/uniform sampler2D normalMap;/);
 assert.match(expanded,/uniform sampler2D metalnessMap;/);
});
test('不同实际贴图不强行合并，shader缓存键随绑定语义变化',()=>{
 const m=material();installAtlasSamplerSharing(m);const before=m.customProgramCacheKey();
 m.clearcoatNormalMap=new Texture();m.iridescenceThicknessMap=new Texture();
 assert.equal(atlasSamplerAliases(m).length,1);assert.notEqual(m.customProgramCacheKey(),before);
 const shader={fragmentShader:ShaderLib.physical.fragmentShader};m.onBeforeCompile(shader);
 assert.match(expand(shader.fragmentShader),/uniform sampler2D clearcoatNormalMap;/);
 assert.match(expand(shader.fragmentShader),/uniform sampler2D iridescenceThicknessMap;/);
});
test('透光+植绒+夜光+虹彩+浮雕在16单元GPU内保留所有效果，阴影恢复与大GPU原样采样',()=>{
 const m=material(),limited=materialSamplerBudget(m,{maxTextures:16,shadowSamples:5});
 assert.equal(limited.fragmentSamplers,11);assert.equal(limited.vertexSamplers,1);
 assert.equal(limited.shadowSamples,4);assert.equal(limited.totalSamplers,16);assert.ok(limited.warning);
 assert.equal(materialSamplerBudget(m,{maxTextures:32,shadowSamples:5}).shadowSamples,5);
 m.transmission=0;m.emissiveMap=null;m.sheenColorMap=null;
 const standard=materialSamplerBudget(m,{maxTextures:16,shadowSamples:5});
 assert.equal(standard.shadowSamples,5);assert.equal(standard.warning,null);
 assert.equal(materialSamplerBudget(m,{maxTextures:16,shadowSamples:1}).shadowSamples,1);
});
test('收缩/恢复阴影样本保持总灯光能量，至少主样本可见且仍投影',()=>{
 const lights=Array.from({length:5},()=>new DirectionalLight());
 for(const count of [5,4,1,5]){
   setShadowSamples(lights,{count,intensity:2.5,visible:true});
   assert.equal(lights.filter(l=>l.visible&&l.castShadow).length,count);
   assert.equal(lights[0].castShadow,true);
   assert.ok(Math.abs(lights.filter(l=>l.visible).reduce((sum,l)=>sum+l.intensity,0)-2.5)<1e-12);
 }
 setShadowSamples(lights,{count:4,intensity:2.5,visible:false});assert.equal(lights.some(l=>l.visible),false);
});

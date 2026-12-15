import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createCanvas} from '@napi-rs/canvas';
import {Folder,makePieces} from '../src/render3d/fold.js';
import {PartTextures,partTexturePlan,partTextureSize} from '../src/render3d/partTextures.js';
import {BoxEngine} from '../src/render3d/engine.js';
import {disposeTextures} from '../src/render3d/materials.js';
import {geomOf} from '../src/dieline/geom.js';
import {defaultParameterValuesOf} from '../src/dieline/parameterSpecs.js';
import {bboxOfPts,bindLayerToContainer} from '../src/design/containers.js';
import {manufacturingConnectionsOf} from '../src/manufacturing/connections.js';
import {bakeAtlas} from '../src/render3d/bake.js';

const cases=[
 {tpl:'rte',L:60,W:20,H:80,glue:14,t:.45},
 ...['rte','ste','carton-rte-window','carton-ste-window'].map(tpl=>({tpl,...defaultParameterValuesOf(tpl),t:.45})),
 {tpl:'rte',L:55,W:32,H:68,glue:16,t:1.5,parameterValues:{tuckRootCut:3,tuckRootReturnCut:.5,tuckSideInset:1,tuckShoulderRise:.5,tuckCornerRadius:2}}
];
const structural=['bottom-side-left','top-side-left','side-glue','bottom-side-right','top-side-right','top-tuck','bottom-tuck'];
const publicIds=['front','side-left','side-right','back','top','bottom'];
const canvasDocument={createElement:()=>createCanvas(1,1)};
async function withCanvas(fn){const old=globalThis.document;globalThis.document=canvasDocument;try{return await fn();}finally{globalThis.document=old;}}
function setup(s=cases[0],source){
 const g=source||geomOf(s,s.t),pieces=makePieces(s.tpl,s.L,s.W,s.H,s.t,s.glue,s.parameterValues,g),folder=new Folder(T,g.sbb);
 folder._dims=s;const face=new T.MeshPhysicalMaterial(),core=new T.MeshStandardMaterial(),root=folder.build(pieces,s.t,face,core),meshes=[];
 root.traverse(m=>{if(m.isMesh)meshes.push(m);});
 return {g,pieces,folder,root,face,core,meshes,panels:[...g.panels,...pieces.flatMap(p=>p.samplingPanels)],dispose(){root.traverse(m=>m.geometry?.dispose());face.dispose();core.dispose();}};
}
const inputFor=f=>({panels:f.g.panels,sbb:f.g.sbb,layers:[],paperId:'coated-white',filmId:'none',grainStrength:0,bleed:3});
const managerFor=(f,input=inputFor(f))=>new PartTextures({root:f.root,input,samplingPanels:f.panels,globalBounds:f.g.sbb,globalInner:f.folder.innerUV,faceMaterial:f.face,minimumPixelsPerMm:8,yieldFrame:()=>Promise.resolve()});

test('RTE/STE 六例的十三真实网格有唯一来源，七翼片不改变公开容器与制造登记',()=>{
 for(const s of cases){
  const g=geomOf(s,s.t),snapshot=JSON.stringify(g),manufacturing=JSON.stringify(manufacturingConnectionsOf(s,s.t,g)),f=setup(s,g),manager=managerFor(f);
  try{
   assert.equal(f.meshes.length,13);assert.equal(manager.byMesh.size,13);assert.equal(manager.entries.size,13);
   assert.deepEqual([...manager.missingPanelIds],[]);assert.deepEqual(f.pieces.flatMap(p=>p.samplingIssues),[]);
   assert.deepEqual(new Set(g.panels.map(p=>p.panelId)),new Set(publicIds));
   const extras=f.pieces.flatMap(p=>p.samplingPanels);assert.deepEqual(new Set(extras.map(p=>p.panelId)),new Set(structural));
   for(const p of extras){assert.equal(p.source.kind,'fill');assert.ok(p.pts.every(pt=>g.fills[p.source.index].includes(pt)),'来源保留权威刀版的实际点');}
   for(const e of manager.entries.values()){assert.equal(e.bindings.length,1);assert.equal(e.bindings[0].mesh.userData.sourcePanelId||e.bindings[0].mesh.userData.panel.panelId,e.id);}
   for(const fold of [0,35,70,100]){f.folder.applyFold(f.pieces,fold);f.root.updateMatrixWorld(true);assert.ok(f.meshes.every(m=>m.matrixWorld.elements.every(Number.isFinite)));}
   const wing=extras.find(p=>p.panelId==='top-side-left'),b=bboxOfPts(wing.pts),legacy={kind:'shape',x:(b[0]+b[2])/2-.5,y:(b[1]+b[3])/2-.5,w:1,h:1};
   assert.equal(bindLayerToContainer(legacy,g).panelId,'front','旧未绑定翼片图层的容器归属不改变');
   assert.equal(JSON.stringify(g),snapshot);assert.equal(JSON.stringify(manufacturingConnectionsOf(s,s.t,g)),manufacturing);
  }finally{manager.dispose();f.dispose();}
 }
});

test('缺失或歧义的权威翼片来源保留全局回退，不能猜成邻面',()=>{
 for(const ambiguous of [false,true]){
  const s=cases[0],g=structuredClone(geomOf(s,s.t)),original=setup(s,g),wing=original.panels.find(p=>p.panelId==='top-side-left');original.dispose();
  if(ambiguous)g.fills.push(structuredClone(g.fills[wing.source.index]));else g.fills.splice(wing.source.index,1);
  const f=setup(s,g),manager=managerFor(f);
  try{assert.equal(manager.entries.size,12);assert.deepEqual([...manager.missingPanelIds],['top-side-left']);
   const mesh=f.meshes.find(m=>m.userData.sourcePanelId==='top-side-left');assert.equal(mesh.material[0],f.face);assert.equal(manager.byMesh.has(mesh),false);
   assert.deepEqual(f.pieces.flatMap(p=>p.samplingIssues),[{panelId:'top-side-left',reason:'no-unique-authoritative-fill'}]);
  }finally{manager.dispose();f.dispose();}
 }
});

test('十三面各自实烘颜色不串面，整版与未绑定图层连续，局部 UV 保毫米并可恢复',async()=>withCanvas(async()=>{
 const f=setup(),colors=['#d82030','#1d6bd1','#168647','#a844b2','#eea427','#38a0ac','#70552f','#e5799c','#587127','#914b35','#577ba5','#693c83','#938424'];
 const layers=f.panels.map((p,i)=>{const b=bboxOfPts(p.pts);return {id:i+1,kind:'shape',shape:'rect',visible:true,finish:'print',color:colors[i],x:b[0],y:b[1],w:b[2]-b[0],h:b[3]-b[1],...(i<6?{panelId:p.panelId}:i===6?{}:{scope:'sheet'})};});
 // 明确跨越左侧与正面的整版条带，带任意 panelId 仍应保持 sheet 语义。
 layers.push({id:99,kind:'shape',visible:true,finish:'print',color:'#123456',panelId:'back',scope:'sheet',x:5,y:5,w:35,h:3});
 const input={...inputFor(f),layers},source=JSON.stringify(input),manager=managerFor(f,input),uvs=f.meshes.map(m=>m.geometry.attributes.uv.array.slice());
 const pixel=(b,x,y)=>Array.from(b.colorC.getContext('2d').getImageData(Math.round((x-b.atlasSbb[0])*b.S),Math.round((y-b.atlasSbb[1])*b.S),1,1).data).slice(0,3);
 try{
  await manager.request(new Map(f.panels.map(p=>[p.panelId,1024])));assert.equal(manager.resources().length,13);
  for(const [i,p] of f.panels.entries()){
   const e=manager.entries.get(p.panelId),b=bboxOfPts(p.pts),expected=colors[i].slice(1).match(/../g).map(h=>parseInt(h,16));
   assert.deepEqual(pixel(e.baked,(b[0]+b[2])/2,(b[1]+b[3])/2),expected,p.panelId);
   const binding=e.bindings[0],mesh=binding.mesh,uv=mesh.geometry.attributes.uv.array,a=e.baked.atlasSbb,g=f.g.sbb;
   for(const group of mesh.geometry.groups.filter(g=>g.materialIndex===0))for(let k=group.start;k<group.start+group.count;k++){
    const v=mesh.geometry.index?mesh.geometry.index.getX(k):k,j=v*2;
    if(Math.abs(binding.uv[j]-f.folder.innerUV[0])<1e-7&&Math.abs(binding.uv[j+1]-f.folder.innerUV[1])<1e-7)continue;
    assert.ok(Math.abs(a[0]+uv[j]*(a[2]-a[0])-(g[0]+binding.uv[j]*(g[2]-g[0])))<1e-4);
    assert.ok(Math.abs(a[1]+(1-uv[j+1])*(a[3]-a[1])-(g[1]+(1-binding.uv[j+1])*(g[3]-g[1])))<1e-4);
   }
  }
  for(const [id,x] of [['side-left',10],['front',30]])assert.deepEqual(pixel(manager.entries.get(id).baked,x,6),[18,52,86]);
  assert.equal(JSON.stringify(input),source);await manager.request(new Map());
  f.meshes.forEach((m,i)=>assert.deepEqual(m.geometry.attributes.uv.array,uvs[i]));assert.equal(manager.resources().length,0);
 }finally{manager.dispose();f.dispose();}
}));

test('预算或 GPU 不能满足旧采样下限时保留全局图集，不分配更低清的局部图集',()=>{
 const parts=[{id:'a',sbb:[0,0,60,80],bleed:3},{id:'b',sbb:[70,0,130,80],bleed:3}],demands=new Map(parts.map(p=>[p.id,{hits:1,pixelsPerMm:1}]));
 const one=partTextureSize(parts[0].sbb,3,1024),budget=one.w*one.h;
 const plan=partTexturePlan(parts,demands,4096,budget,8);assert.equal(plan.size,1);assert.equal(plan.get('a'),1024);
 assert.equal(partTexturePlan(parts,demands,512,10000000,8).size,0);
 assert.equal(partTexturePlan(parts,demands,4096,budget-1,8).size,0);
});

test('旧工程未知面 ID 保持全局不裁切语义，不能被新增采样面捕获或遗漏',async()=>withCanvas(async()=>{
 for(const panelId of ['legacy-front-id','top-side-left']){
  const f=setup(),input={...inputFor(f),layers:[{id:1,panelId,kind:'shape',visible:true,finish:'none',color:'#ff0000',x:5,y:-8,w:40,h:45}]},manager=managerFor(f,input),globalBake=bakeAtlas(input);
  const pixel=(b,x,y)=>Array.from(b.colorC.getContext('2d').getImageData(Math.round((x-b.atlasSbb[0])*b.S),Math.round((y-b.atlasSbb[1])*b.S),1,1).data);
  try{
   await manager.request(new Map([['front',1024],['side-left',1024],['top-side-left',1024]]));
   for(const [id,x,y] of [['front',35,25],['side-left',10,25],['top-side-left',10,-5]])assert.deepEqual(pixel(manager.entries.get(id).baked,x,y),pixel(globalBake,x,y));
  }finally{manager.dispose();f.dispose();}
 }
}));

function engineFor(s,fiber){
 const g=geomOf(s,s.t),e=Object.create(BoxEngine.prototype);
 Object.assign(e,{T,ready:true,props:{tpl:s.tpl,l:s.L,w:s.W,h:s.H,t:s.t,glue:s.glue,parameterValues:s.parameterValues,panels:g.panels,sourceGeometry:g,sbb:g.sbb,layers:[],materialParameters:fiber?{paperOptics3d:'fiber'}:{},grainStrength:0},motionRoot:new T.Group(),faceMat:new T.MeshPhysicalMaterial(),coreMat:new T.MeshStandardMaterial(),renderer:{capabilities:{maxTextureSize:4096},domElement:{dataset:{}}},applyFlags(){},schedulePartTextures(){},applyFold(){},frame(){}});
 return e;
}
function disposeEngine(e){clearTimeout(e._bt);e.partTextures?.dispose();e.boxRoot?.traverse(m=>m.geometry?.dispose());disposeTextures(e._tex);e.faceMat.dispose();e.coreMat.dispose();}
test('正式引擎仅显式 fiber 管盒启用十三分件，并保留完整原全局采样及退出回收',async()=>withCanvas(async()=>{
 for(const tpl of ['rte','ste','carton-rte-window','carton-ste-window']){
  const e=engineFor({...cases[0],tpl},true);
  try{e.rebake();assert.equal(e.baked.S,8);assert.equal(e.partTextures.entries.size,13);assert.equal(e.partTextures.minimumPixelsPerMm,8);assert.equal(e.props.panels.length,6);
   const old=e.partTextures;e.props={...e.props,materialParameters:{}};e.rebake();assert.equal(e.partTextures,null);assert.equal(old.disposed,true);assert.equal(e.baked.S,8);
  }finally{disposeEngine(e);}
 }
}));

test('同尺寸的权威填充来源变化会失效重建，仅对象包装变化不会',async t=>withCanvas(async()=>{
 t.mock.timers.enable({apis:['setTimeout']});const e=engineFor(cases[0],true);let builds=0,bakes=0;
 const build=e.build.bind(e),rebake=e.rebake.bind(e);
 e.build=()=>{builds++;build();};e.rebake=force=>{bakes++;rebake(force);};
 try{e.rebake();builds=bakes=0;
  e.update({...e.props,sourceGeometry:structuredClone(e.props.sourceGeometry)});t.mock.timers.tick(151);assert.equal(builds,0);
  const next=structuredClone(e.props.sourceGeometry);next.fills[4][0][0]+=.25;e.update({...e.props,sourceGeometry:next});e.update({...e.props,bakeKey:"new-art"});t.mock.timers.tick(151);assert.equal(builds,1);assert.equal(bakes,1);
  e.props.materialParameters={};const legacy=structuredClone(next);legacy.fills[4][0][0]+=.25;e.update({...e.props,sourceGeometry:legacy});t.mock.timers.tick(151);assert.equal(builds,1);
 }finally{disposeEngine(e);t.mock.timers.reset();}
}));

test('关闭 fiber 期间的来源变化，在重新开启时重建来源而不沿用过期翼片',async()=>withCanvas(async()=>{
 const e=engineFor(cases[0],false);
 try{
  e.rebake();const g=structuredClone(e.props.sourceGeometry),wing=e.pieces[0].samplingPanels.find(p=>p.panelId==='top-side-left');g.fills.push(structuredClone(g.fills[wing.source.index]));
  e.update({...e.props,sourceGeometry:g});
  e.update({...e.props,materialParameters:{paperOptics3d:'fiber'},bakeKey:'fiber'});
  await new Promise(resolve=>setTimeout(resolve,180));
  assert.equal(e.partTextures.entries.size,12);assert.deepEqual([...e.partTextures.missingPanelIds],['top-side-left']);assert.equal(e.pieces[0].samplingPanels.length,6);
 }finally{disposeEngine(e);}
}));

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import * as THREE from 'three';
import {composeDisplay,resolveDisplay,displayResult} from '../server/agent/showroom.mjs';
import {createAgentClient} from '../server/agent-client.mjs';
import {preparePlan} from '../server/agent-plans.mjs';
import {buildDesign,createDesign,editDesign} from '../src/agent/design.js';
import {fitProductCamera,productViews,setProductView} from '../src/render3d/productCamera.js';
import {rigToStorePatch,storeToRig} from '../src/render3d/rig.js';
import {loadLayerFonts} from '../src/design/layerFonts.js';

const strip={intensity:2.3,position:[-195,229,95],target:[0,32,0],areaWidth:64,areaHeight:230,roll:17};
const flag={azimuth:86,elevation:15,w:12,h:42,distance:47,energy:0,tint:'#000000'};
const lightStudy={key:{azimuth:115,elevation:51,distance:180,color:'#ffeedb'},areas:[strip],softboxes:[flag],exposure:1.13,softness:28,environmentIntensity:.4,rotation:-23};

test('同一灯光参数写入 scene，保持工艺、图层、旧场景和预设不变',()=>{
  const old=createDesign({name:'棚拍',tpl:'ste',scenePresetId:'daybreak'}),source=structuredClone(old);
  const project=editDesign(old,{lighting:lightStudy,background:'#124455'});
  const rig=project.scene;
  assert.deepEqual(old,source);
  for(const key of ['box','appearance','design'])assert.deepEqual(project[key],source[key]);
  assert.equal(rig.id,'');
  assert.equal(rig.environment.backgroundColor,'#124455');
  assert.equal(rig.environment.background,'color');
  assert.equal(rig.environment.rotation,-23);
  assert.equal(rig.environment.intensity,.4);
  assert.equal(rig.shadow.softness,28);
  assert.equal(rig.tone.exposure,1.13);
  assert.deepEqual(rig.environment.dome.softboxes,[flag]);
  const key=rig.lights.find(l=>l.shadow);
  assert.equal(key.azimuth,115);
  assert.equal(key.intensity,old.scene.lights.find(l=>l.shadow).intensity);
  assert.deepEqual(rig.lights.filter(l=>l.type==='area').map(l=>l.position),[strip.position]);
  // Undo serializes the previous scene through the UI store, redo the new one.
  for(const scene of [old.scene,rig,{...rig,name:'海边晨雾'}])assert.deepEqual(storeToRig(rigToStorePatch(scene)),scene);
  assert.deepEqual(createDesign({name:'好',tpl:'ste',scenePresetId:'daybreak'}).scene,old.scene);
  assert.deepEqual(editDesign(project,{lighting:{areas:[]}}).scene.lights,rig.lights.filter(l=>l.type!=='area'));
  assert.throws(()=>editDesign(old,{scenePresetId:'neutral-proof',lighting:{softboxes:[flag]}}),/procedural/);
});

test('组合预检草稿和保存工程，差异含图层与尺寸，既不应用也不接受修订漂移',async t=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'box3d-shelf-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const agent=createAgentClient({directory,origin:'http://127.0.0.1:0'});
  const data={tpl:'ste',name:'A',layers:[{kind:'shape',x:60,y:25,w:10,h:11,color:'#111111'}]};
  const draft=await preparePlan(agent,{action:'create',...data});
  const a={planId:draft.planId,digest:draft.digest};
  const saved=createDesign({...data,box:{H:135},layers:[{...data.layers[0],color:'#444444',finish:'uv'}]});
  const id=saved.meta.id,raw=JSON.stringify(saved),revision=createHash('sha256').update(raw).digest('hex');
  const file=path.join(directory,'projects',id+'.json');
  await fs.mkdir(path.dirname(file));await fs.writeFile(file,raw);
  const input={items:[a,{id,revision}],gapMm:0};
  const {items,openUrl,displayId}=await composeDisplay(agent,input);
  assert.ok(openUrl.endsWith('?display='+displayId));
  assert.deepEqual(items[1].comparedToFirst.updatedLayers,[1]);
  assert.ok(items[1].comparedToFirst.layerChanges[0].fields.includes('color'));
  assert.ok(items[1].comparedToFirst.boxChanges.includes('H'));
  const {recipe,files}=await displayResult(directory,displayId);
  assert.deepEqual(files,[]);
  assert.deepEqual(recipe,input);
  const hero={...input,lighting:lightStudy,view:'hero',aspect:'2:3',scenePresetId:'daybreak',render:'cycles',background:'#b6bfb7'};
  for(const patch of [{power:1},{softboxes:[{...flag,distance:60}]},{areas:[{...strip,areaWidth:301}]},{areas:[{...strip,target:strip.position}]},{softboxes:[{...flag,energy:-.01}]},{key:{intensity:4.1}},{exposure:.1}])
    await assert.rejects(composeDisplay(agent,{...hero,lighting:patch}));
  const lit=await resolveDisplay(directory,hero);
  assert.equal(lit.scene.tone.exposure,lightStudy.exposure);
  assert.deepEqual(lit.scene.environment.dome.softboxes,[flag]);
  assert.deepEqual(lit.projects[1].scene,saved.scene);
  const composed=await composeDisplay(agent,hero);
  assert.deepEqual((await displayResult(directory,composed.displayId)).recipe,hero);
  const custom={...hero,view:{azimuth:-33,elevation:46,fill:.84,ortho:true}};
  const {displayId:customId}=await composeDisplay(agent,custom);
  assert.deepEqual((await displayResult(directory,customId)).recipe,custom);
  for(const patch of [{fill:0},{fill:3},{elevation:91},{azimuth:-181},{pitch:35},{ortho:'true'}])
    await assert.rejects(composeDisplay(agent,{...hero,view:{...custom.view,...patch}}));
  await assert.rejects(composeDisplay(agent,{...hero,render:'remote'}));
  await assert.rejects(composeDisplay(agent,{...hero,aspect:'1:0'}));
  assert.equal((await resolveDisplay(directory,recipe)).projects.length,2);
  assert.deepEqual(await fs.readdir(path.dirname(file)),[id+'.json']);
  assert.equal(await fs.readFile(file,'utf8'),raw);
  for(const item of [{...a,id},{id},{...a,digest:'f'.repeat(64)},{...a,another:true}])
    await assert.rejects(resolveDisplay(directory,{items:[item]}));
  await fs.writeFile(file,raw+' ');
  await assert.rejects(resolveDisplay(directory,recipe),/改稿/);
});

test('系列镜头覆盖投影八角，含窄屏长排与低矮横盒',()=>{
  for(const [w,h,d] of [[260,120,42],[54,161,30],[180,40,120]])for(const aspect of [.6,2.2])for(const p of [
    ...Object.values(productViews),{azimuth:-36,elevation:52,fill:.88},{azimuth:160,elevation:-45,ortho:true,fill:.61}
  ]){
    const root=new THREE.Mesh(new THREE.BoxGeometry(w,h,d));
    root.position.set(45,-13,76);
    const camera=p.ortho?new THREE.OrthographicCamera():new THREE.PerspectiveCamera(35,1,.1,9000);
    camera.far=9000;
    fitProductCamera(root,camera,aspect,p);
    let span=0;
    for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]){
      const pt=new THREE.Vector3(x*w/2,y*h/2,z*d/2).add(root.position).project(camera);
      assert.ok(Math.abs(pt.z)<1);
      span=Math.max(span,Math.abs(pt.x),Math.abs(pt.y));
    }
    assert.ok(Math.abs(span-(p.fill??.78))<1e-5, String(span));
    root.geometry.dispose();root.material.dispose();
  }
});

test('陈列适配保留手动视向，移除平移和缩放后全部盒子入框',()=>{
  const boxRoot=new THREE.Mesh(new THREE.BoxGeometry(317,110,52));
  const target=new THREE.Vector3(20,-13,8);
  const camera=new THREE.PerspectiveCamera(27,1,.1,9000);
  camera.position.set(-33,180,263);
  camera.zoom=1.7;
  const direction=camera.position.clone().sub(target).normalize();
  const controls={target,enableDamping:true,update(){}};
  setProductView({camera,boxRoot,controls,el:{clientWidth:960,clientHeight:736},
    switchCamera:type=>assert.equal(type,'perspective'),requestRender(){}},'fit');
  assert.equal(camera.zoom,1);
  assert.equal(target.length(),0);
  assert.ok(controls.enableDamping);
  assert.ok(direction.distanceTo(camera.position.clone().normalize())<1e-8);
  for(const x of [-158.5,158.5])for(const y of [-55,55])for(const z of [-26,26]){
    const p=new THREE.Vector3(x,y,z).project(camera);
    assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<.781);
  }
  setProductView({camera,boxRoot,controls,el:{clientWidth:960,clientHeight:736},
    switchCamera:type=>assert.equal(type,'perspective'),requestRender(){}},{azimuth:-90,elevation:45,fill:.71});
  assert.ok(camera.position.clone().normalize().distanceTo(new THREE.Vector3(-1,1,0).normalize())<1e-8);
  boxRoot.geometry.dispose();boxRoot.material.dispose();
});

test('竖版机位与正交图按目标像素取景，和横向屏幕解耦',()=>{
  const boxRoot=new THREE.Mesh(new THREE.BoxGeometry(56,155,36));
  const engine={boxRoot,el:{clientWidth:1217,clientHeight:750},props:{photoFrame:[1280,1920]},
    controls:{target:new THREE.Vector3(),update(){}},switchCamera(){},requestRender(){}};
  engine.camera=new THREE.PerspectiveCamera(32);
  setProductView(engine,'angle');
  assert.equal(engine.camera.aspect,2/3);
  engine.camera=new THREE.OrthographicCamera();
  setProductView(engine,'shelf');
  const {left,right,top,bottom}=engine.camera;
  assert.ok(Math.abs((right-left)/(top-bottom)-2/3)<1e-9);
  boxRoot.geometry.dispose();boxRoot.material.dispose();
});

test('字体已就绪也要请求图层使用的字形和字重',async()=>{
  const calls=[];
  await loadLayerFonts([{kind:'text',content:'岚汀',font:'Noto Serif SC',weight:700},
    {kind:'text',content:'TEA'},{kind:'text',content:'隐藏字',visible:false},{kind:'image'}],
    {status:'loaded',load:(...args)=>calls.push(args)});
  assert.deepEqual(calls,[['700 16px "Noto Serif SC"','岚汀'],['400 16px "Noto Sans SC"','TEA']]);
});

test('开合是单项观察角度，同一份草稿可并列两态，拒绝超界与未成型',async t=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'box3d-pose-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const agent=createAgentClient({directory,origin:'http://127.0.0.1:0'});
  for(const tpl of ['drawer','lidbase','ste']){
    const {planId,digest}=await preparePlan(agent,{action:'create',tpl,name:tpl});
    const items=[0,100].map(opening=>({planId,digest,opening}));
    if(tpl==='ste'){
      await assert.rejects(composeDisplay(agent,{items}),/不支持开合/);
      continue;
    }
    const {displayId}=await composeDisplay(agent,{items});
    const {recipe}=await displayResult(directory,displayId);
    assert.deepEqual(recipe.items,items);
    const {projects:[a,b]}=await resolveDisplay(directory,recipe);
    assert.deepEqual(a,b);
    assert.ok(!('opening' in a.box));
    await assert.rejects(composeDisplay(agent,{items,fold:95}),/成型/);
    for(const opening of [-1,101,'90'])await assert.rejects(composeDisplay(agent,{items:[{planId,digest,opening}]}));
  }
});

test('精装陈列明确仅供校对，扇匣尺寸仅列直径和单半托深，并区分板芯及外裱成品',async t=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'shelf-size-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  await fs.mkdir(path.join(directory,'projects'));
  const docs=[buildDesign({tpl:'custom-moon-fan',name:'原稿'}),buildDesign({tpl:'custom-moon-fan',name:'成品口径'}),createDesign({tpl:'ste',name:'普通彩盒'})];
  delete docs[0].box.parameterValues.moonFanDimensionMode;
  const refs=await Promise.all(docs.map(async doc=>{
    const raw=JSON.stringify(doc),id=doc.meta.id;
    await fs.writeFile(path.join(directory,'projects',id+'.json'),raw);
    return {id,revision:createHash('sha256').update(raw).digest('hex')};
  }));
  const {items}=await composeDisplay({directory,origin:'http://127.0.0.1'},{items:refs});
  for(const item of items.slice(0,2)){
    assert.deepEqual(item.dimensionsMm,[320,44]);
    assert.deepEqual(item.dimensionAxes,['diameter','halfDepth']);
    assert.equal(item.proofOnly,true);
    assert.equal(item.productionAllowed,false);
    assert.match(item.label,/直径 320 mm · 单半托深 44 mm/);
  }
  assert.deepEqual(items.slice(0,2).map(item=>item.dimensionBasis),['board','wrapped']);
  assert.match(items[0].label,/灰板/);
  assert.match(items[1].label,/含裱纸/);
  const {L,W,H}=docs[2].box;
  assert.deepEqual(items[2].dimensionsMm,[L,W,H]);
  assert.equal(items[2].proofOnly,undefined);
});

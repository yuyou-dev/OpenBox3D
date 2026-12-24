import test from 'node:test';
import assert from 'node:assert/strict';
import {ASSORTMENT,CANDIDATES,featuredIds,primaryTemplate,selectionStatus,recommendStyles} from '../src/catalog/assortment.js';
import {filterBoxCatalog} from '../src/catalog/filter.js';
import {tuckEndCount,EXPANSION_ENTRIES} from '../src/dieline/expansionRegistry.js';
import {BOX_CATALOG} from '../src/catalog/boxCatalog.js';
import {defaultParameterValuesOf} from '../src/dieline/parameterSpecs.js';
import {changeTemplate} from '../src/dieline/templateChange.js';
import {catalog,createDesign,editDesign,geometryOf,preflightOfProject} from '../src/agent/design.js';
import {projectStateOf,makeProject} from '../src/projects/projects.js';
import {structureParameterPatch} from '../src/dieline/parameterChanges.js';

const newBox=(tpl,options={})=>createDesign({tpl,name:tpl,...options});
const dims=b=>[b.L,b.W,b.H];
const stateOf=p=>({...p.box,...p.design});

test('插口数量随登记母型，候选与其他变体不依赖精选名单',()=>{
  for (const [tpl,count] of [['ste',2],['carton-rte-window',2],['lock-bottom',1],['carton-auto-window',1],['drawer',0]]) {
    assert.equal(tuckEndCount(tpl),count);
  }
  const candidate={id:'test-carton',baseTpl:'rte'};
  EXPANSION_ENTRIES.push(candidate);
  try {
    assert.equal(tuckEndCount(candidate.id),2);
    candidate.baseTpl='auto-bottom';
    assert.equal(tuckEndCount(candidate.id),1);
    assert.equal(selectionStatus(candidate.id),'available');
  } finally { EXPANSION_ENTRIES.pop(); }
});

test('精选、搜索、候选与完整旧目录使用同一组身份',()=>{
  const top=catalog({scope:'featured'}),full=catalog(),archive=catalog({scope:'archive'});
  assert.equal(primaryTemplate,'ste');
  assert.deepEqual(top.entries.map(g=>g.name),ASSORTMENT.map(g=>g.name));
  const ui=filterBoxCatalog(BOX_CATALOG,{tab:'simple'});
  assert.deepEqual(ui.flatMap(g=>g.variants.map(v=>v.tpl)),featuredIds);
  assert.equal(new Set(featuredIds).size,featuredIds.length);
  assert.equal(full.templates.length,archive.templates.length+featuredIds.length);
  assert.ok(JSON.stringify(top).length<JSON.stringify(full).length/5);
  for(const tpl of featuredIds) {
    const [hit]=filterBoxCatalog(BOX_CATALOG,{tab:'simple',query:tpl});
    assert.deepEqual(hit.variants.map(v=>v.tpl),[tpl]);
    assert.equal(selectionStatus(tpl),'featured');
  }
  for(const tpl of CANDIDATES) {
    assert.equal(selectionStatus(tpl),'candidate');
    assert.ok(archive.templates.find(t=>t.id===tpl));
    assert.equal(catalog({tpl,box:{}}).delivery.review,true);
    assert.deepEqual(recommendStyles({printerTemplates:[tpl]}).matches,[]);
  }
  assert.equal(catalog({tpl:'carton-seal-end',box:{}}).delivery.pressEligible,false);
});

test('实装和设备约束优先，未知承载、尺寸超域和复杂品回退人工核样',()=>{
  const fit={use:'香氛',packing:'tuck',productMm:[45,30,135],printerTemplates:['rte'],weightG:30,maxSupportedG:100};
  const hit=catalog({scope:'featured',needs:fit}).matches[0];
  assert.deepEqual(hit.variants.map(v=>v.tpl),['rte']);
  assert.deepEqual(hit.styles.map(s=>s.id),['tall']);
  for(const patch of [{window:true},{requiresLoadTest:true},{productMm:[1,1,300]},{weightG:150},{use:'精装专用内托'}]) {
    const out=recommendStyles({...fit,...patch});
    assert.deepEqual(out.matches,[]);
    assert.equal(out.alternative.tpl,primaryTemplate);
    assert.ok(out.designerBrief);
  }
  assert.match(recommendStyles({...fit,maxSupportedG:undefined}).question,/承载/);
  assert.match(recommendStyles({packing:'wrap'}).question,/外尺寸/);
});

test('新建比例不改旧工程参数和明确指定的尺寸',async()=>{
  for(const [tpl,values] of Object.entries({'open-sleeve':[160,100,38],drawer:[180,100,40],lidbase:[180,120,45]})) {
    assert.deepEqual(dims(newBox(tpl).box),values);
    const legacy=defaultParameterValuesOf(tpl);
    const file=newBox(tpl,{box:legacy});
    const state=await projectStateOf(JSON.parse(JSON.stringify(file)));
    assert.deepEqual(dims(state),dims(legacy));
    assert.deepEqual(makeProject(state,file.meta).box,file.box);
  }
});

test('腰封实测支撑与糊口约束随工程重开，编辑不可静默越界',async()=>{
  const tpl='open-sleeve',opts={styleId:'band',supportMm:[160,99,37]};
  assert.throws(()=>newBox(tpl,{styleId:'band'}),/支撑物/);
  assert.throws(()=>newBox(tpl,{...opts,supportMm:[52,99,37]}),/轴向长度/);
  assert.throws(()=>newBox(tpl,{...opts,supportMm:[160,100,37]}),/余量/);
  assert.throws(()=>newBox(tpl,{...opts,supportMm:[160,15,37],box:{W:17,glue:18}}),/糊口/);
  const p=newBox(tpl,opts);
  const reopened=await projectStateOf(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(reopened.sleeveFit,opts);
  assert.match(structureParameterPatch(reopened,{W:99},.5).parameterError,/余量/);
  assert.throws(()=>editDesign(p,{box:{H:37}}),/余量/);
  assert.equal(editDesign(p,{box:{W:101}}).box.sleeveFit.styleId,'band');
  assert.equal(editDesign(p,{tpl:'ste'}).box.sleeveFit,undefined);
});

test('同族沿用尺寸，真实开孔冲突关联图层，锁定坐标不动，改款单次撤销', async()=>{
  globalThis.location={search:''};
  const {store}=await import('../src/state/store.js');
  const p=newBox('ste',{box:{L:88,H:130},layers:[
    {kind:'shape',x:79,y:60,w:10,h:10,panelId:'front',locked:true},
    {kind:'shape',x:45,y:5,w:12,h:9,panelId:'front'}
  ]});
  const alt=editDesign(p,{tpl:'carton-rte-window'});
  assert.deepEqual(dims(alt.box),dims(p.box));
  assert.ok(geometryOf(alt).holes.length);
  assert.ok(preflightOfProject(alt).warnings.some(w=>w.code==='WINDOW_CLEARANCE'));
  assert.deepEqual(alt.design.layers[0],p.design.layers[0]);
  const state=stateOf(p);
  const resized=changeTemplate(state,'ste','tall');
  assert.notEqual(resized.layers[1].w,state.layers[1].w);
  assert.deepEqual(resized.layers[0],state.layers[0]);
  assert.throws(()=>changeTemplate(state,'lidbase'),/锁定图层/);
  store.reset(state);
  store.set({...resized.box,layers:resized.layers});
  assert.deepEqual(store.histDepth(),[1,0]);
  store.undo();assert.deepEqual(dims(store.get()),dims(p.box));
  assert.deepEqual(store.get().layers,p.design.layers);
  store.redo();assert.deepEqual(dims(store.get()),dims(resized.box));
  assert.deepEqual(store.get().layers,resized.layers);
});

test('新建插口款式给两组防尘翼留出纸厚，旧工程按原坐标重开',async()=>{
  const cartons=ASSORTMENT.find(g=>g.packing==='tuck');
  for(const {tpl} of cartons.variants)for(const {id:styleId} of cartons.styles){
    const plan=newBox(tpl,{styleId});
    const dust=preflightOfProject(plan).warnings.filter(w=>w.message.includes('防尘翼深度'));
    assert.deepEqual(dust,[],tpl+'/'+styleId);
  }
  const original=newBox('rte',{box:{L:54,W:36,H:155},layers:[
    {kind:'text',panelId:'top',content:'SILVA',x:155,y:-9,size:4,rot:0}
  ]});
  const state=await projectStateOf(JSON.parse(JSON.stringify(original)));
  assert.deepEqual(dims(state),[54,36,155]);
  const reopened=makeProject(state,original.meta);
  assert.deepEqual(reopened.design.layers,original.design.layers);
  assert.ok(preflightOfProject(reopened).warnings.some(w=>w.message.includes('防尘翼深度')));
});

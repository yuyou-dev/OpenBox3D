import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {geomOf} from '../src/dieline/geom.js';
import {rigidPartGeometry,rigidWrapPoint,rigidManufacturingView} from '../src/dieline/rigidProduction.js';
import {previewKeysOf} from '../src/dieline/previewParameters.js';
import {Folder,makePieces} from '../src/render3d/fold.js';
import {groundVisibleObject} from '../src/render3d/rigidInteriors.js';
import {rigidProductionManifest,outlinedFoilSVG,exportRigidProduction} from '../src/export/rigidProduction.js';
import {pageBoxes} from '../src/export/pdf.js';
import {blankSource,sourceKey} from '../vendor/card-layout/v1/src/layout/index.mjs';
import {exportDXF} from '../src/export/dxf.js';
import {getOutputSink,setOutputSink} from '../src/export/download.js';
const s={tpl:'rigid-lid-base',L:211.7,W:206.7,H:47,glue:48,bleed:3,parameterValues:{rigidProduction:1,wrapTurnIn:20}},t=2.5;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} != ${b}`);

test('实样名义 222.5×217.5 / 50.5 / 20 对应 363.5×358.5 毛坯，旧灰板不改',()=>{
  const legacy=geomOf({...s,parameterValues:{}},t),g=geomOf(s,t),p=g.rigidProduction.parts.find(p=>p.id==='lid-wrap');
  assert.equal(legacy.panels.length,10);assert.deepEqual(g.panels.slice(0,10),legacy.panels);
  assert.deepEqual([p.faceW,p.faceH,p.side,p.turn,p.w,p.h],[222.5,217.5,50.5,20,363.5,358.5]);
  assert.equal(g.panels.length,21);assert.equal(rigidManufacturingView(g,'board').panels.length,17);assert.equal(rigidManufacturingView(g,'paper').panels.length,4);
  const single=rigidPartGeometry(g,p),boxes=pageBoxes(s,single);
  near(boxes.Wmm,369.5);near(boxes.Hmm,364.5);assert.equal(single.creaseN,0);
});
test('纸面坐标保持毫米尺度，四侧接缝连续且没有镜像',()=>{
  const p=geomOf(s,t).rigidProduction.parts[0],origin=[p.x+p.margin,p.y+p.margin];
  const cases=[[[0,212.5,t],'top',[2.5,2.5]],[[-t,212.5,t],'xmin',[0,2.5]],[[217.5+t,212.5,t],'xmax',[222.5,2.5]],[[0,212.5+t,t],'far',[2.5,0]],[[0,-t,t],'near',[2.5,217.5]],[[0,212.5+t,-48],'far',[2.5,-50.5]]];
  for(const [point,edge,expected] of cases)rigidWrapPoint(p,t,point,edge).forEach((n,i)=>near(n-origin[i],expected[i]));
});
test('内托三格净宽/深闭合，板件不超盒腔；非法高度拒绝',()=>{
  const g=geomOf(s,t),i=g.rigidProduction.insert;
  near(i.w+2*i.x,s.L);near(i.d+2*i.y,s.W);near(i.left+i.right+3*i.t,i.w);near(i.top+i.bottom+3*i.t,i.d);
  assert.ok(i.h<s.H);assert.equal(g.rigidProduction.parts.filter(p=>p.kind==='insert').length,7);
  assert.throws(()=>geomOf({...s,parameterValues:{...s.parameterValues,insertHeight:48}},t),/内托总高/);
});
test('开合不改刀版；内贴和七块内托随装配，成品始终接触地面',()=>{
  const g=geomOf(s,t),pieces=makePieces(s.tpl,s.L,s.W,s.H,t,s.glue,s.parameterValues,g),folder=new Folder(T,g.sbb),face=new T.MeshPhysicalMaterial(),core=new T.MeshStandardMaterial();
  folder._dims={...s,t};const root=folder.build(pieces,t,face,core);
  try{
    for(const open of [0,100]){
      pieces.forEach(p=>p.lidOpen=open);folder.applyFold(pieces,100);groundVisibleObject(T,root);
      const bounds=new T.Box3();let inserts=0,liners=0;
      root.traverseVisible(o=>{if(o.isMesh){o.geometry.computeBoundingBox();bounds.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));if(o.userData.accessory==='rigid-insert')inserts++;if(o.userData.accessory==='rigid-liner')liners++;assert.equal(o.receiveShadow,true);}});
      near(bounds.min.y,0);assert.equal(inserts,7);assert.equal(liners,2);
    }
    assert.equal(geomOf({...s,parameterValues:{...s.parameterValues,lidOpen:100}},t),g);
    assert.equal(previewKeysOf(s.tpl,s.parameterValues).parameterKey,previewKeysOf(s.tpl,{...s.parameterValues,lidOpen:100}).parameterKey);
  }finally{root.traverse(o=>o.geometry?.dispose());face.dispose();core.dispose();}
});
test('分件只接收自身图稿，清单保留推定来源；非矢量图层不冒充转曲',()=>{
  const g=geomOf(s,t),part=g.rigidProduction.parts[0],state={...s,layers:[{id:1,panelId:'lid-wrap',finish:'none'},{id:2,panelId:'lid-liner',finish:'foil'}]};
  assert.deepEqual(rigidPartState(state,part).layers.map(l=>l.id),[1]);
  const manifest=rigidProductionManifest(state,g);assert.equal(manifest.productionStatus,'DRAFT_UNVERIFIED');assert.equal(manifest.parts.find(p=>p.id==='lid-liner').dimensionStatus,'assumed');
  assert.equal(outlinedFoilSVG({...state,layers:[{kind:'image',visible:true,finish:'foil'}]},part),null);
});
test('转曲烫金保留路径、单位与旋转，嵌套 SVG 不二次放大 mm',()=>{
  const source=blankSource(),layout={source,snapshot:{schemaVersion:1,sourceKey:sourceKey(source),viewBox:[0,0,90,120],elements:[{tag:'path',attrs:{d:'M2 3H20V30Z',fill:'#ddaa55'},children:[]}],diagnostics:{overflow:[]}}};
  const part=geomOf(s,t).rigidProduction.parts[0],svg=outlinedFoilSVG({...s,layers:[{id:7,kind:'layout',layout,visible:true,finish:'foil',maskMode:'alpha',x:part.x+10,y:part.y+20,w:40,h:60,rot:15}]},part);
  assert.match(svg,/width="369.5mm" height="364.5mm"/);assert.match(svg,/translate\(13 23\)/);assert.match(svg,/width="40" height="60"/);assert.doesNotMatch(svg,/40mm|60mm|#ddaa55|<image/);assert.match(svg,/d="M2 3H20V30Z" fill="#000000"/);
});
test('裱纸烫金矢量转黑不扩大覆盖，含透明填充、描边和填充透明度',async()=>{
  const {default:sharp}=await import('sharp');
  const source=blankSource(),part=geomOf(s,t).rigidProduction.parts[0];
  for(const [paint,expected] of [[{fill:'#cc174a'},255],[{fill:'#cc174a80'},128],[{fill:'#cc174a00'},0],[{fill:'none',stroke:'#c128','stroke-width':'8'},136],[{fill:'#c128','fill-opacity':'0.5'},68]]){
    const path={tag:'path',attrs:{d:'M20 20H70V100H20Z',...paint},children:[]};
    const layout={source,snapshot:{schemaVersion:1,sourceKey:sourceKey(source),viewBox:[0,0,90,120],elements:[path],diagnostics:{overflow:[]}}};
    const before=structuredClone(layout);
    const svg=outlinedFoilSVG({...s,layers:[{id:4,kind:'layout',layout,visible:true,finish:'foil',x:part.x+10,y:part.y+20,w:90,h:120}]},part);
    const alpha=await sharp(Buffer.from(svg)).ensureAlpha().extractChannel(3).raw().toBuffer();
    assert.equal(alpha.reduce((a,b)=>Math.max(a,b),0),expected,JSON.stringify(paint));
    assert.deepEqual(layout,before);
  }
});
test('实际 DXF 写出 17 块板共 68 条边，不混入四张纸的填充或刀线',async()=>{
  const previous=getOutputSink();let blob;
  try{setOutputSink(b=>{blob=b;});const result=exportDXF(s,{t});assert.equal(result.lineN,68);assert.equal(result.arcN,0);const text=await blob.text();assert.equal((text.match(/\nLINE\n/g)||[]).length,68);assert.doesNotMatch(text,/\n638.2\n/);}
  finally{setOutputSink(previous);}
});

import {createCanvas} from '@napi-rs/canvas';
import {paperCopyDefaults,rigidPartState,rigidPaperIssue,rigidBleedNotes,paperTargets,paperCopy,addToPaper} from '../src/design/rigidPaper.js';
import {heroPanelOf} from '../src/dieline/hero.js';
import {structureParameterPatch} from '../src/dieline/parameterChanges.js';
import {placeLayer} from '../src/design/panelPlacement.js';
import {frameOf,localPoint} from '../src/design/panelSpace.js';
import {exportPDF} from '../src/export/pdf.js';
import {exportSeparations} from '../src/export/separations.js';
import {printPlanOf} from '../src/export/printPlan.js';
const shallow={...s,L:96,W:62,H:22,glue:18,parameterValues:{...paperCopyDefaults},layers:[]};
const oldState=()=>{
  const state={...shallow,parameterValues:{}};
  const g=geomOf(state,t);
  state.layers=g.panels.map((p,index)=>placeLayer({id:index+1,kind:'shape',color:index<5?'#00675F':'#153881',
    placement:{panelId:p.panelId,widthRatio:1,heightRatio:1}},g));
  return state;
};

test('浅盒仅两张整纸，独立内贴及内托的八种组合都与三维清单相符',()=>{
  for(const lidLiner of [0,1])for(const baseLiner of [0,1])for(const rigidInsert of [0,1]){
    const state={...shallow,parameterValues:{...paperCopyDefaults,lidLiner,baseLiner,rigidInsert,insertHeight:15}};
    const g=geomOf(state,t),paper=rigidManufacturingView(g,'paper'),board=rigidManufacturingView(g,'board');
    assert.equal(paper.panels.length,2+lidLiner+baseLiner);
    assert.equal(board.panels.length,10+7*rigidInsert);
    assert.equal(paper.creaseN,0);assert.equal(paper.cutN,paper.panels.length);
    const hero=heroPanelOf(g),wrap=g.rigidProduction.parts[0];
    assert.equal(hero.panelId,'lid-wrap');near(hero.box[2]-hero.box[0],wrap.faceW);near(hero.box[3]-hero.box[1],wrap.faceH);
    const parts=makePieces(state.tpl,state.L,state.W,state.H,t,state.glue,state.parameterValues,g);
    const folder=new Folder(T,g.sbb),material=new T.MeshBasicMaterial();
    folder._dims={...state,t};
    const root=folder.build(parts,t,material,material);
    folder.applyFold(parts,100);
    const extras=new Map();
    root.traverseVisible(m=>{if(['rigid-liner','rigid-insert'].includes(m.userData.accessory))extras.set(m.userData.sourcePanelId,m)});
    assert.deepEqual([...extras.keys()].sort(),g.rigidProduction.parts.filter(p=>p.kind!=='wrap').map(p=>p.id).sort());
    if(rigidInsert)assert.ok(extras.get('insert-front').getWorldPosition(new T.Vector3()).z>extras.get('insert-back').getWorldPosition(new T.Vector3()).z);
    root.traverse(m=>m.geometry?.dispose());material.dispose();
  }
  assert.throws(()=>geomOf({...shallow,parameterValues:{...paperCopyDefaults,rigidInsert:.5}},t),/只接受|整数|步/);
  assert.throws(()=>geomOf({...shallow,parameterValues:{...paperCopyDefaults,rigidInsert:1}},t),/内托总高/);
});

test('正面零度、后墙半周、两侧反向，底盒定位避开盖裙，改尺寸仍跟随对应面',()=>{
  const g=geomOf(shallow,t),targets=paperTargets(g);
  assert.equal(targets.length,12);
  const layers=targets.filter(a=>a.placement.faceId).map(a=>addToPaper({id:a.key,kind:'text',size:3,content:'F↑'},a,g));
  assert.deepEqual(layers.map(l=>l.rot),[0,0,180,90,-90,0,0,180,-90,90]);
  const patch=structureParameterPatch({...shallow,layers},{L:200,W:97,H:45,glue:28},t);
  assert.equal(patch.parameterError,'');
  const next=geomOf({...shallow,...patch},t);
  for(const l of patch.layers){
    const f=next.rigidProduction.faces.find(f=>f.id===l.id),a=frameOf(f);
    const [x,y]=localPoint(a,l.x,l.y-l.size*.345);
    near(x,a.width/2);near(y,(a.height+f.coveredFromTopMm)/2);
    assert.equal(l.panelId,f.panelId);assert.equal(l.rot,a.angle);
  }
  const blocked=structureParameterPatch({...shallow,layers},{glue:40},t);
  assert.match(blocked.parameterError,/遮挡/);
  assert.equal(paperTargets(geomOf({...shallow,glue:40},t)).filter(a=>a.hidden).length,4);
  const old=oldState();
  assert.match(structureParameterPatch(old,{parameterValues:paperCopyDefaults},t).parameterError,/副本/);
  const liner={...shallow,parameterValues:{...paperCopyDefaults,baseLiner:1},layers:[{...layers[0],panelId:'base-liner'}]};
  assert.match(structureParameterPatch(liner,{parameterValues:paperCopyDefaults},t).parameterError,/base-liner/);
});

test('分面转换只在副本上旋转并保留工艺关联，列出遮挡、半周补偿与跨界',()=>{
  const s=oldState(),g=geomOf(s,t);
  const l=placeLayer({id:11,kind:'text',size:4,content:'正面↑',placement:{panelId:'lid-front',angle:180,dxMm:7}},g);
  s.layers.push(l,{...l,id:12,finish:'foil',finishLink:{mode:'artwork',sourceLayerId:11}},
    placeLayer({...l,id:13,placement:{panelId:'base-front',dyMm:-7}},g),
    placeLayer({...l,id:14,placement:{panelId:'lid-right',dxMm:31}},g));
  const original=structuredClone(s),{patch,halfTurns,covered,edgeChecks}=paperCopy(s,t);
  assert.deepEqual(s,original);assert.equal(patch.layers.length,14);
  assert.deepEqual(halfTurns,[11]);assert.deepEqual(covered,[13]);assert.deepEqual(edgeChecks,[14]);
  assert.equal(patch.layers[10].rot,180);assert.equal(patch.layers[10].panelId,'lid-wrap');
  const straight=paperCopy(s,t,{undoHalfTurns:true}).patch;
  for(const i of [10,11])assert.equal(straight.layers[i].rot,0);
  assert.equal(straight.layers[11].finish,'foil');assert.deepEqual(straight.layers[11].placement,straight.layers[10].placement);
  assert.equal(straight.layers[13].rot,-90);
  const next={...s,...patch};
  assert.ok(rigidBleedNotes(next,geomOf(next,t)).every(a=>a.status==='solid-extends-to-bleed'));
  const resized={...next,...structureParameterPatch(next,{bleed:5,W:78},t)};
  assert.ok(rigidBleedNotes(resized,geomOf(resized,t)).every(a=>a.status==='solid-extends-to-bleed'));
  assert.throws(()=>paperCopy({...s,layers:[{...l,scope:'sheet'}]},t),/明确的灰板归属/);
  assert.throws(()=>paperCopy({...s,layers:[{...l,panelId:undefined}]},t),/明确的灰板归属/);
  s.layers[1].color='#000000';
  assert.equal(rigidBleedNotes(paperCopy(s,t).patch,geomOf(next,t)).find(n=>n.id==='base-wrap').status,'check-artwork');
});

test('校对分件实际输出无模切专色、无生产声明，实色覆盖到出血边缘，混入灰板稿时拒绝漏层',async ctx=>{
  const previous=globalThis.document;
  let canvas;
  globalThis.document={createElement:()=>canvas=createCanvas(1,1)};
  ctx.after(()=>{globalThis.document=previous});
  const state={...shallow,...paperCopy(oldState(),t).patch};
  const g=geomOf(state,t),files=[];
  const output=async(blob,name)=>{
    files.push(name);
    if(!name.endsWith('.pdf'))return;
    const pdf=Buffer.from(await blob.arrayBuffer()).toString('latin1');
    assert.match(pdf,/DeviceCMYK/);assert.match(pdf,/DRAFT_UNVERIFIED/);
    assert.doesNotMatch(pdf,/CutContour|Crease|Professional Print|\/Separation/);
    const part=g.rigidProduction.parts.find(p=>name.startsWith(p.id));
    assert.ok(pdf.includes('/TrimBox ['+pageBoxes(state,rigidPartGeometry(g,part)).trim+']'));
    const context=canvas.getContext('2d');
    for(const x of [2,canvas.width-3])for(const y of [2,canvas.height-3]){
      assert.deepEqual([...context.getImageData(x,y,1,1).data].slice(0,3),part.id==='lid-wrap'?[21,56,129]:[0,103,95]);
    }
  };
  assert.equal(printPlanOf(state).dieLines,null);
  await exportRigidProduction(state,{t},'print',{output});
  assert.equal(files.length,5);assert.ok(files.every(name=>name.includes('DRAFT_UNVERIFIED')));
  await assert.rejects(exportPDF(state,{t},'professional',{output}),/精装盒/);
  await assert.rejects(exportSeparations(state,{t},{output}),/工艺分版/);
  for(const extra of [oldState().layers[3],{...state.layers[0],scope:'sheet'}]){
    const mixed={...state,layers:[...state.layers,extra]};
    assert.match(rigidPaperIssue(mixed,g),/漏稿/);
    await assert.rejects(exportRigidProduction(mixed,{t},'print',{output}),/漏稿/);
  }
  assert.equal(files.length,5);
});

test('裱纸工艺按整份配方编号拆版，跨纸件同号，空版与无有效覆盖不能报成功',async ctx=>{
  const {Image}=await import('@napi-rs/canvas');
  const previous=globalThis.document,previousImage=globalThis.Image;
  globalThis.document={createElement:()=>createCanvas(1,1)};
  globalThis.Image=class extends Image{set src(url){fetch(url).then(r=>r.arrayBuffer()).then(bytes=>{super.src=Buffer.from(bytes)}).catch(error=>this.onerror(error))}};
  ctx.after(()=>{globalThis.document=previous;globalThis.Image=previousImage});
  const g=geomOf(shallow,t),[lid,base]=g.rigidProduction.parts;
  const source=blankSource();
  const foil=(id,p,recipe,x)=>({
    id,panelId:p.id,kind:'layout',finish:'foil',maskMode:'alpha',x:p.x+x,y:p.y+30,w:12,h:10,
    finishMaterial:{source:{provider:'test',id:recipe}},
    layout:{source,snapshot:{schemaVersion:1,sourceKey:sourceKey(source),viewBox:[0,0,90,120],diagnostics:{overflow:[]},
      elements:[{tag:'path',attrs:{d:'M'+id+' 1H60V80H1Z',fill:'#aa7722'},children:[]}]}}
  });
  const state={...shallow,layers:[foil(1,lid,'A',20),foil(2,lid,'B',60),foil(3,base,'B',40)]};
  const files=new Map(),output=async(blob,name)=>files.set(name,Buffer.from(await blob.arrayBuffer()).toString('latin1'));
  await assert.rejects(exportRigidProduction(shallow,{t},'foil',{output}),/没有可导出/);
  await assert.rejects(exportRigidProduction({...shallow,layers:[{...state.layers[0],finish:'unknown'}]},{t},'print',{output}),/无法识别/);
  await assert.rejects(exportRigidProduction({...shallow,layers:[foil(4,lid,'A',-30)]},{t},'foil',{output}),/没有可见覆盖/);
  assert.equal(files.size,0);
  assert.equal(outlinedFoilSVG(rigidPartState(state,lid),lid),null);
  await exportRigidProduction(state,{t},'foil',{output});
  assert.equal(files.size,7);
  const manifest=rigidProductionManifest(state,g);
  assert.deepEqual(manifest.parts.map(p=>p.plates.map(q=>q.key)),[['foil_1','foil_2'],['foil_2']]);
  for(const part of manifest.parts)for(const {key,layerIds} of part.plates){
    const file=suffix=>[...files].find(([f])=>f.startsWith(part.id+'_')&&f.endsWith('_'+key+suffix))?.[1];
    const pdf=file('_plate.pdf'),svg=file('-vector.svg');
    assert.match(pdf,/DeviceGray/);assert.match(pdf,/DRAFT_UNVERIFIED/);
    assert.doesNotMatch(pdf,/CutContour|Crease|DeviceCMYK/);
    assert.ok(pdf.includes('/TrimBox ['+pageBoxes(state,rigidPartGeometry(g,part)).trim+']'));
    assert.deepEqual([...svg.matchAll(/d="M(\d) 1H60/g)].map(m=>Number(m[1])),layerIds);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {geomOf} from '../src/dieline/geom.js';
import {rigidPartGeometry,rigidWrapPoint,rigidManufacturingView} from '../src/dieline/rigidProduction.js';
import {previewKeysOf} from '../src/dieline/previewParameters.js';
import {Folder,makePieces} from '../src/render3d/fold.js';
import {groundVisibleObject} from '../src/render3d/rigidInteriors.js';
import {rigidPartState,rigidProductionManifest,outlinedFoilSVG} from '../src/export/rigidProduction.js';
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

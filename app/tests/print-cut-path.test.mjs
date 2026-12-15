import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import {createDesign,geometryOf} from '../src/agent/design.js';
import {preflightSavedProject} from '../server/print/preflight.mjs';
import {bleedCoverage} from '../server/print/bleed-coverage.mjs';

const square=[[0,0],[20,0],[20,20],[0,20]];
const g={panels:[{panelId:'tag',pts:square}],segs:[{t:'cut',pts:square.slice(0,2)}],fills:[square]};
const rect=(x,y,w,h,color='#003546')=>({kind:'shape',panelId:'tag',x,y,w,h,color});
const project=layers=>({box:{bleed:3},design:{layers:layers.map((layer,i)=>({...layer,id:i+1}))}});
const scan=(layers,geometry=g)=>bleedCoverage(project(layers),geometry,os.tmpdir());

test('断在出血带中间、短线和只擦过裁边的图稿都要定位，两端有墨仍不能放行',async()=>{
  const full=rect(0,-3,20,23);
  for(const layers of [[full,rect(0,-1.4,20,.65,'#fff')],[rect(1,0,.55,8)],[rect(0,-.08,15,.22)]]){
    const [gap]=await scan(layers);
    assert.equal(gap.code,'BLEED_CONTENT_GAP');
    assert.equal(gap.layerId,1);
    assert.equal(gap.panelId,'tag');
    assert.ok(gap.repair);
    assert.equal(gap.edge.type,'cut');
    assert.ok(gap.locations.length>0&&gap.locations[0].at[1]===0);
    if(layers.length>1)assert.ok(gap.locations[0].gapAtMm>.7&&gap.locations[0].gapAtMm<1.4);
  }
  for(const layers of [[full],[rect(3,3,14,14)],[full,rect(0,-3,20,6,'#fff')]])
    assert.deepEqual(await scan(layers),[]);
  assert.deepEqual(await scan([rect(0,0,20,20)],{...g,segs:[{t:'crease',pts:square.slice(0,2)}]}),[]);
});

test('纸舌外轮廓、单个圆窗、共享切缝和纸白逐一识别',async()=>{
  const tab=[[2,0],[2,-5],[18,-5],[18,0]];
  const parts={...g,fills:[square,tab],segs:[{t:'cut',pts:tab}]};
  const sheet={...rect(2,-5,16,9),scope:'sheet'};
  assert.ok((await scan([sheet],parts)).some(i=>i.code==='BLEED_CONTENT_GAP'));
  assert.deepEqual(await scan([sheet],{...parts,segs:[{t:'cut',pts:[[2,0],[18,0]]}]}),[]);
  const win=createDesign({tpl:'carton-ste-window',name:'孔位检查'});
  const geom=geometryOf(win),{cx,cy,r,id}=geom.holes[0];
  win.design.layers=[{...rect(cx-r-.5,cy-4,1,8),panelId:'front',id:1,visible:true}];
  const check=()=>preflightSavedProject(win,os.tmpdir());
  const result=await check();
  const gap=result.warnings.find(w=>w.code==='BLEED_CONTENT_GAP');
  assert.equal(gap.holeId,id);
  assert.equal(gap.panelId,'front');
  assert.ok(result.bleedCoverage.paperSamples>0);
  assert.ok(result.bleedCoverage.gapSamples>0);
  win.design.layers[0].w=5;
  const covered=await check();
  assert.ok(covered.bleedCoverage.coveredSamples>0);
  assert.equal(covered.bleedCoverage.gapSamples,0);
  assert.equal(covered.bleedCoverage.sampleStepMm,.4);
  assert.ok(covered.limitSource);
});

test('文字压折、工艺到刀线、数学图案的实际线宽都有阈值、边和修复说明',async()=>{
  const p=createDesign({tpl:'ste',name:'风险'});
  const g=geometryOf(p),[x,y]=g.panels.find(p=>p.panelId==='front').pts[0];
  const back=g.panels.find(p=>p.panelId==='back'),right=Math.max(...back.pts.map(p=>p[0]));
  p.design.layers=[
    {kind:'text',id:1,panelId:'front',content:'FOLD',x:x+1,y:y+33,size:6,visible:true},
    {...rect(right-4,14,3.8,5),id:2,panelId:'back',finish:'foil',visible:true},
    {kind:'image',panelId:'front',x:x+10,y:50,w:10,h:10,visible:true,id:3,finish:'uv',
      imgSrc:'data:image/png;base64,AA==',pattern:{version:1,w:20,h:20,paths:[{width:.42,mode:'line'}]}}
  ];
  const {warnings,errors}=await preflightSavedProject(p,os.tmpdir());
  const near=warnings.find(w=>w.code==='SAFE_ZONE');
  assert.equal(near.panelId,'front');
  assert.equal(near.edge.type,'crease');
  assert.equal(near.distanceMm,0);
  assert.ok(near.repair);
  const plate=warnings.find(w=>w.code==='PLATE_REGISTRATION');
  assert.equal(plate.edge.type,'cut');
  assert.equal(plate.layerId,2);
  assert.equal(plate.panelId,'back');
  assert.equal(warnings.find(w=>w.code==='LINE_TOO_THIN'&&w.layerId===3).widthMm,.21);
  assert.ok(errors.find(e=>e.code==='IMAGE_UNREADABLE').repair);
});

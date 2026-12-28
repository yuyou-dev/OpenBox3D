import test from 'node:test';
import assert from 'node:assert/strict';
import {TPLS,MATS} from '../src/dieline/templates.js';
import {defaultParameterValuesOf} from '../src/dieline/parameterSpecs.js';
import {geomOf} from '../src/dieline/geom.js';
import {segToEntities} from '../src/dieline/arcs.js';
import {dxfDocument} from '../src/export/dxf.js';
import {readDxf} from '../scripts/lib/readDxf.mjs';
import {BOX_CATALOG} from '../src/catalog/boxCatalog.js';
import {buildDesign,geometryOf,thicknessOf} from '../src/agent/design.js';
import {dielineAuditOf} from '../src/manufacturing/dielineAudit.js';
import {ruleReviewOf} from '../src/manufacturing/ruleReview.js';

test('全目录圆弧前后没有断线，圆角两端能接回实际 DXF 直线',()=>{
  const close=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<.02;
  let corners=0;
  for(const {id:tpl,defaultMatId} of TPLS) {
    const mat=MATS.find(x=>x.id===defaultMatId);
    const s={tpl,...defaultParameterValuesOf(tpl),matId:mat.id,bleed:mat.bleed,ovr:{},typeOvr:{}};
    const g=geomOf(s,mat.t);
    for(const seg of g.segs) {
      let at=seg.pts[0];
      for(const e of segToEntities(g,seg)) {
        assert.deepEqual(e.a,at,tpl);
        at=e.b||e.c;
      }
      assert.deepEqual(at,seg.pts.at(-1),tpl);
    }
    if(!g.arcRuns.some(r=>r.kind!=='circle'))continue;
    const {entities}=readDxf(dxfDocument(s,mat).dxf);
    for(const arc of entities.filter(e=>e.type==='ARC'&&e.layer==='CUT')) {
      corners++;
      for(const p of arc.ends)assert.ok(entities.some(e=>e!==arc&&e.layer==='CUT'&&e.ends.some(q=>close(p,q))),`${tpl} 圆角 ${p} 开路`);
    }
  }
  assert.ok(corners>0);
});

test('四边形开孔的四条边各实际输出一刀，包括最后的回边',()=>{
  const tested=new Map();
  for(const {id:tpl} of TPLS){
    const p=buildDesign({name:tpl,tpl}),g=geometryOf(p);
    const holes=g.holes.filter(h=>h.pts.length===4);
    if(!holes.length)continue;
    tested.set(tpl,holes.length);
    const {entities}=readDxf(dxfDocument(p.box,{t:thicknessOf(p)}).dxf);
    const same=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<.008; // 两轴各按 0.01 mm 舍入
    for(const {id,pts} of holes){
      for(let i=0;i<4;i++){
        const a=pts[i],b=pts[(i+1)%4];
        const edges=entities.filter(e=>e.type==='LINE'&&e.layer==='CUT'&&e.ends.some(q=>same(a,q))&&e.ends.some(q=>same(b,q)));
        assert.equal(edges.length,1,`${tpl}/${id}: ${a} → ${b}`);
      }
    }
  }
  assert.equal(tested.get('rigid-friction-hinged'),1);
  assert.equal(tested.get('fefco-0421'),4);
});

test('内孔断开、漏刀或改为压线时预检与理论核型都必须失败',()=>{
  const p=buildDesign({name:'槽口',tpl:'rigid-friction-hinged'}),g=geometryOf(p);
  const slot=g.segs.find(s=>s.holeId==='friction-receiver-slot');
  for(const replacement of [[],[{...slot,t:'crease'}],[{...slot,pts:slot.pts.slice(0,-1)}]]){
    const broken={...g,segs:g.segs.flatMap(s=>s===slot?replacement:[s])};
    const issue=dielineAuditOf(broken).issues.find(i=>i.code==='DIE_OPEN_CONTOUR'&&i.holeId===slot.holeId);
    assert.equal(issue?.severity,'error');
    assert.equal(ruleReviewOf(p.box,broken,thicknessOf(p)).rules.find(r=>r.id==='G-01').status,'fail');
  }
});

test('每款精装盒的实际灰板 DXF 仅含闭合裁切环，每板、每孔各一环',()=>{
  for(const {tplId:tpl} of BOX_CATALOG.filter(e=>e.productClass==='rigid-set-up-box')){
    const p=buildDesign({name:tpl,tpl}),g=geometryOf(p);
    const {entities}=readDxf(dxfDocument(p.box,{t:thicknessOf(p)}).dxf);
    const graph=new Map();
    for(const {layer,ends} of entities){
      assert.equal(layer,'CUT',tpl);
      const [a,b]=ends.map(v=>v.map(c=>Math.round(c*10000)).join(','));
      assert.notEqual(a,b,tpl);
      for(const [u,v] of [[a,b],[b,a]]){
        if(!graph.has(u))graph.set(u,[]);
        graph.get(u).push(v);
      }
    }
    for(const [point,edges] of graph)assert.equal(edges.length,2,tpl+' / '+point);
    let loops=0;
    while(graph.size){
      loops++;
      const stack=[graph.keys().next().value];
      while(stack.length){
        const key=stack.pop();
        if(!graph.has(key))continue;
        stack.push(...graph.get(key));
        graph.delete(key);
      }
    }
    const boardPanels=g.panels.filter(p=>!['wrap','liner'].includes(p.productionKind));
    if(tpl==='rigid-lid-base')assert.equal(boardPanels.length,10);
    assert.equal(loops,boardPanels.length+g.holes.length,tpl);
  }
});

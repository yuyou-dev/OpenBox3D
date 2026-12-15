import test from 'node:test';
import assert from 'node:assert/strict';
import {TPLS,MATS} from '../src/dieline/templates.js';
import {defaultParameterValuesOf} from '../src/dieline/parameterSpecs.js';
import {geomOf} from '../src/dieline/geom.js';
import {segToEntities} from '../src/dieline/arcs.js';
import {dxfDocument} from '../src/export/dxf.js';
import {readDxf} from '../scripts/lib/readDxf.mjs';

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

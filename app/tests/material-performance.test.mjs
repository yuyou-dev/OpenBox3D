import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { normalFromHeight } from '../src/render3d/paper.js';
import { DEFAULT_MATERIAL } from '../src/materials/parameters.js';
import { boxPreviewContextOf } from '../src/render3d/previewContext.js';
import { definitionOf } from '../src/materials/library.js';
import { paperPreset, filmPreset } from '../src/materials/substrates.js';

const canvasDocument = { createElement: () => createCanvas(1, 1) };
test('optimized wrapped normal gradient is byte identical, including single-pixel dimensions', () => {
  const previous = globalThis.document; globalThis.document = canvasDocument;
  try {
    for (const [w,h] of [[1,1],[1,9],[11,1],[17,23]]) for (const strength of [0,.45,1.89,12]) {
      const c = createCanvas(w,h), ctx=c.getContext('2d'), data=ctx.createImageData(w,h);
      for(let i=0;i<data.data.length;i+=4){data.data[i]=data.data[i+1]=data.data[i+2]=(i*71+113)%256;data.data[i+3]=255;}
      ctx.putImageData(data,0,0);
      const actual=normalFromHeight(c,strength).getContext('2d').getImageData(0,0,w,h).data;
      const expected=new Uint8ClampedArray(w*h*4), hv=(x,y)=>data.data[(((y+h)%h)*w+(x+w)%w)*4]/255;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const gx=(hv(x+1,y)-hv(x-1,y))*strength, gy=(hv(x,y+1)-hv(x,y-1))*strength, inv=1/Math.sqrt(gx*gx+gy*gy+1), i=(y*w+x)*4;
        expected[i]=(-gx*inv*.5+.5)*255; expected[i+1]=(gy*inv*.5+.5)*255; expected[i+2]=inv*255;expected[i+3]=255;
      }
      assert.deepEqual(actual,expected);
    }
  } finally { globalThis.document=previous; }
});
test('sparse composite derives paper and film defaults from Material Lab', () => {
  const d=definitionOf({id:'probe',name:'亮铜亮膜',category:'composite',parameters:{paper3d:'coated-gloss',film3d:'gloss'}});
  assert.equal(d.parameters.surfaceRoughness,paperPreset('coated-gloss').roughness);
  assert.equal(d.parameters.filmClearcoat3d,filmPreset('gloss').clearcoat);
});
test('preview key reuses immutable image data but invalidates for edits and material sources', () => {
  const s={...DEFAULT_MATERIAL,tpl:'rte',L:80,W:50,H:100,glue:12,bleed:3,layers:[{kind:'image',imgSrc:'data:image/png;base64,'+'a'.repeat(10000),visible:true,x:1,y:2,w:10,h:10}],fx:{},parameterValues:{}};
  const base=boxPreviewContextOf(s,{t:.4});
  assert.equal(boxPreviewContextOf({...s,fold:75,spin:true},{t:.4}).bakeKey,base.bakeKey);
  assert.notEqual(boxPreviewContextOf({...s,layers:s.layers.map(l=>({...l,x:3}))},{t:.4}).bakeKey,base.bakeKey);
  assert.notEqual(boxPreviewContextOf({...s,materialSources:{paper:{renderProfile:{paper:{color:'#123456'}}}}},{t:.4}).bakeKey,base.bakeKey);
  assert.notEqual(boxPreviewContextOf({...s,grainStrength:.9},{t:.4}).bakeKey,base.bakeKey);
});

test('regional relief preserves full-atlas AA coverage for rotated and atlas-edge-touching shapes',async()=>{
  const {bakeRelief}=await import('../src/materials/reliefBake.js');
  const {reliefFromCoverage}=await import('../src/materials/relief.js');
  const {drawLayer}=await import('../src/design/layers.js');
  const old=globalThis.document;globalThis.document=canvasDocument;
  try{
    const W=128,H=128,S=4,paperCanvas=createCanvas(W,H),defaults={...DEFAULT_MATERIAL,embModel3d:'heightfield',embDepth:.3,embEdgeWidth3d:.6};
    for(const [x,y,rot,opacity] of [[3,4,23,.8],[-2,3,30,1],[25,25,0,1],[80,80,45,1]]){
      const layer={id:1,kind:'shape',x,y,w:8,h:10,rot,opacity,visible:true,finish:'emboss',scope:'sheet'},full=createCanvas(W,H),ctx=full.getContext('2d');
      drawLayer(ctx,layer,S,'#ffffff');const rgba=ctx.getImageData(0,0,W,H).data,coverage=Float32Array.from({length:W*H},(_,i)=>rgba[i*4+3]/255);
      const expected=reliefFromCoverage(coverage,W,H,S,{depthMm:.3,edgeWidthMm:.6});
      const result=bakeRelief({layers:[layer],panels:[],W,H,S,ox:0,oy:0,defaults,paperCanvas,paperStrength:0});assert.deepEqual(result.heights,expected);
    }
  }finally{globalThis.document=old;}
});

test('旧版击凸与击凹的高光方向相反，陡边法线朝外，远处纸纹不受深度影响', async () => {
  const { bakeAtlas } = await import('../src/render3d/bake.js');
  const previous = globalThis.document; globalThis.document = canvasDocument;
  try {
    const bake = embDir => bakeAtlas({
      layers: [{ id: 1, kind: 'shape', x: 5, y: 4, w: 5, h: 6, visible: true, finish: 'emboss', scope: 'sheet', embDir }],
      panels: [], sbb: [0, 0, 16, 14], paperId: 'coated-white', filmId: 'none',
      embDepth: .8, embBoost: true, embSharpness: 1, grainStrength: .65, materialParameters: DEFAULT_MATERIAL
    });
    const up = bake('up'), down = bake('down');
    const patch = c => c.getContext('2d').getImageData(0, 0, 32, up.H).data;
    assert.deepEqual(patch(up.normalFull), patch(up.normalPaper));
    assert.deepEqual(patch(down.normalFull), patch(up.normalPaper));
    const edge = b => b.normalFull.getContext('2d').getImageData(7*b.S, 8*b.S, 1, 1).data;
    assert.ok(edge(up)[0] < 128 && edge(down)[0] > 128);
    assert.ok(edge(up)[2] >= 128 && edge(down)[2] >= 128);
  } finally { globalThis.document = previous; }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createCanvas} from '@napi-rs/canvas';
import {bakeAtlas,draftAtlas,repaintInk} from '../src/render3d/bake.js';
import {boxPreviewContextOf} from '../src/render3d/previewContext.js';
import {BoxEngine} from '../src/render3d/engine.js';
import {makeAtlasTextures,disposeTextures} from '../src/render3d/materials.js';

const shape=(finish,x=0)=>({kind:'shape',finish,x,y:0,w:9,h:6,scope:'sheet',visible:true,color:'#432112'});
const input={layers:[shape('none'),shape('foil',3),shape('uv',6),shape('emboss',9)],
  sbb:[0,0,20,15],panels:[],paperId:'coated-white',filmId:'none',bleed:2,grainStrength:.5,
  materialParameters:{paperOptics3d:'fiber',filmSheen3d:0}};
const bytes=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;

test('普通印色重画与完整烘焙逐通道一致，光泽依赖颜色、草图与方向采样不复用',t=>{
  const old=globalThis.document;
  globalThis.document={createElement:()=>createCanvas(1,1)};
  t.after(()=>{globalThis.document=old;});
  for(const override of [{}, {finishMaterial:{parameters:{foilColor3d:'#eeffee'}}}]){
    const source={...input,layers:input.layers.map(l=>l.finish==='foil'?{...l,...override}:l)};
    const next={...source,layers:[...source.layers,{...shape('none',4),color:'#247db3',opacity:.67}]};
    const original=bakeAtlas(source),fresh=bakeAtlas(next);
    assert.notDeepEqual(bytes(original.colorC),bytes(fresh.colorC));
    const repainted=repaintInk(original,next);
    for(const [k,c] of Object.entries(fresh)){
      if(c?.getContext)assert.deepEqual(bytes(repainted[k]),bytes(c),k);
      if(ArrayBuffer.isView(c))assert.deepEqual(repainted[k],c,k);
      assert.equal(repainted[k],original[k],k);
    }
  }
  assert.equal(draftAtlas(input).ink,null);
  assert.equal(bakeAtlas({...input,materialParameters:{...input.materialParameters,filmSheen3d:.4}}).ink,null);
  const baked=bakeAtlas(input), tex=makeAtlasTextures(baked);
  t.after(()=>disposeTextures(tex));
  const engine=Object.assign(Object.create(BoxEngine.prototype),{baked,_tex:tex,_surfaceKey:'a',_lastBakeInput:input,requestRender(){}});
  const props={interactive:true,layers:input.layers,surfaceKey:'a'};
  assert.ok(engine.canUpdateInk(props));
  assert.ok(!engine.canUpdateInk({...props,surfaceKey:'b'}));
  assert.ok(!engine.canUpdateInk({...props,layers:[{kind:'layout'}]}));
  const version=tex.map.version,normal=tex.normal.version;
  engine.updateInk([...props.layers,shape('none',15)]);
  assert.equal(tex.map.image,engine.baked.colorC);
  assert.equal(tex.map.version,version+1);
  assert.equal(tex.normal.version,normal);
  engine.partTextures={resources:()=>[{baked:{...baked,directionalSampling:{}}}]};
  assert.ok(!engine.canUpdateInk(props));
});

test('预览签名区分普通墨层、工艺内容及物理材料变化',()=>{
  const props=(layers,patch={})=>boxPreviewContextOf({tpl:'ste',L:80,W:42,H:120,glue:14,layers,...patch},{t:.4});
  const image = {...shape('foil'),kind:'image',imgSrc:'asset-a'};
  const decoded = props([{...image,img:{}}]);
  assert.notEqual(decoded.surfaceKey,props([image]).surfaceKey);
  assert.notEqual(decoded.atlasKey,props([{...image,img:{},imgSrc:'asset-b'}]).atlasKey);
  const first=props(input.layers), ink=props([shape('none',5),...input.layers.slice(1)]);
  assert.equal(first.surfaceKey,ink.surfaceKey);
  assert.notEqual(first.bakeKey,ink.bakeKey);
  for(const next of [props(input.layers.slice(0,-1)),props(input.layers,{filmSheen3d:.35}),
      props(input.layers,{uvClearcoat3d:.9}),props(input.layers.map(l=>({...l,scope:'panel'})))]){
    assert.notEqual(first.surfaceKey,next.surfaceKey);
  }
});

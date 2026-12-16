import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {macroBounds,withDetailAtlas} from '../src/materials/inspectionMacro.js';
import {bakeAtlas} from '../src/render3d/bake.js';
import {DEFAULT_MATERIAL} from '../src/materials/parameters.js';

const camera=new T.PerspectiveCamera(35,1,.1,1000),target=new T.Vector3(),normal=new T.Vector3(0,0,1);
function view(spanMm){
  const mesh=new T.Mesh(new T.PlaneGeometry(40,120),new T.MeshPhysicalMaterial());
  mesh._previewMap=(x,y)=>[150+y,40+x];
  const distance=spanMm/(2*Math.tan(T.MathUtils.degToRad(17.5)));
  camera.position.set(.5*distance,0,Math.sqrt(.75)*distance);
  camera.lookAt(target);camera.updateMatrixWorld();
  return {target,normal,panelId:'a',mesh,spanMm,sheetMm:[150,40]};
}
test('近摄四角反投到真实斜视纸面，换轴后不截掉远侧',()=>{
 const detail=view(29),sbb=macroBounds(detail,camera);
 const span=(sbb[3]-sbb[1])/29;
 assert.ok(span>1.17&&span<1.21);
 assert.ok(sbb[0]<135&&sbb[2]>165);
 assert.ok(sbb[1]<20&&sbb[3]>54);
});
test('近摄纸纤维只升级可见小块，原图集、网格、UV、工艺遮罩保持不变',async()=>{
 const prev=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};
 try{
  const detail=view(6),{mesh}=detail;
  const panel={panelId:'a',pts:[[90,20],[210,20],[210,60],[90,60]]};
  const input={paperId:'cotton-art',filmId:'none',materialParameters:{...DEFAULT_MATERIAL,paperOptics3d:'fiber'},grainScale:8,grainStrength:1,
   layers:[{id:1,panelId:'a',kind:'shape',x:149,y:39,w:2,h:2,visible:true,finish:'uv',opacity:1}],panels:[panel],sbb:[90,20,210,60],bleed:3};
  const c=createCanvas(16,16),g=c.getContext('2d');g.fillStyle='#d4005a';g.fillRect(2,2,12,12);
  const image={...input.layers[0],kind:'image',img:await loadImage(c.toBuffer('image/png'))};
  input.layers.push({...image,id:2,finish:'emboss',finishMaterial:{parameters:{embModel3d:'heightfield'}}},
    {...image,id:3,finish:'silver'},{...image,id:4,x:110,finish:'gloss'});
  const baked=bakeAtlas(input),old=mesh.material,uv=mesh.geometry.attributes.uv;
  const original=mesh.geometry;
  old.displacementMap=new T.DataTexture(Float32Array.of(.012,.043,.086,.2),2,2,T.RedFormat,T.FloatType);
  const offsets=Array.from(old.displacementMap.image.data);
  const mask=baked.maskUv.toBuffer('image/png');
  const engine={_lastBakeInput:input,faceMat:old,baked,applyFlags([x]){assert.ok(x.baked.S>30);assert.equal(x.material,mesh.material);x.material.displacementMap=x.tex.disp;}};
  await assert.rejects(withDetailAtlas(engine,detail,camera,1024,async a=>{
    assert.equal(a.source,'macro');assert.ok(a.fiberSampling.resolvedFraction>.6);
    assert.equal(a.panelId,'a');
    assert.equal(a.relief[0].pixelsPerMm,a.pixelsPerMm);
    assert.notEqual(a.relief[0].pixelsPerMm,baked.relief.diagnostics[0].pixelsPerMm);
    assert.equal(a.relief[0].issues[0].code,'FINISH_LUMINANCE_ATTENUATION');
    assert.deepEqual(a.warnings.map(w=>w.layerId),[3]);
    assert.ok(a.width<=2048&&a.height<=2048);
    await Promise.resolve(); // 摄影导出在下一次微任务读取几何
    assert.notEqual(mesh.material,old);assert.notEqual(mesh.geometry.attributes.uv,uv);
    // Four corners fall outside this small crop. Clamping the macro map
    // there would spread any cropped relief along the rest of the panel.
    assert.equal(a.peakVertexMoveMm,Math.max(...offsets));
    const {position}=mesh.geometry.attributes;
    for(let i=0;i<position.count;i++)assert.equal(position.getZ(i),offsets[2*uv.getY(i)+uv.getX(i)]);
    assert.equal(mesh.material.displacementMap,null,'局部纹理不能再叠加位移');
    throw Error('结束拍摄');
  }),/结束拍摄/);
  assert.equal(mesh.geometry,original);assert.equal(mesh.geometry.attributes.position.getZ(0),0);
  assert.equal(mesh.material,old);assert.equal(mesh.geometry.attributes.uv,uv);
  assert.deepEqual(baked.maskUv.toBuffer('image/png'),mask);
  const sheet=await withDetailAtlas(engine,view(195),camera,768,a=>a);
  assert.equal(sheet.source,'sheet');
  assert.deepEqual(sheet.warnings.map(w=>w.layerId),[3,4]);
  assert.deepEqual(sheet.relief,baked.relief.diagnostics);
 }finally{globalThis.document=prev;}
});

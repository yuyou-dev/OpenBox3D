import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import sharp from 'sharp';
import {createDesign,geometryOf,inspectProject} from '../src/agent/design.js';
import {preflightSavedProject} from '../server/print/preflight.mjs';

const blank=createDesign({tpl:'carton-ste-window',name:'孔边像素'});
const {cx,cy,r,id}=geometryOf(blank).holes[0];
const width=1200,height=600;
// One pixel is 0.1 mm. Only the right half of the source is placed.
async function projectWithMark(distance,fields={}){
  const {finish,maskMode}=fields;
  const bg=maskMode==='inverse-luminance-alpha'?255:0;
  const data=Buffer.alloc(width*height*4,bg);
  if(finish)for(let i=3;i<data.length;i+=4)data[i]=255;
  const mark=x=>data.set([255-bg,255-bg,255-bg,255],(300*width+x)*4);
  mark(300);
  mark(Math.round(900+(r+distance)*10));
  const png=await sharp(data,{raw:{width,height,channels:4}}).png().toBuffer();
  const layer={kind:'image',x:cx-30,y:cy-30,w:60,h:60,crop:[.5,0,.5,1],panelId:'front',imgW:width,imgH:height,
    imgSrc:'data:image/png;base64,'+png.toString('base64'),...fields};
  return createDesign({tpl:'carton-ste-window',name:'工艺落点',layers:[layer]});
}
const risk=p=>p.warnings.filter(x=>['WINDOW_CLEARANCE','PLATE_REGISTRATION'].includes(x.code));
const check=p=>preflightSavedProject(p,os.tmpdir());

test('外框套住圆窗，实际图像留空。裁片外的像素不计入，近孔单个像素不能跳过',async()=>{
  const good=await projectWithMark(3.5);
  const quick=inspectProject(good).preflight;
  assert.equal(quick.basis,'geometry-and-metadata');
  assert.equal(risk(quick).length,1);
  const saved=await check(good);
  assert.equal(saved.basis,'saved-revision');
  assert.ok(saved.bleedCoverage);
  assert.deepEqual(risk(saved),[]);
  const [m]=saved.windowClearances;
  assert.equal(m.holeId,id);
  assert.ok(m.distanceMm>3.3 && m.distanceMm<=3.5);
  const near=await check(await projectWithMark(2.9));
  const [w]=risk(near);
  assert.equal(w.code,'WINDOW_CLEARANCE');
  assert.equal(w.layerId,1);
  assert.ok(w.distanceMm>2.7&&w.distanceMm<3);
});

test('工艺使用实际亮度、反相或 Alpha 遮罩，孔缘套准与其他刀线独立',async()=>{
  for(const maskMode of ['luminance-alpha','inverse-luminance-alpha']){
    const plate={finish:'uv',maskMode};
    assert.deepEqual(risk(await check(await projectWithMark(4,plate))),[]);
    const alert=risk(await check(await projectWithMark(.4,plate)));
    assert.deepEqual(alert.map(i=>i.code).sort(),['PLATE_REGISTRATION','WINDOW_CLEARANCE']);
    assert.ok(alert.every(i=>i.distanceMm>0 && i.distanceMm<.5 && i.holeId===id));
  }
  const opaque=await projectWithMark(4,{finish:'uv',maskMode:'alpha'});
  assert.ok(risk(await check(opaque)).some(i=>i.code==='PLATE_REGISTRATION'&&i.distanceMm===0));
  const nearFold=await projectWithMark(4,{finish:'uv',maskMode:'luminance-alpha',x:cx-20});
  const alerts=risk(await check(nearFold));
  assert.deepEqual(alerts.map(i=>i.code),['PLATE_REGISTRATION']);
  assert.equal(alerts[0].edge.type,'crease');
});

test('绕图层中心旋转，孔心要反变换到图像局部。无法解码不撤销外框警告',async()=>{
  const project=await projectWithMark(5,{x:cx-25,rot:180});
  const [w]=risk(await check(project));
  assert.equal(w.distanceMm,0);
  project.design.layers[0].rot=0;
  assert.deepEqual(risk(await check(project)),[]);
  project.design.layers[0].imgSrc='data:image/png;base64,AA==';
  const failed=await check(project);
  assert.ok(failed.errors.some(i=>i.code==='IMAGE_UNREADABLE'));
  assert.ok(risk(failed).some(i=>i.code==='WINDOW_CLEARANCE'));
});

test('空裁片可与压孔区分，非等比图像旋转 90 度以旋转后的像素核验',async()=>{
  const empty=await check(await projectWithMark(4,{crop:[0,0,.2,1]}));
  assert.equal(empty.windowClearances[0].distanceMm,null);
  assert.deepEqual(risk(empty),[]);
  const layer={x:cx-30,y:cy-25,w:60,h:40,rot:90};
  const near=await check(await projectWithMark(5,layer));
  assert.equal(near.windowClearances[0].distanceMm,0);
  assert.equal(risk(near).length,1);
  const far=await check(await projectWithMark(5,{...layer,rot:-90}));
  assert.ok(far.windowClearances[0].distanceMm>9.8);
});

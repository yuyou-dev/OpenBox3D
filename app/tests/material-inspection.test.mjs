import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { createHash } from 'node:crypto';
import connect from 'connect';
import sharp from 'sharp';
import { createCanvas, Image } from '@napi-rs/canvas';
import { createWorkspaceRegistry } from '../server/agent/workspace.mjs';
import { registerMaterialRenderApi } from '../server/materials/render-api.mjs';
import { inspectMaterialProject } from '../server/materials/inspect.mjs';
import { createDesign, editDesign, inspectProject } from '../src/agent/design.js';
import { exportDeliveryReport } from '../src/export/deliveryReport.js';
import { projectStateOf, makeProject } from '../src/projects/projects.js';
import { definitionOf } from '../src/materials/library.js';

test('工程往返不依赖材质库；来源和局部快照完整保留', async () => {
  const definition=definitionOf({id:'portable-gold',name:'便携金',category:'foil',parameters:{foilRoughness3d:.31}});
  const original=createDesign({name:'便携材质',tpl:'rte',layers:[{kind:'shape',x:50,y:10,w:20,h:20}],materials:[{category:'foil',definition,target:{scope:'layers',layerIds:[1]}}]});
  const restored=makeProject(await projectStateOf(JSON.parse(JSON.stringify(original))),original.meta);
  assert.deepEqual(restored.design,original.design); assert.deepEqual(restored.appearance,original.appearance);
});

test('真实解码检查不信任像素元数据；裁片 DPI 与灰度 alpha 明确', async () => {
  const bytes=await sharp({create:{width:20,height:10,channels:3,background:'#808080'}}).greyscale().png().toBuffer();
  const project=createDesign({name:'灰度诊断',tpl:'rte',layers:[{kind:'image',x:50,y:10,w:25.4,h:25.4,imgW:999,imgH:999,pxw:999,imgSrc:'data:image/png;base64,'+bytes.toString('base64'),crop:[0,0,.5,.5],finish:'emboss'}]});
  const result=await inspectMaterialProject({read:async()=>({project,revision:'fixture'})},{id:project.meta.id});
  assert.equal(result.images[0].dpiX,10); assert.equal(result.images[0].dpiY,5);
  assert.equal(result.images[0].grayscaleFraction,1); assert.equal(result.images[0].alpha.opaqueFraction,1);
  assert.match(result.images[0].warnings[0],/无透明/);
  assert.equal(result.images[0].coverage.opaquePixels, 50);
  assert.equal(result.images[0].coverage.maxCoverage, 128);
  assert.equal(result.materials.layers[0].warnings.length, 0);
});

test('仅查关联版也能定位原稿，Agent 与交付 JSON 保留 ID 类型，修复原稿后同码消失', async t => {
  const oldImage = globalThis.Image, oldDocument = globalThis.document;
  globalThis.Image = Image; globalThis.document = { createElement: () => createCanvas(1,1) };
  t.after(() => { globalThis.Image = oldImage; globalThis.document = oldDocument; });
  const c = createCanvas(64,64), g = c.getContext('2d');
  g.fillStyle = '#d4005a'; g.fillRect(4,4,56,56);
  const original = createDesign({name:'亮度检查',tpl:'ste',
    layers:[{kind:'image',finish:'foil',x:50,y:20,w:4,h:4,imgSrc:c.toDataURL('image/png')}],
    materials:[{category:'emboss',mode:'overlay',target:{scope:'layers',layerIds:[1]}}]});
  original.design.layers[1].id = '1';
  original.appearance.fx.foil = false;
  const issues = warnings => warnings.filter(w => w.code === 'FINISH_LUMINANCE_ATTENUATION');
  assert.deepEqual(issues(inspectProject(original).materials.report.warnings), [], '元数据不能证明衰减');
  const inspect = (project,layerIds) => inspectMaterialProject({read:async()=>({project,revision:'fixture'})},{id:project.meta.id,layerIds});
  const selected = await inspect(original,['1']);
  assert.deepEqual(selected.images.map(i=>i.id), ['1']);
  assert.equal(selected.images[0].coverage.attenuatedColorPixels, 56*56);
  const [warning] = issues(selected.materials.report.warnings);
  assert.deepEqual(issues(selected.materials.layers[0].warnings), [warning]);
  assert.deepEqual(issues(selected.images[0].warnings), [warning]);
  assert.deepEqual(issues(selected.materials.report.warnings), [warning]);
  assert.equal(warning.sourceLayerId, 1);
  assert.equal(warning.layerId, '1');
  assert.equal(warning.modeOrigin, 'default');
  assert.equal(warning.basis, 'source-crop');
  assert.equal(warning.maxCoverage, 74);
  assert.equal(warning.hasTransparentBackground, true);
  assert.match(warning.message, /#"1".*原稿 #1/);
  const fixed = editDesign(original,{updates:[{id:1,patch:{maskMode:'alpha'}}]});
  for (const project of [original, fixed]) {
    const {materials,preflight} = await inspect(project);
    const state = await projectStateOf(project);
    const json = JSON.parse(await exportDeliveryReport(state,null,{output:blob=>blob.text()}));
    const measured = issues(materials.report.warnings);
    assert.deepEqual(measured.map(w=>w.layerId), project===original ? [1,'1'] : []);
    assert.deepEqual(issues(materials.layers.flatMap(l=>l.warnings)), measured);
    assert.deepEqual(issues(json.materials.warnings), measured);
    assert.deepEqual(issues(preflight.warnings), measured);
    assert.equal(json.exportAllowed, true);
    assert.equal(materials.report.exportAllowed, true);
  }
});

test('实际渲染结果 API：绑定、脏稿、磁盘修订与非绑定工作台均受检查', async () => {
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'box3d-material-inspection-'));
  const registry=createWorkspaceRegistry(), app=connect(), server=http.createServer(app);
  registerMaterialRenderApi({middlewares:app},{registry,directory:path.join(dir,'renders'),projectDirectory:dir});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`;
  const request=async(route,body)=>{const r=await fetch(origin+'/api/material-inspections'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,...await r.json()};};
  try {
    const project=createDesign({name:'修订试样',tpl:'rte'}), id=project.meta.id, raw=JSON.stringify(project), revision=createHash('sha256').update(raw).digest('hex');
    await fs.writeFile(path.join(dir,id+'.json'),raw);
    const sessionId=crypto.randomUUID();
    const heartbeat=dirty=>registry.heartbeat({sessionId,projectId:id,revision,dirty});
    heartbeat(false); const {bindingId}=registry.bind({sessionId,taskId:'material-test',projectId:id});
    const input={bindingId,projectId:id,revision,size:768};
    heartbeat(true);assert.equal((await request('',input)).status,409);heartbeat(false);
    for(const patch of [{fold:102},{opening:0},{opening:101},{focus:{u:1.1}},{focus:{spanMm:2}},{focus:{typo:'front'}}])
      assert.equal((await request('',{...input,...patch})).status,400);
    const focus={panelId:'front',v:.5,spanMm:30};
    const start=await request('',{...input,fold:65,focus});assert.equal(start.ok,true);
    assert.equal(start.command.fold,65);assert.deepEqual(start.command.focus,focus);
    const route='/'+start.command.commandId;
    assert.match((await request(route,{sessionId:'another'})).error,/绑定工作台/);
    await fs.writeFile(path.join(dir,id+'.json'),raw+' ');
    assert.match((await request(route,{sessionId})).error,/过期/);
    await fs.writeFile(path.join(dir,id+'.json'),raw);
    const png='data:image/png;base64,'+(await sharp({create:{width:2,height:2,channels:4,background:'#fff'}}).png().toBuffer()).toString('base64');
    const result=await request(route,{sessionId,images:Object.fromEntries(['front','oblique','grazing','height','foil','holo','top','detail','detailRaking'].map(n=>[n,png])),diagnostics:{visualAcceptance:'protocol-fixture-only'}});
    assert.equal(result.result.revision,revision);assert.equal(result.result.files.length,9);
    const saved=await (await fetch(origin+'/api/material-inspections'+route)).json();assert.equal(saved.result.projectId,id);
    const basic=['front','oblique','grazing','height','foil','holo'];
    const optional=['silver','gloss','emboss-up','emboss-down'];
    for(const names of [basic,[...basic,...optional]]){
      const images=Object.fromEntries(names.map(n=>[n,png]));
      const response=await request(route,{sessionId,images});
      assert.deepEqual(response.result.files.map(f=>f.name).sort(),names.slice().sort());
      for(const f of response.result.files.filter(f=>optional.includes(f.name))){
        const image=await fetch(origin+f.url);
        assert.equal(image.status,200);
        assert.equal(Buffer.from(await image.arrayBuffer()).toString('base64'),png.split(',')[1]);
      }
    }
    const photoInput = { ...input, render:'cycles', scenePresetId:'paper-raking', focus,
      lighting:{key:{azimuth:175},exposure:.9,areas:[]},background:'#eeeafe' };
    for (const patch of [{render:'cloud'},{scenePresetId:'unknown'},{focus:{spanMm:20}},{lighting:{exposure:0}},{background:'bad'},
      {lighting:{softboxes:[{azimuth:90,elevation:20,w:25,h:60,energy:0}]}}])
      assert.equal((await request('',{...photoInput,...patch})).status,400);
    const shot = await request('',photoInput);
    assert.equal(shot.command.render,'cycles');
    assert.equal(shot.command.scenePresetId,'paper-raking');
    assert.deepEqual(shot.command.lighting,photoInput.lighting);
    assert.equal(shot.command.background,photoInput.background);
    const shotRoute = '/'+shot.command.commandId;
    const images = Object.fromEntries([...basic,'detail'].map(n=>[n,png]));
    assert.match((await request(shotRoute,{sessionId,images})).error,/detailCycles/);
    assert.match((await request(shotRoute,{sessionId,images:{...images,detailCycles:png}})).error,/1920/);
    const still = await sharp({create:{width:1920,height:1920,channels:3,background:'#fff'}}).png().toBuffer();
    const response = await request(shotRoute,{sessionId,images:{...images,detailCycles:'data:image/png;base64,'+still.toString('base64')}});
    assert.ok(response.result.files.some(f=>f.name==='detailCycles'));
    const tray=createDesign({name:'内外两件',tpl:'drawer'}), bytes=JSON.stringify(tray);
    const projectId=tray.meta.id, rev=createHash('sha256').update(bytes).digest('hex');
    await fs.writeFile(path.join(dir,projectId+'.json'),bytes);
    registry.heartbeat({sessionId,projectId,revision:rev,dirty:false});
    const binding=registry.bind({sessionId,taskId:'tray-test',projectId});
    const opened={projectId,revision:rev,bindingId:binding.bindingId,opening:68};
    assert.match((await request('',{...opened,fold:50})).error,/成型/);
    assert.equal((await request('',opened)).command.opening,68);
  } finally {server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await fs.rm(dir,{recursive:true,force:true});}
});

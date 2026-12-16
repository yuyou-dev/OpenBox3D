import * as THREE from 'three';
import {HOSTED_MODE} from '../config/runtime.js';
import {blobDataUrl} from '../assets/assets.js';
import {sceneForShot} from '../render3d/rig.js';
import {fitProductCamera} from '../render3d/productCamera.js';
import { MATERIAL_INSPECTION_VIEWS } from './inspectionContract.js';
import {inspectAtlas,withDetailAtlas} from './inspectionMacro.js';
import { materialDetailView, withReliefLighting } from './inspectionViews.js';
import { BoxEngine } from '../render3d/engine.js';
import { previewPropsOf } from '../render3d/previewProps.js';
import { boxPreviewContextOf } from '../render3d/previewContext.js';
import { projectStateOf } from '../projects/projects.js';
import { manufacturingMaterialOf } from '../manufacturing/materialProfile.js';
import { workspaceRequest, postWorkspace } from '../agent/workspace/client.js';

// Artwork and finish coverage are the actual baked maps. Creases stay dashed
// and cut paths stay solid so that the overlay is legible at thumbnail scale.
function inspectionSheet({colorC,W,H,S,atlasSbb:[ox,oy]},g,size) {
  const c=document.createElement('canvas'),scale=Math.min(1,size*1.6/Math.max(W,H));
  c.width=Math.round(W*scale);c.height=Math.round(H*scale);
  const ctx=c.getContext('2d');
  ctx.drawImage(colorC,0,0,c.width,c.height);
  ctx.scale(c.width/W*S,c.height/H*S);ctx.translate(-ox,-oy);
  for(const type of ['crease','cut']) {
    ctx.setLineDash(type==='crease'?[1.3,.75]:[]);
    ctx.beginPath();
    for(const line of g.segs)if(line.t===type)line.pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.lineWidth=3/(S*scale);ctx.strokeStyle='#ffffffa8';ctx.stroke();
    ctx.lineWidth=1.35/(S*scale);ctx.strokeStyle=type==='crease'?'#157282':'#d6254b';ctx.stroke();
  }
  return c.toDataURL('image/png');
}

export async function renderMaterialInspection(project, { size=1024,fold=100,opening,focus,render,scenePresetId,lighting,background } = {}) {
  const scene=sceneForShot(project.scene,{scenePresetId,lighting,background});
  const state = await projectStateOf({...project,scene}), material = manufacturingMaterialOf(state), ctx = boxPreviewContextOf(state, material);
  const missing=state.layers.filter(l=>l.visible !== false && l.kind==='image' && !l.img);
  if(missing.length)throw Error('有图层未能解码，请检查素材引用 #'+missing.map(l=>l.id).join('、#'));
  const host = document.createElement('div'); host.style.cssText = `position:fixed;left:-12000px;top:0;width:${size}px;height:${size}px;pointer-events:none`; document.body.appendChild(host);
  let engine; const started = performance.now();
  try {
    await new Promise((resolve, reject) => { engine = new BoxEngine(host, { ...previewPropsOf({ ...state, fold, opening, spin: false, naturalMotion: false, check: 'art' }, material, ctx), shadowSamples: 1, onPreviewReady: resolve, onPreviewError: reject }); });
    await engine.studio?.environmentReady;
    engine.renderer.setPixelRatio(1); engine.renderer.setSize(size, size, false);
    const camera=new THREE.PerspectiveCamera(35,1,.1,9000);
    const images={},cameras=[];
    const detail=materialDetailView(engine.boxRoot,state.layers,focus,ctx.g.panels);
    engine._fitGoal=null;
    for (const shot of MATERIAL_INSPECTION_VIEWS) {
      const {name}=shot;
      const {target}=fitProductCamera(engine.boxRoot,camera,1,{...shot,fill:.8});
      await engine.settleTextures(camera);
      engine.alignSweep(camera,target);
      engine.renderer.render(engine.scene,camera);
      images[name]=engine.renderer.domElement.toDataURL('image/png');
      cameras.push({name,position:camera.position.toArray(),target:target.toArray(),fov:camera.fov,projection:'perspective'});
    }
    let reliefLighting,detailAtlas,cycles;
    if(render==='cycles' && !detail)throw Error('无法定位微距，请指定可印平面或可见图层');
    if (detail) {
      camera.position.copy(detail.position); camera.up.copy(detail.up); camera.lookAt(detail.target); camera.updateMatrixWorld();
      await engine.settleTextures(camera);
      await withDetailAtlas(engine,detail,camera,size,async atlas=>{
        detailAtlas=atlas;
        engine.alignSweep(camera,detail.target);
        engine.renderer.render(engine.scene, camera); images.detail = engine.renderer.domElement.toDataURL('image/png');
        cameras.push({ name: 'detail', layerId:detail.layerId, sheetMm:detail.sheetMm, panelId: detail.panelId, position: detail.position.toArray(), target: detail.target.toArray(), spanMm: detail.spanMm, fov: 35, projection: 'perspective', vertices: detail.vertices, note: detail.note });
        withReliefLighting(engine, detail, lighting => {
          engine.renderer.render(engine.scene, camera); images.detailRaking = engine.renderer.domElement.toDataURL('image/png'); reliefLighting = lighting;
        });
        if(!HOSTED_MODE && render==='cycles'){
          const {renderStudioFrame}=await import('../render3d/studioShot.js');
          engine.alignSweep(camera,detail.target);
          const {image,projectionError}=await renderStudioFrame(engine,camera);
          images.detailCycles=await blobDataUrl(image);
          cycles={view:'detail',projectionErrorPx:projectionError,pixelSize:1920};
        }
      });
    }
    images.dieline=inspectionSheet(engine.baked,ctx.g,size);
    const maps=engine.baked;
    images.uv=maps.maskUv.toDataURL('image/png');
    images.height=maps.dispC.toDataURL('image/png');
    images.foil=maps.maskFoil.toDataURL('image/png');
    images.holo=maps.maskHolo.toDataURL('image/png');
    if(maps.hasSilver)images.silver=maps.maskSilver.toDataURL('image/png');
    if(maps.hasGloss)images.gloss=maps.maskGloss.toDataURL('image/png');
    if(state.fx.emb !== false && maps.hasEmbUp)images['emboss-up']=maps.maskEmbUp.toDataURL('image/png');
    if(state.fx.emb !== false && maps.hasEmbDown)images['emboss-down']=maps.maskEmbDown.toDataURL('image/png');
    return { images, diagnostics: { renderer: `three-${THREE.REVISION}`, material: project.appearance, scene, cameras, cycles,
      fold, opening, pixelSize: size, reliefLighting, detailAtlas, atlas: { boundsMm:engine.baked.atlasSbb, width: engine.baked.W, height: engine.baked.H, pixelsPerMm: engine.baked.S, displacementSampling: engine.baked.relief?.displacementSampling || null },
      ...inspectAtlas(maps,engine._lastBakeInput), elapsedMs: performance.now() - started,
      samplerBudget: engine.samplerBudget, rendererInfo: { triangles: engine.renderer.info.render.triangles, textures: engine.renderer.info.memory.textures },
      samplingLimits: ['整版基准最多 8 像素/毫米，局部贴图采样见 detailAtlas。放大输出图无法补回未解析的纤维或高度。', '矩形压纹面每方向最多240段，异形/开孔面可能没有内部细分；法线高光不证明同精度几何浮雕', 'detail 默认检查工艺面中心，可用 focus 改焦点。刀线叠图及光油覆盖仅用于观察，不可作出片文件'],
      scope: '绑定内置页面内的实际引擎，固定角度与近景采用本次影棚，detailRaking另用临时验纹灯；非当前屏幕相机截图，不改变工程', visualAcceptance: 'not-assessed' } };
  } finally { engine?.dispose(); host.remove(); }
}

export async function executeMaterialInspection(command, isCurrent, refreshSession) {
  if (!isCurrent()) throw Error('工程或本地修改状态已变化，材质检查取消');
  const source = await workspaceRequest('/api/projects/' + encodeURIComponent(command.projectId));
  if (source.revision !== command.revision) throw Error('源工程修订已变化');
  const result = await renderMaterialInspection(source.project, command);
  if (!isCurrent()) throw Error('渲染期间工程已变化，结果不提交');
  // 同步烘焙会阻塞轮询；只更新原会话，不再次派发返回的 pending 指令。
  await refreshSession();
  if (!isCurrent()) throw Error('渲染期间工程已变化，结果不提交');
  const context = await workspaceRequest('/api/agent/binding?id=' + encodeURIComponent(command.bindingId));
  if (!isCurrent()) throw Error('渲染期间工程已变化，结果不提交');
  await postWorkspace('/api/material-inspections/' + command.commandId, { sessionId: context.binding.sessionId, ...result });
}

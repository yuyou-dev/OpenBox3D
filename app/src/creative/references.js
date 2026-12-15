import * as THREE from 'three';
import { BoxEngine } from '../render3d/engine.js';
import { projectStateOf } from '../projects/projects.js';
import { geometryOf } from '../agent/design.js';
import { MATS } from '../dieline/templates.js';
import { manufacturingMaterialOf } from '../manufacturing/materialProfile.js';
import { previewKeysOf } from '../dieline/previewParameters.js';
import { workspaceRequest, postWorkspace } from '../agent/workspace/client.js';

import { drawDielineReference } from './dielineReference.js';
export { drawDielineReference };

export async function renderReferences(project) {
  const s = await projectStateOf(project), g = geometryOf(project);
  const t = s.manufacturing ? manufacturingMaterialOf(s).t : MATS.find(m=>m.id===s.matId).t;
  const host = document.createElement('div');
  host.style.cssText='position:fixed;left:-12000px;top:0;width:1024px;height:1024px;pointer-events:none'; document.body.appendChild(host);
  let engine; const whites = [], originals = [];
  try {
    await new Promise((resolve,reject) => {
      engine = new BoxEngine(host, { l:s.L,w:s.W,h:s.H,t,tpl:s.tpl,glue:s.glue,parameterValues:s.parameterValues,
        ...previewKeysOf(s.tpl,s.parameterValues),sourceGeometry:g,fold:100,layers:[],panels:g.panels,sbb:g.sbb,bleed:s.bleed,
        paper:'coated-white',film:'none',paperTint:'#ffffff',stage:'none',environment:'studio',backgroundMode:'color',backgroundColor:'#f0f1f2',
        foilOn:'0',suvOn:'0',glossOn:'0',embOn:'0',holoOn:'0',spin:'0',fov:35,shadowSamples:1,
        onPreviewReady:resolve,onPreviewError:reject });
    });
    engine.renderer.setPixelRatio(1); engine.renderer.setSize(1024,1024,false);
    engine.scene.background = new THREE.Color('#f0f1f2');
    engine.boxRoot.traverse(object => { if (!object.isMesh) return;
      const original = object.material; originals.push([object, original]);
      const make = mat => { const white = new THREE.MeshStandardMaterial({color:'#ffffff',roughness:0.78,side:mat.side}); whites.push(white); return white; };
      object.material = Array.isArray(original) ? original.map(make) : make(original);
    });
    const bounds = new THREE.Box3().setFromObject(engine.boxRoot), center=bounds.getCenter(new THREE.Vector3()), radius=bounds.getSize(new THREE.Vector3()).length()/2;
    const distance=radius/Math.sin(THREE.MathUtils.degToRad(17.5))*1.12;
    const images = {};
    for (const [name,azimuth] of [['white-front',35],['white-back',215]]) {
      const az=THREE.MathUtils.degToRad(azimuth), el=THREE.MathUtils.degToRad(25);
      engine.camera.aspect=1;engine.camera.updateProjectionMatrix();
      engine.camera.position.copy(center).add(new THREE.Vector3(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)).multiplyScalar(distance));
      engine.controls.target.copy(center); engine.controls.update();
      engine.renderer.render(engine.scene,engine.camera);
      images[name]=engine.renderer.domElement.toDataURL('image/png');
    }
    images.dieline=drawDielineReference(g); return images;
  } finally { originals.forEach(([object,material])=>{object.material=material;}); engine?.dispose(); whites.forEach(m=>m.dispose()); host.remove(); }
}

export async function executeReferenceCommand(command, isCurrent, refreshSession) {
  if (command.kind !== 'references') throw Error('未知工作台指令');
  if (!isCurrent()) throw Error('工程或本地修改状态已变化，参考图任务取消');
  const source=await workspaceRequest('/api/projects/'+encodeURIComponent(command.projectId));
  if (source.revision !== command.revision) throw Error('源工程修订已变化');
  const images=await renderReferences(source.project);
  if (!isCurrent()) throw Error('渲染期间工程已变化，参考图未提交');
  // 同步烘焙会阻塞轮询；只更新原会话，不再次派发返回的 pending 指令。
  await refreshSession();
  if (!isCurrent()) throw Error('渲染期间工程已变化，参考图未提交');
  const context=await workspaceRequest('/api/agent/binding?id='+encodeURIComponent(command.bindingId));
  if (!isCurrent()) throw Error('渲染期间工程已变化，参考图未提交');
  await postWorkspace(`/api/creative/runs/${command.runId}/references`, { sessionId:context.binding.sessionId, images });
}

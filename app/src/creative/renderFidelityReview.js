import * as THREE from 'three';
import { BoxEngine } from '../render3d/engine.js';
import { previewPropsOf } from '../render3d/previewProps.js';
import { boxPreviewContextOf } from '../render3d/previewContext.js';
import { projectStateOf } from '../projects/projects.js';
import { manufacturingMaterialOf } from '../manufacturing/materialProfile.js';

export const FIDELITY_VIEWS = [
  { name: 'front', azimuth: 0, elevation: 4 },
  { name: 'front-oblique', azimuth: 35, elevation: 25 },
  { name: 'back', azimuth: 180, elevation: 4 },
  { name: 'back-oblique', azimuth: 215, elevation: 25 }
];

// Retain each mesh's UV, alpha and vertex displacement. BasicMaterial would
// silently remove displacement and change the silhouette between passes.
export function reviewMaterial(source, pass) {
  if (!['white', 'albedo'].includes(pass)) throw Error('未知取证通道');
  const m = source.clone();
  m.toneMapped = pass === 'white';
  m.fog = false;
  for (const key of ['normalMap', 'bumpMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'clearcoatMap', 'clearcoatRoughnessMap', 'clearcoatNormalMap', 'iridescenceMap', 'iridescenceThicknessMap', 'sheenColorMap', 'sheenRoughnessMap', 'aoMap', 'lightMap', 'envMap']) if (key in m) m[key] = null;
  for (const key of ['metalness', 'clearcoat', 'iridescence', 'sheen', 'transmission']) if (key in m) m[key] = 0;
  if (m.emissive) m.emissive.set(0);
  if (pass === 'white') {
    m.color.set('#ffffff');
    if (m.map) {
      // Keep map alpha while replacing its RGB: transparent image meshes must
      // not become solid rectangles in the white reference.
      m.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = vec3(1.0);'); };
    }
    m.roughness = .78;
  } else {
    m.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = diffuseColor.rgb;\n#include <opaque_fragment>'); };
  }
  m.customProgramCacheKey = () => `box3d-fidelity-${pass}-v1`;
  return m;
}

export async function settleReviewTextures(engine, camera) {
  clearTimeout(engine._dt); engine._dt = null;
  engine.partTextures?.updateView(camera, engine.renderer);
  await engine.partTextures?.pending;
}

export async function renderFidelityReview(project, { revision, size = 1024 } = {}) {
  if (![768, 1024, 1536].includes(size)) throw Error('取证尺寸须为768、1024或1536');
  const state = await projectStateOf(project), material = manufacturingMaterialOf(state), ctx = boxPreviewContextOf(state, material);
  const host = document.createElement('div');
  host.style.cssText = `position:fixed;left:-12000px;top:0;width:${size}px;height:${size}px;pointer-events:none`;
  document.body.appendChild(host);
  let engine, renderError;
  const started = performance.now();
  try {
    await new Promise((resolve, reject) => {
      engine = new BoxEngine(host, { ...previewPropsOf({ ...state, fold: 100, spin: false, naturalMotion: false, check: 'art' }, material, ctx),
        onPreviewReady: resolve, onPreviewError: error => { renderError = error; reject(error); } });
    });
    engine.stopRendering();
    clearTimeout(engine._dt); engine._dt = null; engine._fitGoal = null;
    engine.controls.enabled = false;
    await engine.studio?.environmentReady;
    // 离屏取证固定画布：宿主观察器在等待贴图期间改写尺寸会让固定 ROI 读错区域（B round9）。
    engine._ro.disconnect();
    engine.renderer.setPixelRatio(1); engine.renderer.setSize(size, size, false);
    const bounds = new THREE.Box3().setFromObject(engine.boxRoot), center = bounds.getCenter(new THREE.Vector3()), radius = bounds.getSize(new THREE.Vector3()).length() / 2;
    const camera = new THREE.PerspectiveCamera(35, 1, .1, Math.max(10000, radius * 30));
    const distance = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.12;
    const images = {}, views = [];
    const originalTone = engine.renderer.toneMapping, originalExposure = engine.renderer.toneMappingExposure;
    for (const view of FIDELITY_VIEWS) {
      const az = THREE.MathUtils.degToRad(view.azimuth), el = THREE.MathUtils.degToRad(view.elevation);
      camera.position.copy(center).add(new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(distance));
      camera.lookAt(center); camera.updateMatrixWorld();
      await settleReviewTextures(engine, camera);
      if (renderError) throw renderError;
      const originals = [], clones = [];
      engine.boxRoot.traverse(mesh => { if (mesh.isMesh) originals.push([mesh, mesh.material]); });
      const canvas = engine.renderer.domElement;
      if (canvas.width !== size || canvas.height !== size) throw Error(`取证画布 ${canvas.width}×${canvas.height} 与 ${size} 不一致`);
      try {
        engine.renderer.render(engine.scene, camera);
        images[`${view.name}-pbr`] = engine.renderer.domElement.toDataURL('image/png');
        for (const pass of ['white', 'albedo']) {
          engine.renderer.toneMapping = pass === 'white' ? originalTone : THREE.NoToneMapping;
          engine.renderer.toneMappingExposure = pass === 'white' ? originalExposure : 1;
          for (const [mesh, original] of originals) {
            const convert = source => { const m = reviewMaterial(source, pass); clones.push(m); return m; };
            mesh.material = Array.isArray(original) ? original.map(convert) : convert(original);
          }
          engine.renderer.render(engine.scene, camera);
          images[`${view.name}-${pass}`] = engine.renderer.domElement.toDataURL('image/png');
        }
      } finally {
        for (const [mesh, original] of originals) mesh.material = original;
        for (const m of clones) m.dispose();
        engine.renderer.toneMapping = originalTone; engine.renderer.toneMappingExposure = originalExposure;
      }
      views.push({ ...view, camera: { projection: 'perspective', fov: camera.fov, aspect: 1, near: camera.near, far: camera.far, position: camera.position.toArray(), target: center.toArray(), matrixWorld: camera.matrixWorld.toArray(), projectionMatrix: camera.projectionMatrix.toArray() }, drawingBuffer: [canvas.width, canvas.height], textureStats: engine.partTextures?.stats() || { mode: 'global-atlas' } });
    }
    return { images, metadata: {
      schema: 'box3d-fidelity-review-v1', projectId: project.meta.id, revision: revision || null, projectName: project.meta.name,
      renderer: `three-${THREE.REVISION}`, size, fold: 100, sourceAppearance: project.appearance, sourceScene: project.scene,
      views, atlas: { width: engine.baked.W, height: engine.baked.H, pixelsPerMm: engine.baked.S },
      rendererSettings: { outputColorSpace: engine.renderer.outputColorSpace, toneMapping: originalTone, exposure: originalExposure, shadowMap: engine.renderer.shadowMap.enabled, samplerBudget: engine.samplerBudget },
      passes: { pbr: '原工程材质与照明；固定取证相机；不是当前屏幕截图', white: '白色粗糙表面；保留网格/位移/alpha、工程照明及色调映射，避免高光硬裁切', albedo: '原烘焙图稿与基色；保留网格/位移/alpha；绕过反射/光照与色调映射；不从图稿消除原有烘焙阴影' },
      limits: ['固定成型态，不覆盖折叠过程或隐藏面', '白模与无光照通道仅改变盒体材质；场景背景/地面不是校对区域', '图稿通道中的箔色只是区域底色，不表示金属反射', '未自动判断美观、相似度或制造可行性'],
      visualAcceptance: 'not-assessed', elapsedMs: performance.now() - started
    } };
  } finally { engine?.dispose(); host.remove(); }
}

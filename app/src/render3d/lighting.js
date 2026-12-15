import { groundShadowMaterial } from './groundShadow.js';
import { setShadowSamples } from './samplerBudget.js';
// 数据驱动摄影棚：背景/环境由 setControls 下发；灯具由 lights spec（v2 数组，见 rig.js）经 setLights 按 id reconcile——
// 新增 id 建灯、消失的 dispose、参数变化就地更新，滑杆拖动不做全量重建；类型或投影角色变化才重建该灯。
// 投影灯（spec 中 shadow:true 的那盏 directional，全数组唯一）独享黄金角多样本软阴影管线 + 加权 ShadowMaterial 承影网；
// 其余 directional 单灯无阴影；point 为 PointLight(decay=2)；hemi 忽略方位/距离。
// 地面布景由 stage.js 独立管理；本模块拥有并释放 background、environment、灯具与阴影承接网。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { environmentPreset } from './presets.js';
import { canvasGradient, domeEnvironment } from './envDome.js';
import { normalizeDomeSpec } from './studioPresets.js';
import { normalizeLights } from './rig.js';

// 点光强度标定：three 物理光度学下 PointLight(decay=2) 照度 E≈I/d²；场景单位为 mm（盒高 ~120，灯距 ~400mm），
// 平行光强度 1 约等于照度 1，故点光 UI 强度 1 需 I≈400²≈1.6e5 才同量级——取 2e5，观感与 directional 对齐。
const POINT_SCALE = 200000;
const AREA_PROXY_SCALE = 0.65;
const lightColor = (light, spec) => spec.colorLinear ? light.color.setRGB(...spec.colorLinear, THREE.LinearSRGBColorSpace) : light.color.set(spec.color);

// Fit real caster bounds and their ground projections. Keep the sub-mm liner
// clearance intact; light-space precision, not an enlarged gap, resolves it.
export function fitWindowLinerShadow(light, bounds, resolution = 2048) {
  light.updateWorldMatrix(true, false); light.target.updateWorldMatrix(true, false);
  light.shadow.updateMatrices(light);
  const camera = light.shadow.camera, local = new THREE.Box3();
  const direction = light.target.getWorldPosition(new THREE.Vector3()).sub(light.getWorldPosition(new THREE.Vector3())).normalize();
  for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
    const point = new THREE.Vector3(x, y, z);
    local.expandByPoint(point.clone().applyMatrix4(camera.matrixWorldInverse));
    if (direction.y < -.01) local.expandByPoint(point.addScaledVector(direction, -point.y / direction.y).applyMatrix4(camera.matrixWorldInverse));
  }
  // Directional light has an orthographic frustum: an unfolded sheet can
  // extend behind its reference position, so keep the signed near plane.
  Object.assign(camera, { left: local.min.x - 2, right: local.max.x + 2, bottom: local.min.y - 2, top: local.max.y + 2, near: -local.max.z - 2, far: -local.min.z + 2 });
  camera.updateProjectionMatrix();
  if (light.shadow.mapSize.x !== resolution) { light.shadow.map?.dispose(); light.shadow.map = null; light.shadow.mapSize.set(resolution, resolution); }
  light.shadow.bias = .00001; light.shadow.normalBias = .005; light.shadow.radius = 1;
  light.shadow.needsUpdate = true;
  return (camera.right - camera.left) / resolution;
}

const CONTACT_SIZE = 2048, CONTACT_BAND_MM = 3;
// Separate depth map for the window receivers. XY follows the actual cutout
// region in light space; depth keeps every caster of the whole box.
function fitContactShadow(light, region, casters) {
  light.updateMatrixWorld(); light.target.updateMatrixWorld();
  light.shadow.updateMatrices(light);
  const camera = light.shadow.camera, xy = new THREE.Box3(), z = new THREE.Box3();
  for (const [box, out] of [[region, xy], [casters, z], [region, z]]) for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const w of [box.min.z, box.max.z])
    out.expandByPoint(new THREE.Vector3(x, y, w).applyMatrix4(camera.matrixWorldInverse));
  Object.assign(camera, { left: xy.min.x - 1, right: xy.max.x + 1, bottom: xy.min.y - 1, top: xy.max.y + 1, near: -z.max.z - 2, far: -z.min.z + 2 });
  camera.updateProjectionMatrix();
  light.shadow.updateMatrices(light);
  return [CONTACT_BAND_MM / (camera.right - camera.left), CONTACT_BAND_MM / (camera.top - camera.bottom)];
}

function samplePattern(count) {
  if(count===1)return [[0,0]];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: count }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / count), a = i * goldenAngle + Math.PI / 9;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
}

export const PROGRESSIVE_SAMPLES=16;
// Interleave radii so the first few frames already span the whole light.
const disk=samplePattern(PROGRESSIVE_SAMPLES);
const progressiveOffsets=disk.map((_,i)=>disk[i*7%PROGRESSIVE_SAMPLES]);

const isColor = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
// 方位/高度 → 光源位置（与 rig.js 同一约定：x=cosE·cosA，y=sinE，z=cosE·sinA）
const spherical = (az, el, dist) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return [dist * Math.cos(e) * Math.cos(a), dist * Math.sin(e), dist * Math.cos(e) * Math.sin(a)]; };
// 单背景色推导三档径向渐变幕（dome.bg 缺失时用）
const shadeBg = hex => {
  const n = parseInt(hex.slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255];
  const s = f => '#' + c.map(v => Math.round(Math.min(255, v * f)).toString(16).padStart(2, '0')).join('');
  return [s(1), s(0.9), s(0.78)];
};

export function setupStudio(renderer, scene, shadowSampleCount = 5) {
  const group = new THREE.Group(); group.name = 'Box3DStudio'; scene.add(group);
  let dome = normalizeDomeSpec(null), domeStr = '';
  let backdrop = canvasGradient(dome.bg, true), fallbackTarget = domeEnvironment(renderer, dome);
  const bgColor = new THREE.Color('#e8e4dc');
  let backgroundMode = 'gradient', backgroundBlur = 0.35;
  scene.background = backdrop; scene.environment = fallbackTarget.texture;

  let activeShadowSamples = shadowSampleCount;
  let sampleOffsets = samplePattern(shadowSampleCount);
  const catcherGeo = new THREE.CircleGeometry(2500, 64), catcherMat = groundShadowMaterial(shadowSampleCount);
  const catcher = new THREE.Mesh(catcherGeo, catcherMat); catcher.rotation.x = -Math.PI / 2; catcher.receiveShadow = true; group.add(catcher);
  catcher.position.y=.01;

  // 动态灯具表：id → { type, role:'shadow'|'plain', lights:THREE.Light[], areaLight, spec }
  const entries = new Map();
  let shadowSoftness = 20;
  let shadowExtent = 220, shadowHeight = 120, refining = null;
  const sourceRadius = () => shadowSoftness * 1.1;

  const disposeEntry = e => {
    e.lights.forEach(l => { group.remove(l); if (l.target) group.remove(l.target); l.dispose(); });
    if (e.areaLight) {
      group.remove(e.areaLight.target); group.remove(e.areaLight); e.areaLight.dispose();
    }
  };

  // A directional light has no physical near plane. Keep the box and the
  // receiver in its orthographic depth range even for a close or distant rig.
  const fitDepth = light => {
    const camera=light.shadow.camera, distance=light.position.length(), reach=shadowExtent*1.5;
    camera.near=Math.min(.5,distance-reach);
    camera.far=Math.max(1600,distance+reach);
    camera.updateProjectionMatrix();
  };
  const configureShadowLight = light => {
    light.shadow.camera.left = -shadowExtent; light.shadow.camera.right = shadowExtent;
    light.shadow.camera.top = shadowExtent; light.shadow.camera.bottom = -shadowExtent;
    fitDepth(light);
    light.shadow.bias = -0.00008; light.shadow.normalBias = 0.04; light.shadow.radius = 8;
    light.shadow.needsUpdate = true;
  };

  const contactLight = new THREE.DirectionalLight(), contactDepth = new THREE.MeshBasicMaterial({ side: THREE.BackSide, colorWrite: false });
  contactLight.shadow.mapSize.set(CONTACT_SIZE, CONTACT_SIZE);
  const contactTarget = new THREE.WebGLRenderTarget(CONTACT_SIZE, CONTACT_SIZE);
  contactTarget.depthTexture = new THREE.DepthTexture(CONTACT_SIZE, CONTACT_SIZE, THREE.UnsignedIntType);
  Object.assign(contactTarget.depthTexture, { format: THREE.DepthFormat, compareFunction: THREE.LessEqualCompare, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const contactUniforms = {
    box3dContactMap: { value: contactTarget.depthTexture }, box3dContactMatrix: { value: contactLight.shadow.matrix }, box3dContactNormalBias: { value: .005 }, box3dContactBias: { value: .00001 },
    box3dContactMapSize: { value: new THREE.Vector2(CONTACT_SIZE, CONTACT_SIZE) }, box3dContactIntensity: { value: 1 }, box3dContactWorldDir: { value: new THREE.Vector3(0, 1, 0) },
    box3dContactCos: { value: 1 }, box3dContactEnabled: { value: 0 }, box3dContactBand: { value: new THREE.Vector2(.01, .01) }
  };
  let contactRegion = null, contactRendering = false;
  const renderContact = (renderer, root) => {
    const regions = contactRegion?.() || [], entry = [...entries.values()].filter(e => e.role === 'shadow' && e.spec.on).sort((a, b) => b.spec.intensity - a.spec.intensity)[0];
    const lights = entry?.lights.filter(l => l.castShadow) || [];
    contactUniforms.box3dContactEnabled.value = 0;
    if (!regions.length || !lights.length) return;
    const target = lights[0].target.getWorldPosition(new THREE.Vector3()), source = new THREE.Vector3();
    for (const light of lights) source.add(light.getWorldPosition(new THREE.Vector3()));
    contactLight.position.copy(source.divideScalar(lights.length)); contactLight.target.position.copy(target);
    const direction = contactLight.position.clone().sub(target).normalize(), casters = new THREE.Box3().setFromObject(root), middle = casters.getCenter(new THREE.Vector3());
    // 一张图只覆盖朝光的窗口；背光窗口的接收面 N·L<0，不需要接触阴影。
    // 只按窗口包络最薄的轴（窗口外法线）比较，掠射光下前后窗的左右错位不参与。
    const facing = box => { const size = box.getSize(new THREE.Vector3()).toArray(), k = size.indexOf(Math.min(...size)); return (box.getCenter(new THREE.Vector3()).getComponent(k) - middle.getComponent(k)) * direction.getComponent(k); };
    const region = regions.reduce((best, box) => facing(box) > facing(best) ? box : best);
    contactUniforms.box3dContactWorldDir.value.copy(direction);
    // Cone of the soft-source samples; other shadow entries keep their own maps.
    contactUniforms.box3dContactCos.value = Math.min(...lights.map(l => l.getWorldPosition(new THREE.Vector3()).sub(l.target.getWorldPosition(new THREE.Vector3())).normalize().dot(direction))) - 1e-4;
    contactUniforms.box3dContactBand.value.set(...fitContactShadow(contactLight, region, casters));
    contactUniforms.box3dContactIntensity.value = lights[0].shadow.intensity;
    const previous = renderer.getRenderTarget(), hidden = [], background = scene.background, shadows = renderer.shadowMap.enabled;
    scene.traverse(o => { if (o.isMesh && o.visible && !o.castShadow) { hidden.push(o); o.visible = false; } });
    group.visible = false; scene.background = null; scene.overrideMaterial = contactDepth; renderer.shadowMap.enabled = false; contactRendering = true;
    try {
      renderer.setRenderTarget(contactTarget); renderer.clear(); renderer.render(scene, contactLight.shadow.camera);
    } finally {
      contactRendering = false; renderer.shadowMap.enabled = shadows; scene.overrideMaterial = null; scene.background = background; group.visible = true;
      hidden.forEach(o => { o.visible = true; }); renderer.setRenderTarget(previous);
    }
    contactUniforms.box3dContactEnabled.value = 1;
  };

  const previousBeforeRender = scene.onBeforeRender;
  let precisionActive = false;
  const beforeRender = function (...args) {
    if (contactRendering) return;
    previousBeforeRender.apply(this, args);
    const shadowMap = args[0]?.shadowMap;
    if (shadowMap?.autoUpdate === false && !shadowMap.needsUpdate) return;
    let root;
    scene.traverse(child => { if (child.userData.windowLinerShadow) root = child; });
    if (root) {
      const bounds = new THREE.Box3().setFromObject(root);
      entries.forEach(e => { if (e.role === 'shadow') e.lights.forEach(light => fitWindowLinerShadow(light, bounds)); });
      renderContact(args[0], root);
      precisionActive = true;
    } else if (precisionActive) {
      contactUniforms.box3dContactEnabled.value = 0;
      entries.forEach(e => { if (e.role === 'shadow') e.lights.forEach(light => { configureShadowLight(light); light.shadow.map?.dispose(); light.shadow.map = null; light.shadow.mapSize.set(1024, 1024); }); });
      precisionActive = false;
    }
    for (const e of entries.values()) if (e.role === 'shadow' && e.spec.on && activeShadowSamples) {
      const count = refining == null ? activeShadowSamples : PROGRESSIVE_SAMPLES;
      const spread = sourceRadius() / (e.spec.distance * Math.sqrt(count));
      catcherMat.userData.updateGround(e.lights,shadowHeight,spread,(refining ?? 0)*2.4);
    }
  };
  scene.onBeforeRender = beforeRender;

  // 投影灯多样本摆放：base 球坐标 + 正切平面黄金角偏移（偏移半径 = 软源尺度）
  const placeShadowEntry = (e,offsets=sampleOffsets) => {
    const s = e.spec;
    const base = new THREE.Vector3(...spherical(s.azimuth, s.elevation, s.distance));
    const a = s.azimuth * Math.PI / 180;
    const direction = base.clone().normalize(), tangent = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    const bitangent = new THREE.Vector3().crossVectors(direction, tangent).normalize();
    const radius = sourceRadius();
    e.lights.forEach((light, i) => {
      const off = offsets[i] || [0, 0];
      light.position.copy(base).addScaledVector(tangent, off[0] * radius).addScaledVector(bitangent, off[1] * radius);
    });
  };

  const makeEntry = spec => {
    const role = spec.type === 'directional' && spec.shadow ? 'shadow' : 'plain';
    const hasArea = ['directional','point'].includes(spec.type) && spec.areaIntensity > 0;
    const e = { type: spec.type, role, hasArea, lights: [], areaLight: null, spec };
    if (role === 'shadow') {
      e.lights = Array.from({ length: shadowSampleCount }, () => {
        const light = new THREE.DirectionalLight(0xffffff, 0);
        light.castShadow = true; light.shadow.mapSize.set(1024, 1024);
        configureShadowLight(light);
        return light;
      });
    } else if (spec.type === 'area') {
      // LTC belongs to Three's shared uniform library, not one studio lifetime.
      if (!THREE.UniformsLib.LTC_FLOAT_1) RectAreaLightUniformsLib.init();
      e.lights = [new THREE.RectAreaLight(0xffffff, 0, spec.areaWidth, spec.areaHeight)];
    } else if (spec.type === 'point') {
      e.lights = [new THREE.PointLight(0xffffff, 0, 0, 2)]; // decay=2 物理衰减，无阴影
    } else if (spec.type === 'hemi') {
      e.lights = [new THREE.HemisphereLight(0xf2f3f2, 0x68645d, 0)];
    } else {
      e.lights = [new THREE.DirectionalLight(0xffffff, 0)];
    }
    e.lights.forEach(l => { group.add(l); if (l.target) group.add(l.target); });
    if (hasArea) {
      e.areaLight = new THREE.DirectionalLight(0xffffff, 0);
      e.areaLight.userData.labLightRole = 'softbox-proxy';
      group.add(e.areaLight.target); group.add(e.areaLight);
    }
    return e;
  };

  const applyAreaLight = (e, spec) => {
    if (!e.areaLight) return;
    const p = new THREE.Vector3(...spherical(spec.azimuth, spec.elevation, spec.distance));
    const targetY = spec.areaTargetY;
    if (spec.type === 'directional') p.y += targetY;
    lightColor(e.areaLight, spec); e.areaLight.intensity = spec.areaIntensity * AREA_PROXY_SCALE;
    e.areaLight.position.copy(p); e.areaLight.target.position.set(0, targetY, 0);
    e.areaLight.visible = spec.on;
  };

  // 就地更新：颜色/强度/开关/位置，不重建灯对象（shadow entry 只重摆样本）
  const applyEntry = (e, spec) => {
    e.spec = spec;
    if (e.role === 'shadow') {
      e.lights.forEach(l => lightColor(l, spec));
      setShadowSamples(e.lights, { count: activeShadowSamples, intensity: spec.intensity, visible: spec.on });
      placeShadowEntry(e);
      if (!precisionActive) e.lights.forEach(fitDepth);
    } else if (spec.type === 'area') {
      const l = e.lights[0];
      lightColor(l, spec); l.intensity = spec.intensity; l.visible = spec.on;
      l.width = spec.areaWidth; l.height = spec.areaHeight;
      l.position.fromArray(spec.position); l.lookAt(new THREE.Vector3(...spec.target)); l.rotateZ(THREE.MathUtils.degToRad(spec.roll));
    } else if (spec.type === 'point') {
      const l = e.lights[0];
      lightColor(l, spec); l.intensity = spec.intensity * POINT_SCALE; l.visible = spec.on;
      l.position.set(...spherical(spec.azimuth, spec.elevation, spec.distance));
    } else if (spec.type === 'hemi') {
      const l = e.lights[0];
      lightColor(l, spec); l.groundColor.set(spec.groundColor); l.intensity = spec.intensity; l.visible = spec.on;
    } else {
      const l = e.lights[0];
      lightColor(l, spec); l.intensity = spec.intensity; l.visible = spec.on;
      l.position.set(...(spec.position || spherical(spec.azimuth, spec.elevation, spec.distance)));
      l.target.position.set(...(spec.target || [0,0,0]));
    }
    applyAreaLight(e, spec);
  };

  // spec（数组或 JSON 字符串）→ normalizeLights 统一 v2（v1 形态自动迁移，shadow 强制唯一）→ 按 id reconcile
  const setLights = spec => {
    let arr = spec;
    if (typeof spec === 'string') { try { arr = JSON.parse(spec); } catch (_) { return; } }
    const list = normalizeLights(arr);
    const seen = new Set();
    for (const s of list) {
      seen.add(s.id);
      const role = s.type === 'directional' && s.shadow ? 'shadow' : 'plain';
      const hasArea = ['directional','point'].includes(s.type) && s.areaIntensity > 0;
      let e = entries.get(s.id);
      if (e && (e.type !== s.type || e.role !== role || e.hasArea !== hasArea)) { disposeEntry(e); entries.delete(s.id); e = null; } // 类型、投影角色或伴生柔光面变化时重建
      if (!e) { e = makeEntry(s); entries.set(s.id, e); }
      applyEntry(e, s);
    }
    for (const [id, e] of [...entries]) if (!seen.has(id)) { disposeEntry(e); entries.delete(id); }
  };

  // ---- P3 视口 helper：屏幕恒定大小的灯位图标（Sprite + canvas 纹理，sizeAttenuation:false），
  // 平行光额外一条从灯位指向盒心的细线（不参加拾取）；hemi 无位置不出 helper。
  // 选中态换金色描边纹理，关灯 opacity 0.35。engine 在 setLights 后调 updateHelpers() 同步。 ----
  const helperGroup = new THREE.Group(); helperGroup.name = 'Box3DLightHelpers'; helperGroup.visible = false; group.add(helperGroup);
  const helperEntries = new Map(); // id → { sprite, mat, tex, line, lineGeo, lineMat, color, selected }
  let helpersVisible = false, helperSelectedId = null;
  const helperTarget = new THREE.Vector3(0, 42, 0); // 盒心参考点（engine 按盒高经 setHelperTarget 下发）

  const helperTexture = (type, color, selected) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const cx = cv.getContext('2d');
    cx.beginPath(); cx.arc(32, 32, 21, 0, Math.PI * 2); cx.fillStyle = color; cx.fill();
    cx.lineWidth = 3; cx.strokeStyle = 'rgba(20,16,12,0.55)'; cx.stroke();
    if (type === 'directional') { // 方向刻度：盘内白色箭头（朝盒心方向示意）
      cx.strokeStyle = 'rgba(255,255,255,0.92)'; cx.lineWidth = 4; cx.lineCap = 'round';
      cx.beginPath(); cx.moveTo(32, 22); cx.lineTo(32, 37); cx.stroke();
      cx.beginPath(); cx.moveTo(26, 32); cx.lineTo(32, 39); cx.lineTo(38, 32); cx.stroke();
    }
    if (selected) { cx.beginPath(); cx.arc(32, 32, 27, 0, Math.PI * 2); cx.lineWidth = 5; cx.strokeStyle = '#C9A227'; cx.stroke(); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  const disposeHelper = h => {
    helperGroup.remove(h.sprite); if (h.line) helperGroup.remove(h.line);
    h.tex.dispose(); h.mat.dispose();
    if (h.line) { h.lineGeo.dispose(); h.lineMat.dispose(); }
  };
  const updateHelper = (h, e) => {
    const spec = e.spec;
    const p = e.role === 'shadow' ? spherical(spec.azimuth, spec.elevation, spec.distance)
      : [e.lights[0].position.x, e.lights[0].position.y, e.lights[0].position.z];
    h.sprite.position.set(p[0], p[1], p[2]);
    h.mat.opacity = spec.on ? 1 : 0.35;
    const sel = helperSelectedId === spec.id;
    if (h.color !== spec.color || h.selected !== sel) { // 颜色/选中态变化 → 重画纹理
      h.color = spec.color; h.selected = sel;
      const old = h.tex; h.tex = helperTexture(e.type, spec.color, sel); h.mat.map = h.tex; h.mat.needsUpdate = true; old.dispose();
    }
    if (h.line) {
      const arr = h.lineGeo.attributes.position.array;
      const target = spec.target || helperTarget.toArray();
      arr[0] = p[0]; arr[1] = p[1]; arr[2] = p[2]; arr[3] = target[0]; arr[4] = target[1]; arr[5] = target[2];
      h.lineGeo.attributes.position.needsUpdate = true;
      h.lineMat.color.set(spec.color); h.lineMat.opacity = spec.on ? 0.45 : 0.15;
    }
  };
  const makeHelper = e => {
    const spec = e.spec, sel = helperSelectedId === spec.id;
    const tex = helperTexture(e.type, spec.color, sel);
    const mat = new THREE.SpriteMaterial({ map: tex, sizeAttenuation: false, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat); sprite.scale.set(0.05, 0.05, 1); sprite.renderOrder = 30; sprite.userData.lightId = spec.id;
    helperGroup.add(sprite);
    const h = { sprite, mat, tex, color: spec.color, selected: sel, type: e.type, line: null, lineGeo: null, lineMat: null };
    if (e.type === 'directional' || e.type === 'area') {
      h.lineGeo = new THREE.BufferGeometry();
      h.lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      h.lineMat = new THREE.LineBasicMaterial({ color: spec.color, transparent: true, opacity: 0.45 });
      h.line = new THREE.Line(h.lineGeo, h.lineMat); h.line.renderOrder = 29; h.line.raycast = () => {}; // 细线不参加拾取
      helperGroup.add(h.line);
    }
    updateHelper(h, e);
    return h;
  };
  // 与灯具表对齐：新增建 helper、消失或变 hemi 销毁、参数就地同步
  const updateHelpers = () => {
    for (const [id, e] of entries) {
      if (e.type === 'hemi') continue;
      let h = helperEntries.get(id);
      if (h && h.type !== e.type) { disposeHelper(h); helperEntries.delete(id); h = null; }
      if (!h) { h = makeHelper(e); helperEntries.set(id, h); } else updateHelper(h, e);
    }
    for (const [id, h] of [...helperEntries]) { const e = entries.get(id); if (!e || e.type === 'hemi') { disposeHelper(h); helperEntries.delete(id); } }
  };

  let alive = true, generation = 0, activeHdriTarget = null, environmentReady = Promise.resolve(true);
  const syncBackground = () => {
    if (!alive) return;
    scene.background = backgroundMode === 'hdri' ? (activeHdriTarget ? activeHdriTarget.texture : fallbackTarget.texture)
      : backgroundMode === 'color' ? bgColor : backdrop;
    scene.backgroundBlurriness = backgroundMode === 'hdri' ? backgroundBlur : 0;
  };
  // Targets belong to this renderer. Keep just the two most recent fixed environments.
  const environments=new Map();
  const activate=(id,target)=>{
    environments.delete(id);
    environments.set(id,target);
    if(environments.size>2){
      const oldest=environments.keys().next().value;
      environments.get(oldest).dispose();environments.delete(oldest);
    }
    activeHdriTarget=target;
    scene.environment=target.texture;
    syncBackground();
  };
  const useFallback = () => {
    activeHdriTarget = null;
    if (alive) scene.environment = fallbackTarget.texture;
    syncBackground();
  };
  const setEnvironment = sourceId => {
    const source = environmentPreset(sourceId), token = ++generation;
    if(environments.has(source.id)){
      activate(source.id,environments.get(source.id));
      return environmentReady=Promise.resolve(true);
    }
    if (source.id === 'room-neutral') {
      let room = null, pm = null, candidate = null;
      try {
        room = new RoomEnvironment();
        pm = new THREE.PMREMGenerator(renderer);
        candidate = pm.fromScene(room, 0.04);
        activate(source.id,candidate); candidate=null;
        environmentReady = Promise.resolve(true);
      } catch (error) {
        useFallback();
        console.warn('RoomEnvironment 加载失败，已回退程序化影棚。', error);
        environmentReady = Promise.resolve(false);
      } finally {
        if (candidate) candidate.dispose();
        if (room) room.dispose();
        if (pm) pm.dispose();
      }
      return environmentReady;
    }
    if (!source.url) {
      useFallback();
      environmentReady = Promise.resolve(true);
      return environmentReady;
    }
    environmentReady = (async () => {
      let raw = null, candidate = null, envPm = null;
      try {
        raw = await new HDRLoader().loadAsync(source.url);
        if (!alive || token !== generation) return false;
        envPm = new THREE.PMREMGenerator(renderer);
        candidate = envPm.fromEquirectangular(raw);
        if (!alive || token !== generation) return false;
        activate(source.id,candidate); candidate=null;
        return true;
      } catch (error) {
        if (alive && token === generation) {
          useFallback();
          console.warn('HDRI 加载失败，已回退程序化影棚：' + source.id, error);
        }
        return false;
      } finally {
        if (raw) raw.dispose();
        if (candidate) candidate.dispose();
        if (envPm) envPm.dispose();
      }
    })();
    return environmentReady;
  };
  // 穹顶 spec（JSON 字符串）变化时重建程序化环境与背景幕；字符串相等短路，避免无关控制触发 PMREM
  const rebuildDome = specStr => {
    let parsed = null;
    try { parsed = JSON.parse(specStr); } catch (_) { return; }
    domeStr = specStr; dome = normalizeDomeSpec(parsed);
    const oldBackdrop = backdrop, oldFallback = fallbackTarget;
    backdrop = canvasGradient(dome.bg || shadeBg('#' + bgColor.getHexString()), true);
    fallbackTarget = domeEnvironment(renderer, dome);
    if (scene.environment === oldFallback.texture) scene.environment = fallbackTarget.texture;
    syncBackground();
    oldBackdrop.dispose(); oldFallback.dispose();
  };
  const setControls = controls => {
    const finite = (v, fn) => { const n = +v; if (Number.isFinite(n)) fn(n); };
    finite(controls.environmentIntensity, v => { scene.environmentIntensity = v; });
    finite(controls.environmentRotation, v => { scene.environmentRotation.y = THREE.MathUtils.degToRad(v); scene.backgroundRotation.y = scene.environmentRotation.y; });
    if (controls.backgroundMode === 'gradient' || controls.backgroundMode === 'hdri' || controls.backgroundMode === 'color') backgroundMode = controls.backgroundMode;
    if (isColor(controls.backgroundColor)) bgColor.set(controls.backgroundColor);
    finite(controls.backgroundBlur, v => { backgroundBlur = v; });
    if (typeof controls.domeSpec === 'string' && controls.domeSpec && controls.domeSpec !== domeStr) rebuildDome(controls.domeSpec);
    finite(controls.shadowSoftness, v => { shadowSoftness = v; entries.forEach(e => { if (e.role === 'shadow') placeShadowEntry(e); }); });
    finite(controls.shadowOpacity, v => { catcherMat.opacity = v; catcherMat.needsUpdate = true; });
    syncBackground();
  };
  const api = {
    catcher, shadowSampleCount, setEnvironment, setControls, setLights, contactUniforms,
    // 引擎提供窗口接收区域（世界坐标 Box3 或 null）；仅窗口内袋启用接触阴影图。
    setContactRegion(fn) { contactRegion = fn; },
    areaLightCount() { return [...entries.values()].filter(e => e.type === 'area' && e.lights[0].visible).length; },
    requestedShadowSamples() { return [...entries.values()].some(e => e.role === 'shadow' && e.spec.on) ? shadowSampleCount : 0; },
    placeShadowSample(index) {
      refining=index;
      const offsets=index==null?sampleOffsets:[progressiveOffsets[index]];
      entries.forEach(e=>{if(e.role==='shadow')placeShadowEntry(e,offsets);});
    },
    setShadowSampleBudget(count) {
      if (count === activeShadowSamples) return;
      activeShadowSamples = count; sampleOffsets = samplePattern(count);
      entries.forEach(e => { if (e.role === 'shadow') applyEntry(e, e.spec); });
    },
    // P3 helper 层用：灯具访问（Map 副本，值为该灯主对象）与基位置查询（hemi 无位置返回 null）
    // Pass the centre of the emitter once. Individual shadow samples share
    // its power and would otherwise become several separate suns in Cycles.
    shotLighting() {
      const lights=[];
      for(const {spec:s,lights:[l],areaLight} of entries.values()){
        if(!s.on)continue;
        const source={type:s.type,color:l.color.toArray(),intensity:s.intensity,shadow:s.shadow,
          position:s.shadow?spherical(s.azimuth,s.elevation,s.distance):l.position.toArray(),
          target:l.target?.position.toArray()||s.target||[0,0,0]};
        if(s.type==='point')source.intensity=l.intensity;
        if(s.type==='area')Object.assign(source,{width:l.width,height:l.height,roll:s.roll});
        if(s.type==='hemi')source.ground=l.groundColor.toArray();
        lights.push(source);
        if(areaLight)lights.push({type:'directional',position:areaLight.position.toArray(),target:areaLight.target.position.toArray(),
          color:areaLight.color.toArray(),intensity:areaLight.intensity,shadow:false});
      }
      return {lights,dome,shadowSoftness};
    },
    lightsById() { return new Map([...entries].map(([id, e]) => [id, e.lights[0]])); },
    lightPositionOf(id) {
      const e = entries.get(id);
      if (!e || e.type === 'hemi') return null;
      const p = e.role === 'shadow' ? new THREE.Vector3(...spherical(e.spec.azimuth, e.spec.elevation, e.spec.distance)) : e.lights[0].position;
      return [p.x, p.y, p.z];
    },
    // P3 helper 编辑 API
    setHelpersVisible(v) { helpersVisible = !!v; helperGroup.visible = helpersVisible; },
    setHelperSelected(id) { const next = id || null; if (helperSelectedId === next) return; helperSelectedId = next; updateHelpers(); },
    setHelperTarget(x, y, z) { helperTarget.set(x, y, z); updateHelpers(); },
    setShadowBounds(l, w, h) {
      shadowHeight = Math.max(1, +h || 1);
      shadowExtent = Math.min(600, Math.max(155, Math.max(+l || 0, +w || 0, +h || 0) * 1.3));
      entries.forEach(e => { if (e.role === 'shadow') e.lights.forEach(configureShadowLight); });
    },
    updateHelpers,
    lightAnglesOf(id) { const e = entries.get(id); return e && e.type !== 'hemi' ? { azimuth: e.spec.azimuth, elevation: e.spec.elevation } : null; },
    helperCenter() { return [helperTarget.x, helperTarget.y, helperTarget.z]; },
    // 只测 sprite：屏幕恒定大小 → 拾取半径随深度线性放大（0.5·scale·depth，放宽 1.4 倍），取最近一盏
    pickHelper(raycaster) {
      if (!helpersVisible) return null;
      const c = new THREE.Vector3(); let best = null, bestDist = Infinity;
      const cam = raycaster.camera;
      const orthoRadius = cam && cam.isOrthographicCamera
        ? Math.max(1e-6, (cam.top - cam.bottom) / Math.max(1e-6, cam.zoom)) * 0.025 * 1.4
        : null;
      for (const [id, h] of helperEntries) {
        h.sprite.getWorldPosition(c);
        const dist = raycaster.ray.origin.distanceTo(c);
        const radius = orthoRadius == null ? h.sprite.scale.y * 0.5 * dist * 1.4 : orthoRadius;
        if (raycaster.ray.distanceToPoint(c) <= radius && dist < bestDist) { best = id; bestDist = dist; }
      }
      return best;
    },
    get environmentReady() { return environmentReady; },
    dispose() {
      if (scene.onBeforeRender === beforeRender) scene.onBeforeRender = previousBeforeRender;
      alive = false; generation++;
      if (scene.background === backdrop || scene.background === bgColor || scene.background === fallbackTarget.texture || scene.background === (activeHdriTarget && activeHdriTarget.texture)) scene.background = null;
      if (scene.environment === fallbackTarget.texture || scene.environment === (activeHdriTarget && activeHdriTarget.texture)) scene.environment = null;
      scene.environmentIntensity = 1; scene.backgroundBlurriness = 0; scene.environmentRotation.set(0, 0, 0); scene.backgroundRotation.set(0, 0, 0);
      scene.remove(group);
      entries.forEach(disposeEntry); entries.clear();
      helperEntries.forEach(disposeHelper); helperEntries.clear();
      catcherGeo.dispose(); catcherMat.dispose(); contactDepth.dispose(); contactTarget.dispose(); contactLight.dispose();
      environments.forEach(target=>target.dispose());environments.clear();activeHdriTarget=null;
      fallbackTarget.dispose(); backdrop.dispose();
    }
  };
  return api;
}

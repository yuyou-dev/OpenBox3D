import { installAtlasSamplerSharing, bindWindowLight, installWindowLight } from './samplerBudget.js';
// 材质装配：单 MeshPhysicalMaterial 挂全套图集贴图——烫金(metalnessMap)×压纹(normal+displacement) 天然叠加
import * as THREE from 'three';
import { resolvePaper, resolveFilm } from '../materials/substrates.js';

const clearcoatCoverage = new WeakMap();
function isZeroClearcoat(texture) {
  if (!texture?.image?.getContext) return false;
  const previous = clearcoatCoverage.get(texture);
  if (previous?.version === texture.version) return previous.zero;
  const image = texture.image, pixels = image.getContext('2d').getImageData(0, 0, image.width, image.height).data;
  let zero = true;
  for (let i = 0; i < pixels.length; i += 4) if (pixels[i] !== 0) { zero = false; break; }
  clearcoatCoverage.set(texture, { version: texture.version, zero });
  return zero;
}

export function makeAtlasTextures(baked) {
  const mk = (c, srgb) => {
    const x = new THREE.CanvasTexture(c);
    if (srgb) x.colorSpace = THREE.SRGBColorSpace;
    x.anisotropy = 8;
    return x;
  };
  // 检查模式「烫金版」显示金+银并集 mask（maskFoil 画布本体保持金箔单通道，供粗糙度重绘）
  const foilAll = baked.hasSilver && baked.maskSilver ? (() => {
    const c = document.createElement('canvas'); c.width = baked.maskFoil.width; c.height = baked.maskFoil.height;
    const g = c.getContext('2d'); g.drawImage(baked.maskFoil, 0, 0); g.drawImage(baked.maskSilver, 0, 0);
    return c;
  })() : baked.maskFoil;
  const precise=data=>{const t=new THREE.DataTexture(data,baked.W,baked.H,THREE.RGBAFormat,THREE.HalfFloatType);t.flipY=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;return t;};
  const normal=baked.normalData?precise(baked.normalData):mk(baked.normalFull);
  const coat=baked.coatData?precise(baked.coatData):null;
  return {
    map: mk(baked.colorC, true), emissive: baked.extras?.hasLuminous ? mk(baked.emissiveC, true) : null, sheen: baked.sheenC ? mk(baked.sheenC, true) : null,
    normal, normalPaper: baked.normalData || baked.normalFull === baked.normalPaper ? normal : mk(baked.normalPaper), normalCoat:coat, optical:!!baked.normalData, physicalNormals:!!baked.directionalSampling,
    rough: mk(baked.roughC), metal: mk(baked.metalC), relativeInk: baked.relativeInk,
    cc: mk(baked.ccC), ccR: mk(baked.ccRC),
    disp: baked.relief ? (() => { const t = new THREE.DataTexture(baked.relief.displacementHeights || baked.relief.heights, baked.W, baked.H, THREE.RedFormat, THREE.FloatType); t.flipY = true; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })() : mk(baked.dispC),
    checker: mk(baked.checkerC, true),
    maskFoil: mk(foilAll, true), maskUv: mk(baked.maskUv, true), maskGloss: mk(baked.maskGloss, true), maskHolo: baked.maskHolo ? mk(baked.maskHolo, true) : null, dispCheck: mk(baked.dispC, true)
  };
}

export function disposeTextures(tex) {
  if (!tex) return;
  [...new Set(Object.values(tex))].forEach(t => t && t.dispose && t.dispose());
}

// flags: { check:'art'|'foil'|'suv'|'gloss'|'emb'|'checker', embOn, embDepth, embBoost, embDir, hasEmb }
export function applyFaceMaterial(faceMat, appearance, tex, flags) {
  const paper = resolvePaper(appearance.paperId, appearance.materialSources), film = resolveFilm(appearance.filmId, appearance.materialSources);
  installAtlasSamplerSharing(faceMat, { relativeInk: tex.relativeInk, physicalTangents: tex.physicalNormals, stableAreaFrame: flags.areaLights > 0, contactShadow: flags.contactShadow, windowLight: flags.check==='art' && flags.windowLight });
  faceMat.userData.zeroClearcoatOmitted = false;
  const check = flags.check || 'art';
  // 检查模式：单通道直出，关闭其余贴图
  if (check !== 'art') {
    faceMat.color.set(0xffffff);
    faceMat.map = check === 'checker' ? tex.checker : check === 'foil' ? tex.maskFoil : check === 'suv' ? tex.maskUv : check === 'gloss' ? tex.maskGloss : check === 'holo' ? tex.maskHolo : tex.dispCheck;
    faceMat.roughnessMap = null; faceMat.roughness = check === 'emb' ? 0.4 : 0.65;
    faceMat.metalnessMap = null; faceMat.metalness = 0;
    faceMat.clearcoatMap = null; faceMat.clearcoatRoughnessMap = null; faceMat.clearcoat = 0;
    faceMat.normalMap = null; faceMat.clearcoatNormalMap = null;
    faceMat.displacementMap = null; faceMat.displacementScale = 0;
    faceMat.sheen = 0; faceMat.envMapIntensity = 1;
    faceMat.iridescence = 0; faceMat.iridescenceMap = null; faceMat.iridescenceThicknessMap = null;
    faceMat.emissive.set(0); faceMat.emissiveMap = null; faceMat.emissiveIntensity = 1;
    faceMat.transmission = 0; faceMat.thickness = 0; faceMat.ior = 1.5; faceMat.sheenColorMap = null;
    faceMat.needsUpdate = true;
    return;
  }
  faceMat.color.set(0xffffff);            // albedo 图集含纸基色，color 置白避免叠乘
  faceMat.map = tex.map;
  faceMat.roughness = 1; faceMat.roughnessMap = tex.rough;
  faceMat.metalness = Math.max(0, Math.min(1, appearance.foilMetalness == null ? 1 : appearance.foilMetalness)); faceMat.metalnessMap = tex.metal;
  faceMat.clearcoat = 1; faceMat.clearcoatMap = tex.cc;
  faceMat.clearcoatRoughness = 1; faceMat.clearcoatRoughnessMap = tex.ccR;
  const useEmb = (flags.embOn && flags.hasEmb) || flags.hasSurfaceRelief;
  faceMat.normalMap = useEmb ? tex.normal : tex.normalPaper;
  const normalStrength = flags.heightfield || tex.optical ? 1 : Math.max(0, Math.min(3, appearance.embNormalStrength == null ? 1 : appearance.embNormalStrength));
  faceMat.normalScale.set(normalStrength, normalStrength);
  // 关键：clearcoat 高光层默认无视 normalMap，必须单独指定，否则覆膜下浮雕对光无反应
  faceMat.clearcoatNormalMap = tex.normalCoat || (useEmb ? tex.normal : tex.normalPaper);
  faceMat.clearcoatNormalScale.set(normalStrength, normalStrength);
  if (useEmb) {
    faceMat.displacementMap = tex.disp;
    const amp = flags.embDepth * (flags.embBoost ? 3 : 1);
    const displacementStrength = Math.max(0, Math.min(2, appearance.embDisplacementStrength == null ? 1 : appearance.embDisplacementStrength));
    faceMat.displacementScale = amp * 2 * displacementStrength;
    faceMat.displacementBias = -amp * displacementStrength;
    if (flags.heightfield) { faceMat.displacementScale = 1; faceMat.displacementBias = 0; }
  } else {
    faceMat.displacementMap = null; faceMat.displacementScale = 0;
  }
  const roughnessFactor = appearance.filmRoughnessFactor == null ? film.roughnessFactor : appearance.filmRoughnessFactor;
  faceMat.roughness = Math.max(0.12, Math.min(1, appearance.roughness == null ? paper.roughness * roughnessFactor : appearance.roughness * roughnessFactor));
  if (flags.localMaterials) { faceMat.roughness = 1; faceMat.metalness = 1; }
  faceMat.sheenColorMap = null;
  faceMat.sheen = Math.max(paper.sheen || 0, Math.max(0, Math.min(1, appearance.filmSheen == null ? film.sheen : appearance.filmSheen))); faceMat.sheenRoughness = film.id === 'soft' ? 0.82 : 0.9; faceMat.sheenColor.set(0xf7efe3);
  // 镭射：iridescence 薄膜干涉。metalnessMap 是三通道打包贴图——R=iridescence mask、G=膜厚噪声、B=金属度，
  // iridescenceMap 与 iridescenceThicknessMap 复用同一纹理，并由 samplerBudget 在 GLSL 中合并采样器声明。
  // IOR 1.8。厚度区间随 holoSpan（色彩跨度）：下限钉 100nm 保住鲜艳区，上限 320→880nm——
  // 注意高膜厚端会被灵敏度曲线高斯窗衰减成灰白（实测 800nm 上半段大面积失色），宽跨度靠 G 噪声触底扫出全色谱。
  const iridescence = (paper.holoBase || film.iridescence) ? 1 : Number.isFinite(appearance.holoStrength) ? 1 : Math.max(0, Math.min(1, appearance.iridescence || 0));
  const holoSpan = Number.isFinite(+appearance.holoSpan) ? Math.max(0, Math.min(1, +appearance.holoSpan)) : 0.5;
  faceMat.iridescence = iridescence; faceMat.iridescenceIOR = 1.8;
  faceMat.iridescenceThicknessRange = [100, Math.round(320 + 560 * holoSpan)];
  faceMat.iridescenceMap = iridescence > 0 ? tex.metal : null;
  faceMat.iridescenceThicknessMap = iridescence > 0 ? tex.metal : null;
  // 环境能量唯一由 scene.environmentIntensity 控制；材质不再二次叠乘。
  faceMat.envMapIntensity = 1;
  const paperSpec = paper.specularIntensity == null ? (paper.id === 'black-card' ? 0.72 : 1) : paper.specularIntensity;
  faceMat.specularIntensity = paperSpec * (film.specularIntensity == null ? 1 : film.specularIntensity);
  if (tex.sheen) { faceMat.sheen = 1; faceMat.sheenColor.set(0xffffff); faceMat.sheenColorMap = tex.sheen; faceMat.sheenRoughness = tex.optical ? (film.id==='soft'?.82:.9) : .6; }
  faceMat.transmission = paper.transmission || 0;
  faceMat.thickness = faceMat.transmission ? paper.caliperMm || .1 : 0;
  faceMat.ior = faceMat.transmission ? 1.4 : 1.5;
  faceMat.emissive.set(tex.emissive ? 0xffffff : 0);
  faceMat.emissiveMap = tex.emissive; faceMat.emissiveIntensity = tex.emissive ? 4 : 1;
  // An exactly zero map has no optical contribution. Keep source textures and
  // reassemble on every apply; texture.version invalidates in-place film edits.
  if (flags.areaLights > 0 && isZeroClearcoat(tex.cc)) {
    faceMat.clearcoat = 0;
    faceMat.clearcoatMap = faceMat.clearcoatRoughnessMap = faceMat.clearcoatNormalMap = null;
    faceMat.userData.zeroClearcoatOmitted = true;
  }
  faceMat.needsUpdate = true;
}

// 纸芯侧面：卡纸米白 / 瓦楞棕
export function applyCoreMaterial(coreMat, paperId, materialSources, windowLight, wrapped=false) {
  coreMat.color.set(resolvePaper(paperId, materialSources).core);
  coreMat.roughness = 0.92;
  // Under MSAA, the centre of a pixel can lie outside an edge-on paper
  // wall. Extrapolating log depth there lets the dust flap show through
  // the lid. Both shader stages must use the covered portion of the pixel.
  windowLight=bindWindowLight(coreMat,windowLight);
  coreMat.customProgramCacheKey = () => (windowLight ? 'paper-core:window-light-v2' : 'paper-core')+(wrapped?':wrapped':'');
  coreMat.onBeforeCompile = shader => {
    if (windowLight) installWindowLight(shader,windowLight);
    // 紧贴灰板的独立包纸必须与板面使用同一采样点，否则 MSAA 在三角形内部边界露出芯层。
    if (wrapped) return;
    for (const stage of ['vertex', 'fragment']) {
      const key = 'logdepthbuf_pars_' + stage;
      const chunk = THREE.ShaderChunk[key].replace('varying float vFragDepth', 'centroid varying float vFragDepth');
      shader[stage + 'Shader'] = shader[stage + 'Shader'].replace('#include <' + key + '>', chunk);
    }
  };
  coreMat.needsUpdate = true;
}

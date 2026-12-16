import { hasCoverage, isOrdinaryInk } from '../design/artworkStatus.js';
import {paperOptics} from './paperOptics.js';
// 图集烘焙管线（核心）：整版一张图集，烘焙 albedo/normal/roughness/metalness/clearcoat/displacement 六通道
// 坐标系 = 2D 刀版展开图（mm），外扩 bleed 作为出血区；UV = 展开图坐标归一化（v 翻转）
import { applyFoilSurface } from './foilSurface.js';
import { bakeRelief } from '../materials/reliefBake.js';
import { inkRoughness, paintOrderedFinishes, makeChannelsAbsolute } from '../materials/finishBake.js';
import { DEFAULT_MATERIAL } from '../materials/parameters.js';
import { drawLayer } from '../design/layers.js';
import { composeEmbossChannels } from '../design/emboss.js';
import { clipPtsOf } from '../design/containers.js';
import { paperHeightTile, normalFromHeight, kraftFiberTile } from './paper.js';
import { filmPreset } from './presets.js';
import { resolvePaper, resolveFilm } from '../materials/substrates.js';

const mk = (W, H) => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };

// 以 mask  canvas（白=作用区）把 overlay canvas 画到 base 上
function maskDraw(base, overlay, mask) {
  const t = mk(base.width, base.height);
  const tg = t.getContext('2d');
  if (typeof overlay === 'string') {
    tg.fillStyle = overlay;
    tg.fillRect(0, 0, t.width, t.height);
  } else tg.drawImage(overlay, 0, 0);
  tg.globalCompositeOperation = 'destination-in';
  tg.drawImage(mask, 0, 0);
  base.getContext('2d').drawImage(t, 0, 0);
}

// 平铺绘制 tile（tileMm 物理尺寸）
function tileDraw(ctx, tile, S, tileMm, W, H, op) {
  const px = tileMm * S;
  ctx.save();
  if (op) ctx.globalCompositeOperation = op;
  for (let y = 0; y < H; y += px) for (let x = 0; x < W; x += px) ctx.drawImage(tile, x, y, px, px);
  ctx.restore();
}

// G 通道乘法叠图：把 overlay 乘到 base 的 mask 区（其余像素不变）
function maskMultiply(base, overlay, mask) {
  const t = mk(base.width, base.height);
  const tg = t.getContext('2d');
  tg.drawImage(overlay, 0, 0);
  tg.globalCompositeOperation = 'destination-in';
  tg.drawImage(mask, 0, 0);
  const bg = base.getContext('2d');
  bg.globalCompositeOperation = 'multiply';
  bg.drawImage(t, 0, 0);
  bg.globalCompositeOperation = 'source-over';
}

// 低频值噪声（镭射膜厚扰动）：两级随机网格双线性放大后按权重平均，值域约 [0, 0.76]
// （网格取值必须含 0 下限：下限抬高会压缩膜厚实际跨度，幻彩只剩基准色±邻近色）
function lowFreqNoise(W, H) {
  let seed = 0x6d2b79f5;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const grid = n => {
    const c = mk(n, n), g = c.getContext('2d'), d = g.createImageData(n, n);
    for (let i = 0; i < d.data.length; i += 4) { const v = Math.floor(random() * 256); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
    return c;
  };
  const out = mk(W, H), g = out.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.globalAlpha = 0.62; g.drawImage(grid(6), 0, 0, W, H);
  g.globalAlpha = 0.38; g.drawImage(grid(17), 0, 0, W, H);
  return out;
}

// 覆膜切换只重绘两张轻量标量图，不重跑图层、纸纹和法线烘焙。
export function paintFilmChannels(baked, filmId, controls = {}) {
  if (!baked || !baked.ccC || !baked.ccRC) return;
  const film = filmPreset(filmId), cg = baked.ccC.getContext('2d'), crg = baked.ccRC.getContext('2d');
  const clamp01 = v => Math.min(1, Math.max(0, v));
  const clearcoat = Number.isFinite(+controls.filmClearcoat) ? clamp01(+controls.filmClearcoat) : film.clearcoat;
  const clearcoatRoughness = Number.isFinite(+controls.filmClearcoatRoughness) ? clamp01(+controls.filmClearcoatRoughness) : film.clearcoatRoughness;
  const uvClearcoat = Number.isFinite(+controls.uvClearcoat) ? clamp01(+controls.uvClearcoat) : 1;
  const uvRoughness = Number.isFinite(+controls.uvRoughness) ? clamp01(+controls.uvRoughness) : 0.05;
  const gray = value => {
    const byte = Math.round(value * 255);
    return `rgb(${byte},${byte},${byte})`;
  };
  for (const [ctx, value] of [[cg, clearcoat], [crg, clearcoatRoughness]]) {
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = gray(value); ctx.fillRect(0, 0, baked.ccC.width, baked.ccC.height);
  }
  if (baked.hasSuv && baked.maskUv) {
    maskDraw(baked.ccC, gray(uvClearcoat), baked.maskUv);
    maskDraw(baked.ccRC, gray(uvRoughness), baked.maskUv);
  }
}

function atlasLayout(o) {
  const {sbb,bleed}=o;
  const pad = Math.max(2, bleed || 0);
  const Wmm = (sbb[2] - sbb[0]) + 2 * pad, Hmm = (sbb[3] - sbb[1]) + 2 * pad;
  const S = Math.min(o.pixelsPerMm ?? 8, (o.maxTextureEdge ?? 4096) / Math.max(Wmm, Hmm));
  const W = Math.round(Wmm * S), H = Math.round(Hmm * S);
  const ox = sbb[0] - pad, oy = sbb[1] - pad;
  // Include bleed and pixel rounding. The clean corner samples the inner wall.
  return {W,H,S,ox,oy,atlasSbb:[ox,oy,ox+W/S,oy+H/S],innerUV:[.5/W,1-.5/H]};
}

// Use final UV bounds from the first frame so refining never rebuilds the mesh
// or resets a user's drag. Only the temporary canvas has a lower resolution.
export function draftAtlas(input) {
  const {atlasSbb,innerUV}=atlasLayout(input);
  const draft=bakeAtlas({...input,maxTextureEdge:768},{draft:true});
  return {...draft,atlasSbb,innerUV};
}

export function bakeAtlas(o, {computeOptics, draft=false, yieldFrame} = {}) {
  const stages = bakeStages(o, computeOptics, draft);
  function advance() {
    let step = stages.next();
    while (!step.done) {
      if (yieldFrame) return yieldFrame().then(advance);
      step = stages.next();
    }
    return step.value;
  }
  return advance();
}

function paintPaper(o, paper, vis, {W,H,S,ox,oy}, {orderedFinishes,grainScale,grainStrength}, colorC=mk(W,H)) {
  const { panels } = o;
  // —— albedo：纸基色 →（kraft 纤维正片叠底）→ 图层 ——
  const cc0 = colorC.getContext('2d');
  cc0.fillStyle = o.paperTint || paper.color; cc0.fillRect(0, 0, W, H); // 纸张底色（用户设置时覆盖纸种预设基色，铺满含出血的整张图集）
  if (paper.grain === 'kraft') { cc0.save(); cc0.globalAlpha = Math.min(0.3, grainStrength * 0.28); tileDraw(cc0, kraftFiberTile(), S, grainScale, W, H, 'multiply'); cc0.restore(); }
  // 局部工艺稍后按图层顺序直接合成到纸基，只画一次。
  if (!orderedFinishes) {
    cc0.save(); cc0.translate(-ox * S, -oy * S);
    for (const l of vis) {
      // The dieline uses tinted process guides. On a finished product
      // clear varnish and relief have no ink. Foil tints are applied once below.
      if (!isOrdinaryInk(l)) continue;
      drawLayer(cc0, l, S, undefined, clipPtsOf(panels, l));
    }
    cc0.restore();
  }
  return colorC;
}

function paintMetalTints(colorC, o, { maskFoil, maskSilver, maskHolo }) {
  const {width: W, height: H} = colorC;
  const foilColor = typeof o.foilColor === 'string' ? o.foilColor : '#ffdb91', silverColor = typeof o.silverColor === 'string' ? o.silverColor : '#faf7f2';
  if (maskFoil) maskDraw(colorC, foilColor, maskFoil);
  if (maskSilver) maskDraw(colorC, silverColor, maskSilver);
  // 镭射区染底色（默认银白 #edf1f6=素面镭射；holoColor 任意色=彩色镭射箔；幻彩由 iridescence 随角度产生）
  if (maskHolo) {
    const holoTone = mk(W, H), ht = holoTone.getContext('2d');
    ht.fillStyle = typeof o.holoColor === 'string' ? o.holoColor : '#edf1f6'; ht.fillRect(0, 0, W, H);
    const rb = Math.max(0, Math.min(1, +o.holoRainbow || 0));
    if (rb > 0) { // 彩虹底纹：对角光谱渐变按强度罩到底色上（素面镭射卡纸的全色谱扫掠是衍射分量，薄膜干涉给不出，烘进 albedo）
      const grad = ht.createLinearGradient(0, 0, W, H);
      const cols = ['#ff5f6d', '#ffb35c', '#f7f95c', '#5cf28a', '#5cc8f7', '#7a6df7', '#c95cf2', '#ff5f9e'];
      const CYC = 3; // 整条图集对角铺 3 轮光谱：单个面板也能落进约一轮完整色相
      for (let k = 0; k < CYC; k++) cols.forEach((c, i) => grad.addColorStop((k + i / (cols.length - 1)) / CYC, c));
      ht.globalAlpha = rb; ht.fillStyle = grad; ht.fillRect(0, 0, W, H); ht.globalAlpha = 1;
    }
    maskDraw(colorC, holoTone, maskHolo);
  }
}

// Only the ordinary ink stack changed. Reuse masks and microstructure at
// their original resolution. Repaint the installed color canvas in place.
export function repaintInk(baked, o) {
  if (!baked.ink) return bakeAtlas(o);
  const {ink, W,H,S,atlasSbb:[ox,oy]} = baked;
  const layers = o.layers.filter(hasCoverage);
  const colorC = paintPaper(o, resolvePaper(o.paperId, o.materialSources), layers, {W,H,S,ox,oy}, ink, baked.colorC);
  if (ink.orderedFinishes) {
    paintOrderedFinishes({colorC}, {layers, panels:o.panels, S,ox,oy, defaults:{...DEFAULT_MATERIAL,...o.materialParameters}, enabled:ink.enabled});
  } else {
    paintMetalTints(colorC, o, { maskFoil:ink.enabled.foil && layers.some(l=>l.finish==='foil') && baked.maskFoil,
      maskSilver:baked.hasSilver && baked.maskSilver, maskHolo:baked.hasHolo && baked.maskHolo });
  }
  return {...baked, colorC};
}

// 旧稿按工艺分组合成，组间顺序和取整可能与逐层合成不同。只在墨迹内
// 采用逐层结果。这里选择已合成的像素，不能再次按半透明度混合。
function copyInkPixels(channels, ordered, footprint) {
  const { width, height } = footprint;
  const ctx = footprint.getContext('2d'), pixels = ctx.getImageData(0, 0, width, height);
  for (let i = 3; i < pixels.data.length; i += 4) if (pixels.data[i]) pixels.data[i] = 255;
  ctx.putImageData(pixels, 0, 0);
  for (const [key, canvas] of Object.entries(ordered)) {
    const g = canvas.getContext('2d');
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(footprint, 0, 0);
    channels[key].getContext('2d').drawImage(canvas, 0, 0);
  }
}

// Yield only between independent channel groups. Inspection and export stay synchronous.
function* bakeStages(o, computeOptics, draft) {
  const { layers, panels, paperId, filmId, embDepth, embDir, embBoost } = o;
  const paper = resolvePaper(paperId, o.materialSources), film = resolveFilm(filmId, o.materialSources);
  const baseIridescence = Math.max(paper.holoBase || 0, film.iridescence || 0);
  const extraEnabled = Object.fromEntries(['texture', 'sanding', 'flock', 'luminous', 'thermal'].map(id => [id, o.materialFx?.[id] !== false]));
  const foilEnabled = o.foilOn !== false && o.foilOn !== '0', suvEnabled = o.suvOn !== false && o.suvOn !== '0', glossEnabled = o.glossOn !== false && o.glossOn !== '0', holoEnabled = o.holoOn !== false && o.holoOn !== '0';
  const grainStrength = Math.max(0, Math.min(1.5, o.grainStrength == null ? paper.grainStrength : o.grainStrength));
  const grainScale = Math.max(3, Math.min(20, o.grainScale || paper.grainMm));
  const {W,H,S,ox,oy,atlasSbb,innerUV}=atlasLayout(o);
  const metallic = paper.metalBase > 0;
  // drawLayer 将带工艺名的图片视作工艺版。仅在金属纸预览副本上统一普通印色。
  const vis = layers.filter(hasCoverage).map(l => metallic && l.finish === 'print' ? { ...l, finish:'none' } : l);
  const underlay = metallic && vis.some(isOrdinaryInk);
  const materialDefaults = { ...DEFAULT_MATERIAL, ...o.materialParameters };
  const reliefLayers = vis.filter(l => (l.finish === 'emboss' && o.embOn !== false) || (['texture', 'sanding', 'flock'].includes(l.finish) && extraEnabled[l.finish]));
  const useHeightfield = !!paper.baseRelief || reliefLayers.some(l => l.finish !== 'emboss' || (l.finishMaterial?.parameters?.embModel3d || materialDefaults.embModel3d) === 'heightfield');
  const orderedFinishes = vis.some(l => l.finishMaterial || extraEnabled[l.finish]) || useHeightfield || baseIridescence > 0;

  const ink = { orderedFinishes, grainScale, grainStrength, enabled: {
    foil: foilEnabled, silver: foilEnabled, uv: suvEnabled, gloss: glossEnabled, holo: holoEnabled, ...extraEnabled
  } };
  const colorC = paintPaper(o, paper, underlay ? [] : vis, { W,H,S,ox,oy }, ink);
  // 旧工艺在墨上时，先合成一张透明彩图，依次打底，沿用原分组遮罩和取整。
  // UV 只写清漆，不参与颜色、金属和粗糙度的先后判断。
  const stack = underlay && !orderedFinishes
    ? vis.filter(l => isOrdinaryInk(l) || (ink.enabled[l.finish] && l.finish !== 'uv')) : [];
  const firstFinish = stack.findIndex(l => !isOrdinaryInk(l));
  const baseInk = firstFinish > stack.findLastIndex(isOrdinaryInk) && mk(W,H);
  if (baseInk) {
    const g = baseInk.getContext('2d');
    g.translate(-ox*S, -oy*S);
    for (const layer of stack.slice(0,firstFinish)) drawLayer(g, layer, S, undefined, clipPtsOf(panels, layer));
    colorC.getContext('2d').drawImage(baseInk, 0, 0);
  }

  // —— 工艺 mask：金箔 / 银箔分通道（albedo 分别染 foilColor / silverColor，不再统一染金） ——
  const foilC = mk(W, H), silverC = mk(W, H), uvC = mk(W, H), glossC = mk(W, H), holoC = mk(W, H);
  const fc = foilC.getContext('2d'), sc = silverC.getContext('2d'), uc = uvC.getContext('2d'), gc = glossC.getContext('2d'), hc = holoC.getContext('2d');
  fc.save(); fc.translate(-ox * S, -oy * S);
  sc.save(); sc.translate(-ox * S, -oy * S);
  uc.save(); uc.translate(-ox * S, -oy * S);
  gc.save(); gc.translate(-ox * S, -oy * S);
  hc.save(); hc.translate(-ox * S, -oy * S);
  let hasFoil = false, hasSilver = false, hasSuv = false, hasGloss = false, hasHolo = false;
  for (const l of vis) {
    if (l.finish === 'foil' && foilEnabled) { drawLayer(fc, l, S, '#fff', clipPtsOf(panels, l)); hasFoil = true; }
    else if (l.finish === 'silver' && foilEnabled) { drawLayer(sc, l, S, '#fff', clipPtsOf(panels, l)); hasSilver = true; }
    else if (l.finish === 'uv' && suvEnabled) { drawLayer(uc, l, S, '#fff', clipPtsOf(panels, l)); hasSuv = true; }
    else if (l.finish === 'gloss' && glossEnabled) { drawLayer(gc, l, S, '#fff', clipPtsOf(panels, l)); hasGloss = true; }
    else if (l.finish === 'holo' && holoEnabled) { drawLayer(hc, l, S, '#fff', clipPtsOf(panels, l)); hasHolo = true; }
  }
  fc.restore(); sc.restore(); uc.restore(); gc.restore(); hc.restore();
  const anyFoil = hasFoil || hasSilver;
  if (!orderedFinishes) paintMetalTints(colorC, o, { maskFoil: hasFoil && foilC, maskSilver: hasSilver && silverC, maskHolo: hasHolo && holoC });

  // —— metalness：R=iridescence mask、G=膜厚（255=Range 上限，同无厚度图行为）、B=金属度——
  // 三通道打包一张贴图；samplerBudget 在 GLSL 合并 metalness/iridescence 采样器，实际减少纹理单元
  const metalBase = Math.max(0, Math.min(1, paper.metalBase || 0));
  const metalC = mk(W, H), mc = metalC.getContext('2d');
  const mv = Math.round(metalBase * 255);
  const splitIridescence = Number.isFinite(o.holoStrength);
  const foilIridescence = splitIridescence ? Math.max(0, Math.min(1, o.iridescence || 0)) : 1;
  const holoIridescence = splitIridescence ? Math.max(0, Math.min(1, o.holoStrength)) : 1;
  const baseMetalColor = `rgb(${Math.round(Math.max(mv * foilIridescence, baseIridescence * 255))},255,${mv})`;
  mc.fillStyle = baseMetalColor; mc.fillRect(0, 0, W, H);
  if (baseInk) maskDraw(metalC, '#00ff00', baseInk);
  if (!orderedFinishes && anyFoil) {
    const full = `rgb(${Math.round(foilIridescence * 255)},255,255)`;
    if (hasFoil) maskDraw(metalC, full, foilC);
    if (hasSilver) maskDraw(metalC, full, silverC);
  }
  let holoNoiseG;
  if (hasHolo || baseIridescence > 0) {
    if (!orderedFinishes && hasHolo) {
      const hb = `rgb(${Math.round(holoIridescence * 255)},255,${Math.round((o.materialParameters?.holoMetalness3d ?? 216 / 255) * 255)})`; // R=255 满 iridescence、B=0.85 金属（留漫反射防死黑）
      maskDraw(metalC, hb, holoC);
    }
    const noiseG = mk(W, H), ng = noiseG.getContext('2d'); // 仅 G 通道压入膜厚噪声：R/B 保持
    ng.fillStyle = 'rgb(255,0,255)'; ng.fillRect(0, 0, W, H);
    ng.globalCompositeOperation = 'lighten'; ng.drawImage(lowFreqNoise(W, H), 0, 0);
    if (!orderedFinishes && hasHolo) maskMultiply(metalC, noiseG, holoC);
    if (baseIridescence > 0) { mc.globalCompositeOperation = 'multiply'; mc.drawImage(noiseG, 0, 0); mc.globalCompositeOperation = 'source-over'; }
    holoNoiseG = noiseG;
  }

  yield;
  // —— 压纹高度：中灰为零，白凸黑凹；顶层覆盖重叠区 ——
  const embSharpness = Math.max(0, Math.min(1, Number.isFinite(+o.embSharpness) ? +o.embSharpness : 0.85));
  const emb = composeEmbossChannels({ layers: vis.filter(l => l.finish === 'emboss'), panels, W, H, S, ox, oy, fallbackDir: embDir, blurPx: (1 - embSharpness) * Math.max(2, S * 0.4) });
  let dispC = emb.signed; const embBlur = emb.any, hasEmb = emb.hasEmb || reliefLayers.some(l => l.finish !== 'emboss');

  // —— 高度场：纸纹（overlay 微幅）+ 压纹 ——
  const paperH = mk(W, H), ph = paperH.getContext('2d');
  ph.fillStyle = '#808080'; ph.fillRect(0, 0, W, H);
  if(materialDefaults.paperOptics3d!=='fiber') { ph.save(); ph.globalAlpha = Math.min(1, grainStrength); tileDraw(ph, paperHeightTile(paper.grain), S, grainScale, W, H, 'overlay'); ph.restore(); }
  let normalPaper, normalFull, relief;
  if (useHeightfield) {
    relief = bakeRelief({ layers: reliefLayers, panels, W, H, S, ox, oy, defaults: { ...materialDefaults, embDir }, paperCanvas: paperH, paperStrength: grainStrength, baseRelief: paper.baseRelief });
    normalPaper = relief.normalPaper; normalFull = relief.normal; dispC = relief.check;
  } else {
    const paperNormalStrength = 0.45 + grainStrength * 1.2;
    if (materialDefaults.paperOptics3d==='fiber') {
      // A flat height map always encodes (128,128,255). Avoid a full CPU normal pass.
      normalPaper = mk(W,H);
      const flat = normalPaper.getContext('2d');
      flat.fillStyle='#8080ff'; flat.fillRect(0,0,W,H);
    } else normalPaper = normalFromHeight(paperH, paperNormalStrength);
    normalFull = normalPaper;
    if (hasEmb) {
      // 压纹深度只放大工艺边缘，未压区域保持原纸纹法线。
      const reliefStrength = .9 * (paperNormalStrength + embDepth * 9 * (embBoost ? 3 : 1));
      normalFull = normalFromHeight(paperH, paperNormalStrength, dispC, reliefStrength);
    }
  }

  // —— roughness：基材基础值；压纹压光区降低；箔区（金/银统一）foilRoughness ——
  const roughC = mk(W, H), rc = roughC.getContext('2d');
  rc.fillStyle = '#fff'; rc.fillRect(0, 0, W, H);
  if (hasEmb) maskDraw(roughC, '#bebebe', embBlur);
  if (baseInk) maskDraw(roughC, inkRoughness(materialDefaults.filmRoughnessFactor3d, true), baseInk);
  if (!orderedFinishes && hasGloss) {
    const gv = Math.round(Math.min(0.5, Math.max(0.02, Number.isFinite(+o.glossRoughness) ? +o.glossRoughness : 0.08)) * 255);
    const glossR = 'rgb(' + gv + ',' + gv + ',' + gv + ')';
    maskDraw(roughC, glossR, glossC);
  }
  if (!orderedFinishes && anyFoil) {
    const fv = Math.round(Math.min(1, Math.max(0, Number.isFinite(+o.foilRoughness) ? +o.foilRoughness : 0.22)) * 255);
    const foilR = 'rgb(' + fv + ',' + fv + ',' + fv + ')';
    if (hasFoil) maskDraw(roughC, foilR, foilC);
    if (hasSilver) maskDraw(roughC, foilR, silverC);
  }
  if (!orderedFinishes && hasHolo) { // 镭射区低粗糙（幻彩箔近镜面）
    const hr = Math.round((o.materialParameters?.holoRoughness3d ?? .15) * 255);
    const holoR = `rgb(${hr},${hr},${hr})`; // 0.15
    maskDraw(roughC, holoR, holoC);
  }

  // —— clearcoat：覆膜基础值（map 驱动）+ 局部 UV 区 ——
  const ccC = mk(W, H), ccRC = mk(W, H);
  paintFilmChannels({ ccC, ccRC, maskUv: uvC, hasSuv: hasSuv && !orderedFinishes }, filmId, o);

  const emissiveC = mk(W, H), eg = emissiveC.getContext('2d'); eg.fillStyle = '#000'; eg.fillRect(0, 0, W, H);
  const hasFlock = vis.some(l => l.finish === 'flock' && extraEnabled.flock);
  const sheenC = hasFlock ? mk(W, H) : null;
  if (sheenC) { const sg = sheenC.getContext('2d'); sg.fillStyle = '#000'; sg.fillRect(0, 0, W, H); }
  yield;
  const localMaterials = orderedFinishes || hasHolo || materialDefaults.paperOptics3d === 'fiber';
  const relativeInk = underlay && !localMaterials;
  const factor = Math.max(.12, Math.min(1, materialDefaults.surfaceRoughness * materialDefaults.filmRoughnessFactor3d));
  const channels = { colorC, roughC, metalC, ccC, ccRC, emissiveC, sheenC };
  // No finish has painted this channel yet. Use the exact clamped byte directly
  // instead of reading back a full sheet of white just to multiply it.
  const flatRoughness = !hasEmb && (orderedFinishes || !(hasGloss || anyFoil || hasHolo));
  const uniformRoughness = new Uint8ClampedArray([255 * factor])[0];
  if (localMaterials) {
    if (flatRoughness) {
      rc.fillStyle = `rgb(${uniformRoughness},${uniformRoughness},${uniformRoughness})`;
      rc.fillRect(0,0,W,H);
    }
    makeChannelsAbsolute(channels, flatRoughness ? 1 : factor, materialDefaults.foilMetalness3d, !!baseInk);
  }
  const paint = (targets, layers, footprint, defaults = materialDefaults) => paintOrderedFinishes(targets, { layers, panels, S, ox, oy, defaults,
    roughnessFactor: localMaterials ? factor : 1, holoNoiseG, enabled: ink.enabled,
    inkFilm: underlay && film, relativeInk, footprint });
  if (orderedFinishes) {
    if (relief) {
      const pixels = rc.getImageData(0, 0, W, H);
      for (let i = 0; i < relief.polish.length; i++) if (relief.polish[i]) {
        const value = Math.round(factor * (1 - relief.polish[i]) * 255);
        pixels.data[i*4] = pixels.data[i*4+1] = pixels.data[i*4+2] = value;
      }
      rc.putImageData(pixels, 0, 0);
    }
    paint(channels, vis);
  } else if (localMaterials) {
    if (hasHolo) {
      const metal = metalC.getContext('2d'), pixels = metal.getImageData(0, 0, W, H), mask = holoC.getContext('2d').getImageData(0, 0, W, H).data;
      for (let i=0;i<pixels.data.length;i+=4) pixels.data[i+2] += Math.round(materialDefaults.holoMetalness3d * 255) * (1 - materialDefaults.foilMetalness3d) * mask[i+3] / 255;
      metal.putImageData(pixels,0,0);
    }
  }

  if (stack.length && !baseInk) {
    const fromInk = stack.slice(stack.findIndex(isOrdinaryInk));
    if (fromInk.every(isOrdinaryInk)) {
      paint(channels, fromInk);
    } else {
      // 只有彩墨和旧全局工艺交错叠放才需要重算交叠区。
      const ordered = { colorC: paintPaper(o, paper, [], { W,H,S,ox,oy }, ink), metalC: mk(W,H), roughC: mk(W,H) };
      const m = ordered.metalC.getContext('2d'), r = ordered.roughC.getContext('2d');
      m.fillStyle = baseMetalColor; m.fillRect(0,0,W,H);
      r.fillStyle = '#fff'; r.fillRect(0,0,W,H);
      if (hasEmb) maskDraw(ordered.roughC, '#bebebe', embBlur);
      if (localMaterials) makeChannelsAbsolute(ordered, factor, materialDefaults.foilMetalness3d);
      const footprint = mk(W,H);
      // 旧版颜色和光泽来自烘焙输入，非绝对图的箔金属度仍由材质标量提供。
      paint(ordered, stack, footprint, { ...materialDefaults,
        foilColor3d: o.foilColor ?? DEFAULT_MATERIAL.foilColor3d, silverColor3d: o.silverColor ?? DEFAULT_MATERIAL.silverColor3d,
        foilRoughness3d: o.foilRoughness ?? .22, glossRoughness3d: o.glossRoughness ?? .08,
        foilMetalness3d: relativeInk ? 1 : materialDefaults.foilMetalness3d, iridescence3d: foilIridescence,
        holoColor3d: o.holoColor ?? DEFAULT_MATERIAL.holoColor3d, holoRainbow3d: o.holoRainbow ?? 0, holoStrength3d: holoIridescence });
      copyInkPixels(channels, ordered, footprint);
    }
  }

  if(materialDefaults.paperOptics3d!=='fiber') applyFoilSurface({ normalPaper, normalFull, roughC, W, H, S, ox, oy, layers: vis, panels, ordered: orderedFinishes, underlay,
    enabled: { foil: foilEnabled, holo: holoEnabled, gloss: glossEnabled, ...extraEnabled } });

  yield;
  const optics=!draft&&materialDefaults.paperOptics3d==='fiber'?yield* paperOptics({W,H,S,opticalPixelsPerMm:o.opticalPixelsPerMm,ox,oy,paper,film,grainScale,grainStrength,layers:vis,panels,defaults:materialDefaults,
    enabled:ink.enabled,
    legacyRelief:hasEmb&&o.embOn!==false,normalFull:o.embOn===false&&!reliefLayers.length?normalPaper:normalFull,
    uniformRoughness:flatRoughness&&!orderedFinishes&&!underlay?uniformRoughness:null,
    relief,colorC,metalC,ccC,roughC,sheenC},computeOptics):{};
  if(relief){delete relief.opticalFullHeights;}

  // —— UV 棋盘（20mm/格，检查贴图密度与拉伸） ——
  const checkerC = mk(W, H), ch = checkerC.getContext('2d');
  ch.fillStyle = '#efeadd'; ch.fillRect(0, 0, W, H);
  ch.fillStyle = '#cfc8b8';
  const step = 20 * S;
  for (let y = 0, r = 0; y < H; y += step, r++) for (let x = (r % 2) * step; x < W; x += 2 * step) ch.fillRect(x, y, step, step);
  ch.strokeStyle = '#c9542e'; ch.lineWidth = Math.max(2, S * 0.5); ch.strokeRect(0, 0, W, H);

  const finish = optics => ({
    // 金属纸从空稿到第一笔也要重建材质通道。整版和分件均禁止只刷新颜色。
    ink: metallic || draft || (materialDefaults.paperOptics3d === 'fiber' && (paper.sheen > 0 || materialDefaults.filmSheen3d > 0)) ? null : ink,
    relativeInk,
    ...optics, hasSurfaceRelief: reliefLayers.some(l => l.finish !== 'emboss'), relief, localMaterials, emissiveC, sheenC:optics.sheenC||sheenC, extras: { hasFlock, hasLuminous: vis.some(l => l.finish === 'luminous' && extraEnabled.luminous), baseIridescence }, colorC, normalPaper, normalFull, roughC, metalC, ccC, ccRC, dispC, checkerC,
    maskFoil: foilC, maskSilver: silverC, maskUv: uvC, maskGloss: glossC, maskHolo: holoC, maskEmbUp: emb.up, maskEmbDown: emb.down,
    hasFoil: anyFoil, hasSilver, hasSuv, hasGloss, hasEmb, hasHolo, hasEmbUp: emb.hasUp, hasEmbDown: emb.hasDown, S, W, H,
    atlasSbb,innerUV
  });
  return optics.then ? optics.then(finish) : finish(optics);
}

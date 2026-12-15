// —— 标准 PBR 工艺灰度图（对标 PBR 编辑器的 channel map）——
// 输出不透明灰度图：黑(0)=无效果，白(255)=满效果，中间灰=过渡强度。
// 配合 layers.js drawLayer 工艺分支「有效 mask = 亮度 × alpha」合成。
//
// craftGray(img, 'foil')   : 金色门控——AI 抠图（语义）× 金色隶属度（色彩真值），
//                            灰度值 = 非白程度 × 金色隶属度，保留烫金纹理深浅。
// craftGray(img, 'emboss') : 白底抠图非白程度即强度（压纹无颜色真值可循）。
// hard=true（语义局部提取用）：阈值更陡（246 起、斜率 ×5），压制白底抠图的淡化残影。
export function craftGray(img, mode, hard = false) {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height);
  const px = d.data;
  for (let i = 0; i < px.length; i += 4) {
    const w = Math.min(px[i], px[i + 1], px[i + 2]);
    const strength = hard
      ? (w >= 246 ? 0 : Math.min(255, (246 - w) * 5))
      : (w >= 250 ? 0 : Math.min(255, (250 - w) * 4)); // 非白程度（软阈值）
    let v = strength;
    if (mode === 'foil') {
      const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), df = mx - mn;
      let h = 0;
      if (df > 0) {
        if (mx === r) h = 60 * (((g - b) / df) % 6);
        else if (mx === g) h = 60 * ((b - r) / df + 2);
        else h = 60 * ((r - g) / df + 4);
      }
      if (h < 0) h += 360;
      const s = mx === 0 ? 0 : df / mx;
      // 金色隶属度：色相 28–60°、饱和度 0.25–0.4 软上升、明度 ≥0.5（排除土黄/褐色杂物）
      let gold = 0;
      if (h >= 28 && h <= 60 && mx >= 0.5) gold = Math.min(1, Math.max(0, (s - 0.25) / 0.15));
      v = Math.round(strength * gold);
    }
    px[i] = px[i + 1] = px[i + 2] = Math.round(v * px[i + 3] / 255);
    px[i + 3] = 255;
  }
  ctx.putImageData(d, 0, 0);
  return c.toDataURL('image/png');
}

// —— 工艺通道：白底抠图提示词（目标部位原色保留、其余纯白底；本地再 craftGray 转灰度图）——
// 位置尺寸必须与原图一致。
export const CUTOUT_PROMPTS = {
  foil: '把这张平面设计稿中所有烫金/金色的部分单独抠出来：烫金部分原样保留（颜色、纹理、位置、大小完全不变），其余所有内容全部移除并填充为纯白色背景。注意：只有明亮金属金色的部分才算烫金；土黄、褐色、暗黄色的房屋/人物/树干/山石等普通印刷元素不是烫金，必须一并移除。严格保持原图尺寸与构图，不要移动、缩放、重绘或增补任何部分。',
  emboss: '把这张平面设计稿中所有压纹/浮雕/凹凸质感的部分单独抠出来：压纹部分原样保留（颜色、纹理、位置、大小完全不变），其余所有内容全部移除并填充为纯白色背景。严格保持原图尺寸与构图，不要移动、缩放、重绘或增补任何部分。'
};

// 语义局部提取：target 非空时只抠用户指定的对象（如「河流」「标题文字」）作为工艺部位。
// cleanTarget：用户常把整句指令（"提取流水，生成烫金图层"）填进对象字段——直译会让模型
// 去"生成"一张烫金图而不是"抠图"。这里剥离动作词/工艺词/分句，只保留对象名。
export function cleanTarget(target) {
  let s = String(target || '').trim();
  // 保留用户写的语义排除条件，只剥离后半句“生成某工艺层”等操作指令。
  s = s.replace(/[，,。.;；]\s*(生成|制作|做成|作为|用于|转成).*$/, '');
  s = s.replace(/^(请|帮我|帮忙|把|将)?(提取|抠出|抠|抽取|选出|生成|制作|做|为|用)/, '');
  s = s.replace(/(生成|制作|做)?(烫金|压纹|击凸|浮雕|UV|亮面|反光)?(的)?(图层|通道|蒙版|版)$/, '');
  s = s.replace(/^(的|为|做|一个|一条|一片)/, '').trim();
  return s.slice(0, 80);
}

export function cutoutPrompt(finish, target) {
  const t = cleanTarget(target);
  if (!t) return CUTOUT_PROMPTS[finish] || CUTOUT_PROMPTS.foil;
  const role = finish === 'emboss' ? '压纹' : finish === 'silver' ? '烫银' : finish === 'uv' ? '局部 UV' : finish === 'gloss' ? '亮面' : finish === 'holo' ? '镭射' : '烫金';
  const tail = '严格保持原图尺寸与构图，不要移动、缩放、重绘或增补任何部分；移除必须是彻底的纯白，严禁留下任何淡化、半透明、水印式残影。';
  return `把这张平面设计稿中的「${t}」单独抠出来作为${role}部位：该部分原样保留（颜色、纹理、位置、大小完全不变），其余所有内容全部移除并填充为纯白色背景。注意：只抠「${t}」这个对象本身，与它的颜色无关；画面里其他相似风格的元素一律不要。` + tail;
}

function imageDataOf(img, w = img.naturalWidth, h = img.naturalHeight) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  return { c, ctx, data: ctx.getImageData(0, 0, w, h) };
}

// 可采用“目标隔离 → alpha 蒙版”两阶段，但语义完全来自用户目标，不带品类特例。
export function semanticIsolatePrompt(target) {
  const t = cleanTarget(target);
  return `对这张平面设计稿做严格的语义对象隔离。唯一需要保留的对象是「${t}」。请先理解「${t}」的语义，只保留确实属于该对象的像素；画面中其他对象即使颜色、线条或风格相似也必须全部删除。把非目标区域填充为纯白（#FFFFFF）。目标必须保持原图中的内容、轮廓、位置、尺寸、朝向和内部细节，不要移动、缩放、改写、重绘、补全或生成新内容。严格保持原始整张画布和构图。只输出一张隔离后的图片，不要说明、界面、边框、水印或额外元素。`;
}

export function semanticAlphaMaskPrompt(target) {
  const t = cleanTarget(target);
  return `根据这张已经隔离过的参考图，生成「${t}」的高对比度语义 alpha 蒙版。输入图中的纯白色只是被移除内容留下的背景：所有纯白背景在输出蒙版中必须映射为纯黑，绝不能映射为白色。只有隔离图里实际可见、并且语义上确实属于「${t}」的目标像素才能映射为纯白；任何残留的其他对象、压缩噪点、装饰、背景或相似线条都必须映射为纯黑。不要从白色背景重建、联想或补全任何内容。灰色只用于目标真实边缘的抗锯齿或半透明。蒙版必须与参考图画布逐像素对齐，不得移动、缩放、改写、重绘或补全目标。只输出一张黑底白目标的灰度蒙版，不要原图颜色、文字说明、界面、边框或水印。`;
}

export function semanticDirectMaskPrompt(target) {
  const t = cleanTarget(target);
  return `理解这张平面设计稿并直接生成「${t}」的语义 alpha 蒙版。只有语义上确实属于「${t}」的原图像素才能是白色；所有其他文字、图标、插画、人物、植物、边框、装饰和背景都必须是纯黑色。白色表示完全选中，黑色表示不选中，灰色只允许出现在目标真实边缘的抗锯齿或半透明处。严格保持原始整张画布、目标的位置、尺寸、轮廓和内部细节，不得移动、缩放、改写、重绘、补全或生成新内容。只输出一张与原图对齐的黑底灰度蒙版，不要原图颜色、说明、界面、边框或水印。`;
}

function luminanceOf(px, i) {
  return 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
}

function borderMedian(px, w, h) {
  const values = [];
  const band = Math.max(1, Math.round(Math.min(w, h) * 0.02));
  const sx = Math.max(1, Math.floor(w / 96)), sy = Math.max(1, Math.floor(h / 96));
  for (let y = 0; y < h; y += sy) for (let x = 0; x < w; x += sx) {
    if (x < band || x >= w - band || y < band || y >= h - band) values.push(luminanceOf(px, (y * w + x) * 4));
  }
  values.sort((a, b) => a - b);
  return values.length ? values[Math.floor(values.length / 2)] : 0;
}

// 只根据候选蒙版自身的边缘背景判定极性；隔离图不得再把正确蒙版整体反转。
// 归一时使用双峰直方图做轻度对比度拉伸，压低常见的灰雾残影，同时保留边缘过渡。
export function normalizeSemanticMask(maskImg, outputWidth = maskImg.naturalWidth, outputHeight = maskImg.naturalHeight, autoPolarity = true) {
  const guide = imageDataOf(maskImg, outputWidth, outputHeight);
  const px = guide.data.data;
  const invert = autoPolarity && borderMedian(px, outputWidth, outputHeight) > 127;
  const strength = new Uint8Array(outputWidth * outputHeight);
  const hist = new Uint32Array(256);
  for (let p = 0, i = 0; p < strength.length; p++, i += 4) {
    const lum = luminanceOf(px, i);
    const v = Math.max(0, Math.min(255, Math.round((invert ? 255 - lum : lum) * px[i + 3] / 255)));
    strength[p] = v; hist[v]++;
  }
  let darkPeak = 0, lightPeak = 255;
  for (let i = 1; i < 128; i++) if (hist[i] > hist[darkPeak]) darkPeak = i;
  for (let i = 254; i >= 128; i--) if (hist[i] > hist[lightPeak]) lightPeak = i;
  const gap = Math.max(32, lightPeak - darkPeak);
  const low = Math.min(112, darkPeak + Math.max(8, Math.round(gap * 0.12)));
  const high = Math.max(low + 24, Math.min(247, lightPeak - Math.max(6, Math.round(gap * 0.08))));
  const out = guide.ctx.createImageData(outputWidth, outputHeight);
  for (let p = 0, i = 0; p < strength.length; p++, i += 4) {
    const t = Math.max(0, Math.min(1, (strength[p] - low) / Math.max(1, high - low)));
    let v = Math.round((t * t * (3 - 2 * t)) * 255);
    v = v < 12 ? 0 : v > 243 ? 255 : v;
    out.data[i] = out.data[i + 1] = out.data[i + 2] = v; out.data[i + 3] = 255;
  }
  guide.ctx.putImageData(out, 0, 0);
  return guide.c.toDataURL('image/png');
}

export function grayMaskStats(img, threshold = 128) {
  const W = img.naturalWidth, H = img.naturalHeight;
  const sc = Math.min(1, 512 / Math.max(W, H));
  const w = Math.max(8, Math.round(W * sc)), h = Math.max(8, Math.round(H * sc));
  const { data } = imageDataOf(img, w, h);
  const px = data.data;
  let active = 0, edgeActive = 0, edgeTotal = 0, chroma = 0, midtone = 0, sum = 0, sumSq = 0;
  const band = Math.max(1, Math.round(Math.min(w, h) * 0.025));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const lum = luminanceOf(px, i);
    const on = lum > threshold;
    if (on) active++;
    if (Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]) > 18) chroma++;
    if (lum > 16 && lum < 239) midtone++;
    sum += lum; sumSq += lum * lum;
    if (x < band || x >= w - band || y < band || y >= h - band) {
      edgeTotal++;
      if (on) edgeActive++;
    }
  }
  const n = w * h, mean = sum / n;
  const stddev = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
  return {
    coverage: active / n,
    edgeCoverage: edgeTotal ? edgeActive / edgeTotal : 0,
    chromaRatio: chroma / n,
    midtoneRatio: midtone / n,
    separation: Math.min(1, stddev / 100),
    width: W,
    height: H
  };
}

function guidePrecisionOf(maskImg, isolatedImg) {
  if (!isolatedImg) return null;
  const W = maskImg.naturalWidth, H = maskImg.naturalHeight;
  const sc = Math.min(1, 384 / Math.max(W, H));
  const w = Math.max(8, Math.round(W * sc)), h = Math.max(8, Math.round(H * sc));
  const mask = imageDataOf(maskImg, w, h).data.data;
  const isolated = imageDataOf(isolatedImg, w, h).data.data;
  let energy = 0, agreed = 0;
  for (let i = 0; i < mask.length; i += 4) {
    const m = luminanceOf(mask, i);
    const fg = Math.max(0, Math.min(255, (250 - Math.min(isolated[i], isolated[i + 1], isolated[i + 2])) * 2.2));
    energy += m; agreed += m * fg / 255;
  }
  return energy > 0 ? agreed / energy : 0;
}

export function semanticMaskQuality(rawImg, maskImg, isolatedImg = null, { requireGuide = false, threshold = 128 } = {}) {
  const raw = grayMaskStats(rawImg);
  const stats = grayMaskStats(maskImg, threshold);
  const guidePrecision = guidePrecisionOf(maskImg, isolatedImg);
  const reasons = [];
  if (raw.chromaRatio > 0.08) reasons.push('输出仍包含明显彩色内容');
  if (stats.coverage < 0.003) reasons.push('目标区域接近为空');
  if (stats.coverage > 0.92) reasons.push('目标区域接近整张画布');
  if (stats.edgeCoverage > 0.85) reasons.push('画布边缘存在大面积前景');
  if (stats.separation < 0.08) reasons.push('前景与背景灰度分离不足');
  if (stats.midtoneRatio > 0.72) reasons.push('蒙版包含大面积中灰雾');
  // 白色目标在白色隔离背景上不可区分，因此原图直提只把隔离一致度作为弱评分；
  // 仅“隔离→alpha”候选要求与自身隔离结果有足够重合。
  if (requireGuide && guidePrecision != null && guidePrecision < 0.55) reasons.push('蒙版与语义隔离目标重合度过低');
  return {
    ...stats,
    rawChromaRatio: raw.chromaRatio,
    guidePrecision,
    valid: reasons.length === 0,
    reasons,
    score: raw.chromaRatio * 4 + stats.edgeCoverage * 2 + stats.midtoneRatio + (1 - stats.separation) + (guidePrecision == null ? 0.25 : 1 - guidePrecision)
  };
}

export function semanticMaskAgreement(a, b, threshold = 128) {
  const W = Math.min(a.naturalWidth, b.naturalWidth), H = Math.min(a.naturalHeight, b.naturalHeight);
  const sc = Math.min(1, 256 / Math.max(W, H));
  const w = Math.max(8, Math.round(W * sc)), h = Math.max(8, Math.round(H * sc));
  const ap = imageDataOf(a, w, h).data.data, bp = imageDataOf(b, w, h).data.data;
  let intersection = 0, union = 0;
  for (let i = 0; i < ap.length; i += 4) {
    const av = luminanceOf(ap, i) > threshold, bv = luminanceOf(bp, i) > threshold;
    if (av && bv) intersection++;
    if (av || bv) union++;
  }
  return union ? intersection / union : 0;
}

// 明确指定灰度或透明覆盖时，不自动反向，也不拉伸用户做好的中间灰。
function coverageMap(img,alphaOnly) {
  const {c,ctx,data}=imageDataOf(img);
  const px = data.data;
  for (let i=0;i<px.length;i+=4) {
    const v = alphaOnly ? px[i+3] : Math.round(luminanceOf(px,i) * px[i+3] / 255);
    px[i] = px[i+1] = px[i+2] = v;
    px[i+3] = 255;
  }
  ctx.putImageData(data,0,0);
  return c.toDataURL('image/png');
}

// 用户指定的灰度和透明度可能整张都低于半强度。仅统计覆盖范围时放宽阈值，
// 保留原图数值与灰雾、分离度、边缘等质量要求。
const coverageThreshold = mode => mode === 'gray' || mode === 'alpha' ? 16 : 128;

// 根据输入类型转换工艺图。自动判极性允许适配原稿尺寸，手工指定的蒙版须精确套准。
// 解码方式由调用方提供，继续沿用其对图片来源和大小的限制。
export async function evaluateSemanticMask(rawImg, sourceImage, decode, {
  mode = 'auto', finish, target, guide = null, requireGuide = false
} = {}) {
  const { naturalWidth: w, naturalHeight: h } = sourceImage;
  if (mode !== 'auto' && (rawImg.naturalWidth !== w || rawImg.naturalHeight !== h))
    throw Error('请使用与未裁切原图一致的 ' + w + ' × ' + h + ' px 画布，避免套准偏移。');
  const isolated = mode === 'isolated';
  const maskUrl = isolated ? craftGray(rawImg, !target && finish === 'foil' ? 'foil' : 'emboss', !!target)
    : mode === 'gray' || mode === 'alpha' ? coverageMap(rawImg, mode === 'alpha')
    : normalizeSemanticMask(rawImg, w, h, mode === 'auto');
  const maskImg = await decode(maskUrl);
  const stats = semanticMaskQuality(isolated || mode === 'alpha' ? maskImg : rawImg, maskImg,
    isolated ? rawImg : guide, { requireGuide: isolated || requireGuide, threshold: coverageThreshold(mode) });
  return { maskUrl, maskImg, stats, valid: stats.valid, reasons: stats.reasons };
}

// 按质量排序，失败候选保留在列表末尾，供人工复核。
export function rankSemanticCandidates(target, candidates, mode = 'auto') {
  const valid = candidates.filter(x => x.valid).sort((a, b) => a.stats.score - b.stats.score);
  const rejected = candidates.filter(x => !x.valid);
  const agreement = valid.length > 1
    ? semanticMaskAgreement(valid[0].maskImg, valid[1].maskImg, coverageThreshold(mode)) : null;
  return {
    target,
    candidates: [...valid, ...rejected],
    rejected,
    agreement,
    confidence: agreement >= 0.65 ? 'high' : 'low'
  };
}

// 同时兼容尚在内存中的旧评审结果：补回其 rejected 和隔离参考，不修改原对象。
export function semanticReviewCandidates(result) {
  const items=[...(result?.candidates||[])];
  for(const item of result?.rejected||[])if(!items.some(x=>x.source===item.source))items.push(item);
  if(result?.isolatedUrl&&!items.some(x=>x.source==='isolation-reference'))items.push({source:'isolation-reference',label:'隔离中间图',kind:'reference',rawUrl:result.isolatedUrl,valid:false,reasons:['隔离中间图仅供参考，不能直接创建工艺层']});
  return items;
}
export function semanticReviewCandidate(result,active) {
  const items=semanticReviewCandidates(result),index=Number.isInteger(active)?Math.max(0,Math.min(active,items.length-1)):0;
  return items[index]||null;
}

// 灰度掩膜覆盖率（>128 的像素占比，降采样 ≤512px 估算）：用于门控后空掩膜自检
export function grayCoverage(img) {
  const W = img.naturalWidth, H = img.naturalHeight;
  const sc = Math.min(1, 512 / Math.max(W, H));
  const w = Math.max(8, Math.round(W * sc)), h = Math.max(8, Math.round(H * sc));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  let n = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i] > 128) n++;
  return n / (w * h);
}

export const MASK_FINISHES = [
  ['foil', '烫金'],
  ['silver', '烫银'],
  ['uv', '局部 UV'],
  ['gloss', '亮面'],
  ['emboss', '压纹'],
  ['holo', '镭射']
];
export function semanticCraftDisabledReason(selected, canRead) {
  if (!selected) return '请先选择一个图片图层。';
  if (selected.kind !== 'image') return '仅普通栅格图片支持语义提取。';
  if (!selected.imgSrc || !selected.img) return '图片占位图不支持提取，请先上传真实图片。';
  if (canRead && !canRead(selected.imgSrc)) return '请先将原图嵌入工程。';
  if (selected.finish && selected.finish !== 'none') return '已有工艺属性的图层不能再次提取，请选择原始四色图片。';
  return '';
}

export function inheritedPlacement(source) {
  const out = {
    panelId: source.panelId,
    ...(source.scope === 'sheet' ? { scope: 'sheet' } : {}),
    x: source.x, y: source.y, w: source.w, h: source.h,
    rot: source.rot || 0,
    opacity: source.opacity == null ? 1 : source.opacity
  };
  if (source.crop) out.crop = source.crop.slice();
  return out;
}

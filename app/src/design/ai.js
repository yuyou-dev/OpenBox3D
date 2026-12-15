// 平面图与工艺蒙版只处理工作台中已解码的图片和用户选择的本机文件。
import { heroPanelOf } from '../dieline/hero.js';
import { readingAngle } from './panelSpace.js';
import { blobDataUrl, isDataImage } from '../assets/assets.js';

export const artworkTypes = 'image/png,image/jpeg,image/webp';
const maxBytes = 12 * 1024 * 1024;

export function checkArtworkSize(width,height) {
  if (!(width > 0 && height > 0 && width * height <= 16_000_000))
    throw Error('图片尺寸无效或超过 1600 万像素，请缩小原图和对应蒙版。');
}

// 文件选择器的 accept 只是筛选提示。先检查文件本身，拒绝改后缀的非图片和动画。
export function checkArtworkFile(type,bytes) {
  if (!bytes.length || bytes.length > maxBytes) throw Error('图片为空或超过 12 MB。');
  const tag = offset => String.fromCharCode(...bytes.subarray(offset,offset+4));
  if (type === 'image/png' && bytes.length >= 24 && tag(0) === '\x89PNG' && tag(4) === '\r\n\x1a\n' && tag(12) === 'IHDR') {
    const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    checkArtworkSize(view.getUint32(16),view.getUint32(20));
    for (let i=8; i+8<=bytes.length; i+=12+view.getUint32(i)) {
      if (tag(i+4) === 'IDAT') return;
      if (tag(i+4) === 'acTL') throw Error('请使用静态 PNG。');
    }
  }
  if (type === 'image/jpeg' && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return;
  if (type === 'image/webp' && tag(0) === 'RIFF' && tag(8) === 'WEBP') {
    if (tag(12) === 'VP8X' && (bytes[20] & 2)) throw Error('请使用静态 WebP。');
    return;
  }
  throw Error('文件内容与格式不符，请选择 PNG、JPG 或 WebP 图片。');
}

export function dataUrlToImage(dataUrl) {
  return new Promise((resolve, reject) => {
    if (typeof dataUrl !== 'string' || !isDataImage(dataUrl)) throw Error('请直接选择本机图片。');
    if (dataUrl.length - dataUrl.indexOf(',') - 1 > Math.ceil(maxBytes/3)*4) throw Error('处理后图片超过 12 MB，请缩小后再试。');
    const img = new Image();
    img.onload = () => {
      try { checkArtworkSize(img.naturalWidth,img.naturalHeight); resolve(img); }
      catch (error) { reject(error); }
    };
    img.onerror = () => reject(new Error('图片解码失败'));
    img.src = dataUrl;
  });
}

export async function readArtworkFile(file) {
  if (!file?.size || file.size > maxBytes) throw Error('图片为空或超过 12 MB。');
  checkArtworkFile(file.type,new Uint8Array(await file.arrayBuffer()));
  const dataUrl = await blobDataUrl(file);
  const img = await dataUrlToImage(dataUrl);
  return {dataUrl,img};
}

// Use the decoded pixels for a local preview. Never dereference a path from a project.
export function artworkThumbnail(img,maxSide=768) {
  const scale = Math.min(1,maxSide / Math.max(img.naturalWidth,img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1,Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1,Math.round(img.naturalHeight * scale));
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
  return canvas.toDataURL('image/png');
}

export function sameArtworkContext(context,state,key) {
  return !!context && context.projectId === state.projectId && context.key === key &&
    (!context.source || state.layers.includes(context.source));
}

// A side-facing hero still reads upright. Fit in its reading frame around the
// same sheet centre, then use the panel's own angle for the layer.
export function readingBox(box,up) {
  if (Math.abs(readingAngle[up]) !== 90) return box;
  const [x,y,X,Y] = box, offset = (X-x-Y+y)/2;
  return [x+offset,y-offset,X-offset,Y+offset];
}

export function artworkPlacement(hero,img,fit='cover') {
  const box = readingBox(fit === 'contain' ? hero.safeBox : hero.box,hero.up);
  const [x,y,w,h] = (fit === 'contain' ? containFit : coverFit)(box,img.naturalWidth,img.naturalHeight,0);
  if (!(w>0 && h>0)) throw Error('图片比例不适合此面板，请重新裁切原稿。');
  return {panelId:hero.panelId,x,y,w,h,rot:readingAngle[hero.up] ?? 0};
}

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

async function semanticCandidate(file,index,sourceImage,mode,finish,target) {
  const source = 'local-' + index, label = file.name || '蒙版 ' + (index+1);
  let rawUrl;
  try {
    const {dataUrl,img:rawImg} = await readArtworkFile(file);
    rawUrl = dataUrl;
    const {naturalWidth:w,naturalHeight:h} = sourceImage;
    if (rawImg.naturalWidth !== w || rawImg.naturalHeight !== h)
      throw Error('请使用与未裁切原图一致的 ' + w + ' × ' + h + ' px 画布，避免套准偏移。');
    const isolated = mode === 'isolated';
    const maskUrl = isolated ? craftGray(rawImg, !target && finish === 'foil' ? 'foil' : 'emboss', !!target)
      : mode === 'mask' ? normalizeSemanticMask(rawImg,w,h,false)
      : coverageMap(rawImg,mode === 'alpha');
    const maskImg = await dataUrlToImage(maskUrl);
    const stats = semanticMaskQuality(isolated || mode === 'alpha' ? maskImg : rawImg, maskImg,
      isolated ? rawImg : null, {requireGuide:isolated, threshold:coverageThreshold(mode)});
    return {source,label,maskUrl,maskImg,rawUrl,stats,valid:stats.valid,reasons:stats.reasons};
  } catch (error) { return {source,label,rawUrl,valid:false,reasons:[error.message]}; }
}

// 只分析手选文件，不自动创建图层。保留未通过候选及原因供人工检查。
export async function extractSemanticMaskCandidates({sourceImage,files,target,finish,mode='mask'}) {
  const semanticTarget = cleanTarget(target);
  if (!sourceImage) throw Error('缺少可提取的源图片。');
  if (!files?.length || files.length > 2) throw Error('每次请选择一至两张候选图。');
  if (!['mask','gray','alpha','isolated'].includes(mode)) throw Error('请选择蒙版类型。');
  const candidates = [];
  for (const [index,file] of Array.from(files).entries()) {
    candidates.push(await semanticCandidate(file,index,sourceImage,mode,finish,semanticTarget));
  }
  const valid = candidates.filter(x => x.valid).sort((a, b) => a.stats.score - b.stats.score);
  const agreement = valid.length > 1 ? semanticMaskAgreement(valid[0].maskImg, valid[1].maskImg, coverageThreshold(mode)) : null;
  const rejected = candidates.filter(x => !x.valid);
  return {
    target: semanticTarget,
    candidates: [...valid,...rejected],
    rejected,
    agreement,
    confidence: valid.length > 1 && agreement >= 0.65 ? 'high' : 'low'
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

// —— 落位计算 ——
const ASPECTS = [
  [1, 1, '1:1'], [2, 3, '2:3'], [3, 2, '3:2'], [3, 4, '3:4'], [4, 3, '4:3'],
  [4, 5, '4:5'], [5, 4, '5:4'], [9, 16, '9:16'], [16, 9, '16:9']
];

export function nearestAspect(w, h) {
  const r = w / Math.max(1e-6, h);
  let best = '1:1', bd = 1e9;
  for (const [aw, ah, name] of ASPECTS) {
    const d = Math.abs(Math.log(r / (aw / ah)));
    if (d < bd) { bd = d; best = name; }
  }
  return best;
}

// 兼容旧调用名；实际统一读取模板 hero 语义。
export function mainPanelBox(g) {
  const hero = heroPanelOf(g);
  return hero ? hero.box : [g.sbb[0], g.sbb[1], g.sbb[2], g.sbb[3]];
}

// contain 适配（留边距 margin mm），返回 [x, y, w, h]
export function containFit(panel, imgW, imgH, margin = 2) {
  const pw = panel[2] - panel[0] - 2 * margin, ph = panel[3] - panel[1] - 2 * margin;
  const sc = Math.min(pw / imgW, ph / imgH);
  const w = Math.round(imgW * sc * 10) / 10, h = Math.round(imgH * sc * 10) / 10;
  const x = Math.round((panel[0] + margin + (pw - w) / 2) * 10) / 10;
  const y = Math.round((panel[1] + margin + (ph - h) / 2) * 10) / 10;
  return [x, y, w, h];
}

// cover 适配：完整覆盖主面板，超出的部分由 panelId 容器裁切，保证 AI 平面图真正全出血。
export function coverFit(panel, imgW, imgH) {
  const pw = panel[2] - panel[0], ph = panel[3] - panel[1], sc = Math.max(pw / imgW, ph / imgH);
  const w = Math.round(imgW * sc * 10) / 10, h = Math.round(imgH * sc * 10) / 10;
  return [Math.round(((panel[0] + panel[2] - w) / 2) * 10) / 10, Math.round(((panel[1] + panel[3] - h) / 2) * 10) / 10, w, h];
}

// 复制提示词时拼接的包装上下文：强制平面设计稿，杜绝盒子效果图/场景图/底板装裱/边框围边
export function contextPrompt(tplName, matName, panel) {
  const w = Math.round((panel[2] - panel[0]) * 10) / 10, h = Math.round((panel[3] - panel[1]) * 10) / 10;
  return `用于${tplName}包装盒主面板的平面设计稿（平面印刷稿，不是效果图），面板尺寸 ${w}×${h}mm，${matName}材质。这张图就是印刷文件本身：图案内容必须连续铺满整个画面并从四条边自然延伸出去（全出血 edge-to-edge），画面四周边缘就是图案主体的一部分。严禁任何形式的边框与围边：装饰框、细线框、深色或纯色包边、白边、留白边距一律禁止；严禁承载图案的底板/卡片/衬纸/相框/装裱；这不是海报或卡片设计。严禁盒子/包装实物/场景/摄影感/3D 效果，严禁投影和阴影，正面平视、无透视，高分辨率印刷品质`;
}

// —— 边框检测（detectFrame）与裁除（autoTrimBorder，兜底手段）——
// 可复制去框提示词重新绘图，或显式选择在本机裁边。
// 触发条件（全部满足才认为有框，宁可漏检不可误判）：
//   四条边各自向内是贴近该边角色的实心带，厚度 ≥1% 且 ≤12%；
//   四边带颜色两两相近（是一个完整的"框"，而不是图案本身的某一边底色）；
//   框色非近白（避免误判米白/白底设计的自然留白——白边交给提示词与重绘去框）。
// detectFrame 返回全尺寸像素 [L,T,R,B] 或 null；autoTrimBorder 返回 { dataUrl, box } 或 null。
export function detectFrame(img) {
  const W = img.naturalWidth, H = img.naturalHeight;
  const sc = Math.min(1, 256 / Math.max(W, H));
  const w = Math.max(8, Math.round(W * sc)), h = Math.max(8, Math.round(H * sc));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  const at = (x, y) => { const i = (y * w + x) * 4; return [px[i], px[i + 1], px[i + 2]]; };
  const dist = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
  const corner = (x0, y0) => { // 4×4 角块均色
    let r = 0, g = 0, b = 0;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const p = at(x0 + x, y0 + y); r += p[0]; g += p[1]; b += p[2]; }
    return [r / 16, g / 16, b / 16];
  };
  // 某一行/列是否"贴近 ref 的实心带"（抽样 24 点，全部容差内）
  const solid = (fixed, isCol, ref) => {
    const n = isCol ? h : w;
    for (let k = 0; k < 24; k++) {
      const t = Math.floor((k + 0.5) * n / 24);
      if (dist(isCol ? at(fixed, t) : at(t, fixed), ref) > 24) return false;
    }
    return true;
  };
  const scan = (isCol, fromStart, ref) => {
    const lim = isCol ? w : h, cap = Math.floor(lim * 0.12);
    let t = 0;
    while (t < cap && solid(fromStart ? t : lim - 1 - t, isCol, ref)) t++;
    return t;
  };
  const refs = [corner(0, 0), corner(w - 4, 0), corner(0, h - 4), corner(w - 4, h - 4)]; // 左上/右上/左下/右下
  const refT = [(refs[0][0] + refs[1][0]) / 2, (refs[0][1] + refs[1][1]) / 2, (refs[0][2] + refs[1][2]) / 2];
  const refB = [(refs[2][0] + refs[3][0]) / 2, (refs[2][1] + refs[3][1]) / 2, (refs[2][2] + refs[3][2]) / 2];
  const refL = [(refs[0][0] + refs[2][0]) / 2, (refs[0][1] + refs[2][1]) / 2, (refs[0][2] + refs[2][2]) / 2];
  const refR = [(refs[1][0] + refs[3][0]) / 2, (refs[1][1] + refs[3][1]) / 2, (refs[1][2] + refs[3][2]) / 2];
  const th = { l: scan(true, true, refL), r: scan(true, false, refR), t: scan(false, true, refT), b: scan(false, false, refB) };
  // No edge transition within the scan band. A solid fill is not a frame.
  if (th.l===Math.floor(w*.12) && th.r===th.l && th.t===Math.floor(h*.12) && th.b===th.t) return null;
  const minTh = Math.max(2, Math.round(Math.min(w, h) * 0.01));
  if (th.l < minTh || th.r < minTh || th.t < minTh || th.b < minTh) return null;
  const all = [refT, refB, refL, refR];
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) if (dist(all[i], all[j]) > 36) return null;
  const frame = [(refT[0] + refB[0] + refL[0] + refR[0]) / 4, (refT[1] + refB[1] + refL[1] + refR[1]) / 4, (refT[2] + refB[2] + refL[2] + refR[2]) / 4];
  if (Math.min(frame[0], frame[1], frame[2]) >= 235) return null; // 近白框不处理
  const L = Math.round(th.l / sc), T = Math.round(th.t / sc), R = Math.round(th.r / sc), B = Math.round(th.b / sc);
  if (W - L - R < 16 || H - T - B < 16) return null;
  return [L, T, R, B];
}

export function autoTrimBorder(img) {
  const box = detectFrame(img);
  if (!box) return null;
  const [L, T, R, B] = box, W = img.naturalWidth, H = img.naturalHeight;
  const out = document.createElement('canvas');
  out.width = W - L - R; out.height = H - T - B;
  out.getContext('2d').drawImage(img, L, T, out.width, out.height, 0, 0, out.width, out.height);
  return { dataUrl: out.toDataURL('image/png'), box };
}

// 检测到围边时，可复制给所选图像工具的去框提示词。
export const DEFRAME_PROMPT = '移除这张平面设计稿四条边上的围边/边框（灰色、深色或纯色的包边带）：把围边区域重绘为图案内容的自然延伸，让画面四条边都是图案主体的一部分（全出血）。严格保持主体图案、风格、构图与画面尺寸完全不变，不要移动、缩放、裁切或重新设计画面内容，不要添加任何新的边框、围边或衬底。';

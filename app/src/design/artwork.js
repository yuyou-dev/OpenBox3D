// 平面图适配与裁边。输入是已经解码的图像和刀版面板，不读取工程状态。
import { heroPanelOf } from '../dieline/hero.js';
import { readingAngle } from './panelSpace.js';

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

// Use the decoded pixels for a local preview. Never dereference a path from a project.
export function artworkThumbnail(img,maxSide=768) {
  const scale = Math.min(1,maxSide / Math.max(img.naturalWidth,img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1,Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1,Math.round(img.naturalHeight * scale));
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
  return canvas.toDataURL('image/png');
}

const luminance = (data, i) => .299 * data[i] + .587 * data[i + 1] + .114 * data[i + 2];
const colored = (r, g, b) => Math.max(r, g, b) - Math.min(r, g, b) > 12;
// 只把亮度不超过 64/255 的全不透明前景判为深色。其亮度覆盖至多约四分之一，
// 远低于轮廓的 50% 分界，给可能用于表示强度的中灰留出余量。
const DARK_MAX = 64;

// 仅供首次应用工艺。透明区的 RGB 和半透明抗锯齿边缘都不能证明前景有颜色。
export function transparentArtworkMode(rgba) {
  if (!rgba) return;
  let clear = false, color = false, opaque = false, allDark = true;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] === 0) clear = true;
    if (!color && rgba[i + 3] === 255) {
      opaque = true;
      color = colored(rgba[i], rgba[i + 1], rgba[i + 2]);
      if (luminance(rgba, i) > DARK_MAX) allDark = false;
    }
    if (clear && color) return 'alpha';
  }
  if (clear && opaque && allDark) return 'alpha';
}

// 与印前和分版共用字节取整顺序。图层 opacity 在遮罩量化之后才参与合成。
export function maskAlpha(data, i, mode) {
  if (mode === 'alpha') return data[i + 3];
  const lum = luminance(data, i) / 255;
  return Math.round(data[i + 3] * (mode === 'inverse-luminance-alpha' ? 1 - lum : lum));
}

// 浏览器传入已裁切 RGBA，服务端直接遍历共享解码缓冲内的裁片，不改写像素。
export function artworkCoverage(data, mode = 'luminance-alpha', opacity = 1,
  { width = data.length / 4, height = 1 } = {}, [u, v, du, dv] = [0, 0, 1, 1]) {
  const left = Math.floor(u * width), top = Math.floor(v * height);
  const right = Math.min(width, Math.ceil((u + du) * width)), bottom = Math.min(height, Math.ceil((v + dv) * height));
  const pixels = (right - left) * (bottom - top);
  let transparentPixels = 0, opaquePixels = 0, gray = 0, minY = 255, maxY = 0, maxAlpha = 0;
  let darkPixels = 0, attenuatedPixels = 0, attenuatedColorPixels = 0;
  let maxMaskCoverage = 0, fullMaskPixels = 0, maxCoverage = 0, fullPixels = 0;
  for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
    const i = (y * width + x) * 4, alpha = data[i + 3];
    if (!alpha) { transparentPixels++; continue; }
    const color = colored(data[i], data[i + 1], data[i + 2]), lum = luminance(data, i);
    if (!color) gray++;
    minY = Math.min(minY, lum); maxY = Math.max(maxY, lum);
    maxAlpha = Math.max(maxAlpha, alpha);
    const mask = maskAlpha(data, i, mode), effective = Math.round(mask * opacity);
    if (alpha === 255) {
      opaquePixels++;
      if (lum <= DARK_MAX) darkPixels++;
      if (mode === 'luminance-alpha' && mask < 255) {
        attenuatedPixels++;
        if (color) attenuatedColorPixels++;
      }
    }
    maxMaskCoverage = Math.max(maxMaskCoverage, mask);
    maxCoverage = Math.max(maxCoverage, effective);
    if (mask === 255) fullMaskPixels++;
    if (effective === 255) fullPixels++;
  }
  const visible = pixels - transparentPixels;
  return { pixels, transparentPixels, hasTransparentBackground: transparentPixels > 0, maxAlpha, opaquePixels,
    darkPixels, attenuatedPixels, attenuatedColorPixels, maxMaskCoverage, fullMaskPixels, maxCoverage, fullPixels,
    grayscaleFraction: visible ? gray / visible : null, luminance: visible ? [minY, maxY] : null };
}

export function artworkCropPixels({ img, crop = [0, 0, 1, 1] }) {
  const w = img?.naturalWidth || img?.width, h = img?.naturalHeight || img?.height;
  if (!w || !h || img.complete === false) return;
  const [u, v, du, dv] = crop;
  const x = Math.floor(u * w), y = Math.floor(v * h);
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(w, Math.ceil((u + du) * w)) - x;
  canvas.height = Math.min(h, Math.ceil((v + dv) * h)) - y;
  const ctx = canvas.getContext('2d');
  try {
    ctx.drawImage(img, -x, -y);
    return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  } catch {
    // 无法读取像素时保留原覆盖方式。
    return;
  }
}

// 只缓存统计值。更换图片、裁片、模式或图层透明度时重新测量。
const coverageCache = new WeakMap();
export function imageCoverageOf(layer, decoded) {
  const image = decoded || layer.img;
  if (!image || (!decoded && typeof document === 'undefined')) return;
  const key = JSON.stringify([layer.crop, layer.maskMode, layer.opacity]);
  const entries = coverageCache.get(image) || new Map();
  if (entries.has(key)) return entries.get(key);
  const data = decoded ? decoded.data : artworkCropPixels(layer);
  if (!data) return;
  const stats = artworkCoverage(data, layer.maskMode, layer.opacity, decoded?.info, decoded ? layer.crop : undefined);
  entries.set(key, stats);
  coverageCache.set(image, entries);
  return stats;
}

// 复制提示词时拼接的包装上下文：强制平面设计稿，杜绝盒子效果图/场景图/底板装裱/边框围边
export function contextPrompt(tplName, matName, panel, language = 'zh') {
  const w = Math.round((panel[2] - panel[0]) * 10) / 10, h = Math.round((panel[3] - panel[1]) * 10) / 10;
  if (language === 'en') return `Flat print artwork for the main panel of a ${tplName} box, ${w}×${h} mm on ${matName}. Extend the pattern continuously past all four edges for full bleed. No frames, borders, margins, cards, packaging mockups, photo scenes, shadows or perspective. Front view, high print resolution.`;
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

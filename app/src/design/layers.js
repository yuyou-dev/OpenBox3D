import { placedResolution } from '../interop/portable/resolution.js';
import { allocateLayerIds, layerDomId } from './identity.js';
import {imageResolution, dpiLabel} from '../export/imageResolution.js';
import { layoutImageWarnings } from '../layout/imageDiagnostics.js';
// 图层模型：bbox、DPI、跨压痕/越界警示（移植原型逻辑）
export const FIN = { none: '', foil: '烫金', silver: '烫银', uv: 'UV', gloss: '亮面', emboss: '压纹', holo: '镭射', texture: '纹理压印', sanding: '磨砂', flock: '植绒', luminous: '蓄光', thermal: '温变' };
export const FIN_NAMES = { foil: '烫金', silver: '烫银', uv: '局部 UV', gloss: '亮面', emboss: '压纹', holo: '镭射', texture: '纹理压印', sanding: '磨砂', flock: '植绒', luminous: '蓄光', thermal: '温变' };
export const randomImageName = () => '图片·' + Math.random().toString(36).slice(2, 6).toUpperCase();
export const layerNameOf = l => {
  if (l && typeof l.name === 'string' && l.name.trim()) return l.name.trim();
  if (l?.kind === 'text' && l.finishLink) return `${l.content || '(空)'} · 关联版`;
  if (l && l.kind === 'layout') return l.layout?.source?.title || '排版容器';
  if (l && l.kind === 'shape') return '图形·' + layerDomId(l.id);
  if (l && l.kind === 'image') return '图片·' + (typeof l.id === 'string' ? layerDomId(l.id) : (l.id ?? 0).toString(36).toUpperCase().padStart(4, '0').slice(-4));
  return l && l.content || '(空)';
};

// 原位置复制一层。关联版的副本保留当前遮罩与工艺，但不再响应原稿的修改和删除。
export function duplicateLayerPatch(state) {
  const selected = state.layers.find(l => l.id === state.sel);
  if (!selected) return null;
  const { ids: [id], seq } = allocateLayerIds(state);
  const { finishLink, heroPreset, ...content } = selected;
  const copy = { ...content, id, locked: false };
  return { layers: state.layers.concat(copy), seq, sel: id, uiCrop: false };
}

export function bboxOf(l) {
  if (l.kind === 'text') {
    const wch = [...(l.content || '')].reduce((a, ch) => a + (ch.charCodeAt(0) > 255 ? 1 : 0.55), 0);
    const sx = l.scaleX == null ? 1 : l.scaleX, sy = l.scaleY == null ? 1 : l.scaleY;
    const w = Math.max(2, wch * l.size) * sx, h = l.size * 1.15 * sy, cy = l.y - l.size * 0.345;
    return [l.x - w / 2, cy - h / 2, w, h];
  }
  return [l.x, l.y, l.w, l.h];
}

export function dpiDetailsOf(l) {
  if (l.kind !== 'image') return { dpiX: null, dpiY: null, minimumDpi: null, source: 'not-image' };
  const width = l.img?.naturalWidth || l.img?.width || l.imgW || l.pxw;
  const height = l.img?.naturalHeight || l.img?.height || l.imgH;
  return { ...placedResolution(width, height, l),
    source: l.img ? 'decoded-image' : width && height ? 'stored-metadata' : 'unknown',
    pixelWidth: width || null, pixelHeight: height || null };
}
export function dpiOf(l) { return Math.round(dpiDetailsOf(l).minimumDpi || 0); }

// 图集 UV 用：每个面板（fill 多边形）的包围盒，供 3D 与导出对齐
export function panelBoxes(g) {
  return g.fills.map(pts => {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    pts.forEach(p => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
    return [x0, y0, x1, y1];
  });
}

export function warnsOf(l, creaseSegs, sbb) {
  const b = bboxOf(l), out = [];
  // 已绑定容器的图层会在所有渲染/导出链路统一裁切；越过容器边界不再是生产警示。
  if (l.panelId == null) {
    for (const seg2 of creaseSegs) {
      const p1 = seg2[0], p2 = seg2[1];
      if (Math.abs(p1[0] - p2[0]) < 0.01) {
        const cx = p1[0], y0 = Math.min(p1[1], p2[1]), y1 = Math.max(p1[1], p2[1]);
        if (cx > b[0] && cx < b[0] + b[2] && y0 < b[1] + b[3] && y1 > b[1]) { out.push('跨压痕线：折角处图案会断裂/变形'); break; }
      } else if (Math.abs(p1[1] - p2[1]) < 0.01) {
        const cy = p1[1], x0 = Math.min(p1[0], p2[0]), x1 = Math.max(p1[0], p2[0]);
        if (cy > b[1] && cy < b[1] + b[3] && x0 < b[0] + b[2] && x1 > b[0]) { out.push('跨压痕线：折角处图案会断裂/变形'); break; }
      }
    }
    if (b[0] < sbb[0] - 0.5 || b[1] < sbb[1] - 0.5 || b[0] + b[2] > sbb[2] + 0.5 || b[1] + b[3] > sbb[3] + 0.5) out.push('超出版面：已进入出血/废料区');
  }
  if (l.kind === 'image') {
    const dpi = dpiDetailsOf(l).minimumDpi;
    const check = imageResolution(dpi, l.finish);
    if (check.status !== 'ok') out.push(dpi == null ? check.label : dpiLabel(dpi) + ' · ' + check.label);
  }
  if (l.kind === 'layout') out.push(...layoutImageWarnings(l));
  return out;
}

// 工艺图片的有效 mask：RGB 置白、alpha = 亮度 × 原 alpha。
// 标准 PBR 灰度工艺图（黑=无效果、白=满效果、灰=过渡）经此转为镂空权重；
// 旧版 RGBA 抠图（原色+alpha）也兼容（亮度×alpha≈强度）。按 img 对象缓存。
const craftMaskCache = new WeakMap();
function craftMaskOf(img, mode = 'luminance-alpha') {
  // The composite reads only alpha. Keep the original image and its mip levels.
  if (mode === 'alpha') return img;
  const cached = craftMaskCache.get(img) || {};
  let m = cached[mode];
  if (m) return m;
  m = document.createElement('canvas');
  m.width = img.naturalWidth; m.height = img.naturalHeight;
  const mg = m.getContext('2d', { willReadFrequently: true });
  mg.drawImage(img, 0, 0);
  const d = mg.getImageData(0, 0, m.width, m.height);
  const px = d.data;
  for (let i = 0; i < px.length; i += 4) {
    const lum = px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
    px[i] = px[i + 1] = px[i + 2] = 255;
    px[i + 3] = Math.round((mode === 'inverse-luminance-alpha' ? 255 - lum : lum) * (px[i + 3] / 255));
  }
  mg.putImageData(d, 0, 0);
  cached[mode] = m; craftMaskCache.set(img, cached);
  return m;
}

// 平面示意只保留合并字形外的明暗边。直接 strokeText 会把汉字笔画
// 互相交叠的子轮廓也画出来。制版和三维高度图仍走实心 fill 分支。
function drawReliefGuide(ctx, layer, sc) {
  const content = layer.content || '';
  const em = layer.size * sc, edge = Math.max(.5, sc * .15);
  const x = layer.x * sc, y = layer.y * sc;
  const width = Math.ceil(ctx.measureText(content).width + em + edge * 4);
  const height = Math.ceil(em * 2 + edge * 4);
  // A zoomed, outsize label can exceed the per-canvas limit.
  if (width > 16384 || height > 16384 || width * height > 16e6) {
    ctx.fillStyle = 'rgba(33,29,24,.12)';
    ctx.fillText(content, x, y);
    return;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const g = canvas.getContext('2d');
  g.textRendering = 'geometricPrecision';
  g.font = ctx.font; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const cx = width / 2, cy = Math.ceil(em * 1.35 + edge * 2);
  const d = layer.embDir === 'down' ? -edge : edge;
  g.fillStyle = 'rgba(91,68,40,.65)';
  g.fillText(content, cx + d, cy + d);
  g.fillStyle = '#fffbea';
  g.fillText(content, cx - d, cy - d);
  g.globalCompositeOperation = 'destination-out';
  g.fillText(content, cx, cy);
  ctx.drawImage(canvas, x - cx, y - cy);
}

// 统一绘制一个图层到 2d canvas（导出 PDF / 3D 烘焙共用）
// sc = px/mm 缩放；fill 覆盖颜色（工艺 mask 用 '#fff' 等）
export function drawLayer(ctx, l, sc, fill, clipPts) {
  if(l._samplingSource){
    const [x,y]=l._samplingMetric;
    ctx.save();ctx.scale(x,y);
    drawLayer(ctx,{...l._samplingSource,finish:l.finish,opacity:l.opacity,_physicalRaster:true},sc,fill,clipPts?.map(p=>[p[0]/x,p[1]/y]));
    ctx.restore();return;
  }
  ctx.save();
  if (clipPts && clipPts.length > 2) {
    ctx.beginPath();
    clipPts.forEach((p, i) => i ? ctx.lineTo(p[0] * sc, p[1] * sc) : ctx.moveTo(p[0] * sc, p[1] * sc));
    ctx.closePath(); ctx.clip();
  }
  ctx.globalAlpha = l.opacity == null ? 1 : l.opacity;
  if (l.rot) {
    const b = bboxOf(l), rcx = (b[0] + b[2] / 2) * sc, rcy = (b[1] + b[3] / 2) * sc;
    ctx.translate(rcx, rcy); ctx.rotate(l.rot * Math.PI / 180); ctx.translate(-rcx, -rcy);
  }
  if (l.kind === 'text') {
    const sx = l.scaleX == null ? 1 : l.scaleX, sy = l.scaleY == null ? 1 : l.scaleY;
    if (sx !== 1 || sy !== 1) {
      const b = bboxOf(l), cx = (b[0] + b[2] / 2) * sc, cy = (b[1] + b[3] / 2) * sc;
      ctx.translate(cx, cy); ctx.scale(sx, sy); ctx.translate(-cx, -cy);
    }
    // Screen hinting can thicken fine knockout and foil strokes on a small atlas.
    ctx.textRendering = 'geometricPrecision';
    ctx.font = (l.weight || 400) + ' ' + (l.size * sc) + 'px "' + (l.font || 'Noto Sans SC') + '"';
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    if (fill) { ctx.fillStyle = fill; ctx.fillText(l.content || '', l.x * sc, l.y * sc); }
    else if (l.finish === 'emboss') drawReliefGuide(ctx, l, sc);
    else { ctx.fillStyle = l.finish === 'foil' ? '#C9A227' : l.finish === 'silver' ? '#B8BAC4' : (l.color || '#211d18'); ctx.fillText(l.content || '', l.x * sc, l.y * sc); }
  } else if (l.kind === 'shape') {
    ctx.fillStyle = fill || (l.finish === 'emboss' ? 'rgba(33,29,24,0.12)' : l.finish === 'foil' ? '#C9A227' : l.finish === 'silver' ? '#B8BAC4' : (l.color || '#211d18'));
    ctx.fillRect(l.x * sc, l.y * sc, l.w * sc, l.h * sc);
  } else if (l.img) {
    // 真实图片（支持裁剪）
    const cr = l.crop || [0, 0, 1, 1];
    const iw = l.img.naturalWidth, ih = l.img.naturalHeight;
    const sx = cr[0] * iw, sy = cr[1] * ih, sw = cr[2] * iw, sh = cr[3] * ih;
    const dx = l.x * sc, dy = l.y * sc, dw = l.w * sc, dh = l.h * sc;
    if (fill || (l.finish && l.finish !== 'none')) {
      // 工艺图层（mask 或底色 tint）：先在独立画布上按有效 mask（亮度×alpha）镂空，再正常合成
      // —— 避免 destination-in 直接作用在主画布上抹掉其他内容
      const t = document.createElement('canvas');
      t.width = l._physicalRaster?ctx.canvas.width:Math.max(1, Math.ceil(dw)); t.height = l._physicalRaster?ctx.canvas.height:Math.max(1, Math.ceil(dh));
      const tg = t.getContext('2d');
      // Use mip filtering on the source pass so fine ink and spot lines survive reduction.
      tg.imageSmoothingQuality = 'medium';
      if(l._physicalRaster){
        // 直接在最终物理工作网格绘制原mask，避免按原design毫米先降成低清临时图。
        tg.setTransform(ctx.getTransform());
        tg.drawImage(craftMaskOf(l.img,l.maskMode||(l.kind==='layout'?'alpha':'luminance-alpha')),sx,sy,sw,sh,dx,dy,dw,dh);
        tg.resetTransform();tg.globalCompositeOperation='source-in';
        tg.fillStyle=fill||(l.finish==='foil'?'#C9A227':l.finish==='silver'?'#B8BAC4':l.finish==='uv'?'rgba(33,29,24,0.08)':'rgba(33,29,24,0.12)');tg.fillRect(0,0,t.width,t.height);
        ctx.save();ctx.resetTransform();ctx.drawImage(t,0,0);ctx.restore();ctx.restore();return;
      }
      tg.fillStyle = fill || (l.finish === 'foil' ? '#C9A227' : l.finish === 'silver' ? '#B8BAC4'
        : l.finish === 'uv' ? 'rgba(33,29,24,0.08)' : 'rgba(33,29,24,0.12)');
      tg.fillRect(0, 0, t.width, t.height);
      tg.globalCompositeOperation = 'destination-in';
      tg.drawImage(craftMaskOf(l.img, l.maskMode || (l.kind === 'layout' ? 'alpha' : 'luminance-alpha')), sx, sy, sw, sh, 0, 0, t.width, t.height);
      ctx.drawImage(t, dx, dy, dw, dh);
    } else {
      ctx.imageSmoothingQuality = 'medium';
      ctx.drawImage(l.img, sx, sy, sw, sh, dx, dy, dw, dh);
    }
  } else if (fill) {
    // 工艺 mask 模式：图片占位区域实心填充
    ctx.fillStyle = fill; ctx.fillRect(l.x * sc, l.y * sc, l.w * sc, l.h * sc);
  } else {
    // 图片占位框
    ctx.strokeStyle = fill || '#b3a88f'; ctx.lineWidth = fill ? 2 : sc * 0.3;
    if (!fill) ctx.setLineDash([sc * 2, sc * 1.4]);
    ctx.strokeRect(l.x * sc, l.y * sc, l.w * sc, l.h * sc); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(l.x * sc, l.y * sc); ctx.lineTo((l.x + l.w) * sc, (l.y + l.h) * sc);
    ctx.moveTo((l.x + l.w) * sc, l.y * sc); ctx.lineTo(l.x * sc, (l.y + l.h) * sc);
    ctx.lineWidth = fill ? 2 : sc * 0.2; ctx.stroke();
    if (!fill) { ctx.font = '500 ' + (3.4 * sc) + 'px "Noto Sans SC"'; ctx.textAlign = 'center'; ctx.fillStyle = '#8a8071'; ctx.fillText(l.content || '', (l.x + l.w / 2) * sc, (l.y + l.h / 2) * sc); }
  }
  ctx.restore();
}

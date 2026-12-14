// 图层几何与材质绘制
export const FIN = { none: '', foil: '烫金', silver: '烫银', uv: 'UV', gloss: '亮面', emboss: '压纹', holo: '镭射' };
export const randomImageName = () => '图片·' + Math.random().toString(36).slice(2, 6).toUpperCase();
let metrics;
export function bboxOf(l) {
  if (l.kind === 'text') {
    const wch = [...(l.content || '')].reduce((a, ch) => a + (ch.charCodeAt(0) > 255 ? 1 : 0.55), 0);
    const sx = l.scaleX == null ? 1 : l.scaleX, sy = l.scaleY == null ? 1 : l.scaleY;
    let width = wch * l.size;
    if (typeof document !== 'undefined') {
      metrics ??= document.createElement('canvas').getContext('2d');
      metrics.font = (l.weight || 400) + ' 100px "' + (l.font || 'Noto Sans SC') + '"';
      width = metrics.measureText(l.content || '').width * l.size / 100;
    }
    const w = Math.max(2, width) * sx, h = l.size * 1.15 * sy, cy = l.y - l.size * 0.345;
    return [l.x - w / 2, cy - h / 2, w, h];
  }
  return [l.x, l.y, l.w, l.h];
}

// 图集 UV 用：每个面板（fill 多边形）的包围盒，供 3D 与导出对齐
export function panelBoxes(g) {
  return g.fills.map(pts => {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    pts.forEach(p => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
    return [x0, y0, x1, y1];
  });
}

// 工艺图片的有效 mask：RGB 置白、alpha = 亮度 × 原 alpha。
// 标准 PBR 灰度工艺图（黑=无效果、白=满效果、灰=过渡）经此转为镂空权重；
// 旧版 RGBA 抠图（原色+alpha）也兼容（亮度×alpha≈强度）。按 img 对象缓存。
const craftMaskCache = new WeakMap();
function craftMaskOf(img) {
  let m = craftMaskCache.get(img);
  if (m) return m;
  m = document.createElement('canvas');
  m.width = img.naturalWidth; m.height = img.naturalHeight;
  const mg = m.getContext('2d');
  mg.drawImage(img, 0, 0);
  const d = mg.getImageData(0, 0, m.width, m.height);
  const px = d.data;
  for (let i = 0; i < px.length; i += 4) {
    const lum = px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
    px[i] = px[i + 1] = px[i + 2] = 255;
    px[i + 3] = Math.round(lum * (px[i + 3] / 255));
  }
  mg.putImageData(d, 0, 0);
  craftMaskCache.set(img, m);
  return m;
}

// 统一绘制一个图层到 2d canvas（导出 PDF / 3D 烘焙共用）
// sc = px/mm 缩放；fill 覆盖颜色（工艺 mask 用 '#fff' 等）
export function drawLayer(ctx, l, sc, fill, clipPts) {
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
    ctx.font = (l.weight || 400) + ' ' + (l.size * sc) + 'px "' + (l.font || 'Noto Sans SC') + '"';
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    if (fill) { ctx.fillStyle = fill; ctx.fillText(l.content || '', l.x * sc, l.y * sc); }
    else if (l.finish === 'emboss') { ctx.strokeStyle = '#b8b0a0'; ctx.lineWidth = sc * 0.15; ctx.strokeText(l.content || '', l.x * sc, l.y * sc); }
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
      t.width = Math.max(1, Math.ceil(dw)); t.height = Math.max(1, Math.ceil(dh));
      const tg = t.getContext('2d');
      tg.fillStyle = fill || (l.finish === 'foil' ? '#C9A227' : l.finish === 'silver' ? '#B8BAC4'
        : l.finish === 'uv' ? 'rgba(33,29,24,0.08)' : 'rgba(33,29,24,0.12)');
      tg.fillRect(0, 0, t.width, t.height);
      tg.globalCompositeOperation = 'destination-in';
      // 关联版沿用原图透明度，独立工艺蒙版按亮度 × 透明度。
      tg.drawImage(l.sourceId!=null || l.maskMode==='alpha' || !l.finish || l.finish==='none' ? l.img : craftMaskOf(l.img), sx, sy, sw, sh, 0, 0, t.width, t.height);
      ctx.drawImage(t, dx, dy, dw, dh);
    } else {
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

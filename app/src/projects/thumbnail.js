import {hasCoverage} from '../design/artworkStatus.js';
import { isDataImage, isLocalProjectAssetUrl } from '../assets/assets.js';
import { HOSTED_MODE } from '../config/runtime.js';
import { storageScope, libraryRequest } from '../config/storage.js';
import { embDirOf } from '../design/emboss.js';
import { layerPolygon } from '../design/layerFootprint.js';
import { loadLayerFonts } from '../design/layerFonts.js';
import { drawLayer, FIN_NAMES } from '../design/layers.js';
import { bboxOfPts, frameOf } from '../design/panelSpace.js';
import { geomOf } from '../dieline/geom.js';
import { heroPanelOf } from '../dieline/hero.js';
import { hydrateLayoutLayer } from '../layout/hydrate.js';
import { manufacturingMaterialOf } from '../manufacturing/materialProfile.js';
import { thermalColor } from '../materials/finishBake.js';
import { resolvePaper } from '../materials/substrates.js';
import { projectStateOf } from './projects.js';

// 项目列表不打开外部素材。托管版用绑定当前工作区的 fetch 读取本地图片。
async function loadImage(src, crop, signal) {
  let url;
  if (!isDataImage(src)) {
    if (!isLocalProjectAssetUrl(src)) throw Error('仅预览工程内的图片');
    const response = await libraryRequest(src, { signal, redirect: 'error', cache: HOSTED_MODE ? 'no-store' : 'default' });
    if (!response.ok) throw Error('无法读取工程素材');
    url = URL.createObjectURL(await response.blob());
  }
  try {
    const img = new Image();
    img.src = url || src;
    await img.decode();
    signal.throwIfAborted();
    const { naturalWidth: w, naturalHeight: h } = img;
    if (Math.max(w, h) <= 1024) return { img, crop };
    // 先按原图裁切再缩小，工艺亮度蒙版也只在小图上计算。
    const [x, y, cw, ch] = crop || [0, 0, 1, 1];
    if (!(cw > 0 && ch > 0)) throw Error('图片裁切范围无效');
    const scale = Math.min(1, 1024 / Math.max(cw * w, ch * h));
    const reduced = document.createElement('canvas');
    reduced.naturalWidth = reduced.width = Math.ceil(cw * w * scale);
    reduced.naturalHeight = reduced.height = Math.ceil(ch * h * scale);
    const ctx = reduced.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, x * w, y * h, cw * w, ch * h, 0, 0, reduced.width, reduced.height);
    return { img: reduced, crop: undefined };
  } finally { if (url) URL.revokeObjectURL(url); }
}

function onFace(layer, face) {
  if (!hasCoverage(layer) || (layer.kind === 'text' && !layer.content?.trim())) return false;
  if (layer.scope !== 'sheet' && layer.panelId && layer.panelId !== face.panelId) return false;
  const [x, y, X, Y] = bboxOfPts(layerPolygon(layer));
  const [left, top, right, bottom] = face.box;
  return x < right && X > left && y < bottom && Y > top;
}

// 与图稿页共用图层顺序、蒙版、裁剪和读向。工艺色是识别指引，不能代替三维审稿。
const tints = { foil: 'foilColor3d', silver: 'silverColor3d', holo: 'holoColor3d', flock: 'flockColor3d', luminous: 'lumColor3d' };
function guideColor(layer, s) {
  const { finish, finishMaterial } = layer;
  if (finish === 'thermal') return thermalColor({ ...s, ...finishMaterial?.parameters });
  if (['uv', 'gloss', 'sanding', 'texture'].includes(finish)) return 'rgba(33,29,24,.13)';
  const key = tints[finish];
  if (key) return finishMaterial?.parameters?.[key] || s[key];
}
async function renderFace(project, signal) {
  // 复用旧工程兼容和托管几何准备，先不解码整盒图层。
  const s = await projectStateOf({ ...project, design: { layers: [] } });
  const geometry = geomOf(s, manufacturingMaterialOf(s).t);
  const face = heroPanelOf(geometry);
  if (!face?.up) return null;
  const layers = project.design.layers.filter(l => onFace(l, face));
  if (!layers.length) return null;
  await loadLayerFonts(layers);
  const [left, top, right, bottom] = face.box;
  const { width, height, angle, origin } = frameOf({ ...face, pts: [[left, top], [right, bottom]] });
  const scale = Math.min(480 / width, 336 / height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  ctx.rotate(-angle * Math.PI / 180);
  ctx.translate(-origin[0] * scale, -origin[1] * scale);
  for (const { pts } of [face, ...(geometry.holes || []).filter(h => h.panelId === face.panelId)]) {
    pts.forEach(([x, y], i) => i ? ctx.lineTo(x * scale, y * scale) : ctx.moveTo(x * scale, y * scale));
    ctx.closePath();
  }
  ctx.clip('evenodd');
  ctx.fillStyle = s.paperTint3d || resolvePaper(s.paper3d, s.materialSources).color;
  ctx.fillRect(left * scale, top * scale, (right - left) * scale, (bottom - top) * scale);
  const labels = new Set();
  let lastImage;
  for (let layer of layers) {
    signal.throwIfAborted();
    if (layer.kind === 'layout') {
      layer = await hydrateLayoutLayer(layer, Math.min(scale, 1024 / Math.max(layer.w, layer.h)));
    } else if (layer.kind === 'image') {
      const { imgSrc, crop } = layer, region = String(crop);
      if (lastImage?.src !== imgSrc || lastImage.region !== region) {
        lastImage = { src: imgSrc, region, drawing: await loadImage(imgSrc, crop, signal) };
      }
      layer = { ...layer, ...lastImage.drawing };
    }
    const { finish } = layer;
    const label = finish === 'emboss' ? (embDirOf(layer, s.embDir) === 'up' ? '击凸' : '击凹') : FIN_NAMES[finish];
    if (label) labels.add(label);
    const metallic = ['foil','silver','holo'].includes(finish);
    if (metallic) {
      ctx.save();
      ctx.shadowColor = 'rgba(52,37,15,.45)';
      ctx.shadowBlur = 1.5;
      ctx.shadowOffsetY = 1;
    }
    drawLayer(ctx, { ...layer, _physicalRaster: true }, scale, guideColor(layer, s));
    if (metallic) ctx.restore();
  }
  return { src: canvas.toDataURL('image/png'), finishes: [...labels] };
}

// 只缓存小图，不持有工程、图片对象或 WebGL 上下文。
const cache = new Map(), waiting = [];
let active = 0;
export async function projectThumbnail(id, revision, signal) {
  if (!revision) return null;
  const key = storageScope + id + '/' + revision;
  if (cache.has(key)) return cache.get(key);
  if (active === 2) await new Promise(resolve => waiting.push(resolve));
  else active++;
  try {
    signal.throwIfAborted();
    // readProject 会改变编辑器的写入基准，列表预览必须独立读取并核对列表修订。
    const response = await libraryRequest('/api/projects/' + encodeURIComponent(id), { signal, redirect: 'error' });
    if (!response.ok) return null;
    const result = await response.json();
    if (!result.ok || result.revision !== revision || result.project.meta.id !== id) return null;
    const thumbnail = await renderFace(result.project, signal);
    signal.throwIfAborted();
    cache.set(key, thumbnail);
    if (cache.size > 32) cache.delete(cache.keys().next().value);
    return thumbnail;
  } finally {
    if (waiting.length) waiting.shift()();
    else active--;
  }
}

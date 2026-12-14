import { MATS, TPLS } from '../dieline/templates.js';
import { geomOf } from '../dieline/geom.js';
import { FIN } from '../design/layers.js';

function requireValue(ok, message) {
  if (!ok) throw new Error(message);
}

const record = value => value && typeof value === 'object' && !Array.isArray(value);
const identifier = id => Number.isSafeInteger(id) || (typeof id === 'string' && id.trim().length > 0);
const between = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
// Check actual image dimensions before any browser/native decoder allocates a
// pixel buffer. Metadata and file extensions alone are not a reliable bound.
function pixelSize(type, data) {
  const head = atob(data.slice(0, 4 * (type === 'jpeg' ? 131072 : 16)));
  const u8 = i => head.charCodeAt(i);
  const be16 = i => u8(i) * 256 + u8(i + 1);
  const be32 = i => be16(i) * 65536 + be16(i + 2);
  const le24 = i => u8(i) + 256 * u8(i + 1) + 65536 * u8(i + 2);
  if (type === 'png' && head.startsWith('\x89PNG\r\n\x1a\n') && head.slice(12, 16) === 'IHDR') {
    return [be32(16), be32(20)];
  }
  if (type === 'jpeg' && be16(0) === 0xffd8) {
    let i = 2;
    while (i + 8 < head.length && u8(i++) === 255) {
      while (u8(i) === 255) i++;
      const tag = u8(i++);
      const length = be16(i);
      if (length < 2) break;
      if (tag >= 0xc0 && tag <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(tag)) return [be16(i + 5), be16(i + 3)];
      i += length;
    }
  }
  if (type === 'webp' && head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP') {
    const tag = head.slice(12, 16);
    if (tag === 'VP8X' && !(u8(20) & 2)) return [le24(24) + 1, le24(27) + 1];
    if (tag === 'VP8L' && u8(20) === 47) return [(le24(21) & 16383) + 1, ((le24(22) >> 6) & 16383) + 1];
    if (tag === 'VP8 ' && head.length >= 30) return [le24(26) & 16383, u8(28) + 256 * (u8(29) & 63)];
  }
  return [];
}

export function inlineImage(src) {
  if (typeof src !== 'string') return false;
  const match = /^data:image\/(png|jpeg|webp);base64,/i.exec(src);
  if (!match) return false;
  const data = src.slice(match[0].length);
  requireValue(data.length <= 22_369_624, 'Image exceeds 16 MiB / 单图超过 16 MiB');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data) || data.length % 4 === 1) return false;
  let size;
  try { size = pixelSize(match[1].toLowerCase(), data); } catch { return false; }
  const [width, height] = size;
  if (!width || !height) return false;
  requireValue(width * height <= 16_000_000 && Math.max(width, height) <= 16384,
    'Image exceeds 16 MP or 16,384 px / 图片超过 1600 万像素或单边超过 16384 像素');
  return true;
}

// Portable, read-only admission check shared by import, local saves and Agent plans.
// Missing images and zero-area objects remain editable and are reported at delivery.
export function validateProject(doc) {
  requireValue(doc?.schema === 'box3d-project' && doc.version === 1,
    'Unsupported project or container version / 请使用 v1 工程副本，不支持此版本或排版容器');
  const { box, meta, design } = doc;
  requireValue(record(box) && record(meta) && Array.isArray(design?.layers),
    'Expected box, meta and layers / 缺少结构、工程信息或图层');
  requireValue(design.seq == null || (Number.isSafeInteger(design.seq) && design.seq >= 0),
    'Invalid layer sequence / 图层序号无效');
  requireValue(design.layers.length <= 4096, 'Too many layers / 图层超过 4096');
  for (const item of [box.ovr, box.typeOvr, doc.appearance, doc.appearance?.material, doc.scene]) {
    requireValue(item == null || record(item), 'Invalid settings / 工程设置无效');
  }
  requireValue(meta.name == null || typeof meta.name === 'string', 'Invalid project name / 工程名无效');
  requireValue(!meta.thumbnail || inlineImage(meta.thumbnail), 'Embed a PNG, JPEG or WebP thumbnail / 缩略图必须内嵌');
  requireValue(TPLS.some(item => item.id === box.tpl), 'Unsupported template / 不支持此盒型');
  const board = MATS.find(item => item.id === (box.matId ?? 'sbs350'));
  requireValue(board, 'Unsupported board / 结构基材无效');
  for (const key of ['L', 'W', 'H']) {
    requireValue(between(box[key], 0.01, 2000), 'Invalid size / 尺寸无效 · ' + key);
  }
  for (const key of ['glue', 'bleed']) {
    requireValue(box[key] == null || between(box[key], 0, 100), 'Out of range / 参数越界 · ' + key);
  }
  for (const [key, point] of Object.entries(box.ovr ?? {})) {
    requireValue(/^\d+-\d+$/.test(key) && Array.isArray(point) && point.length === 2 &&
      point.every(n => between(n, -10000, 10000)), 'Invalid node offset / 节点位移无效');
  }
  for (const [key, type] of Object.entries(box.typeOvr ?? {})) {
    requireValue(/^\d+$/.test(key) && ['cut', 'crease'].includes(type), 'Invalid edge type / 线型无效');
  }
  const panels = new Set(geomOf({glue:14, bleed:3, ...box}, board.t).panels.map(p => p.panelId));
  const layers = new Map();
  for (const layer of design.layers) {
    requireValue(record(layer) && identifier(layer.id) && !layers.has(layer.id),
      'Missing or duplicate layer ID / 图层编号缺失或重复');
    layers.set(layer.id, layer);
    const at = ' · ' + layer.id;
    requireValue(['shape', 'text', 'image'].includes(layer.kind),
      'Unsupported layer type or layout container / 不支持该图层类型或排版容器' + at);
    requireValue(layer.panelId == null || panels.has(layer.panelId), 'Unknown panel / 找不到面板' + at);
    requireValue(layer.finish == null || (typeof layer.finish === 'string' && Object.hasOwn(FIN, layer.finish)), 'Unknown finish / 未知工艺' + at);
    for (const key of ['name', 'font', 'content']) {
      requireValue(layer[key] == null || typeof layer[key] === 'string', 'Invalid text / 文字属性无效 · ' + key + at);
    }
    for (const key of ['visible', 'locked']) {
      requireValue(layer[key] == null || typeof layer[key] === 'boolean', 'Invalid layer flag / 图层开关无效' + at);
    }
    requireValue(layer.weight == null || between(layer.weight, 1, 1000) ||
      (typeof layer.weight === 'string' && /^(normal|bold|[1-9]00)$/.test(layer.weight)), 'Invalid weight / 字重无效' + at);
    const crop = layer.crop;
    if (crop != null) {
      requireValue(Array.isArray(crop) && crop.length === 4 && crop.every(n => between(n, 0, 1)) &&
        crop[2] > 0 && crop[3] > 0 && crop[0] + crop[2] <= 1 + 1e-9 && crop[1] + crop[3] <= 1 + 1e-9,
        'Invalid crop / 图片裁片无效' + at);
    }
    for (const key of ['x', 'y', 'rot', 'scaleX', 'scaleY']) {
      requireValue(layer[key] == null || between(layer[key], -10000, 10000), 'Invalid coordinate / 坐标无效' + at);
    }
    for (const key of ['w', 'h', 'size']) {
      requireValue(layer[key] == null || between(layer[key], 0, 10000), 'Invalid layer size / 图层尺寸无效' + at);
    }
    requireValue(layer.opacity == null || between(layer.opacity, 0, 1), 'Invalid opacity / 透明度无效' + at);
    requireValue(layer.color == null || (typeof layer.color === 'string' && !/url\s*\(/i.test(layer.color)),
      'Use a local color / 不支持外链颜色' + at);
    requireValue(layer.maskMode == null || ['alpha','luminance'].includes(layer.maskMode),
      'Unsupported image mask / 不支持此图片遮罩' + at);
    const src = layer.imgSrc;
    requireValue(!layer.img && (!src || inlineImage(src) || (typeof src === 'string' && /^\/preset\/layer-\d+\.png$/.test(src))),
      'Embed PNG, JPEG or WebP instead of an external image / 请嵌入图片，不支持外链' + at);
  }
  for (const layer of layers.values()) {
    if (layer.sourceId == null) continue;
    const source = layers.get(layer.sourceId);
    requireValue(source && source.sourceId == null && source.kind === layer.kind &&
      layer.finish && layer.finish !== 'none', 'Invalid finish link / 关联工艺缺少有效原稿 · ' + layer.id);
  }
  return doc;
}

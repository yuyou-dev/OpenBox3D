import { placedResolution } from '../interop/portable/resolution.js';
import { zipSync } from 'fflate';
import { firstCrossing, geomOf } from '../dieline/geom.js';
import { containerById, outsideFace } from '../design/containers.js';
import { TPLS } from '../dieline/templates.js';
import { deliveryError, hasArea, layersFor, plateKeys, platePlan, processOf, visible } from './separations.js';
import { pageBoxes, renderPdf } from './pdf.js';

const pdfKeys = ['structure', 'rgb', 'cmyk', 'professional', ...plateKeys];
const warn = (code, message, messageEn, l, level = 'warning') => ({
  code, level, message, messageEn, ...(l && { layerId: l.id, panelId: l.panelId ?? null })
});

export function imageDpi(l) {
  if (!l.img || !hasArea(l)) return null;
  return placedResolution(l.img.naturalWidth, l.img.naturalHeight, l).minimumDpi;
}

export function inspectDelivery(s, mat) {
  if (!TPLS.some(t => t.id === s.tpl)) throw new Error('无法输出这个盒型。 / Unknown dieline.');
  const g = geomOf(s, mat.t);
  const box = pageBoxes(s, g);
  const diagnostics = [];
  const images = [];
  if (!s.bleed || s.bleed < mat.bleed) diagnostics.push(warn('bleed-margin',
    '出血小于基材建议。修改结构尺寸并将原图延伸到裁切线外。',
    'Bleed is below the stock recommendation. Adjust the margin and extend artwork past the cut.'));
  if (Object.keys(s.ovr || {}).length || Object.keys(s.typeOvr || {}).length) diagnostics.push(warn('manual-dieline',
    '手动刀线需要复核。移动刀线不会重排原有面板或出血边界。',
    'Review manual cuts. Moving a cut does not remap panels or bleed boundaries.'));
  const crossing = firstCrossing(g.segs);
  if (crossing) diagnostics.push(warn('crossing-lines',
    '线段交叉（' + crossing.join(' · ') + '）。请检查结构尺寸或重置手动刀线，勿直接投产。',
    'Intersecting lines (' + crossing.join(' · ') + '). Check dimensions or reset manual cuts before production.', null, 'error'));
  for (const l of s.layers) {
    if (!visible(l)) continue;
    if (!hasArea(l)) {
      diagnostics.push(warn('empty-layer', '图层无有效面积，已跳过。检查尺寸或文字。',
        'Skipped an empty layer. Check its size or text.', l));
      continue;
    }
    const face = containerById(g, l.panelId);
    if (outsideFace(l, face)) diagnostics.push(warn('outside-face',
      '图层完全在绑定面外。请先水平、垂直居中，或选择跨面整版。可能仍有出血内容。',
      'Layer is outside its face. Center both axes or choose Across the sheet. Bleed may still print.', l));
    if (l.panelId != null && !face) diagnostics.push(warn('panel',
      '找不到绑定的面。请重新指定面板。', 'Missing panel. Reassign the layer.', l, 'error'));
    if (l.finish && l.finish !== 'none' && !plateKeys.includes(processOf(l, s.embDir))) diagnostics.push(warn('process',
      '未识别的工艺，不能输出对应版。', 'Unknown finish. No matching plate can be exported.', l, 'error'));
    if (l.kind === 'image') {
      const dpi = imageDpi(l);
      images.push({ layerId: l.id, panelId: l.panelId ?? null, dpi });
      if (!dpi) diagnostics.push(warn('image-missing',
        '缺少原图。重新导入图片，再导出受影响的文件。',
        'Missing image. Replace the artwork and export the affected files again.', l, 'error'));
      else if (dpi < 300) diagnostics.push(warn('low-dpi',
        '裁片较低一轴为 ' + Math.floor(dpi) + ' dpi。缩小图片或换用高分辨率原图。',
        'The lower cropped axis is ' + Math.floor(dpi) + ' dpi. Reduce the placed size or use a higher-resolution image.', l));
    }
  }
  return {
    production: 'unverified', signedOff: false, colorProfile: null, template: s.tpl,
    sizeMm: [s.L, s.W, s.H], stock: { id: mat.id, thicknessMm: mat.t },
    sheet: { originMm: [box.ox, box.oy], mediaMm: [box.Wmm, box.Hmm], bleedMm: box.b, cut: g.cutN, crease: g.creaseN },
    plates: platePlan(s), images, diagnostics
  };
}

export function batchVersion(report, { projectId, revision }) {
  if (!report?.projectId || !projectId) return 'unknown';
  if (projectId !== report.projectId) return 'foreign';
  if (report.revision == null || revision == null) return 'unknown';
  return report.revision === revision ? 'current' : 'historical';
}

async function loadType(layers) {
  if (!document.fonts?.load) return;
  const texts = layers.filter(l => l.kind === 'text');
  if (!texts.length) return;
  let timer;
  try {
    const fonts = texts.map(l => document.fonts.load(
      (l.weight || 400) + ' 16px "' + (l.font || 'Noto Sans SC') + '"', l.content
    ));
    await Promise.race([
      Promise.all(fonts),
      new Promise((_, reject) => { timer = setTimeout(reject, 12000); })
    ]);
  } catch {
    throw deliveryError('字体加载失败，请检查字体并重试。', 'Fonts unavailable. Check fonts and retry.');
  } finally {
    clearTimeout(timer);
  }
}

async function digest(bytes) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
}

// Capture the requested revision before starting any async work. Live and local
// callers store the returned files/report together, never against a later edit.
export async function buildDelivery(state, mat, { projectId, revision, targets = ['structure', 'rgb', 'plates'] } = {}) {
  const s = { ...state, layers: state.layers.map(l => ({ ...l, crop: l.crop?.slice() })) };
  const g = geomOf(s, mat.t);
  const box = pageBoxes(s, g);
  const report = {
    schema: 'openbox3d-delivery', version: 1, projectId: projectId ?? null, revision: revision ?? null,
    createdAt: new Date().toISOString(), ...inspectDelivery(s, mat), items: []
  };
  const keys = new Set(targets.flatMap(k => k === 'plates' ? report.plates.map(p => p.key) : [k]));
  const files = [];
  for (const key of keys) {
    if (!pdfKeys.includes(key)) throw new Error('未知输出文件。 / Unknown delivery target.');
    const layers = key === 'structure' ? [] : layersFor(s, key);
    const plate = report.plates.find(p => p.key === key);
    const layerIds = plate?.layerIds || layers.map(l => l.id);
    try {
      if (plateKeys.includes(key) && !plate) throw deliveryError('没有对应的工艺层。', 'No matching finish layer.');
      const issue = report.diagnostics.find(d => d.level === 'error' && layers.some(l => l.id === d.layerId));
      if (issue) throw deliveryError(issue.message, issue.messageEn);
      if (layers.length) await loadType(layers);
      const { bytes, details } = renderPdf(s, g, box, key, layers);
      const sha256 = await digest(bytes);
      const name = 'OpenBox3D-' + s.tpl + '-' + key + '-DRAFT.pdf';
      report.items.push({ key, name, status: 'ok', sha256, bytes: bytes.length, layerIds, ...details });
      files.push({ key, name, type: 'application/pdf', bytes });
      if (details.bleed?.short) report.diagnostics.push({
        ...warn('bleed-short', '部分裁边外未见足够图像。检查出血和有意留白。',
          'Some cut samples lack artwork beyond the edge. Check bleed and intended white margins.'), key
      });
      if (details.bleed?.adjacent) report.diagnostics.push({
        ...warn('bleed-adjacent', '裁边旁有其他板件。请检查间距和出血冲突。',
          'Another part is close to a cut. Check clearance and bleed conflicts.'), key
      });
    } catch (e) {
      report.items.push({ key, layerIds, status: 'failed',
        error: e?.messageEn ? e.message : '生成失败，请检查图稿与画幅大小后重试。',
        errorEn: e?.messageEn || 'Could not generate this file. Check artwork and sheet size, then retry.' });
    }
  }
  if (keys.size === 0) report.diagnostics.push(warn('no-plates',
    '未找到可输出的工艺层。', 'No visible finish layers to export.'));
  report.status = !files.length ? 'failed' : files.length === keys.size ? 'complete' : 'partial';
  files.push({ key: 'diagnostics', name: 'OpenBox3D-diagnostics.json', type: 'application/json',
    bytes: new TextEncoder().encode(JSON.stringify(report, null, 2)) });
  return { files, report };
}

export function batchZip({ files }) {
  const entries = Object.fromEntries(files.map(file => [file.name, file.bytes]));
  return { key: 'batch', name: 'OpenBox3D-DRAFT.zip', type: 'application/zip', bytes: zipSync(entries, { level: 0 }) };
}

export function downloadFile({ name, type, bytes }) {
  const anchor = document.createElement('a');
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

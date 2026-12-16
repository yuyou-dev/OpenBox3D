import { hasCoverage, isOrdinaryInk } from '../design/artworkStatus.js';
import { imageCoverageOf } from '../design/artwork.js';
import { resolvePaper } from './substrates.js';
import { DEFAULT_MATERIAL } from './parameters.js';

// 正式引擎、HTTP 与 MCP 共用的检查输出。额外视图保持可选，兼容已有六图记录。
export const MATERIAL_INSPECTION_SIZES = [768, 1024, 1536];
export const MATERIAL_INSPECTION_VIEWS = [
  { name: 'front', azimuth: 0, elevation: 0 },
  { name: 'oblique', azimuth: 35, elevation: 20 },
  { name: 'grazing', azimuth: 68, elevation: 12 },
  { name: 'top', azimuth: 0, elevation: 78 },
  { name: 'back', azimuth: 180, elevation: 0 }
];
export const MATERIAL_INSPECTION_CHANNELS = ['height', 'foil', 'holo', 'uv', 'silver', 'gloss', 'emboss-up', 'emboss-down'];
export const MATERIAL_INSPECTION_DETAILS = ['detail', 'detailRaking', 'detailCycles'];
export const REQUIRED_INSPECTION_IMAGES = [...MATERIAL_INSPECTION_VIEWS.slice(0, 3).map(view => view.name), ...MATERIAL_INSPECTION_CHANNELS.slice(0,3)];
export const OPTIONAL_INSPECTION_IMAGES = ['top', 'back', 'dieline', ...MATERIAL_INSPECTION_CHANNELS.slice(3), ...MATERIAL_INSPECTION_DETAILS];

export const GRAY_HEIGHT_WARNING = '灰度高度正在使用亮度覆盖，暗灰可能被截断且高度被二次衰减；重新应用灰度高度材质会显式切换 alpha 覆盖';
export const grayHeightOf = (layer, defaults) => layer.finish === 'emboss' &&
  (layer.finishMaterial?.parameters?.embHeightSource3d ?? defaults?.embHeightSource3d) === 'luminance';

export const coverageLabel = byte => `${+(100 * byte / 255).toFixed(1)}%（${byte}/255）`;

// 工程级预览假设。与实际分版、观察开关和是否已解码素材无关。
export function inkUnderlayWarning(paperId, sources, layers) {
  if (resolvePaper(paperId ?? DEFAULT_MATERIAL.paper3d, sources).metalBase > 0 && layers.some(l => isOrdinaryInk(l) && hasCoverage(l))) {
    return { code: 'METALLIC_PAPER_INK_UNDERLAY', severity: 'warning',
      message: '金属纸上的普通彩墨预览按白墨打底遮盖渲染。生产需白墨底版或与印厂确认，本次导出不生成白墨版。' };
  }
}

// 只对看得见的工艺版归因。独立遮罩的覆盖由本层控制，不能引导用户去改摆放源。
export function finishCoverageWarning(layer, defaults, { coverage, decoded } = {}) {
  if (layer.kind !== 'image' || isOrdinaryInk(layer) || !hasCoverage(layer) ||
      (layer.opacity ?? 1) !== 1 || (layer.maskMode ?? 'luminance-alpha') !== 'luminance-alpha' || grayHeightOf(layer, defaults)) return;
  const stats = coverage ?? imageCoverageOf(layer, decoded);
  if (!stats?.attenuatedPixels) return;
  const { opaquePixels, darkPixels, attenuatedColorPixels, maxCoverage, fullPixels, hasTransparentBackground } = stats;
  const dark = darkPixels === opaquePixels;
  if (!dark && !attenuatedColorPixels) return;
  const sourceLayerId = layer.finishLink?.mode === 'artwork' ? layer.finishLink.sourceLayerId : layer.id;
  const source = `${layer.finishLink?.mode === 'placement' ? '独立遮罩' : '原稿'} #${JSON.stringify(sourceLayerId)}`;
  const affected = dark ? darkPixels : attenuatedColorPixels;
  const reason = fullPixels
    ? `亮度覆盖使部分彩色区域衰减（不透明像素中 ${affected}/${opaquePixels}，约 ${+(100 * affected / opaquePixels).toFixed(2)}%）`
    : `工艺覆盖未达 100%（亮度覆盖削弱了${dark ? '深色' : '彩色'}图稿）`;
  const risk = hasTransparentBackground ? '' : '裁片无全透明背景，改用透明度可能覆盖整块。';
  return { code: 'FINISH_LUMINANCE_ATTENUATION', severity: 'warning', layerId: layer.id, sourceLayerId,
    panelId: layer.panelId ?? null, mode: 'luminance-alpha', modeOrigin: layer.maskMode ? 'explicit' : 'default',
    basis: 'source-crop', maxCoverage, fullPixels, hasTransparentBackground, opaquePixels, affectedPixels: affected,
    message: `工艺层 #${JSON.stringify(layer.id)} ${reason}，源裁片${maxCoverage ? '最大覆盖' : '有效覆盖为零，最大值'} ${coverageLabel(maxCoverage)}。` +
      `${risk}若按透明轮廓制版，请在${source} 的“工艺覆盖”选“透明度”，或由 Agent 将该层 updates[].patch.maskMode 设为 "alpha"。` };
}

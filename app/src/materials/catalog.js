import { paperPreset, filmPreset, PAPER_PRESETS, FILM_PRESETS } from './substrates.js';
import { artworkCropPixels, transparentArtworkMode } from '../design/artwork.js';
export { PAPER_PRESETS, FILM_PRESETS };
// 稳定 ID 对应现有独立工艺通道。局部操作必须显式指定图层。
export const FINISHES = [
  { id: 'texture', name: '纹理压印', note: '局部程序纹理，峰谷差与周期为预览参数。' },
  { id: 'sanding', name: '磨砂', note: '局部粗糙化和砂粒微结构。' },
  { id: 'flock', name: '植绒', note: '局部颜色、微结构和绒光预览。' },
  { id: 'luminous', name: '夜光油墨', note: '局部自发光预览，生产参数需供应商核验。' },
  { id: 'thermal', name: '温变油墨', note: '在冷、热态之间预览颜色。' },
  { id: 'none', name: '普通印刷', note: '保留图稿颜色，不生成特殊工艺通道。' },
  { id: 'foil', name: '烫金', note: '图层形状作为金箔覆盖区域。' },
  { id: 'silver', name: '烫银', note: '图层形状作为银箔覆盖区域。' },
  { id: 'uv', name: '局部 UV', note: '仅在所选图层区域显示光油。' },
  { id: 'gloss', name: '局部亮面', note: '仅调整所选图层的亮面通道。' },
  { id: 'emboss-up', name: '击凸', finish: 'emboss', embDir: 'up', note: '图层形状形成凸起，深度为预览参数。' },
  { id: 'emboss-down', name: '击凹', finish: 'emboss', embDir: 'down', note: '图层形状形成凹陷，深度为预览参数。' },
  { id: 'holo', name: '镭射', note: '图层区域随观察角度呈现虹彩。' },
];
export function paperPatch(paperId) {
  if (!PAPER_PRESETS.some(x => x.id === paperId)) throw new Error('请选择材质库中的纸张。');
  const p = paperPreset(paperId);
  return { paper3d: p.id, paperTint3d: '', surfaceRoughness: p.roughness, grainStrength: p.grainStrength, grainScale: p.grainMm };
}
export function filmPatch(filmId) {
  if (!FILM_PRESETS.some(x => x.id === filmId)) throw new Error('请选择材质库中的覆膜。');
  const f = filmPreset(filmId);
  return { film3d: f.id, filmClearcoat3d: f.clearcoat, filmClearcoatRoughness3d: f.clearcoatRoughness, filmRoughnessFactor3d: f.roughnessFactor, filmSheen3d: f.sheen };
}
export function surfacePatch(paperId, filmId) {
  return { ...paperPatch(paperId), ...filmPatch(filmId) };
}
export function finishEffects(state, finish) {
  const channel = { silver: 'foil', uv: 'suv', emboss: 'emb' }[finish] || finish;
  return {
    ...(finish === 'holo' && !(state.holoStrength3d > 0) ? { holoStrength3d: 0.9 } : {}),
    ...(state.fx?.[channel] === false ? { fx: { ...state.fx, [channel]: true } } : {})
  };
}
// 只在创建时检查已解码原稿。改动已有 artwork 的源会同时改变旧版分色。
export function firstFinishArtwork(state, layer, finish, heightSource = state.embHeightSource3d) {
  if (layer.kind !== 'image' || !layer.img || layer.maskMode !== undefined || layer.finishLink ||
      (layer.finish ?? 'none') !== 'none' || finish === 'none' ||
      (finish === 'emboss' && heightSource === 'luminance')) return layer;
  if (state.layers.some(l => l.finishLink?.sourceLayerId === layer.id && l.finishLink.mode === 'artwork')) return layer;
  const maskMode = transparentArtworkMode(artworkCropPixels(layer));
  return maskMode ? { ...layer, maskMode } : layer;
}

export function finishPatch(state, layerId, finishId) {
  const craft = FINISHES.find(x => x.id === finishId), layer = state.layers.find(x => x.id === layerId);
  if (!craft || !layer) throw new Error('请先选择图层与工艺。');
  if (layer.locked) throw new Error('此图层已锁定，请先解锁。');
  const finish = craft.finish || craft.id;
  if (layer.finishLink && finish === 'none') throw Error('请移除该工艺版，或先解除关联再改为普通印刷。');
  const same = (layer.finish ?? 'none') === finish;
  const direction = craft.embDir && (!same || craft.embDir !== (layer.embDir || state.embDir || 'up'));
  const layers = same && !direction ? state.layers : state.layers.map(x => x === layer
    ? { ...firstFinishArtwork(state, x, finish), finishMaterial: same ? x.finishMaterial : undefined, finish, ...(direction ? { embDir: craft.embDir } : {}) } : x);
  return { ...finishEffects(state, finish), layers };
}

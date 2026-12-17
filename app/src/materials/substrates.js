import { PAPER_PRESETS as LAB_PAPERS } from './materialLab/papers.js';
import { FILM_PRESETS as LAB_FILMS } from './materialLab/films.js';
// 纸张扩展字段（均有默认值兜底，旧纸种行为不变）：sheen 0、specularIntensity 1（黑卡 0.72）、metalBase 0（烘焙 metalness 底色，银卡类用）
const LEGACY_PAPERS = [
  { id: 'coated-white', name: '涂布白卡', color: '#f4f1e8', roughness: 0.48, grain: 'fine', grainStrength: 0.45, grainMm: 8, core: '#d8cdb2' },
  { id: 'ivory-uncoated', name: '未涂布象牙卡', color: '#eee5d2', roughness: 0.72, grain: 'open', grainStrength: 0.72, grainMm: 9, core: '#d2c3a6' },
  { id: 'art-paper', name: '铜版 / 粉纸', color: '#f6f3eb', roughness: 0.38, grain: 'fine', grainStrength: 0.28, grainMm: 7, core: '#ded8c9' },
  { id: 'kraft-natural', name: '自然牛皮卡', color: '#b9834c', roughness: 0.9, grain: 'kraft', grainStrength: 0.28, grainMm: 8, core: '#a9703e' },
  { id: 'black-card', name: '黑卡', color: '#24211e', roughness: 0.68, grain: 'fine', grainStrength: 0.12, grainMm: 14, core: '#4a443d', specularIntensity: 0.72 },
  { id: 'white-grayback', name: '灰底白板', color: '#eeeae0', roughness: 0.62, grain: 'open', grainStrength: 0.55, grainMm: 9, core: '#77756f' },
  { id: 'pearlescent-white', name: '珠光白卡', color: '#f2eee6', roughness: 0.42, grain: 'fine', grainStrength: 0.3, grainMm: 7, core: '#ddd5c4', sheen: 0.35 },
  { id: 'metal-silver-card', name: '银卡', color: '#e8e8ea', roughness: 0.32, grain: 'fine', grainStrength: 0.25, grainMm: 7, core: '#c9c9cc', metalBase: 0.9 }
];

// Material Lab owns shared IDs; distinct legacy IDs remain available for old projects.
export const PAPER_PRESETS = [...LAB_PAPERS, ...LEGACY_PAPERS.filter(p => !LAB_PAPERS.some(lab => lab.id === p.id))];
export const FILM_PRESETS = LAB_FILMS;

export function sourceProfile(sources, category, id) {
  if (!id) return null;
  for (const source of [sources?.[category], sources?.composite]) {
    if (source?.snapshot?.[category === 'paper' ? 'paper3d' : 'film3d'] === id) return source.renderProfile?.[category] || null;
  }
  return null;
}
export function resolvePaper(id, sources) { return sourceProfile(sources, 'paper', id) || paperPreset(id); }
// Use the saved paper profile when present. An explicit artwork tint takes precedence.
export function paperColorOf({paperTint3d, paper3d, materialSources}) {
  return paperTint3d || resolvePaper(paper3d, materialSources).color;
}
export function resolveFilm(id, sources) { return sourceProfile(sources, 'film', id) || filmPreset(id); }

export const paperPreset = id => PAPER_PRESETS.find(x => x.id === id) || PAPER_PRESETS[0];
export const filmPreset = id => FILM_PRESETS.find(x => x.id === id) || FILM_PRESETS[0];

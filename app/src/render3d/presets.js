// 3D 外观预设：纸张与覆膜正交组合；环境能量只属于影棚，不写入材质。
// 影棚预设（STUDIO_PRESETS）从 rig.js 的 SCENE_PRESETS 派生摘要，旧 id 经 scenePreset 映射兼容。
import { SCENE_PRESETS, scenePreset } from './rig.js';

const publicAsset = path => `${import.meta.env?.BASE_URL || '/'}${path}`;

import { PAPER_PRESETS, FILM_PRESETS, paperPreset, filmPreset } from '../materials/substrates.js';
export { PAPER_PRESETS, FILM_PRESETS, paperPreset, filmPreset };

// 影棚摘要（旧 UI/存档字段）：完整参数见 rig.js 的 SCENE_PRESETS（schema v2 灯具数组，按 id 取强度）
export const STUDIO_PRESETS = SCENE_PRESETS.map(r => {
  const I = id => { const l = r.lights.find(x => x.id === id); return l ? l.intensity : 0; };
  return {
    id: r.id, name: r.name, env: r.environment.intensity, exposure: r.tone.exposure,
    key: I('key'), fill: I('fill'), rim: I('rim'), hemi: I('hemi'),
    shadowSoftness: r.shadow.softness, shadowOpacity: r.shadow.opacity
  };
});

// HDRI 环境库（本地 1K，Poly Haven CC0，详见 public/hdri/manifest.json）；kb 为色温/氛围标注，source 供 UI 展示
export const ENVIRONMENT_PRESETS = [
  { id: 'procedural', name: '程序化影棚', url: null, kb: '内置可编辑穹顶', source: '内置' },
  { id: 'room-neutral', name: 'Lab 中性房间', url: null, kb: 'RoomEnvironment 中性柔光', source: '内置' },
  { id: 'studio_small_08', name: '柔光棚 · Studio Small 08', url: publicAsset('hdri/studio_small_08_1k.hdr'), kb: '~6000K 冷调干净', source: 'Poly Haven' },
  { id: 'studio_small_03', name: '高反差棚 · Studio Small 03', url: publicAsset('hdri/studio_small_03_1k.hdr'), kb: '~5400K 高反差', source: 'Poly Haven' },
  { id: 'studio_small_09', name: '暖调棚 · Studio Small 09', url: publicAsset('hdri/studio_small_09_1k.hdr'), kb: '2750K 暖调精品', source: 'Poly Haven' },
  { id: 'white_studio_03', name: '白底电商 · White Studio 03', url: publicAsset('hdri/white_studio_03_1k.hdr'), kb: '~5300K 白棚', source: 'Poly Haven' },
  { id: 'white_studio_06', name: '明亮白棚 · White Studio 06', url: publicAsset('hdri/white_studio_06_1k.hdr'), kb: '高调白棚', source: 'Poly Haven' },
  { id: 'cyclorama_hard_light', name: '纯白弧形棚 · Cyclorama', url: publicAsset('hdri/cyclorama_hard_light_1k.hdr'), kb: '~5400K 硬光', source: 'Poly Haven' },
  { id: 'photo_studio_01', name: '冷调影棚 · Photo Studio 01', url: publicAsset('hdri/photo_studio_01_1k.hdr'), kb: '~5622K 中反差', source: 'Poly Haven' }
];

export const studioPreset = id => STUDIO_PRESETS.find(x => x.id === id) || STUDIO_PRESETS.find(x => x.id === scenePreset(id).id) || STUDIO_PRESETS[0];
export const environmentPreset = id => ENVIRONMENT_PRESETS.find(x => x.id === id) || ENVIRONMENT_PRESETS[1];

export function legacyAppearance(id) {
  return {
    sbs: ['coated-white', 'none'], black: ['black-card', 'none'], kraft: ['kraft-natural', 'none'],
    matte: ['coated-white', 'matte'], gloss: ['coated-white', 'gloss'], soft: ['coated-white', 'soft']
  }[id] || ['coated-white', 'none'];
}

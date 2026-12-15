// 纸张预设库：涵盖市面常见纸种。sheen/specularIntensity/metalBase/transmission 缺省为 0/1/0/0。
// baseRelief 为纸张自带纹理（压纹纸），无则为 null；pattern 对应 relief.js 的纹理算法。
// gsm / caliperMm 是物理参考数据：驱动样卡几何厚度与展示，不属于表面渲染参数。
export const PAPER_PRESETS = [
  // ── 涂布纸 ──
  { id: 'coated-gloss',    name: '铜版纸（光铜）',   group: '涂布纸', color: '#f7f5ef', roughness: 0.34, grain: 'fine',  grainStrength: 0.22, grainMm: 7,  core: '#e2dcd0', gsm: 157, caliperMm: 0.15 },
  { id: 'coated-matt',     name: '哑粉纸',           group: '涂布纸', color: '#f5f3ec', roughness: 0.55, grain: 'fine',  grainStrength: 0.3,  grainMm: 7,  core: '#e0dbcd', gsm: 157, caliperMm: 0.16 },
  { id: 'white-card',      name: '白卡纸',           group: '涂布纸', color: '#f4f1e8', roughness: 0.48, grain: 'fine',  grainStrength: 0.45, grainMm: 8,  core: '#d8cdb2', gsm: 350, caliperMm: 0.45 },
  { id: 'white-grayback',  name: '灰底白板纸',       group: '涂布纸', color: '#eeeae0', roughness: 0.62, grain: 'open',  grainStrength: 0.55, grainMm: 9,  core: '#77756f', gsm: 400, caliperMm: 0.5 },
  { id: 'coated-white-back', name: '白底白板纸',     group: '涂布纸', color: '#f1eee4', roughness: 0.58, grain: 'open',  grainStrength: 0.5,  grainMm: 9,  core: '#dcd6c8', gsm: 350, caliperMm: 0.46 },
  // ── 未涂布纸 ──
  { id: 'offset',          name: '胶版纸 / 道林',    group: '未涂布纸', color: '#f2ecdd', roughness: 0.78, grain: 'open',  grainStrength: 0.6,  grainMm: 9,  core: '#e3d9c4', gsm: 120, caliperMm: 0.15 },
  { id: 'ivory-uncoated',  name: '象牙卡（米白）',   group: '未涂布纸', color: '#eee5d2', roughness: 0.72, grain: 'open',  grainStrength: 0.72, grainMm: 9,  core: '#d2c3a6', gsm: 300, caliperMm: 0.4 },
  { id: 'super-smooth',    name: '超感纸',           group: '未涂布纸', color: '#f5f2ea', roughness: 0.5,  grain: 'fine',  grainStrength: 0.5,  grainMm: 8,  core: '#e5dfd2', gsm: 250, caliperMm: 0.32 },
  { id: 'cotton-art',      name: '艺术棉纸',         group: '未涂布纸', color: '#f6f1e6', roughness: 0.85, grain: 'open',  grainStrength: 0.85, grainMm: 11, core: '#e8dfcc', gsm: 300, caliperMm: 0.5 },
  // ── 牛皮纸 ──
  { id: 'kraft-natural',   name: '自然牛皮卡',       group: '牛皮纸', color: '#b9834c', roughness: 0.9,  grain: 'kraft', grainStrength: 0.28, grainMm: 8,  core: '#a9703e', gsm: 350, caliperMm: 0.42 },
  { id: 'kraft-white',     name: '白牛皮纸',         group: '牛皮纸', color: '#ece7da', roughness: 0.82, grain: 'kraft', grainStrength: 0.22, grainMm: 8,  core: '#ddd6c4', gsm: 250, caliperMm: 0.3 },
  // ── 色卡 ──
  { id: 'black-card',      name: '黑卡纸',           group: '色卡', color: '#24211e', roughness: 0.68, grain: 'fine',  grainStrength: 0.12, grainMm: 14, core: '#4a443d', gsm: 400, caliperMm: 0.52, specularIntensity: 0.72 },
  { id: 'color-card',      name: '彩色卡纸（可调色）', group: '色卡', color: '#9a958c', roughness: 0.66, grain: 'fine',  grainStrength: 0.15, grainMm: 12, core: '#6e6a62', gsm: 250, caliperMm: 0.32 },
  // ── 金属卡 ──
  { id: 'silver-card',     name: '银卡纸',           group: '金属卡', color: '#e8e8ea', roughness: 0.32, grain: 'fine',  grainStrength: 0.25, grainMm: 7,  core: '#c9c9cc', gsm: 375, caliperMm: 0.42, metalBase: 0.9 },
  { id: 'gold-card',       name: '金卡纸',           group: '金属卡', color: '#e6c887', roughness: 0.3,  grain: 'fine',  grainStrength: 0.22, grainMm: 7,  core: '#cbb083', gsm: 375, caliperMm: 0.42, metalBase: 0.9 },
  { id: 'holo-card',       name: '镭射卡纸',         group: '金属卡', color: '#e9edf2', roughness: 0.28, grain: 'fine',  grainStrength: 0.2,  grainMm: 7,  core: '#c9ccd4', gsm: 375, caliperMm: 0.42, metalBase: 0.85, holoBase: 0.6 },
  // ── 特种纸 ──
  { id: 'pearlescent',     name: '珠光纸（星彩）',   group: '特种纸', color: '#f2eee6', roughness: 0.42, grain: 'fine',  grainStrength: 0.3,  grainMm: 7,  core: '#ddd5c4', gsm: 250, caliperMm: 0.3, sheen: 0.35 },
  { id: 'soft-touch-paper', name: '触感纸',          group: '特种纸', color: '#efe9dd', roughness: 0.62, grain: 'fine',  grainStrength: 0.4,  grainMm: 9,  core: '#ddd3bf', gsm: 300, caliperMm: 0.38, sheen: 0.5 },
  { id: 'linen-paper',     name: '莱妮纹纸',         group: '特种纸', color: '#f3efe5', roughness: 0.66, grain: 'fine',  grainStrength: 0.35, grainMm: 8,  core: '#ded7c6', gsm: 250, caliperMm: 0.3, baseRelief: { pattern: 'linen', depthMm: 0.04, scaleMm: 0.35 } },
  { id: 'laid-paper',      name: '刚古纸（水纹）',   group: '特种纸', color: '#f4efe2', roughness: 0.7,  grain: 'open',  grainStrength: 0.5,  grainMm: 9,  core: '#e0d7c2', gsm: 220, caliperMm: 0.26, baseRelief: { pattern: 'laid', depthMm: 0.03, scaleMm: 1.2 } },
  { id: 'leatherette',     name: '皮纹纸',           group: '特种纸', color: '#efe8da', roughness: 0.6,  grain: 'fine',  grainStrength: 0.3,  grainMm: 8,  core: '#d9cfba', gsm: 300, caliperMm: 0.36, baseRelief: { pattern: 'leather', depthMm: 0.06, scaleMm: 1.6 } },
  { id: 'vellum',          name: '硫酸纸（牛油纸）', group: '特种纸', color: '#f2f0ea', roughness: 0.45, grain: 'fine',  grainStrength: 0.15, grainMm: 6,  core: '#e6e3da', gsm: 110, caliperMm: 0.09, transmission: 0.55 },
];

export const PAPER_GROUPS = ['涂布纸', '未涂布纸', '牛皮纸', '色卡', '金属卡', '特种纸'];

export function paperPreset(id) {
  return PAPER_PRESETS.find(p => p.id === id) || PAPER_PRESETS[2]; // 缺省白卡纸
}

export const PAPER_DEFAULTS = { sheen: 0, specularIntensity: 1, metalBase: 0, transmission: 0, holoBase: 0, baseRelief: null };
export function paperWithDefaults(id) {
  return { ...PAPER_DEFAULTS, ...paperPreset(id) };
}

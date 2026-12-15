// 覆膜预设：在原有四款基础上扩展防刮哑膜与镭射膜。
// iridescence 为覆膜自带的整体薄膜干涉强度（镭射膜用），其余膜为 0。
export const FILM_PRESETS = [
  { id: 'none',         name: '无膜',     clearcoat: 0,    clearcoatRoughness: 0.5,   roughnessFactor: 1,    sheen: 0,    specularIntensity: 1,   iridescence: 0 },
  { id: 'gloss',        name: '亮膜',     clearcoat: 1,    clearcoatRoughness: 0.045, roughnessFactor: 0.42, sheen: 0,    specularIntensity: 1,   iridescence: 0 },
  { id: 'matte',        name: '哑膜',     clearcoat: 0.38, clearcoatRoughness: 0.5,   roughnessFactor: 0.92, sheen: 0.05, specularIntensity: 0.5, iridescence: 0 },
  { id: 'soft',         name: '触感膜',   clearcoat: 0.18, clearcoatRoughness: 0.72,  roughnessFactor: 1.12, sheen: 0.48, specularIntensity: 1,   iridescence: 0 },
  { id: 'anti-scratch', name: '防刮哑膜', clearcoat: 0.3,  clearcoatRoughness: 0.58,  roughnessFactor: 0.98, sheen: 0.02, specularIntensity: 0.6, iridescence: 0 },
  { id: 'holo-film',    name: '镭射膜',   clearcoat: 0.9,  clearcoatRoughness: 0.08,  roughnessFactor: 0.5,  sheen: 0,    specularIntensity: 1,   iridescence: 0.65 },
];

export function filmPreset(id) {
  return FILM_PRESETS.find(f => f.id === id) || FILM_PRESETS[0];
}

import { TEXTURE_PATTERN_IDS } from './materialLab/texturePatterns.js';
// Strict validation at import/save boundaries; historical project snapshots stay readable.
export function assertRenderProfile(profile, parameters) {
  if (!profile) return;
  if (profile.schema !== 'box3d-material-render-profile' || profile.schemaVersion !== 1) throw Error('不支持的材质渲染配置版本');
  const number = (value, key, min, max = Infinity) => {
    if (!Number.isFinite(value) || value < min || value > max) throw Error(`renderProfile.${key} 需要 ${min}–${max} 范围的有限数值`);
  };
  for (const category of ['paper', 'film']) {
    const p = profile[category], id = parameters[category + '3d'];
    if (!id && !p) continue;
    if (!p || p.id !== id) throw Error(`渲染配置与 ${category} 身份不一致`);
    const required = category === 'paper' ? { roughness: [0, 1], grainStrength: [0, 1.5], grainMm: [Number.MIN_VALUE] }
      : { clearcoat: [0, 1], clearcoatRoughness: [0, 1], roughnessFactor: [0, 2], sheen: [0, 1] };
    for (const [key, range] of Object.entries(required)) number(p[key], category + '.' + key, ...range);
    for (const key of ['sheen', 'specularIntensity', 'metalBase', 'transmission', 'holoBase', 'iridescence']) if (p[key] !== undefined) number(p[key], category + '.' + key, 0, 1);
    if (category === 'paper') {
      for (const key of ['color', 'core']) if (!/^#[\da-f]{6}$/i.test(p[key])) throw Error(`renderProfile.paper.${key} 需要 RGB 十六进制颜色`);
      if (!['fine', 'open', 'kraft'].includes(p.grain)) throw Error('renderProfile.paper.grain 不受支持');
      if (p.caliperMm != null) number(p.caliperMm, 'paper.caliperMm', Number.MIN_VALUE);
      if (p.baseRelief != null) {
        if (!TEXTURE_PATTERN_IDS.includes(p.baseRelief.pattern)) throw Error('renderProfile.paper.baseRelief.pattern 不受支持');
        number(p.baseRelief.depthMm, 'paper.baseRelief.depthMm', 0);
        number(p.baseRelief.scaleMm, 'paper.baseRelief.scaleMm', Number.MIN_VALUE);
      }
    }
  }
}

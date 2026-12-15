import rigs from '../../vendor/card-observation/1.0.0/rigs.json' with { type: 'json' };
export { cardMotionPose, frameDamping } from '../../vendor/card-observation/1.0.0/motion.mjs';

// Card rigs have their own IDs: existing Pro scenes retain their saved lighting.
export const CARD_SCENE_PRESETS = rigs.map(r => ({
  id: `card-${r.id}`, name: `${r.name} · Card`,
  environment: { source: 'procedural', intensity: r.envIntensity, rotation: 0,
    background: 'gradient', backgroundColor: r.dome.bg[0], backgroundBlur: .18, dome: r.dome },
  lights: r.lights, shadow: r.shadow, tone: { mapping: r.toneMapping, exposure: r.exposure },
  camera: { projection: 'perspective', fov: 30 }, stage: 'none'
}));

// These controls are transient; never copied into projects or material definitions.
export function previewSettings(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('preview settings 需要对象');
  const fields = ['naturalMotion', 'spin'];
  for (const [key, value] of Object.entries(input)) if (!fields.includes(key) || typeof value !== 'boolean') throw Error('preview settings 仅支持 naturalMotion/spin 布尔值');
  return { ...input };
}

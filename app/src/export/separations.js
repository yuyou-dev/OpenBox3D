// Render masks from the actual layers in sheet order. Preview switches never select plates.
import { embDirOf } from '../design/emboss.js';

// Only these messages enter saved reports. Host errors can contain local paths.
export function deliveryError(message, messageEn) {
  return Object.assign(new Error(message), { messageEn });
}

export const plateKeys = ['foil', 'silver', 'uv', 'gloss', 'holo', 'emboss-up', 'emboss-down'];

export function processOf(l, fallback) {
  if (l.finish === 'emboss') return 'emboss-' + embDirOf(l, fallback);
  return l.finish || 'none';
}

export const visible = l => l.visible !== false && (l.opacity ?? 1) > 0;
export const hasArea = l => l.kind === 'text'
  ? l.size > 0 && (l.scaleX ?? 1) !== 0 && (l.scaleY ?? 1) !== 0 && !!l.content?.trim()
  : l.w > 0 && l.h > 0 && (!l.crop || (l.crop[2] > 0 && l.crop[3] > 0));

export function platePlan(s) {
  const layers = s.layers.filter(l => visible(l) && hasArea(l));
  return plateKeys.map(key => ({
    key,
    layerIds: layers.filter(l => processOf(l, s.embDir) === key).map(l => l.id)
  })).filter(plate => plate.layerIds.length);
}

export function layersFor(s, key) {
  return s.layers.filter(l => {
    if (!visible(l) || !hasArea(l)) return false;
    if (key === 'professional') return processOf(l, s.embDir) === 'none';
    if (key === 'rgb' || key === 'cmyk') return true;
    // Opposing relief punches out the lower mask, including fractional coverage.
    if (key.startsWith('emboss-')) return l.finish === 'emboss';
    return processOf(l, s.embDir) === key;
  });
}

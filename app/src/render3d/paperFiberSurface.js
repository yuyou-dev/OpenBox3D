import { paperSurface } from '../../vendor/card-optics/1.0.0/paper-surface.mjs';

// Keep the pinned physical wavelengths, amplitudes and anti-alias filter.
// A normal atlas cannot show unresolved fibres. Their lost slope energy belongs
// to microfacet roughness, not to larger invented visible fibres or albedo noise.
export function paperFiberSurface(kind, scaleMm, pixelsPerMm, strength = 1) {
  const height = paperSurface(kind, scaleMm, pixelsPerMm);
  const full = paperSurface(kind, scaleMm, 4096);
  const fineStep = scaleMm / 9000, atlasStep = 1 / pixelsPerMm;
  const energy = (f, x, y, step) => {
    const dx = (f(x + step, y) - f(x - step, y)) / (2 * step);
    const dy = (f(x, y + step) - f(x, y - step)) / (2 * step);
    return dx * dx + dy * dy;
  };
  let total = 0, resolved = 0;
  // Fixed, non-period-matching samples estimate this stationary surface once
  // per bake; they do not depend on panel location or a random generator state.
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
    const xx = (x + .371) * scaleMm * .731, yy = (y + .619) * scaleMm * .617;
    total += energy(full, xx, yy, fineStep);
    resolved += energy(height, xx, yy, atlasStep);
  }
  total *= strength * strength / 576;
  resolved *= strength * strength / 576;
  return { height, diagnostics: {
    model: 'pinned-fiber-with-slope-variance-v1', pixelsPerMm, scaleMm,
    totalSlopeVariance: total, resolvedSlopeVariance: resolved,
    unresolvedSlopeVariance: Math.max(0, total - resolved),
    resolvedFraction: total ? Math.min(1, resolved / total) : 1,
    scope: '光学采样估计；未解析纤维进入粗糙度，不改变制造高度或生成可见粗纹'
  } };
}

// Three's perceptual roughness maps to alpha = roughness². Add estimated
// per-axis slope variance to alpha²; this is an optical approximation, not a
// measured supplier BRDF. The declared base roughness is never reduced.
export const fiberFilteredRoughness = (roughness, variance) => Math.min(1, (roughness ** 4 + variance * .5) ** .25);

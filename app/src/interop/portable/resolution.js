// Placed artwork in millimetres. Missing dimensions remain unknown.
function density(pixels, fraction, mm) {
  if (!(pixels > 0 && mm > 0)) return null;
  return pixels * fraction * 25.4 / mm;
}

export function placedResolution(width, height, {w, h, crop}) {
  const dpiX = density(width, crop?.[2] ?? 1, w);
  const dpiY = density(height, crop?.[3] ?? 1, h);
  const minimumDpi = dpiX == null || dpiY == null ? null : Math.min(dpiX, dpiY);
  return {dpiX, dpiY, minimumDpi};
}

// Portable print rules. Keep the saved direction independent of preview switches.
export function reliefDirection({embDir}, fallback) {
  if (embDir === 'up' || embDir === 'down') return embDir;
  return fallback === 'down' ? 'down' : 'up';
}

export function plateFor(layer, fallback) {
  if (layer.finish !== 'emboss') return layer.finish;
  return 'emboss-' + reliefDirection(layer, fallback);
}

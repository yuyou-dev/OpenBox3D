// A finish is a separate, addressable plate with the geometry of its source.
// Typed IDs are deliberate: a legacy project may have both 7 and "7".
export function detached(layer) {
  const {sourceId, ...copy} = layer;
  if (sourceId != null && layer.kind === 'image') copy.maskMode = 'alpha';
  return copy;
}

export function syncLinks(layers) {
  const originals = new Map(layers.filter(layer => layer.sourceId == null).map(layer => [layer.id, layer]));
  return layers.filter(layer => layer.sourceId == null || originals.has(layer.sourceId)).map(layer => {
    if (layer.sourceId == null) return layer;
    const linked = { ...originals.get(layer.sourceId) };
    for (const key of ['id', 'sourceId', 'name', 'finish', 'embDir', 'visible', 'locked']) {
      if (Object.hasOwn(layer, key)) linked[key] = layer[key];
      else delete linked[key];
    }
    return linked;
  });
}

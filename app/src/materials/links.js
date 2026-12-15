// 工艺覆盖随图稿的坐标/文字一起更新；独立遮罩只跟随摆放，不替换其图像。
export const FINISH_PLACEMENT_FIELDS = ['x', 'y', 'w', 'h', 'size', 'rot', 'scaleX', 'scaleY', 'panelId', 'scope', 'placement'];
export const FINISH_ARTWORK_FIELDS = [...FINISH_PLACEMENT_FIELDS, 'content', 'font', 'weight', 'imgSrc', 'img', 'imgW', 'imgH', 'pxw', 'crop', 'maskMode', 'layout', 'pattern'];
export function synchronizeFinishLinks(layers, defaults = {}) {
  const byId = new Map(layers.map(l => [l.id, l]));
  let changed = false;
  const result = [];
  for (const layer of layers) {
    if (!layer.finishLink) { result.push(layer); continue; }
    const source = byId.get(layer.finishLink.sourceLayerId);
    if (!source) { changed = true; continue; }
    if (source.finishLink || source.id === layer.id) throw Error('工艺关联必须直接指向图稿，不能形成关联链');
    const fields = layer.finishLink.mode === 'placement' ? FINISH_PLACEMENT_FIELDS : FINISH_ARTWORK_FIELDS;
    // 灰度高度的 alpha 覆盖是工艺参数，图稿的亮度遮罩不能覆盖它。
    const keys = layer.finish === 'emboss' && (layer.finishMaterial?.parameters?.embHeightSource3d ?? defaults.embHeightSource3d) === 'luminance' ? fields.filter(key => key !== 'maskMode') : fields;
    if (keys.every(key => layer[key] === source[key])) { result.push(layer); continue; }
    const next = { ...layer };
    for (const key of keys) { if (source[key] === undefined) delete next[key]; else next[key] = source[key]; }
    result.push(next); changed = true;
  }
  return changed ? result : layers;
}

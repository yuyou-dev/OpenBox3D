// v1 允许省略 visible。编辑器仍可选中透明层，但它没有印刷覆盖。
const hasArea = l => l.kind==='text' ? l.size!==0 && l.scaleX!==0 && l.scaleY!==0 : l.w!==0 && l.h!==0;
export const hasCoverage = layer => layer.visible !== false && layer.opacity !== 0 && hasArea(layer);
export const isOrdinaryInk = layer => !layer.finish || layer.finish === 'none' || layer.finish === 'print';

// 不改写旧工程。空白文字与早期编辑器写入稿件的教学文字由作者决定是否删除。
export function artworkStatusOf(layers) {
  const visible = layers.filter(hasCoverage);
  const reviewIds = visible.filter(l => l.kind === 'text' &&
    ['', '双击右栏编辑文字'].includes((l.content || '').trim())).map(l => l.id);
  if (reviewIds.length) return {kind:'review', label:`文案待查 · ${reviewIds.length} 层`, reviewIds};
  if (!visible.length) return {kind:'empty', label:'无可见图稿 · 可导结构草案', reviewIds};
  return {kind:'artwork', label:'有可见图稿', reviewIds};
}

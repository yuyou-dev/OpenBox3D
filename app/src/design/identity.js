// v1 图层身份按严格相等比较，保留字符串及已有数值身份；seq 表示下一个可用整数。
const successor = id => id === Number.MAX_SAFE_INTEGER ? 0 : id + 1;
export function nextLayerId(layers, seq) {
  if (seq !== undefined && (!Number.isSafeInteger(seq) || seq < 0)) throw new Error('design.seq: 需要非负安全整数');
  const ids = new Set(layers.map(layer => layer.id));
  let next = seq ?? successor(layers.reduce((max, layer) => Number.isSafeInteger(layer.id) && layer.id >= 0 ? Math.max(max, layer.id) : max, 0));
  // 新整数仍避开同名字符串，便于在界面和交付清单中分辨。
  while (ids.has(next) || ids.has(String(next))) next = successor(next);
  return next;
}

// 缺号的旧稿可能带有落后的 seq。删除时保留原稿的编号上界，以免后台页跳过本次修订后选中别的层。
export function seqAfterRemoval(layers, seq) {
  return Math.max(nextLayerId(layers), nextLayerId(layers, seq));
}

export function allocateLayerIds(state, count = 1) {
  const layers = [...state.layers], ids = [];
  let seq = nextLayerId(layers, state.seq);
  for (let i = 0; i < count; i++) {
    ids.push(seq); layers.push({ id: seq });
    seq = nextLayerId(layers, successor(seq));
  }
  return { ids, seq };
}

// React 与 DOM 会将数字转成字符串。只在界面编码，工程、选区和命令保留原类型。
export const layerDomId = id => JSON.stringify(id);

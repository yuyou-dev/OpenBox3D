// 缩放前后，锚点处的刀版坐标不变。
export function zoomAt({ k, tx, ty }, factor, x, y) {
  const next = Math.min(40, Math.max(.05, k * factor));
  return { k: next, tx: x - (x - tx) * next / k, ty: y - (y - ty) * next / k };
}

// 每个轴只取最近的一条参考线，所有距离都从未吸附的位置计算。
export function snapAxis(start, size, guides, threshold) {
  let offset = 0, guide = null;
  const anchors = [start, start + size / 2, start + size];
  for (const target of guides) for (const anchor of anchors) {
    const delta = target - anchor;
    if (Math.abs(delta) < threshold) {
      threshold = Math.abs(delta);
      offset = delta;
      guide = target;
    }
  }
  return { offset, guide };
}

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

// 辅助线横跨展开图，并在两端各延伸 15 mm。
export function snapGuideLines([left, top, right, bottom], { v, h }) {
  const lines = [];
  if (v != null) lines.push({ x1: v, y1: top - 15, x2: v, y2: bottom + 15 });
  if (h != null) lines.push({ x1: left - 15, y1: h, x2: right + 15, y2: h });
  return lines;
}

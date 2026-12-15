// FEFCO 02 开槽箱共用尺寸公式：2D 刀版与 3D 折叠树必须从这里取得相同的箱身和摇盖尺寸。
export function slottedCaseDimensions(style, L, W, H, t, parameterValues = {}) {
  const bodyHeight = H + t;
  const columns = [W + t, L + t, W + t, L + 2 * t];
  const xs = [0];
  columns.forEach(width => xs.push(xs[xs.length - 1] + width));

  let outerDepth = W / 2 + t;
  let innerDepth = outerDepth;
  if (style === '0202') {
    const overlap = parameterValues.flapOverlap ?? 30;
    outerDepth = innerDepth = (W + overlap) / 2;
  } else if (style === '0203') {
    outerDepth = innerDepth = W + 2 * t;
  } else if (style === '0204') {
    outerDepth = W / 2;
    innerDepth = L / 2;
  } else if (style !== '0200' && style !== '0201') {
    throw new Error(`不支持的 FEFCO 02 款式：${style}`);
  }

  return {
    bodyHeight,
    columns,
    xs,
    outerDepth,
    innerDepth,
    maxFlapDepth: Math.max(outerDepth, innerDepth),
    topEnabled: style !== '0200',
    rectangularInner: true
  };
}

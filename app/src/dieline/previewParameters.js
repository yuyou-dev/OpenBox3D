// 只拆出明确不影响下料的控件。其他键（包括扩展字段）全部参与刀版和图集缓存。
export function splitPreview(tpl, values = {}) {
  switch (tpl) {
    case 'rigid-drawer':
    case 'rigid-book-magnetic':
    case 'rigid-lid-base': {
      const { lidOpen = 0, ...geometry } = values;
      return { geometry, poseKey: String(lidOpen), appearanceKey: '' };
    }
    case 'custom-moon-fan': {
      const { fanOpen = 0, caddyOpen = 0, wrapFinish = 1, ...geometry } = values;
      return { geometry, poseKey: JSON.stringify([fanOpen, caddyOpen]), appearanceKey: String(wrapFinish) };
    }
    default: return { geometry: values, poseKey: '', appearanceKey: '' };
  }
}

export function previewKeysOf(tpl, values) {
  const { geometry, poseKey, appearanceKey } = splitPreview(tpl, values);
  return { parameterKey: JSON.stringify(geometry), poseKey, appearanceKey };
}

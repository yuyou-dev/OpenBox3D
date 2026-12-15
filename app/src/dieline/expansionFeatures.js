// 功能变体不是独立官方盒型编号：母型控制折叠结构，本模块只定义真实贯穿圆孔。
// 所有坐标以目标板件的二维开料/UV 矩形为准；不假定各板件的屏幕上方就是盒口。
const mm = (key, label, meaning, minimum, maximum, value, step = 1, role = 'feature') => ({ key, label, meaning, minimum, maximum, default: value, step, unit: 'mm', role });
const dims = (values, labels, limits = [[60, 600], [40, 450], [20, 300]]) => ['L', 'W', 'H'].map((key, i) => mm(key, labels[i], `${labels[i]}；沿用母型成品内尺寸口径，最终压线与纸厚补偿须核型`, ...limits[i], values[i], 1, 'inside-dimension'));
const params = (title, values, labels, construction, limits) => ({ title: `${title} · mm`, convention: 'inside', dimensions: dims(values, labels, limits), construction });
const offsetSpecs = () => [
  mm('holeOffsetX', '孔组横向偏移', '孔组中心相对目标板件二维开料中心的横向偏移，向右为正；不是装配后的全局方向', -200, 200, 0),
  mm('holeOffsetY', '孔组纵向偏移', '孔组中心相对目标板件二维开料中心的纵向偏移，向下为正；不是到盒口的距离', -200, 200, 0)
];
const singleSpecs = (label, value, min = 10, max = 240) => [mm('holeDiameter', label, '真实贯穿圆孔直径，非半径；不包含窗膜、鸡眼或加强片', min, max, value, 0.5), ...offsetSpecs()];
const giftLabels = ['底盒内宽 L', '底盒内深 W', '底盒墙高 H'];
const lidParams = () => params('圆窗天地盖成品内尺寸', [160, 110, 55], giftLabels, [mm('glue', '盒盖墙高', '上盖四片灰板侧墙的开料高度', 18, 120, 30, 1, 'manufacturing')]);
const drawerParams = () => params('功能抽屉内盒尺寸', [180, 100, 60], ['抽拉内长 L', '抽拉端壁内宽 W', '抽屉墙高 H'], [mm('glue', '套筒配合间隙', '外套内腔相对抽屉盒胚外尺寸的单套配合放量', 0.5, 4, 1.5, 0.1)]);
const cartonParams = () => params('圆窗管式盒内尺寸', [90, 50, 140], ['正面内宽 L', '侧面内深 W', '盒身内高 H'], [mm('glue', '纵向糊口', '管身纵向粘合片展开宽度', 8, 30, 14, 1, 'manufacturing')], [[30, 600], [20, 450], [40, 600]]);
const caseParams = () => params('功能开槽箱成品内尺寸', [250, 180, 180], ['箱内长 L', '箱内宽 W', '箱内高 H'], [mm('glue', '制造接头', '箱身纵向制造接头的展开宽度', 25, 80, 35, 1, 'manufacturing')], [[100, 1200], [60, 1000], [80, 1000]]);
const entry = (id, code, name, baseTpl, productClass, familyId, parameters, featureSpecs, targetPanels, pattern, minimumBridge, summary) => ({
  id, code, name, baseTpl, productClass, familyId, parameters, featureSpecs, targetPanels, pattern, minimumBridge, summary,
  defaultMatId: productClass === 'rigid-set-up-box' ? 'grey20' : productClass === 'corrugated-case' ? 'fluteB' : 'sbs400',
  materialSystemIds: [productClass === 'rigid-set-up-box' ? 'greyboard-wrap' : productClass === 'corrugated-case' ? 'corrugated-board' : 'paperboard'],
  standardCode: null, functionalVariant: true,
  manufacturingLimit: `板边和相邻孔之间至少保留 ${minimumBridge} mm 料桥，这是当前模板保守限制，不是行业通用公差或承重认证；须按材料、产品及设备打样核定。`,
  limitations: ['贯穿孔不自动补窗膜、鸡眼、加强片或附件下料', '不声明承重、抗压、通风或定位性能', '孔型暂不支持手动刀线覆盖和 AR 导出']
});

export const entries = [
  entry('rigid-lid-window', 'RLW', '盖面圆窗天地盖', 'rigid-lid-base', 'rigid-set-up-box', 'lid-base', lidParams(), singleSpecs('盖面开窗直径', 60), ['lid-top'], 'single', 8, '精装天地盖的盖面增加可调贯穿圆窗；未包含透明窗膜与裱纸工艺放量。'),
  entry('rigid-book-window', 'RBW', '翻盖圆窗磁吸礼盒', 'rigid-book-magnetic', 'rigid-set-up-box', 'book-style', params('圆窗翻盖盒成品内尺寸', [180, 120, 50], ['盒腔内宽 L', '盒腔内深 W', '盒腔内高 H'], [mm('glue', '磁吸前襟宽', '翻盖前端覆盖前墙的磁吸襟板宽度', 18, 80, 28)]), singleSpecs('翻盖开窗直径', 60), ['book-lid'], 'single', 8, '书型磁吸母型的翻盖增加可调圆窗，保留书脊与前襟；无窗膜、无磁件孔位。'),
  entry('rigid-drawer-pull-hole', 'RDP', '圆指孔精装抽屉盒', 'rigid-drawer', 'rigid-set-up-box', 'slide', drawerParams(), singleSpecs('抽拉指孔直径', 24, 15, 40), ['drawer-left'], 'single', 8, '抽拉开口端壁增加单个完整圆形指孔，不是上缘半圆缺口；孔位位于外套开口方向。'),
  entry('rigid-drawer-ribbon', 'RDRB', '双穿带孔精装抽屉盒', 'rigid-drawer', 'rigid-set-up-box', 'slide', drawerParams(), [...singleSpecs('穿带圆孔直径', 6, 3, 16), mm('holePitch', '双孔中心距', '抽拉端壁两圆孔的横向中心距，关于孔组中心对称；扁带折卷通过能力须打样', 15, 200, 40)], ['drawer-left'], 'pair', 8, '抽拉端壁设两枚可调圆形穿带孔；不是长槽，暂不生成拉带实体、结头与下料长度。'),
  ...[['carton-rte-window', 'CRW', '反插圆窗彩盒', 'rte'], ['carton-ste-window', 'CSW', '直插圆窗彩盒', 'ste'], ['carton-auto-window', 'CAW', '自动底圆窗彩盒', 'auto-bottom']].map(([id, code, name, base]) => entry(id, code, name, base, 'folding-carton', base === 'auto-bottom' ? 'ready-glued' : 'tube', cartonParams(), singleSpecs('正面开窗直径', 44), ['front'], 'single', 5, '管式彩盒主展示面增加可调贯穿圆窗；保留母型开合结构，未包含窗膜粘接边或机械贴窗参数。')),
  entry('corrugated-0201-grip', 'C01G', '双侧圆提孔开槽箱', 'fefco-0201', 'corrugated-case', 'slotted', caseParams(), singleSpecs('手提圆孔直径', 32, 20, 60), ['front', 'back'], 'single', 10, '0201 母型前后长壁各开一个完整圆孔，共两孔；不是长圆手柄孔，提拿舒适性与承重必须实测。'),
  entry('corrugated-0201-vent', 'C01V', '双侧通风孔开槽箱', 'fefco-0201', 'corrugated-case', 'slotted', caseParams(), [...singleSpecs('通风圆孔直径', 18, 5, 50), mm('holePitchX', '孔列中心距', '固定每侧三列，两侧阵列各自横向居中；不是孔间净料桥', 20, 300, 65), mm('holePitchY', '孔行中心距', '固定每侧两行，两侧阵列各自纵向居中；不是孔间净料桥', 20, 300, 50)], ['front', 'back'], 'grid-3x2', 10, '0201 母型前后长壁各开三列两行圆孔，共十二孔；孔径和行列距可调，未核定空气流量与堆码强度。'),
  entry('fitment-insert-round', 'FIR', '中心圆孔围边内托', 'fitment-folded-insert', 'fitment-accessory', 'folded-insert', params('圆孔围边内托成品内尺寸', [160, 100, 30], ['承托内宽 L', '承托内深 W', '围边高度 H'], [mm('glue', '角部粘接耳宽', '围边角部用于粘接的耳片展开宽度', 5, 40, 16, 1, 'manufacturing')]), singleSpecs('产品定位孔径', 50, 10, 240), ['insert-bed'], 'single', 8, '围边内托底面增加可调产品定位圆孔；仅生成切孔，不推定夹持力，也不自动生成底部悬空支脚。')
];

export const entryOf = tpl => entries.find(e => e.id === tpl) || null;
export const valuesOf = s => ({ ...Object.fromEntries((entryOf(s.tpl)?.featureSpecs || []).map(p => [p.key, p.default])), ...(s.parameterValues || {}) });
const nominalPanelSize = (s, e) => e.targetPanels[0] === 'drawer-left' ? [s.W, s.H] : ['lid-top', 'book-lid', 'insert-bed'].includes(e.targetPanels[0]) ? [s.L, s.W] : [s.L, s.H];
const centres = (e, p, width, height) => {
  const cx = width / 2 + p.holeOffsetX, cy = height / 2 + p.holeOffsetY;
  if (e.pattern === 'pair') return [-0.5, 0.5].map(i => [cx + i * p.holePitch, cy]);
  if (e.pattern === 'grid-3x2') return [-0.5, 0.5].flatMap(y => [-1, 0, 1].map(x => [cx + x * p.holePitchX, cy + y * p.holePitchY]));
  return [[cx, cy]];
};

// 返回空字符串表示通过；边距采用名义净板尺寸保守检验，生成时使用真正 UV 开料尺寸。
export function validate(s) {
  const e = entryOf(s.tpl); if (!e) return '';
  const p = valuesOf(s);
  for (const spec of e.featureSpecs) if (!Number.isFinite(p[spec.key]) || p[spec.key] < spec.minimum || p[spec.key] > spec.maximum) return `${spec.label}须在 ${spec.minimum}–${spec.maximum} mm 范围内`;
  const [width, height] = nominalPanelSize(s, e), r = p.holeDiameter / 2, points = centres(e, p, width, height), margin = e.minimumBridge;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return '开孔板件尺寸必须为有限正数';
  for (const [x, y] of points) if (Math.min(x - r, y - r, width - x - r, height - y - r) < margin) return `圆孔到板边至少保留 ${margin} mm；请缩小孔径、偏移或孔距，或增大目标板件`;
  for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) if (Math.hypot(points[i][0] - points[j][0], points[i][1] - points[j][1]) - p.holeDiameter < margin) return `相邻圆孔之间至少保留 ${margin} mm 料桥；请增大孔距或减小孔径`;
  return '';
}

// uvRect = [x, y, width, height]，返回相对此矩形的局部坐标，不包含 x/y 平移。
// 精装抽屉沿 L 抽拉，开口端是 drawer-left（W×H），不是被外套覆盖的 drawer-front（L×H）。
export function holesFor(s, panelId, uvRect) {
  const e = entryOf(s.tpl); if (!e || !e.targetPanels.includes(panelId)) return [];
  const error = validate(s); if (error) throw new Error(error);
  const p = valuesOf(s), width = uvRect[2], height = uvRect[3];
  return centres(e, p, width, height).map(([cx, cy], i) => ({ cx, cy, r: p.holeDiameter / 2, id: `${panelId}-${e.pattern}-hole-${i + 1}` }));
}

// 工程读写和首页只需要布景参数，不依赖 Three.js。
export const STAGES = [
  { id: 'none', name: '无地面（纯色背景）' },
  { id: 'morning-paper', name: '晨光 · 弧形背景纸' },
  { id: 'rain-paper', name: '雨霁 · 弧形背景纸' },
  { id: 'wood_table_001', name: '深色实木桌', tileMm: 600, source: 'https://polyhaven.com/a/wood_table_001' },
  { id: 'checkered_pavement_tiles', name: '棋盘格砖石', tileMm: 1800, source: 'https://polyhaven.com/a/checkered_pavement_tiles' },
  { id: 'beige_wall_001', name: '米色肌理墙', tileMm: 1200, source: 'https://polyhaven.com/a/beige_wall_001' },
  { id: 'crepe_satin', name: '杏色绉缎', tileMm: 800, source: 'https://polyhaven.com/a/crepe_satin' },
  { id: 'painted_plaster_wall', name: '涂装石膏墙', tileMm: 1500, source: 'https://polyhaven.com/a/painted_plaster_wall' },
  { id: 'climbing_wall_base', name: '岩板肌理', tileMm: 1500, source: 'https://polyhaven.com/a/climbing_wall_base' },
  { id: 'stretch_poplin', name: '青绿府绸', tileMm: 800, source: 'https://polyhaven.com/a/stretch_poplin' }
];

// 旧程序化地面 id → 新材质映射（旧存档/URL/预设兼容）
const LEGACY = { wood: 'wood_table_001', oak: 'wood_table_001', kraft: 'beige_wall_001', slate: 'checkered_pavement_tiles' };
export const stageId = id => STAGES.some(s => s.id === id) ? id : (LEGACY[id] || 'none');
export const stagePreset = id => STAGES.find(s => s.id === stageId(id)) || STAGES[0];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const isColor = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

// 旧 CONFIG 四个柔光箱的几何（位置已换算为 azimuth/elevation/distance，复现旧高光形状）
const SOFTBOX_GEOMETRY = [
  { w: 72, h: 64, azimuth: 40.6, elevation: 68.2, distance: 49.6 },   // 顶部主光箱
  { w: 40, h: 28, azimuth: 143.7, elevation: 20.8, distance: 45.1 },  // 左侧补光板
  { w: 36, h: 18, azimuth: 19.4, elevation: 22.6, distance: 39.1 },   // 右侧补光板
  { w: 50, h: 3.2, azimuth: 162.1, elevation: 27.6, distance: 36.7 }  // UV 高光窄条
];
const softboxesOf = (energies, tint = '#fffbf2') => SOFTBOX_GEOMETRY.map((g, i) => ({ ...g, energy: energies[i], tint }));

export function defaultDomeSpec() {
  return { colors: ['#d9d6cf', '#89857e', '#373531'], bg: ['#e1dfda', '#cbc9c4', '#b5b3ae'], softboxes: softboxesOf([1.7, 0.65, 0.32, 3.6]) };
}

// 三组旧影棚的穹顶规格：colors = 环境穹顶渐变，bg = 背景径向渐变幕（可选，缺省时 lighting 由背景色推导）
export const DOME_PRESETS = {
  'neutral-proof': defaultDomeSpec(),
  'high-key': { colors: ['#d7d6d2', '#8f8d88', '#44423e'], bg: ['#f4f4f2', '#dcdddc', '#bfc0bf'], softboxes: softboxesOf([2.4, 1.1, 0.48, 10]) },
  'dark-craft': { colors: ['#77736b', '#292724', '#090908'], bg: ['#45433f', '#252421', '#11110f'], softboxes: softboxesOf([1.7, 0.42, 0.25, 8.5]) }
};

// 宽容合并：缺字段回落默认穹顶，数值钳制，最多 16 只柔光箱
export function normalizeDomeSpec(spec) {
  const d = defaultDomeSpec();
  if (!spec || typeof spec !== 'object') return d;
  const src = Array.isArray(spec.softboxes) ? spec.softboxes : d.softboxes;
  return {
    colors: Array.isArray(spec.colors) && spec.colors.length >= 3 ? spec.colors.slice(0, 3).map((c, i) => isColor(c) ? c : d.colors[i]) : d.colors,
    bg: Array.isArray(spec.bg) && spec.bg.length >= 3 ? spec.bg.slice(0, 3).map((c, i) => isColor(c) ? c : d.bg[i]) : null,
    softboxes: src.slice(0, 16).map(raw => {
      const b = raw || {}, n = (v, d) => Number.isFinite(+v) ? +v : d;
      return {
        w: clamp(n(b.w, 40), 1, 200), h: clamp(n(b.h, 30), 1, 200),
        energy: clamp(n(b.energy, 0), 0, 40),
        tint: isColor(b.tint) ? b.tint : '#ffffff',
        azimuth: clamp(n(b.azimuth, 0), -180, 180),
        elevation: clamp(n(b.elevation, 45), -10, 89),
        distance: clamp(n(b.distance, 50), 20, 90)
      };
    })
  };
}

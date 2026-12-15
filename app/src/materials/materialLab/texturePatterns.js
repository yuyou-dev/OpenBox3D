// Adapted from owner repository Box3D-Material f47e296081b145b02cd7861b710abaec076e2c3b. See SOURCE.md.
// 压纹纹理高度场：7 种图案的程序化生成，纯函数无 DOM。
// 输出 Float32Array(w*h)，单位振幅 [-0.5, 0.5]（以 0 为中心起伏），烘焙侧乘 depthMm 得毫米高度。
// 图案在样卡毫米坐标系中连续：可选 offsetMm 让局部区域烘焙与整版相位一致。全部确定性（无 Math.random）。

const TAU = Math.PI * 2;

// 整数格点哈希 → [0,1)，确定性
function hash2(ix, iy) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const clamp05 = v => Math.max(-0.5, Math.min(0.5, v));
const smooth01 = t => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };

const PATTERN_FN = {
  // 布纹：正交正弦交织（莱妮纹）
  linen(x, y, s) {
    const t = TAU / s;
    return (0.3 * Math.sin(t * x) + 0.3 * Math.sin(t * y) + 0.28 * Math.sin(t * x) * Math.sin(t * y)) * 0.57;
  },
  // 水纹（刚古）：平行等距线 + 轻微横向摆动 + 淡链线
  laid(x, y, s) {
    return 0.42 * Math.sin(TAU * y / s + 0.35 * Math.sin(TAU * x / (8 * s))) + 0.08 * Math.sin(TAU * x / (6 * s));
  },
  // 皮纹：抖动网格 Voronoi F1 距离丘 + 每格随机高度偏移
  leather(x, y, s, px, py) {
    const cx = Math.floor(x / s), cy = Math.floor(y / s);
    let f1 = Infinity;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = cx + dx, ny = cy + dy;
      const qx = (nx + 0.15 + 0.7 * hash2(nx, ny)) * s, qy = (ny + 0.15 + 0.7 * hash2(ny, nx)) * s;
      const d = (x - qx) * (x - qx) + (y - qy) * (y - qy);
      if (d < f1) f1 = d;
    }
    const u = Math.sqrt(f1) / (s * 0.72);
    return 0.42 * (1 - smooth01(u)) - 0.21 + (hash2(cy, cx) - 0.5) * 0.12;
  },
  // 拉丝：单向条纹——每像素行随机相位的长波 + 高频细痕
  brushed(x, y, s, px, py) {
    const row = hash2(py, 7) - 0.5;
    const drift = 0.3 * Math.sin(TAU * x / (4 * s) + hash2(py, 13) * TAU);
    const fine = 0.12 * Math.sin(TAU * x * 6 / s + hash2(py, 29) * TAU);
    return (row * 0.9 + drift + fine) * 0.62;
  },
  // 砂纹：值噪声（双线性平滑）+ 像素级砂粒
  sand(x, y, s, px, py) {
    const g = Math.max(0.2, s / 4);
    const gx = x / g, gy = y / g, ix = Math.floor(gx), iy = Math.floor(gy);
    const fx = smooth01(gx - ix), fy = smooth01(gy - iy);
    const n00 = hash2(ix, iy), n10 = hash2(ix + 1, iy), n01 = hash2(ix, iy + 1), n11 = hash2(ix + 1, iy + 1);
    const n = n00 + (n10 - n00) * fx + (n01 - n00) * fy + (n00 - n10 - n01 + n11) * fx * fy;
    return (n - 0.5) * 0.7 + (hash2(px, py) - 0.5) * 0.3;
  },
  // 木纹：沿竖轴的生长年轮，波摆随高度缓变
  wood(x, y, s) {
    const wobble = 2.5 * s * Math.sin(TAU * y / (14 * s)) + 0.6 * s * Math.sin(TAU * y / (5.3 * s) + 1.7);
    const d = x + wobble;
    return 0.42 * Math.sin(TAU * d / s + 0.7 * Math.sin(TAU * d / (3.7 * s))) + 0.08 * Math.sin(TAU * d / (0.31 * s));
  },
  // 水波：两个波源的同心衰减涟漪叠加
  water(x, y, s, px, py, wMm, hMm) {
    const d1 = Math.hypot(x - wMm * 0.28, y - hMm * 0.32), d2 = Math.hypot(x - wMm * 0.74, y - hMm * 0.7);
    return 0.72 * (0.34 * Math.sin(TAU * d1 / s) * Math.exp(-d1 / (7 * s)) + 0.34 * Math.sin(TAU * d2 / s + 2.1) * Math.exp(-d2 / (7 * s)));
  },
};

export const TEXTURE_PATTERN_IDS = Object.keys(PATTERN_FN);

// (wPx, hPx, scaleMm 纹理周期, pxPerMm, offsetMm 可选相位偏移) → 单位振幅高度场
export function textureHeightField(pattern, wPx, hPx, scaleMm, pxPerMm, offsetMm = null) {
  const fn = PATTERN_FN[pattern] || PATTERN_FN.linen;
  const s = Math.max(0.1, +scaleMm || 3), ppm = Math.max(0.01, +pxPerMm || 1);
  const ox = offsetMm ? offsetMm.x : 0, oy = offsetMm ? offsetMm.y : 0;
  const wMm = offsetMm?.widthMm ?? wPx / ppm, hMm = offsetMm?.heightMm ?? hPx / ppm;
  const out = new Float32Array(wPx * hPx);
  for (let y = 0; y < hPx; y++) {
    const ymm = y / ppm + oy;
    for (let x = 0; x < wPx; x++) out[y * wPx + x] = clamp05(fn(x / ppm + ox, ymm, s, x + Math.round(ox * ppm), y + Math.round(oy * ppm), wMm, hMm));
  }
  return out;
}

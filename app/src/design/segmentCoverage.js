export const TOL = 0.05;
// 返回 [a,b] 上被 others 共线覆盖的区间（沿 a→b 的毫米参数）
export function coveredIntervals(a, b, others) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), out = [];
  if (L < 1e-9) return { L, out };
  const ux = dx / L, uy = dy / L, off = p => Math.abs((p[0] - a[0]) * uy - (p[1] - a[1]) * ux), at = p => (p[0] - a[0]) * ux + (p[1] - a[1]) * uy;
  for (const [c, d] of others) {
    if (off(c) > TOL || off(d) > TOL) continue;
    const s = Math.max(0, Math.min(at(c), at(d))), e = Math.min(L, Math.max(at(c), at(d)));
    if (e - s > TOL) out.push([s, e]);
  }
  out.sort((x, y) => x[0] - y[0]);
  const merged = [];
  for (const iv of out) { const last = merged.at(-1); if (last && iv[0] <= last[1] + TOL) last[1] = Math.max(last[1], iv[1]); else merged.push([...iv]); }
  return { L, out: merged };
}

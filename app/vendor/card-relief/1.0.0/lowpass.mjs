export function lowpassHeights(src, W, H, sx, sy) {
  const pass = (inp, out, n, m, stride, step, sigma) => {
    const r = Math.max(1, Math.ceil(sigma * 3)), k = new Float32Array(r * 2 + 1);
    let sum = 0; for (let i = -r; i <= r; i++) sum += (k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma)));
    for (let i = 0; i < k.length; i++) k[i] /= sum;
    for (let line = 0; line < m; line++) {
      const o = line * stride;
      for (let i = 0; i < n; i++) {
        let acc = 0;
        for (let j = -r; j <= r; j++) acc += k[j + r] * inp[o + Math.min(n - 1, Math.max(0, i + j)) * step];
        out[o + i * step] = acc;
      }
    }
  };
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  pass(src, tmp, W, H, W, 1, sx); pass(tmp, out, H, W, 1, W, sy);
  return out;
}

// Adapted from owner repository Box3D-Material f47e296081b145b02cd7861b710abaec076e2c3b. See SOURCE.md.
// 毫米高度场（移植自 Box3D Pro src/materials/relief.js）：纯数值，不依赖 DOM。
// 覆盖（coverage 0..1）与高度分开：EDT 轮廓内距离 → smooth 平顶柔边 / bevel 线性斜面剖面。
function distanceLine(input, output, size, vertices, boundaries) {
  let k = 0; vertices[0] = 0; boundaries[0] = -Infinity; boundaries[1] = Infinity;
  for (let q = 1; q < size; q++) {
    let crossing;
    do {
      const v = vertices[k]; crossing = ((input[q] + q * q) - (input[v] + v * v)) / (2 * (q - v));
      if (crossing > boundaries[k]) break;
      k--;
    } while (k >= 0);
    k++; vertices[k] = q; boundaries[k] = crossing; boundaries[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < size; q++) {
    while (boundaries[k + 1] < q) k++;
    const delta = q - vertices[k]; output[q] = delta * delta + input[vertices[k]];
  }
}

// 覆盖区内部的欧氏距离变换（像素单位，边界留 0.5px 余量）
export function insideDistance(coverage, width, height) {
  const size = Math.max(width, height), input = new Float64Array(size), output = new Float64Array(size);
  const vertices = new Int32Array(size), boundaries = new Float64Array(size + 1), result = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) input[x] = coverage[y * width + x] >= .5 && x && y && x < width - 1 && y < height - 1 ? 1e12 : 0;
    distanceLine(input, output, width, vertices, boundaries);
    for (let x = 0; x < width; x++) result[y * width + x] = output[x];
  }
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) input[y] = result[y * width + x];
    distanceLine(input, output, height, vertices, boundaries);
    for (let y = 0; y < height; y++) result[y * width + x] = Math.max(0, Math.sqrt(output[y]) - .5);
  }
  return result;
}


// 抗锯齿亚像素 EDT（Gustavson & Strand 2011, edtaa3）：用覆盖率 + 梯度把每个边缘像素到真实轮廓的距离估到亚像素，
// 再按 8 邻域两遍扫描传播"最近边缘像素"的偏移。阈值化 EDT 的轮廓会落在整像素上，斜边出现台阶锯齿。
function edgeDf(gx, gy, a) {
  if (gx === 0 || gy === 0) return 0.5 - a;
  const gl = Math.hypot(gx, gy); gx = Math.abs(gx / gl); gy = Math.abs(gy / gl);
  if (gx < gy) { const t = gx; gx = gy; gy = t; }
  const a1 = 0.5 * gy / gx;
  if (a < a1) return 0.5 * (gx + gy) - Math.sqrt(2 * gx * gy * a);
  if (a < 1 - a1) return (0.5 - a) * gx;
  return -0.5 * (gx + gy) + Math.sqrt(2 * gx * gy * (1 - a));
}
/** inside distance in px from the true (sub-pixel) contour of an anti-aliased coverage image */
export function insideDistanceAA(coverage, width, height) {
  const N = width * height, img = new Float32Array(N);
  // distance FROM the shape's interior TO the background: run edtaa on the background coverage (1 - c)
  for (let i = 0; i < N; i++) { const x = i % width, y = (i / width) | 0; img[i] = x && y && x < width - 1 && y < height - 1 ? 1 - coverage[i] : 1; }
  const gx = new Float32Array(N), gy = new Float32Array(N), S2 = Math.SQRT2;
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const i = y * width + x, a = img[i];
    if (!(a > 0 && a < 1)) continue;
    const g = (k) => img[k];
    let u = -g(i - width - 1) - S2 * g(i - 1) - g(i + width - 1) + g(i - width + 1) + S2 * g(i + 1) + g(i + width + 1);
    let v = -g(i - width - 1) - S2 * g(i - width) - g(i - width + 1) + g(i + width - 1) + S2 * g(i + width) + g(i + width + 1);
    const l = Math.hypot(u, v); if (l > 0) { u /= l; v /= l; }
    gx[i] = u; gy[i] = v;
  }
  const dist = new Float32Array(N), dx = new Int32Array(N), dy = new Int32Array(N), BIG = 1e6;
  for (let i = 0; i < N; i++) {
    const a = img[i];
    if (a <= 0) dist[i] = BIG;                       // shape interior, far from the contour
    else if (a < 1) dist[i] = edgeDf(gx[i], gy[i], a); // contour pixel
    else dist[i] = 0;                                  // background
  }
  const aa = (i, xc, yc, ox, oy) => {               // distance via the closest contour pixel `i - ox - oy·w`
    const c = i - ox - oy * width, a = Math.min(1, Math.max(0, img[c]));
    if (a === 0) return BIG;
    const di = Math.hypot(ox, oy);
    return di === 0 ? edgeDf(gx[c], gy[c], a) : di + edgeDf(ox, oy, a);
  };
  const test = (i, x, y, j, ox, oy) => {
    if (dist[j] >= BIG) return;
    const cx = dx[j] + ox, cy = dy[j] + oy, nd = aa(i, x, y, cx, cy);
    if (nd < dist[i] - 1e-3) { dist[i] = nd; dx[i] = cx; dy[i] = cy; }
  };
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) { const i = y * width + x; if (dist[i] > 0) { test(i, x, y, i - 1, 1, 0); test(i, x, y, i - width - 1, 1, 1); test(i, x, y, i - width, 0, 1); test(i, x, y, i - width + 1, -1, 1); } }
      for (let x = width - 2; x > 0; x--) { const i = y * width + x; if (dist[i] > 0) test(i, x, y, i + 1, -1, 0); }
    }
    for (let y = height - 2; y > 0; y--) {
      for (let x = width - 2; x > 0; x--) { const i = y * width + x; if (dist[i] > 0) { test(i, x, y, i + 1, -1, 0); test(i, x, y, i + width + 1, -1, -1); test(i, x, y, i + width, 0, -1); test(i, x, y, i + width - 1, 1, -1); } }
      for (let x = 1; x < width - 1; x++) { const i = y * width + x; if (dist[i] > 0) test(i, x, y, i - 1, 1, 0); }
    }
  }
  for (let i = 0; i < N; i++) dist[i] = dist[i] >= BIG ? 0 : Math.max(0, dist[i]);
  return dist;
}

// 覆盖 → 毫米高度场。direction 'down' 取负（压凹）；profile 'smooth' 平顶柔边 / 'bevel' 线性斜面。
export function reliefFromCoverage(coverage, width, height, pixelsPerMm, { depthMm, edgeWidthMm, direction = 'up', profile = 'smooth' }) {
  if (!(pixelsPerMm > 0) || !(depthMm >= 0) || !(edgeWidthMm > 0)) throw Error('高度场需要正采样率、非负深度和正边缘宽度');
  const distances = insideDistanceAA(coverage, width, height), values = new Float32Array(coverage.length);
  const sign = direction === 'down' ? -1 : 1;
  for (let i = 0; i < values.length; i++) {
    const t = Math.min(1, distances[i] / (edgeWidthMm * pixelsPerMm));
    const edge = profile === 'bevel' ? t : t * t * (3 - 2 * t);
    values[i] = sign * depthMm * edge * coverage[i];
  }
  return values;
}

// 毫米高度场 → 切线空间法线 RGBA（Uint8ClampedArray，可 putImageData）
export function normalsFromMillimeters(values, width, height, pixelsPerMm) {
  const output = new Uint8ClampedArray(width * height * 4);
  const sample = (x, y) => values[Math.max(0, Math.min(height - 1, y)) * width + Math.max(0, Math.min(width - 1, x))];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const dx = (sample(x + 1, y) - sample(x - 1, y)) * pixelsPerMm / 2;
    const dy = (sample(x, y + 1) - sample(x, y - 1)) * pixelsPerMm / 2;
    const length = Math.hypot(dx, dy, 1), i = (y * width + x) * 4;
    output[i] = (0.5 - dx / length * .5) * 255;
    output[i + 1] = (0.5 + dy / length * .5) * 255;
    output[i + 2] = (0.5 + 1 / length * .5) * 255; output[i + 3] = 255;
  }
  return output;
}

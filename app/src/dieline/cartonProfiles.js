// 四种管式彩盒的既有刀版轮廓。只统一来源，不将这些旧经验公式认定为核定刀模。
// q 由 geomOf 注入时保留圆弧采样点引用及 arcRuns，3D 采用相同的五段采样。
const sampleQuadratic = (p0, pc, p1) => Array.from({ length: 6 }, (_, i) => {
  const u = i / 5, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
  return [a * p0[0] + b * pc[0] + c * p1[0], a * p0[1] + b * pc[1] + c * p1[1]];
});

// Two open ends, one long glue seam. The seam-side wall is one sheet
// shorter because its folded tab sits against the inside of the bottom.
export function sleeveProfile({L,W,H,glue},t,drawer=false) {
  const band=drawer?L+2:L,g=drawer?12:glue;
  const cols=drawer?[H+2*t,W+3*t,H+3*t,W+4*t]:[H+t,W+2*t,H+2*t,W+3*t];
  return {band,cols,glue:g,tab:[[0,0],[-g,4],[-g,band-4],[0,band]]};
}

export function cartonGlueProfile(glue, bh) {
  return [[0, 0], [-glue, 5], [-glue, bh - 5], [0, bh]];
}

// 自动建议与手动值由同一入口解析，供 2D、3D 和参数面板共用；不是制造公差。
export function cartonTuckRootCutOf(s) {
  return s.parameterValues?.tuckRootCutMode==='auto'
    ? Math.min(6,Math.max(1,Math.round(s.L*.04*2)/2),Math.max(0,(s.L-8)/2))
    : s.parameterValues?.tuckRootCut??0;
}

// 插舌根部：两端为零宽短切，中间必须保留连接压痕；不生成虚构槽宽。
export function cartonTuckRootProfile(x0, x1, y, cut = 0, options = {}) {
  const back = options.tuckRootReturnCut ?? 0, sign = options.sign ?? -1;
  const cuts = cut <= 0 ? [] : back > 0
    ? [[[x0, y], [x0 + cut, y], [x0 + cut, y - sign * back]], [[x1, y], [x1 - cut, y], [x1 - cut, y - sign * back]]]
    : [[[x0, y], [x0 + cut, y]], [[x1 - cut, y], [x1, y]]];
  return { crease: [[x0 + cut, y], [x1 - cut, y]], cuts };
}

export function cartonLidProfile(x0, x1, yb, sgn, lidH, tk, q = sampleQuadratic, options = {}) {
  const y1 = yb + sgn * lidH, y2 = yb + sgn * (lidH + tk);
  const inset = options.tuckSideInset ?? 5, rise = options.tuckShoulderRise ?? 2.5;
  const a = x0, b = x1, sl = x0 + inset, sr = x1 - inset, r = options.tuckCornerRadius ?? 3.5;
  // 直角不得登记半径为0的圆弧；旧默认仍逐点沿用原q调用，保持arcRuns引用。
  if(r===0)return [[x0,yb],[a,y1],[sl,y1+sgn*rise],[sl,y2],[sr,y2],[sr,y1+sgn*rise],[b,y1],[x1,yb]].filter((p,i,all)=>!i||p.some((v,j)=>v!==all[i-1][j]));
  return [[x0, yb], [a, y1], [sl, y1 + sgn * rise], [sl, y2 - sgn * r]]
    .concat(q([sl, y2 - sgn * r], [sl, y2], [sl + r, y2], 'tr').slice(1))
    .concat([[sr - r, y2]])
    .concat(q([sr - r, y2], [sr, y2], [sr, y2 - sgn * r], 'tr').slice(1))
    .concat([[sr, y1 + sgn * rise], [b, y1], [x1, yb]]);
}

export function cartonDustProfile(x0, x1, yb, sgn, dh) {
  const w = x1 - x0, edge = Math.min(1.5, w * 0.1), shoulder = Math.min(3.5, w * 0.22), tip = Math.min(9, w * 0.35);
  return [[x0 + edge, yb], [x0 + shoulder, yb + sgn * (dh - 5)], [x0 + tip, yb + sgn * dh], [x1 - tip, yb + sgn * dh], [x1 - shoulder, yb + sgn * 5], [x1 - edge, yb]];
}

export function cartonBottomProfile(x0, x1, bh, depth, shape, L, W, gap) {
  const a = x0 + gap, b = x1 - gap, inset = Math.min(gap * 2, (b - a) * 0.12), tongueD = Math.min(8, Math.max(3, W * 0.15));
  if (shape === 'lock-third') {
    const tw = Math.min(Math.max(6, L * 0.28), Math.max(4, b - a - 6)), cx = (a + b) / 2, sy = bh + depth - tongueD;
    return [[a, bh], [a + inset, sy], [cx - tw / 2, sy], [cx - tw / 2 + 1.5, bh + depth], [cx + tw / 2 - 1.5, bh + depth], [cx + tw / 2, sy], [b - inset, sy], [b, bh]];
  }
  return [[a, bh], [a + inset, bh + depth], [b - inset, bh + depth], [b, bh]];
}

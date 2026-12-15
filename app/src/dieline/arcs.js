// 圆弧还原：真圆弧直接复用权威圆心/半径；旧 q() 圆角继续按端点切线拟合。
// 点对象在 segs 与 arcRuns 间引用共享（ovr 位移为就地修改，引用保持一致）

// 过三点的圆；退化返回 null
export function circle3(a, b, c) {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-9) return null;
  const a2 = a[0] * a[0] + a[1] * a[1], b2 = b[0] * b[0] + b[1] * b[1], c2 = c[0] * c[0] + c[1] * c[1];
  const ux = (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d;
  const uy = (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d;
  return { c: [ux, uy], r: Math.hypot(a[0] - ux, a[1] - uy) };
}

const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

// 把一条 seg 拆成导出实体序列：[{type:'line',a,b} | {type:'arc',a,c,ctr,r,cw}]
// a/c 为圆弧起终点（原坐标系），cw = 原坐标系中顺时针
export function segToEntities(g, seg) {
  const runOf = new Map();
  g.arcRuns.forEach(run => run.pts.forEach(p => { if (!runOf.has(p)) runOf.set(p, run); }));
  const out = [];
  let i = 0;
  while (i < seg.pts.length - 1) {
    const run = runOf.get(seg.pts[i]);
    if(run?.kind==='circle'){
      // 真圆弧只消耗其自身的边；弧末点到下一段的直线仍须保留（杯套两条径向边、长圆孔直边）。
      let j=i+1;while(j<seg.pts.length&&runOf.get(seg.pts[j])===run)j++;
      const pts=seg.pts.slice(i,j),previous=out.at(-1);
      if(i>0&&run.pts.includes(seg.pts[i-1])&&previous?.type==='line'&&previous.a===seg.pts[i-1]&&previous.b===seg.pts[i]){pts.unshift(previous.a);out.pop();}
      if(pts.length>1){
        const exact=run.pts.every(p=>Math.abs(Math.hypot(p[0]-run.ctr[0],p[1]-run.ctr[1])-run.r)<1e-5);
        if(exact)out.push({type:'arc',a:pts[0],c:pts.at(-1),ctr:run.ctr,r:run.r,cw:run.cw});
        else for(let k=0;k<pts.length-1;k++)out.push({type:'line',a:pts[k],b:pts[k+1]});
        i=j-1;continue;
      }
      out.push({type:'line',a:seg.pts[i],b:seg.pts[i+1]});i++;continue;
    }
    if (run) {
      let j = i;
      const pts = [];
      while (j < seg.pts.length && runOf.get(seg.pts[j]) === run) { pts.push(seg.pts[j]); j++; }
      // q() 通常省去首个重复切点，只有这种情况下才收回首条采样边。
      const omitted=pts[0]===run.pts[1] && out.at(-1)?.b===pts[0];
      const a=omitted ? out.pop().a : pts[0], c=pts.at(-1);
      // 精确圆角：过切点 a/c 作切线(a-pc)/(c-pc) 的垂线求交得圆心（pc 为模板角点）
      let cir = null;
      {
        const pc = run.pc;
        const u0 = [a[0] - pc[0], a[1] - pc[1]], l0 = Math.hypot(u0[0], u0[1]);
        const u1 = [c[0] - pc[0], c[1] - pc[1]], l1 = Math.hypot(u1[0], u1[1]);
        if (l0 > 1e-9 && l1 > 1e-9) {
          u0[0] /= l0; u0[1] /= l0; u1[0] /= l1; u1[1] /= l1;
          const det = u0[0] * u1[1] - u0[1] * u1[0];
          if (Math.abs(det) > 1e-9) {
            const bx = u0[0] * a[0] + u0[1] * a[1], by = u1[0] * c[0] + u1[1] * c[1];
            const cx = (bx * u1[1] - by * u0[1]) / det, cy = (u0[0] * by - u1[0] * bx) / det;
            cir = { c: [cx, cy], r: Math.hypot(a[0] - cx, a[1] - cy) };
          }
        }
        if (!cir) { const mid = pts[Math.floor(pts.length / 2)]; cir = circle3(a, mid, c); }
      }
      const mid = pts[Math.floor(pts.length / 2)];
      if (cir && cir.r>0.05 && cir.r<500 && Math.abs(Math.hypot(c[0]-cir.c[0],c[1]-cir.c[1])-cir.r)<1e-5)
        out.push({ type:'arc', a, c, ctr:cir.c, r:cir.r, cw:cross(a,mid,c)<0 });
      else for (let k=omitted?i-1:i; k<j-1; k++) out.push({type:'line',a:seg.pts[k],b:seg.pts[k+1]});
      // 消耗的是圆角自身的边，末切点到下一个顶点仍是刀线的一部分。
      if (j<seg.pts.length) out.push({type:'line',a:c,b:seg.pts[j]});
      i = j;
      continue;
    }
    out.push({ type: 'line', a: seg.pts[i], b: seg.pts[i + 1] });
    i++;
  }
  return out;
}

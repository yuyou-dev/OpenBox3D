export function drawDielineReference(g) {
  const canvas = document.createElement('canvas'), [x0,y0,x1,y1] = g.sbb;
  const scale = 1400 / Math.max(x1-x0, y1-y0), pad = 36;
  canvas.width = Math.ceil((x1-x0)*scale + pad*2); canvas.height = Math.ceil((y1-y0)*scale + pad*2);
  const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.translate(pad-x0*scale, pad-y0*scale); ctx.scale(scale,scale);
  for (const [i,panel] of g.panels.entries()) {
    ctx.beginPath();
    const polygon = pts => { pts.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y)); ctx.closePath(); };
    polygon(panel.pts);
    for (const hole of panel.holes || []) {
      if (Number.isFinite(hole.r)) {
        ctx.moveTo(hole.cx + hole.r, hole.cy);
        ctx.arc(hole.cx, hole.cy, hole.r, 0, Math.PI * 2);
        ctx.closePath();
      } else polygon(Array.isArray(hole) ? hole : hole.pts);
    }
    ctx.fillStyle = `hsl(${i*47%360} 35% 90%)`; ctx.fill('evenodd'); ctx.strokeStyle = '#666'; ctx.lineWidth = 1/scale; ctx.stroke();
    const xs=panel.pts.map(p=>p[0]), ys=panel.pts.map(p=>p[1]);
    ctx.fillStyle='#333'; ctx.font=`${12/scale}px sans-serif`; ctx.textAlign='center';
    ctx.fillText(panel.panelId, (Math.min(...xs)+Math.max(...xs))/2, (Math.min(...ys)+Math.max(...ys))/2);
  }
  return canvas.toDataURL('image/png');
}

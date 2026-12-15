import { createCanvas } from '@napi-rs/canvas';
import { z } from 'zod';

const length = z.number().min(-1000).max(1000);
const angle = z.number().min(-36000).max(36000);
const ink = z.string().regex(/^#[a-fA-F0-9]{6}$/);
const vector = z.strictObject({
  rx: length, ry: length, frequency: z.number().min(-100).max(100),
  phase: angle.optional(), phaseStep: angle.optional(),
  growth: z.number().min(-5).max(5).optional()
});
const stroke = z.strictObject({
  mode: z.enum(['line', 'fill', 'dots', 'area']).optional(),
  baseY:length.optional().describe('area 填色的封底局部 y，单位 mm'),
  scatterMm:z.number().min(0).max(500).optional().describe('各副本中心沿两轴的最大随机偏移，由 seed 确定'),
  colors: z.array(ink).min(1).max(16), opacity: z.number().min(0).max(1).optional(),
  width: z.number().min(.03).max(100).optional().describe('线宽，dots 为直径，单位 mm'),
  x: length.optional(), y: length.optional(), dx: length.optional(), dy: length.optional(),
  vectors: z.array(vector).max(8),
  copies: z.number().int().min(1).max(360).optional(),
  stepX: length.optional(), stepY: length.optional(), turn: angle.optional(),
  scaleStep: z.number().min(-1).max(2).optional(),
  steps: z.number().int().min(1).max(8192).optional()
});
export const patternSchema = z.strictObject({
  version:z.literal(1).optional(),seed:z.number().int().min(0).max(4294967295).optional(),
  phase:angle.optional().describe('整体谐波相位偏移，度'),
  domain:z.array(z.number().min(-100).max(100)).length(2).optional().describe('连续母版的取样起迄，默认 [0,1]。系列可逐幅取三分之一'),
  w: z.number().min(1).max(500), h: z.number().min(1).max(500),
  dpi: z.number().int().min(72).max(600).optional(),
  paths: z.array(stroke).min(1).max(32)
});

const rad = Math.PI / 180;
export function renderPattern(input) {
  const {w,h,dpi=450,paths,seed=0,phase=0,domain:[start,end]=[0,1]}=patternSchema.parse(input);
  if(start===end) throw Error('domain 需要不同的起止值');
  let state=seed;
  const scatter=amount=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return (state/2147483648-1)*amount;
  };
  const width = Math.ceil(w*dpi/25.4), height = Math.ceil(h*dpi/25.4);
  if (width*height > 8_000_000) throw Error('图案超过 800 万像素，请降低 dpi 或缩小画幅');
  const points = paths.reduce((sum,p) => sum + (p.copies ?? 1)*((p.steps ?? 720)+1), 0);
  if (points > 160000) throw Error('图案超过 16 万采样点，请减少 steps 或 copies');
  const canvas = createCanvas(width, height), ctx = canvas.getContext('2d');
  ctx.scale(width/w, height/h);
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const p of paths) {
    const { x=w/2, y=h/2, dx=0, dy=0, stepX=0, stepY=0, turn=0, scaleStep=0,
      copies=1, steps=720, mode='line', colors, opacity=1, width:pen=.25 } = p;
    if (mode==='area' && p.baseY==null) throw Error('area 模式需要 baseY 封底位置');
    ctx.globalAlpha = opacity;
    ctx.lineWidth = pen;
    for (let i=0;i<copies;i++) {
      const scale = 1 + scaleStep*i;
      if (scale <= 0 || scale > 20) throw Error('每个副本的 1 + scaleStep × i 须在 (0,20] 内');
      ctx.save();
      ctx.translate(x+i*stepX, y+i*stepY);
      if(p.scatterMm)ctx.translate(scatter(p.scatterMm),scatter(p.scatterMm));
      ctx.rotate(i*turn*rad);
      ctx.fillStyle = ctx.strokeStyle = colors[i%colors.length];
      ctx.beginPath();
      let x0,x1;
      for (let j=0;j<=steps;j++) {
        const t=j/steps, sample=start+(end-start)*t;
        let u = t*dx, v = t*dy;
        for (const term of p.vectors) {
          const a = 2*Math.PI*sample*term.frequency + rad*(phase+(term.phase??0)+i*(term.phaseStep??0));
          const r = 1 + sample*(term.growth??0);
          u += term.rx*r*Math.cos(a);
          v += term.ry*r*Math.sin(a);
        }
        u *= scale; v *= scale;
        if(j===0)x0=u;
        x1=u;
        if (mode === 'dots') {
          ctx.moveTo(u+pen/2,v);
          ctx.arc(u,v,pen/2,0,2*Math.PI);
        } else if (j === 0) ctx.moveTo(u,v);
        else ctx.lineTo(u,v);
      }
      if (mode==='area') {
        ctx.lineTo(x1,p.baseY*scale);
        ctx.lineTo(x0,p.baseY*scale);
      }
      if (mode === 'line') ctx.stroke();
      else ctx.fill();
      ctx.restore();
    }
  }
  return canvas.toBuffer('image/png');
}

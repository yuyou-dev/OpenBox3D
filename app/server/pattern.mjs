import { createCanvas } from '@napi-rs/canvas';
import { z } from 'zod';

export const waveRecipe = z.strictObject({
  type: z.literal('waves').default('waves'),
  lines: z.number().int().min(1).max(140).default(28),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).default('#135746'),
  strokeMm: z.number().min(0.05).max(4).default(0.17),
  wavelengthMm: z.number().min(2).max(800).default(53),
  amplitudeMm: z.number().min(0).max(100).default(3),
  phase: z.number().min(-360).max(360).default(0)
});

// One continuous field across the whole layer. Panel edges do not restart phase.
export function waveImage(w, h, recipe = {}) {
  const pattern = waveRecipe.parse(recipe);
  const { lines, color, strokeMm, wavelengthMm, amplitudeMm, phase } = pattern;
  if (![w, h].every(mm => Number.isFinite(mm) && mm > 0 && mm <= 800) ||
    2 * amplitudeMm + strokeMm > h) throw Error('Wave amplitude exceeds the image frame');
  const scale = 300 / 25.4;
  const imgW = Math.ceil(w * scale), imgH = Math.ceil(h * scale);
  if (imgW * imgH > 16_000_000) throw Error('Wave image exceeds 16 MP at 300 dpi');
  const canvas = createCanvas(imgW, imgH);
  const ctx = canvas.getContext('2d');
  ctx.scale(imgW / w, imgH / h);
  ctx.strokeStyle = color;
  ctx.lineWidth = strokeMm;
  for (let i = 0; i < lines; i++) {
    const t = lines > 1 ? i / (lines - 1) : 0.5;
    const base = amplitudeMm + strokeMm / 2 + (h - 2 * amplitudeMm - strokeMm) * t;
    ctx.beginPath();
    for (let x = -strokeMm; x < w + strokeMm + 0.1; x += 0.1) {
      const a = 2 * Math.PI * (x / wavelengthMm + phase / 360);
      const y = base + amplitudeMm * (0.68 * Math.sin(a + t * 1.5) +
        0.22 * Math.sin(2 * a - t * 2.2) + 0.1 * Math.sin(a * 3 + t));
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  return { imgSrc:canvas.toDataURL('image/png'), imgW, imgH, pxw:imgW, pattern };
}

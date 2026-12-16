import { foilSurface, foilNormal } from '../../vendor/card-observation/1.0.0/foil-surface.mjs';
import { drawLayer } from '../design/layers.js';
import { clipPtsOf } from '../design/containers.js';
import { isOrdinaryInk } from '../design/artworkStatus.js';

// Optical foil detail only; keep manufacturing masks and millimetre heights intact.
export function applyFoilSurface({ normalPaper, normalFull, roughC, W, H, S, ox, oy, layers, panels, ordered, enabled, underlay }) {
  if (!enabled.foil || !layers.some(l => l.finish === 'foil' || l.finish === 'silver')) return;
  const coverage = document.createElement('canvas'); coverage.width = W; coverage.height = H;
  const cg = coverage.getContext('2d'); cg.translate(-ox * S, -oy * S);
  for (const layer of layers) {
    const foil = layer.finish === 'foil' || layer.finish === 'silver';
    const ink = underlay && isOrdinaryInk(layer);
    const covers = ordered && ['holo', 'flock', 'sanding', 'gloss', 'luminous', 'thermal'].includes(layer.finish) && enabled[layer.finish];
    if (!foil && !covers && !ink) continue;
    cg.globalCompositeOperation = foil ? 'source-over' : 'destination-out';
    drawLayer(cg, layer, S, ink ? undefined : '#fff', clipPtsOf(panels, layer));
  }
  const alpha = cg.getImageData(0, 0, W, H).data;
  const normals = [...new Set([normalPaper, normalFull])].map(c => ({ g: c.getContext('2d'), d: c.getContext('2d').getImageData(0, 0, W, H) }));
  const rg = roughC.getContext('2d'), rough = rg.getImageData(0, 0, W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, a = alpha[i + 3] / 255;
    if (!a) continue;
    const surface = foilSurface(x / S + ox, y / S + oy, S);
    for (const { d } of normals) {
      const n = foilNormal(d.data[i] / 127.5 - 1, d.data[i + 1] / 127.5 - 1, d.data[i + 2] / 127.5 - 1, surface, a);
      for (let k = 0; k < 3; k++) d.data[i + k] = (n[k] * .5 + .5) * 255;
    }
    const factor = 1 + .12 * surface.variation * a;
    for (let k = 0; k < 3; k++) rough.data[i+k] *= factor;
  }
  for (const { g, d } of normals) g.putImageData(d, 0, 0);
  rg.putImageData(rough, 0, 0);
}

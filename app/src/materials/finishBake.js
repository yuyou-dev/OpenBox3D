import { drawLayer } from '../design/layers.js';
import { clipPtsOf } from '../design/containers.js';
import { isOrdinaryInk } from '../design/artworkStatus.js';

// 白墨底上的胶印彩墨取涂布白卡的柔和半光（与 white-card 同为 0.48），
// 高光比光铜 0.34 宽、比哑粉 0.55 窄。仅为外观参照，覆膜系数另乘一次。
export function inkRoughness(filmFactor, relative) {
  const r = Math.round(255 * Math.max(.12, Math.min(1, .48 * filmFactor)));
  // 旧相对图的纸和箔是灰色，B 留给它们，G-B 单独携带墨面绝对粗糙度。
  return `rgb(${r},${r},${relative ? 0 : r})`;
}

// 同一张透明彩图提供颜色和覆盖。源图裁片、字形抗锯齿、排版内部 alpha
// 和图层 opacity 已在 drawLayer 中生效，不再用工艺 fill 重新取样。
function inkPainter(channels, paint, canvas, {film, filmFactor, noise, footprint, relativeInk}) {
  const art = canvas(), ctx = art.getContext('2d');
  const rough = inkRoughness(filmFactor, relativeInk);
  // 遮住纸基和下层箔的虹彩，保留表面镭射膜的强度与膜厚。
  const filmMap = film.iridescence && canvas();
  if (filmMap) {
    const g = filmMap.getContext('2d');
    g.fillStyle = `rgb(${Math.round(film.iridescence * 255)},255,0)`;
    g.fillRect(0, 0, art.width, art.height);
    g.globalCompositeOperation = 'multiply';
    g.drawImage(noise, 0, 0);
  }
  const tint = color => {
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, art.width, art.height);
  };
  return layers => {
    // 换一组墨时用透明色清空，保留延迟绘图后端尚未读取的上一组快照。
    tint('transparent');
    ctx.globalCompositeOperation = 'source-over';
    for (const layer of layers) paint(art, layer);
    footprint?.getContext('2d').drawImage(art, 0, 0);
    channels.colorC.getContext('2d').drawImage(art, 0, 0);
    tint(rough);
    channels.roughC.getContext('2d').drawImage(art, 0, 0);
    if (filmMap) ctx.drawImage(filmMap, 0, 0);
    else tint('#00ff00');
    channels.metalC.getContext('2d').drawImage(art, 0, 0);
  };
}

// 每个工艺只写自己拥有的通道；颜色/金属/粗糙度共用图层顺序。
export function paintOrderedFinishes(channels, { layers, panels, S, ox, oy, defaults, roughnessFactor, holoNoiseG, enabled, inkFilm, footprint, relativeInk }) {
  const W = channels.colorC.width, H = channels.colorC.height;
  const canvas = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  function paint(target, layer, color) {
    if (!target) return; // Ink-only refresh keeps the other channels.
    const g = target.getContext('2d'); g.save(); g.translate(-ox * S, -oy * S);
    drawLayer(g, layer, S, color, clipPtsOf(panels, layer)); g.restore();
  }
  function masked(target, source, mask) {
    const g = source.getContext('2d'); g.globalCompositeOperation = 'destination-in'; g.drawImage(mask, 0, 0);
    target.getContext('2d').drawImage(source, 0, 0);
  }
  const gray = (value, factor = 1) => { const v = Math.round(Math.round(Math.max(0, Math.min(1, value)) * 255) * factor); return `rgb(${v},${v},${v})`; };
  const paintInk = inkFilm && inkPainter(channels, paint, canvas, {
    film: inkFilm, filmFactor: defaults.filmRoughnessFactor3d, noise: holoNoiseG, footprint, relativeInk
  });
  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];
    const finish = layer.finish || 'none';
    if (isOrdinaryInk(layer)) {
      if (paintInk) {
        const start = i;
        while (i + 1 < layers.length && isOrdinaryInk(layers[i + 1])) i++;
        paintInk(layers.slice(start, i + 1));
      } else paint(channels.colorC, layer);
      continue;
    }
    if (finish === 'emboss' || !enabled[finish]) continue;
    const p = { ...defaults, ...layer.finishMaterial?.parameters };
    // 旧全局粗糙度继承纸面系数；显式局部实例使用绝对参数。
    const factor = layer.finishMaterial ? 1 : roughnessFactor;
    if (finish === 'foil' || finish === 'silver') {
      paint(channels.colorC, layer, finish === 'foil' ? p.foilColor3d : p.silverColor3d);
      paint(channels.roughC, layer, gray(p.foilRoughness3d, factor));
      paint(channels.metalC, layer, `rgb(${Math.round(p.iridescence3d * 255)},255,${Math.round(p.foilMetalness3d * 255)})`);
    } else if (finish === 'uv') {
      paint(channels.ccC, layer, gray(p.uvClearcoat3d));
      paint(channels.ccRC, layer, gray(p.uvRoughness3d));
    } else if (finish === 'gloss') {
      paint(channels.roughC, layer, gray(p.glossRoughness3d, factor));
    } else if (finish === 'sanding') {
      paint(channels.roughC, layer, gray(p.sandRoughness3d));
    } else if (finish === 'flock') {
      paint(channels.colorC, layer, p.flockColor3d);
      paint(channels.roughC, layer, gray(.95));
      paint(channels.metalC, layer, '#000000');
      paint(channels.ccC, layer, '#000000');
      if (channels.sheenC) paint(channels.sheenC, layer, scaledEmission(p.flockColor3d, p.flockSheen3d));
    } else if (finish === 'luminous') {
      paint(channels.colorC, layer, p.lumColor3d);
      paint(channels.emissiveC, layer, scaledEmission(p.lumColor3d, p.lumStrength3d / 4));
    } else if (finish === 'thermal') {
      paint(channels.colorC, layer, thermalColor(p));
    } else if (finish === 'holo') {
      const mask = canvas(); paint(mask, layer, '#fff');
      const color = canvas(), g = color.getContext('2d');
      g.fillStyle = p.holoColor3d; g.fillRect(0, 0, W, H);
      if (p.holoRainbow3d > 0) {
        const gradient = g.createLinearGradient(0, 0, W, H);
        const colors = layer.finishMaterial ? ['#ff5f6d','#f7f95c','#5cf28a','#5cc8f7','#7a6df7','#ff5f9e'] : ['#ff5f6d','#ffb35c','#f7f95c','#5cf28a','#5cc8f7','#7a6df7','#c95cf2','#ff5f9e'];
        const cycles = layer.finishMaterial ? 1 : 3;
        for (let k = 0; k < cycles; k++) colors.forEach((c, i) => gradient.addColorStop((k + i / (colors.length - 1)) / cycles, c));
        g.globalAlpha = p.holoRainbow3d; g.fillStyle = gradient; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
      }
      // 底色与彩虹先合为不透明材料，再应用一次实际工艺覆盖。
      masked(channels.colorC, color, mask);
      if (!channels.metalC) continue;
      const metal = canvas(), m = metal.getContext('2d');
      m.fillStyle = `rgb(${Math.round(p.holoStrength3d * 255)},255,${Math.round(p.holoMetalness3d * 255)})`; m.fillRect(0, 0, W, H);
      m.globalCompositeOperation = 'multiply'; m.drawImage(holoNoiseG, 0, 0);
      masked(channels.metalC, metal, mask);
      paint(channels.roughC, layer, gray(p.holoRoughness3d, factor));
    }
  }
}

export function makeChannelsAbsolute(channels, roughness, metalness, relativeInk = false) {
  for (const [canvas, factor] of [[channels.roughC, roughness], [channels.metalC, metalness]]) {
    if (factor === 1 && !(relativeInk && canvas === channels.roughC)) continue;
    const g = canvas.getContext('2d'), pixels = g.getImageData(0, 0, canvas.width, canvas.height);
    const data = pixels.data;
    if (canvas === channels.metalC) {
      for (let i = 2; i < data.length; i += 4) data[i] *= factor;
    } else if (relativeInk) {
      for (let i = 0; i < data.length; i += 4) {
        data[i] = data[i+1] = data[i+2] = data[i+2] * factor + (data[i+1] - data[i+2]);
      }
    } else {
      for (let i = 0; i < data.length; i += 4) {
        data[i] *= factor; data[i+1] *= factor; data[i+2] *= factor;
      }
    }
    g.putImageData(pixels, 0, 0);
  }
}

// Color space conversion keeps each luminous layer's intensity independent in one emissive atlas.
export function scaledEmission(hex, strength) {
  const linear = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  const srgb = v => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055;
  return '#' + [1, 3, 5].map(i => Math.round(srgb(linear(parseInt(hex.slice(i, i + 2), 16) / 255) * strength) * 255).toString(16).padStart(2, '0')).join('');
}
export function thermalColor(p) {
  return '#' + [1, 3, 5].map(i => Math.round(parseInt(p.thermColdColor3d.slice(i, i + 2), 16) * (1 - p.thermState3d) + parseInt(p.thermHotColor3d.slice(i, i + 2), 16) * p.thermState3d).toString(16).padStart(2, '0')).join('');
}

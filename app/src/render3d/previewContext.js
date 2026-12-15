// 图集按实际面、几何参数和图稿失效，开盖或翻动不需要重画整张贴图。
import { materialToStorePatch } from '../materials/presets.js';
import { geomOf } from '../dieline/geom.js';
import { splitPreview } from '../dieline/previewParameters.js';
const jsonCache = new WeakMap();
function cachedJson(value, select = v => v) {
  if (!value || typeof value !== 'object') return JSON.stringify(value);
  if (!jsonCache.has(value)) jsonCache.set(value, JSON.stringify(select(value)));
  return jsonCache.get(value);
}
const layerCache = new WeakMap();
function layerKeys(layers) {
  if (!layerCache.has(layers)) {
    const views = layers.map(l => ({ k: l.kind, layout: l.layout, material: l.finishMaterial, maskMode: l.maskMode, scope: l.scope, pid: l.panelId, x: l.x, y: l.y, w: l.w, h: l.h, c: l.content, f: l.font, s: l.size, sx: l.scaleX, sy: l.scaleY, wt: l.weight, col: l.color, fin: l.finish, edir: l.embDir, r: l.rot, o: l.opacity, v: l.visible, cw: l.crop, px: l.pxw, im: l.imgSrc || '', decoded: !!l.img }));
    const finishes = views.filter(l => l.material || l.fin && l.fin !== 'none');
    layerCache.set(layers, { artwork: JSON.stringify(views), finishes: JSON.stringify(finishes) });
  }
  return layerCache.get(layers);
}
export function boxPreviewContextOf(s, m) {
  const g = geomOf(s, m.t);
  const { artwork, finishes } = layerKeys(s.layers || []);
  const { materialSources, panels, ...scalar } = {
    material: materialToStorePatch(s), materialSources: cachedJson(s.materialSources),
    panels: cachedJson(g.panels, panels => panels.map(p => [p.panelId, p.pts, p.holes])),
    parameterValues: splitPreview(s.tpl, s.parameterValues).geometry,
    paper: s.paper3d, grain: [s.grainStrength, s.grainScale], fx: s.fx, glossR: s.glossRoughness3d, ed: s.embDepth, es: s.embSharpness3d, edir: s.embDir, eb: s.embBoost, bleed: s.bleed,
    iridescence: s.iridescence3d, holoStrength: s.holoStrength3d, fc: s.foilColor3d, sc: s.silverColor3d, hc: s.holoColor3d, rbw: s.holoRainbow3d, pt: s.paperTint3d
  };
  const { filmClearcoat3d, filmClearcoatRoughness3d, uvClearcoat3d, uvRoughness3d, ...material } = scalar.material;
  const base = [JSON.stringify({ ...scalar, material }), materialSources, panels].join("\n");
  const coat = JSON.stringify([filmClearcoat3d, filmClearcoatRoughness3d, uvClearcoat3d, uvRoughness3d]);
  const atlasKey = base + '\n' + artwork;
  const surfaceKey = base + '\n' + coat + '\n' + finishes;
  return { g, bakeKey: atlasKey + '\n' + coat, atlasKey, surfaceKey, sbbKey: g.sbb.join(',') };
}

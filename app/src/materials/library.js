import { assertRenderProfile } from './renderProfile.js';
import { resolvePaper, resolveFilm, paperPreset, filmPreset } from './substrates.js';
import { materialMetadata, materialSupportReport } from './release.js';
import { assertLayerFields } from '../design/layerParameters.js';
import { isOrdinaryInk } from '../design/artworkStatus.js';
import { allocateLayerIds } from '../design/identity.js';
import { synchronizeFinishLinks } from './links.js';
import { finishCoverageWarning, grayHeightOf, GRAY_HEIGHT_WARNING, inkUnderlayWarning } from './inspectionContract.js';
import { MATERIAL_CATEGORIES, MATERIAL_FIELDS, DEFAULT_MATERIAL, pickParameters, assertMaterialParameters } from './parameters.js';
import { MATERIAL_PRESETS, normalizeMaterial } from './presets.js';
import { PAPER_PRESETS, FILM_PRESETS, FINISHES, paperPatch, filmPatch, finishEffects, firstFinishArtwork } from './catalog.js';

export const LIBRARY_SCHEMA = 'box3d-material-definition';
export function validateDefinition(value) {
  if (!value || value.schema !== LIBRARY_SCHEMA || value.schemaVersion !== 1) throw Error('不支持的材质定义版本');
  if (typeof value.id !== 'string' || !/^[\w-]{1,100}$/.test(value.id)) throw Error('材质 id 无效');
  if (!Number.isSafeInteger(value.revision) || value.revision < 1) throw Error('材质 revision 需要正整数');
  if (typeof value.name !== 'string' || !value.name.trim() || value.name.length > 100) throw Error('材质名称需要 1–100 字符');
  if (!MATERIAL_CATEGORIES.includes(value.category)) throw Error('材质 category 无效');
  assertMaterialParameters(value.parameters, value.category);
  return value;
}
export function definitionOf({ id, name, category, parameters = {}, description = '', revision = 1, ...metadata }) {
  assertMaterialParameters(parameters, category);
  const defaults = category === 'paper' ? { ...DEFAULT_MATERIAL, ...paperPatch(parameters.paper3d || DEFAULT_MATERIAL.paper3d) }
    : category === 'film' ? { ...DEFAULT_MATERIAL, ...filmPatch(parameters.film3d || DEFAULT_MATERIAL.film3d) }
    : category === 'composite' ? { ...DEFAULT_MATERIAL, ...paperPatch(parameters.paper3d || DEFAULT_MATERIAL.paper3d), ...filmPatch(parameters.film3d || DEFAULT_MATERIAL.film3d) } : DEFAULT_MATERIAL;
  return validateDefinition({ ...materialMetadata(metadata), schema: LIBRARY_SCHEMA, schemaVersion: 1, id, revision, name: name.trim(), category,
    description: String(description).slice(0, 1000), parameters: { ...pickParameters(defaults, category), ...parameters } });
}
// Editing a base substrate creates a new appearance; supplier specifications no longer apply.
export function editMaterialDefinition(definition, parameters = {}) {
  const next = structuredClone(definition);
  next.parameters = { ...next.parameters, ...parameters };
  const changed = ['paper', 'film'].filter(c => parameters[c + '3d'] !== undefined && parameters[c + '3d'] !== definition.parameters[c + '3d']);
  if (Object.entries(parameters).some(([key, value]) => value !== definition.parameters[key])) {
    if (next.provider) next.derivedFrom = { provider: next.provider, id: next.id, revision: next.revision, digest: next.digest, release: next.release };
    for (const key of ['provider', 'providerVersion', 'providerInfo', 'release', 'digest', 'entrySnapshot', 'evidence']) delete next[key];
    if (next.processRequirements) next.processRequirements.productionStatus = 'unverified';
  }
  if (changed.length) {
    for (const key of ['physicalReference', 'processRequirements', 'deliveryProfiles']) delete next[key];
    if (definition.provider) next.description = '';
    if (next.renderProfile) for (const category of changed) next.renderProfile[category] = structuredClone(category === 'paper' ? paperPreset(parameters.paper3d) : filmPreset(parameters.film3d));
  }
  return next;
}
export function captureMaterialDefinition(state, { id, name, category }) {
  const layer = state.layers.find(l => l.id === state.sel);
  const local = !['paper', 'film', 'composite', 'rope'].includes(category);
  const values = local && layer ? resolveFinishMaterial(state, layer) : normalizeMaterial(state);
  const original = local ? layer?.finishMaterial?.source : state.materialSources?.[category];
  const metadata = materialMetadata(original ? editMaterialDefinition({ ...original, parameters: original.snapshot }, pickParameters(values, category)) : {});
  if (original) metadata.derivedFrom = { id: original.id, revision: original.revision, ...(original.provider ? { provider: original.provider, digest: original.digest, release: original.release } : {}) };
  if (category === 'composite' && !original && Object.keys(state.materialSources || {}).length) metadata.derivedFrom = { sources: Object.values(state.materialSources).map(({ id, revision, provider, digest }) => ({ id, revision, ...(provider ? { provider, digest } : {}) })) };
  for (const key of ['provider', 'providerVersion', 'providerInfo', 'release', 'digest', 'entrySnapshot']) delete metadata[key];
  if (!local && category !== 'rope') metadata.renderProfile = { schema: 'box3d-material-render-profile', schemaVersion: 1,
    ...(category !== 'film' ? { paper: structuredClone(resolvePaper(state.paper3d, state.materialSources)) } : {}),
    ...(category !== 'paper' ? { film: structuredClone(resolveFilm(state.film3d, state.materialSources)) } : {}) };
  return definitionOf({ id, name, category, parameters: pickParameters(values, category), ...metadata });
}
export const BUILTIN_MATERIALS = [
  ...PAPER_PRESETS.map(p => definitionOf({ id: `paper-${p.id}`, name: p.name, category: 'paper', parameters: paperPatch(p.id) })),
  ...FILM_PRESETS.map(p => definitionOf({ id: `film-${p.id}`, name: p.name, category: 'film', parameters: filmPatch(p.id) })),
  ...MATERIAL_PRESETS.map(p => definitionOf({ id: p.id, name: p.name, category: 'composite', parameters: pickParameters(normalizeMaterial(p), 'composite') })),
  ...FINISHES.filter(p => !['none', 'emboss-down'].includes(p.id)).map(p => definitionOf({ id: `finish-${p.id}`, name: p.id === 'emboss-up' ? '柔边击凸 / 击凹' : p.name,
    category: p.finish || p.id, description: p.note, parameters: p.finish === 'emboss' ? { embModel3d: 'heightfield' } : {} }))
].map(p => ({ ...p, builtin: true }));

export function materialSource(definition) {
  validateDefinition(definition);
  return { id: definition.id, revision: definition.revision, name: definition.name, category: definition.category,
    snapshot: structuredClone(definition.parameters), definitionSnapshot: structuredClone(definition), ...materialMetadata(definition) };
}
export function assertMaterialSource(source) {
  if (!source || !source.snapshot) throw Error('材质来源需要快照');
  validateDefinition({ ...source, schema: LIBRARY_SCHEMA, schemaVersion: 1, parameters: source.snapshot });
}
export function resolveFinishMaterial(state, layer) {
  return { ...normalizeMaterial(state), ...(layer.finishMaterial?.parameters || {}) };
}

// 替换工艺图像时清除旧解码缓存和旧裁片；位置关联由调用方保留。
function withCoverageImage(layer, coverageImage) {
  const { img, crop, maskMode, layout, pattern, ...rest } = layer;
  return { ...rest, kind: 'image', ...coverageImage };
}

// 唯一材质编辑入口：由 UI 和 Agent 共用；只返回增量，不写共享库。
export function materialEditPatch(state, { target, category, definition, parameters = {}, direction, mode = 'replace', coverageImage }, reservedLayers) {
  assertMaterialParameters(parameters, category);
  if (definition) {
    validateDefinition(definition);
    definition = editMaterialDefinition(definition, parameters);
    assertRenderProfile(definition.renderProfile, definition.parameters);
    if (definition.category !== category) throw Error('材质定义与目标类别不一致');
  }
  if (coverageImage) {
    if (mode !== 'overlay') throw Error('coverageImage 仅用于 overlay 独立遮罩');
    assertLayerFields(coverageImage);
    if (!coverageImage.imgSrc || !coverageImage.imgW || !coverageImage.imgH) throw Error('独立遮罩需要导入返回的 imgSrc / imgW / imgH');
    if (Object.keys(coverageImage).some(k => !['imgSrc','imgW','imgH','pxw','crop','maskMode'].includes(k))) throw Error('独立遮罩只接受图像、裁片和覆盖模式；位置跟随源图稿');
  }
  const values = { ...(definition && ['paper', 'film'].includes(category) ? pickParameters(DEFAULT_MATERIAL, category) : {}), ...(definition?.parameters || {}), ...parameters };
  if (category === 'emboss' && direction === undefined) direction = definition?.processRequirements?.embDir;
  if (!['replace','overlay'].includes(mode)) throw Error('材质 mode 需要 replace / overlay');
  if ((mode === 'overlay' || coverageImage) && target?.scope !== 'layers') throw Error('叠加工艺需要指定图层');
  if (!target || !['surface', 'finish-default', 'layers', 'accessory'].includes(target.scope)) throw Error('材质 target.scope 需要 surface / finish-default / layers / accessory');
  if ((category === 'rope') !== (target.scope === 'accessory')) throw Error('提绳材质必须使用 accessory 目标，不能作为纸面或图层工艺');
  if (target.scope !== 'layers') {
    if (target.scope === 'surface' && !['paper', 'film', 'composite'].includes(category)) throw Error('局部工艺需要 layers 或 finish-default 目标');
    if (target.scope === 'finish-default' && ['paper', 'film', 'composite'].includes(category)) throw Error('表面材质需要 surface 目标');
    if (category === 'emboss' && values.embHeightSource3d === 'luminance' && state.layers.some(l => l.finish === 'emboss' && l.kind !== 'image' && !l.finishMaterial?.parameters?.embHeightSource3d)) throw Error('工程中存在文字/矩形压纹；请对图片工艺单独设置灰度高度');
    const patch = { ...values };
    if (category === 'emboss' && values.embHeightSource3d === 'luminance') {
      patch.layers = state.layers.map(layer => {
        const source = layer.finishMaterial?.parameters?.embHeightSource3d;
        return layer.finish === 'emboss' && layer.kind === 'image' && (!source || source === 'luminance')
          ? { ...layer, maskMode: 'alpha' } : layer;
      });
    }
    if (definition) {
      patch.materialSources = { ...state.materialSources, [category]: materialSource(definition) };
      if (category === 'composite') { delete patch.materialSources.paper; delete patch.materialSources.film; }
    }
    return patch;
  }
  if (['paper', 'film', 'composite'].includes(category)) throw Error('纸张、覆膜、复合预设目前仅支持整体表面');
  if (!Array.isArray(target.layerIds) || !target.layerIds.length) throw Error('局部材质需要非空 layerIds');
  for (const [key, value] of Object.entries(values)) {
    if (MATERIAL_FIELDS[key].scope !== 'finish-default') continue;
    if (category === 'emboss' && values.embModel3d === 'heightfield') { delete values[key]; continue; }
    if (!definition || value !== (state[key] ?? DEFAULT_MATERIAL[key])) throw Error(`${key}: 当前仅支持工程默认范围，不能局部覆盖`);
    delete values[key];
  }
  if (category === 'emboss') {
    if (values.embModel3d === 'legacy') throw Error('局部压纹参数使用高度场模型；旧模型在工程默认范围调节');
    values.embModel3d = 'heightfield';
  }
  if (direction !== undefined && (category !== 'emboss' || !['up', 'down'].includes(direction))) throw Error('direction 仅用于击凸/击凹：up / down');
  for (const id of target.layerIds) {
    const layer = state.layers.find(l => l.id === id);
    if (!layer) throw Error(`目标图层不存在：${id}`);
    if (category === 'emboss' && (values.embHeightSource3d || state.embHeightSource3d) === 'luminance' && layer.kind !== 'image' && !coverageImage) throw Error(`图层 ${id}：灰度高度需要图片；文字或矩形使用轮廓剖面`);
    if (layer.locked) throw Error(`目标图层已锁定：${id}`);
  }
  let layers = state.layers, ids = target.layerIds, seq = state.seq;
  if (mode === 'overlay') {
    layers = [...layers]; ids = [];
    for (const sourceId of target.layerIds) {
      const index = layers.findIndex(l => l.id === sourceId);
      const source = layers[index];
      if (coverageImage && source.kind === 'text') throw Error('文字工艺请复用文字轮廓；独立图片遮罩须关联有明确宽高的图片或矩形');
      if (source.finishLink) throw Error('叠加工艺请选原始图稿，不选关联工艺层');
      let effect = layers.find(l => l.finishLink?.sourceLayerId === sourceId && l.finish === category);
      if (effect?.locked) throw Error(`目标关联工艺已锁定：${effect.id}`);
      if (effect && coverageImage) {
        const replacement = { ...withCoverageImage(effect, coverageImage), finishLink: { sourceLayerId: sourceId, mode: 'placement' } };
        layers[layers.indexOf(effect)] = replacement; effect = replacement;
      }
      if (!effect) {
        if (!coverageImage) layers[index] = firstFinishArtwork(state, source, category, values.embHeightSource3d);
        const allocated = allocateLayerIds({ layers: reservedLayers ? layers.concat(reservedLayers) : layers, seq }); seq = allocated.seq;
        const { finishMaterial, finishLink, locked, name, ...copy } = layers[index];
        effect = { ...copy, id: allocated.ids[0],
          finish: category, opacity: 1, finishLink: { sourceLayerId: sourceId, mode: coverageImage ? 'placement' : 'artwork' } };
        // 未命名的文字随原稿显示，避免把首次文案存成永久名称。
        if (source.kind !== 'text' || name) effect.name = `${name || source.content || '图稿'} · 关联版`.slice(0,32);
        if (coverageImage) effect = withCoverageImage(effect, coverageImage);
        layers.push(effect);
      }
      ids.push(effect.id);
    }
  }
  return { ...finishEffects(state, category), ...(seq != null ? { seq } : {}), layers: synchronizeFinishLinks(layers.map(layer => {
    if (!ids.includes(layer.id)) return layer;
    const previous = layer.finish === category ? layer.finishMaterial : null;
    const parameters = { ...(definition ? {} : previous?.parameters || {}), ...values };
    if (mode === 'replace') layer = firstFinishArtwork(state, layer, category, parameters.embHeightSource3d);
    return { ...layer, finish: category, ...(category === 'emboss' && (parameters.embHeightSource3d || state.embHeightSource3d) === 'luminance' ? { maskMode: 'alpha' } : {}), ...(direction ? { embDir: direction } : {}), finishMaterial: { schemaVersion: 1,
      parameters,
      ...(definition ? { source: materialSource(definition) } : previous?.source ? { source: previous.source } : {}) } };
  }), state) };
}
export function inspectMaterials(state, imagesById) {
  const sources = Object.values(state.materialSources || {});
  if (!sources.length) sources.push({ id: `surface-${state.paper3d || DEFAULT_MATERIAL.paper3d}`, revision: 1, category: 'paper' });
  const finishes = state.layers.filter(l => !isOrdinaryInk(l));
  for (const layer of finishes) sources.push(layer.finishMaterial?.source || { id: `layer-${layer.id}`, revision: 1, category: layer.finish });
  const reports = sources.map(materialSupportReport);
  const warnings = reports.flatMap(r => r.warnings.map(w => ({ ...w, materialIdentity: r.identity })));
  const underlay = inkUnderlayWarning(state.paper3d, state.materialSources, state.layers);
  if (underlay) warnings.push(underlay);
  const layers = finishes.map(l => {
    const issue = finishCoverageWarning(l, state, imagesById?.get(l.id));
    if (issue) warnings.push(issue);
    return { id: l.id, name: l.name || l.content, finish: l.finish,
      parameters: MATERIAL_CATEGORIES.includes(l.finish) ? pickParameters(resolveFinishMaterial(state, l), l.finish) : null, source: l.finishMaterial?.source || null,
      visible: l.visible !== false, previewEnabled: state.fx?.[{ silver: 'foil', uv: 'suv', emboss: 'emb' }[l.finish] || l.finish] !== false,
      coverageMode: l.kind === 'image' ? l.maskMode || 'luminance-alpha' : l.kind === 'layout' ? l.maskMode || 'alpha' : 'outline',
      warnings: grayHeightOf(l, state) && l.maskMode !== 'alpha' ? [GRAY_HEIGHT_WARNING] : issue ? [issue] : [],
      direction: l.finish === 'emboss' ? l.embDir || state.embDir || 'up' : undefined };
  });
  return { effective: normalizeMaterial(state), sources: state.materialSources || {}, layers,
    report: { software: 'supported', exportAllowed: true, materials: reports, warnings } };
}

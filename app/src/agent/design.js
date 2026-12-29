import { assortmentOf, featuredSummary, sleeveFitOf, recommendStyles, selectionStatus, styleOf } from '../catalog/assortment.js';
import { CASES, CASE_DESIGN, caseOf } from '../dieline/rigidCase.js';
import { isDesignProof, reviewOnly, BLEED_SPEC, SELECTABLE_CATALOG as BOX_CATALOG, RIGID_HOLD, requireSelectable, selectionHeld, PRODUCT_CLASSES, boxCatalogEntryOf, stocksOf } from '../catalog/boxCatalog.js';
import { boxesForUse, filterBoxCatalog, heldBoxQuery, heldQueryReason } from '../catalog/filter.js';
import { changeTemplate, initialBox } from '../dieline/templateChange.js';
import { deliveryOf } from '../export/delivery.js';
import { paperTargets, rigidPaperIssue } from '../design/rigidPaper.js';
import { defaultFeatureValuesOf } from '../dieline/featureParameters.js';
import { panelName } from '../design/panelSpace.js';
import { movedPaperPlacement, panelBridges,placeLayer,placementFrame } from '../design/panelPlacement.js';
import { manufacturingConnectionsOf } from '../manufacturing/connections.js';
import { PROCESS_PLATES, printPlanOf } from '../export/printPlan.js';
import { PREFLIGHT_LIMITS, preflightOf } from '../export/preflight.js';
import { layoutImageDiagnostics } from '../layout/imageDiagnostics.js';
import { PREVIEW_EFFECT_KEYS } from '../materials/previewEffects.js';
// 对话执行端复用正式参数、几何和工程格式；不依赖浏览器 store。
import { synchronizeFinishLinks, FINISH_PLACEMENT_FIELDS, FINISH_ARTWORK_FIELDS } from '../materials/links.js';
import { assertLayerFields } from '../design/layerParameters.js';
import { dpiDetailsOf } from '../design/layers.js';
import { materialEditPatch, inspectMaterials } from '../materials/library.js';
import { materialToStorePatch } from '../materials/presets.js';
import { TPLS, MATS } from '../dieline/templates.js';
import { defaultParameterValuesOf, parameterSpecOf } from '../dieline/parameterSpecs.js';
import { wrapReviewSpec, RLB_DESIGN } from '../dieline/rigidWrapDesign.js';
import { editableFeatureSpecs } from '../dieline/editableFeatures.js';
import { geomOf } from '../dieline/geom.js';
import { structureParameterPatch } from '../dieline/parameterChanges.js';
import { manufacturingMaterialOf } from '../manufacturing/materialProfile.js';
import { bboxOfPts } from '../design/containers.js';
import { allocateLayerIds, seqAfterRemoval } from '../design/identity.js';
import { makeProject, projectPreviewEffects } from '../projects/projects.js';
import { assertProject, projectBoxOf } from '../projects/validate.js';
import { sceneForShot, scenePreset, rigToStorePatch } from '../render3d/rig.js';

const creationSpec = id => isDesignProof(id)?wrapReviewSpec(parameterSpecOf(id),id):parameterSpecOf(id);
const selectionOf = id => isDesignProof(id)
  ? {status:'design-review',level:'L1',proofOnly:true,productionAllowed:false}
  : selectionHeld(boxCatalogEntryOf(id))?{status:'review-only',proofOnly:true,productionAllowed:false}:{status:selectionStatus(id)};
function creationFeatures(id){
  const specs=editableFeatureSpecs(id);
  if(CASES[id])return specs.filter(p=>!['rigidProduction','cornerTab','wrapTurnIn'].includes(p.key))
    .map(p=>({...p,default:CASE_DESIGN[p.key]??p.default}));
  if(id!=='rigid-lid-base')return specs;
  return specs.filter(p=>!['rigidProduction','cornerTab'].includes(p.key)).map(p=>({
    ...p,default:RLB_DESIGN[p.key]??p.default,
    ...(p.key==='lidClearance'&&{minimum:1.6,values:[1.6,3],meaning:'套合总间隙，只接受 1.6 或 3 mm'}),
    ...(p.key==='wrapTurnIn'&&{minimum:15,maximum:20})
  }));
}
export function templateInfo(id, {legacy=false}={}) {
  const template = TPLS.find(t => t.id === id);
  if (!template) throw Error(`未知或未实现盒型：${id}`);
  const group=assortmentOf(id);
  const samples=group?.sampledMatIds??[template.defaultMatId];
  const selection = { ...(legacy?{status:'review-only',proofOnly:true,productionAllowed:false}:selectionOf(id)), physical:'unverified', loadRating:'unknown',
    ...(group && { ...group, sampledMatIds:samples, sampledThicknessMm:samples.map(id=>MATS.find(m=>m.id===id).t), evidence:'npm run test:assortment', coverage:'离散软件样本，连续厚度范围与实装承载未知' }) };
  const { name, aliases, summary, useCases } = boxCatalogEntryOf(id);
  const defaults={ ...defaultParameterValuesOf(id), ...styleOf(id)?.box };
  if(legacy)defaults.parameterValues=defaultFeatureValuesOf(id);
  else if(CASES[id])delete defaults.glue;
  return { ...template, name, aliases, summary:legacy?'旧版精装盒仅作校对，保留原有分面或矩形毛坯，禁止投产。':summary,
    useCases, selection, parameters:legacy?parameterSpecOf(id):creationSpec(id),
    features:legacy&&CASES[id]?[]:legacy?editableFeatureSpecs(id).filter(f=>!['lidClearance','cornerTab'].includes(f.key)):creationFeatures(id),
    materials: stocksOf(id,legacy).map(({id,name,t})=>({id,name,t})), bleed: BLEED_SPEC, defaults };
}

// 搜索与选款结果。size 依次为最小、新建默认和最大值，均可继续修改。
function boxSummary({tplId:tpl,name,productClass,aliases,useCases,summary}) {
  const box=initialBox(tpl);
  return { tpl, name, productClass, ...selectionOf(tpl), aliases, useCases, summary, materials:stocksOf(tpl).map(mat=>mat.id),
    size:Object.fromEntries(creationSpec(tpl).dimensions.map(p=>[p.key,[p.minimum,box[p.key],p.maximum]])) };
}

// 精选款核过装填条件，其余盒型只按用途、印厂清单和内尺寸上限列出。
function recommendBoxes(needs) {
  const found=recommendStyles(needs), {use,productMm,printerTemplates}=needs;
  if (heldBoxQuery(use)
      || (printerTemplates?.length && printerTemplates.every(id=>selectionHeld(boxCatalogEntryOf(id)))))
    return { matches:[], reason:RIGID_HOLD };
  const listed=new Set(found.matches.flatMap(group=>group.variants.map(v=>v.tpl)));
  const others=(use ? boxesForUse(BOX_CATALOG,use) : []).filter(({tplId})=>{
    const {convention,dimensions}=creationSpec(tplId);
    return !listed.has(tplId) && (!printerTemplates || printerTemplates.includes(tplId))
      && !(productMm && convention==='inside' && dimensions.some(p=>productMm[['L','W','H'].indexOf(p.key)]>=p.maximum));
  });
  if (!others.length) return found;
  const {alternative,...rest}=found;
  return { ...rest, others:{ total:others.length, templates:others.slice(0,20).map(boxSummary),
    note:'装填方式、开窗和承载未筛选。选定后用 catalog(tpl,box) 核对尺寸、面板与交付' } };
}

export function catalog({scope,query,category,needs,tpl,box,styleId,supportMm}={}) {
  if (!tpl) {
    if (box || styleId || supportMm) throw Error('catalog.box / styleId 需要 tpl');
    if (query?.trim() || category) {
      const templates=filterBoxCatalog(BOX_CATALOG,{query,category}).map(boxSummary);
      return { total:templates.length, templates, unit:'mm', physical:'unverified', loadRating:'unknown',
        ...(heldBoxQuery(query)&&{reason:heldQueryReason(query)}) };
    }
    if (needs && Object.keys(needs).length) return recommendBoxes(needs);
    if (scope==='archive') return { templates:BOX_CATALOG.filter(e=>!assortmentOf(e.tplId)).map(({tplId:id,name,productClass})=>({id,name,productClass,...selectionOf(id)})) };
    if (scope==='featured') return { entries:featuredSummary(), unit:'mm', physical:'unverified', loadRating:'unknown',
      categories:PRODUCT_CLASSES.map(({id,name})=>({id,name,total:BOX_CATALOG.filter(e=>e.productClass===id).length})).filter(c=>c.total) };
    return { templates: TPLS.filter(t=>!selectionHeld(t)).map(t=>({...t,...(isDesignProof(t.id)&&selectionOf(t.id)),name:boxCatalogEntryOf(t.id).name})), materials: MATS };
  }
  requireSelectable(tpl);
  const info=templateInfo(tpl);
  if (box===undefined && !styleId) return info;
  const project=createDesign({name:'面板查询',tpl,box,styleId,supportMm});
  const g=geometryOf(project);
  return { ...info, box:project.box, geometry:panelGeometry(g,project), delivery:deliveryOf(project.box,g) };
}

function stateOf(project) { return { ...projectBoxOf(project.box), manufacturing: project.manufacturing, ...project.design }; }
function thickness(state) {
  if (!MATS.some(m => m.id === state.matId)) throw Error(`未知结构基材：${state.matId}`);
  return manufacturingMaterialOf(state).t;
}
export const thicknessOf = project => thickness(stateOf(assertProject(project)));
export const preflightOfProject = (project, options) => preflightOf({ ...stateOf(project), ...materialToStorePatch(project.appearance?.material) }, geometryOf(project), thicknessOf(project), options);
export function geometryOf(project) {
  const state = stateOf(assertProject(project));
  return geomOf(state, thickness(state));
}
export function panelGeometry(g,project) {
  const rigid=reviewOnly(boxCatalogEntryOf(project?.box.tpl));
  const processes=PROCESS_PLATES.map(p=>p.key);
  const connections=project && manufacturingConnectionsOf(stateOf(project),thicknessOf(project),g);
  return {
    unit:'mm',bounds:g.sbb,safeMarginMm:PREFLIGHT_LIMITS.safeMarginMm,bleedMm:project && projectBoxOf(project.box).bleed,
    printableProcesses:rigid?[]:processes,
    processScope:g.rigidProduction?'仅供纸件校对，禁止投产。文字使用 paperTargets 中的 placement，勿在灰板上放置图稿。':rigid?'旧稿可标记工艺，未开放印刷稿和工艺分版。禁止投产。':'仅表示支持分版，工艺避开糊口、压线和孔边，印厂适性待核',
    ...(g.rigidProduction&&{paperTargets:paperTargets(g),nominalFit:g.rigidProduction.fit,proofProcesses:processes}),
    bridges:panelBridges(g),
    ...(g.trayFit && {assemblyWarnings:g.trayFit.warnings}),
    ...(g.trayFit?.lidFit && {lidFit:g.trayFit.lidFit}),
    glueAreas:connections?.parts.filter(p=>p.role==='glue').map(({id,pts})=>({id,pts})),
    openings:(g.holes||[]).map(({id,panelId,pts})=>({id,panelId,bounds:bboxOfPts(pts)})),
    panels:g.panels.map(p=>({...p,label:p.label||panelName(p.panelId),bounds:bboxOfPts(p.pts),
      ...(g.trayFit?.covered[p.panelId] && {coveredBy:g.trayFit.covered[p.panelId].coveredBy,
        coveredFromTopMm:g.trayFit.covered[p.panelId].coveredFromTopMm}),
      ...((p.productionKind || ['top','right','bottom','left'].includes(p.up)) && {local:placementFrame(p)})}))
  };
}
export function inspectProject(project) {
  const g = geometryOf(project), appearance=project.appearance;
  const state = { ...stateOf(project), ...materialToStorePatch(appearance?.material),
    materialSources:appearance?.materialSources, fx:appearance?.fx, embDir:appearance?.embDir };
  return { project, delivery:deliveryOf(state,g),
    imageDiagnostics:state.layers.flatMap(l => l.kind === 'layout' ? layoutImageDiagnostics(l) : l.kind === 'image' ? [{ id: l.id, ...dpiDetailsOf(l) }] : []),
    print:printPlanOf(state), preflight:preflightOf(state,g,thickness(state)), materials:inspectMaterials(state),
    parameters:templateInfo(project.box.tpl,{legacy:isDesignProof(project.box.tpl)&&!g.rigidProduction?.fit}), geometry:panelGeometry(g,project) };
}

export function createDesign(input) {
  requireSelectable(input.tpl);
  return buildDesign(input);
}

// Also used by geometry audits for withdrawn templates. Public creation always uses createDesign.
export function buildDesign({ name, tpl, styleId, supportMm, box = {}, layers = [], materials = [], previewEffects = {}, scenePresetId, lighting, background }) {
  const base = initialBox(tpl, styleId, supportMm);
  if (typeof name !== 'string' || !name.trim()) throw Error('需要工程名称 name');
  const project = makeProject({ ...base, layers: [], seq: 1,
    fx: projectPreviewEffects(), embDir: 'up',
    ...rigToStorePatch(scenePreset('lab-default')) }, { name });
  applyBox(project, box);
  addLayers(project, layers);
  applyMaterials(project, materials);
  applyPreviewEffects(project, previewEffects);
  project.scene=sceneForShot(project.scene,{scenePresetId,lighting,background});
  project.design.layers = synchronizeFinishLinks(project.design.layers, project.appearance?.material);
  validateArtwork(project);
  return project;
}

function validateArtwork(project) {
  const g=geometryOf(project);
  if(g.rigidProduction?.fit){
    const error=rigidPaperIssue(project.design,g);
    if(error)throw Error(error);
  }
}

function applyBox(project, patch) {
  const spec = caseOf(project.box)?creationSpec(project.box.tpl):parameterSpecOf(project.box.tpl);
  const allowed = new Set([...spec.dimensions, ...spec.construction].map(p => p.key).concat(['matId', 'bleed', 'parameterValues']));
  for (const key of Object.keys(patch)) if (!allowed.has(key)&&!(key==='glue'&&caseOf(project.box)&&patch.glue===project.box.glue)) throw Error(`不可通过尺寸修改写入 ${key}`);
  if (!Object.keys(patch).length) return;
  const {tpl,matId,bleed} = project.box;
  if (Object.hasOwn(patch,'matId') && patch.matId!==matId && !stocksOf(tpl,!caseOf(project.box)).some(mat=>mat.id===patch.matId))
    throw Error(`box.matId: ${boxCatalogEntryOf(tpl).name}不支持基材 ${patch.matId}，可选 ${stocksOf(tpl,!caseOf(project.box)).map(mat=>mat.id).join('、')}`);
  if (Object.hasOwn(patch,'bleed') && patch.bleed!==bleed && !(patch.bleed>=BLEED_SPEC.minimum && patch.bleed<=BLEED_SPEC.maximum))
    throw Error(`box.bleed: 须在 ${BLEED_SPEC.minimum}–${BLEED_SPEC.maximum} mm`);
  let featurePatch;
  if (Object.hasOwn(patch, 'parameterValues')) {
    const values = patch.parameterValues;
    if (!values || typeof values !== 'object' || Array.isArray(values)) throw Error('box.parameterValues: 需要具名对象');
    const features = editableFeatureSpecs(project.box.tpl), featureKeys = new Set(features.map(p => p.key));
    // 只严格校验本次写入，读取和改稿保留旧工程中已有的扩展字段。
    for (const key of Object.keys(values)) if (!featureKeys.has(key)) throw Error(`盒型 ${project.box.tpl} 未声明特征参数 ${key}`);
    // 自动模式不能掩盖本次提交的非法原始值；旧工程未改动的值仍沿用读取兼容规则。
    const rootCut = features.find(p => p.key === 'tuckRootCut');
    if (Object.hasOwn(values, 'tuckRootCut') && (!Number.isFinite(values.tuckRootCut) || values.tuckRootCut < rootCut.minimum || values.tuckRootCut > rootCut.maximum))
      throw Error(`box.parameterValues.tuckRootCut: ${rootCut.label}须在 ${rootCut.minimum}–${rootCut.maximum} ${rootCut.unit} 范围内`);
    featurePatch = { ...values };
    // 与结构面板一致：指定短切数值即进入手动模式，显式 auto 仍按盒宽计算。
    if (Object.hasOwn(values, 'tuckRootCut') && !Object.hasOwn(values, 'tuckRootCutMode')) featurePatch.tuckRootCutMode = 'manual';
  }
  const state = stateOf(project);
  const merged = { ...patch, ...(featurePatch ? { parameterValues: { ...state.parameterValues, ...featurePatch } } : {}) };
  const next = { ...state, ...merged };
  assertProject({ ...project, box: { ...project.box, ...merged } });
  if (Object.keys(merged).every(k => JSON.stringify(state[k]) === JSON.stringify(merged[k]))) return;
  const result = structureParameterPatch(state, merged, thickness(state), thickness(next));
  if (result.parameterError) throw Error(result.parameterError);
  project.box = { ...project.box, ...merged };
  project.design.layers = result.layers;
}

function addLayers(project, layers, identities = project.design) {
  for (const { kind, ...fields } of layers) {
    if (!['text','shape','image','layout'].includes(kind)) throw Error('layer.kind: 无效图层类型');
    assertLayerFields(fields);
  }
  if (!layers.length) return;
  const { ids, seq } = allocateLayerIds(identities, layers.length);
  const g=layers.some(l=>l.placement) ? geometryOf(project) : null;
  project.design.layers.push(...layers.map((layer,i)=>{
    if (layer.placement && ['panelId','scope','x','y','rot'].some(k=>k in layer)) throw Error('placement 已确定面、范围和位置，请移除旧的绝对坐标、角度和面 ID');
    return {visible:true,finish:'none',...(layer.placement?placeLayer(layer,g):layer),id:ids[i]};
  }));
  project.design.seq = seq;
  if(project.design.layers.some(l=>l.kind==='layout'))project.version=2;
}

const layerDefaults = { finish: 'none', visible: true, locked: false, rot: 0, opacity: 1, scaleX: 1, scaleY: 1 };

export function editDesign(original, { name, tpl, styleId, supportMm, preserve, box = {}, updates = [], remove = [], layers = [], materials = [], previewEffects = {}, scenePresetId, lighting, background, unlinkFinishLayerIds = [], overwrite = true }) {
  const project = structuredClone(original);
  if (!overwrite) {
    project.meta.id = crypto.randomUUID();
    project.meta.createdAt = new Date().toISOString();
    delete project._storageNonce;
  }
  project.meta.name = name ?? (overwrite ? original.meta.name : `${original.meta.name}（改稿副本）`);
  if ((tpl && tpl!==project.box.tpl) || styleId) {
    const change=changeTemplate(stateOf(project),tpl||project.box.tpl,styleId,supportMm);
    project.box={...project.box,...change.box};
    if (!project.box.sleeveFit) delete project.box.sleeveFit;
    project.design.layers=change.layers;
  } else if (supportMm) {
    project.box.sleeveFit=sleeveFitOf(project.box.tpl,project.box.sleeveFit?.styleId,supportMm);
  }
  applyBox(project, box);
  for (const id of unlinkFinishLayerIds) {
    const layer = project.design.layers.find(l => l.id === id);
    if (!layer?.finishLink) throw Error(`目标不是关联工艺层：${id}`);
    if (layer.locked) throw Error(`目标图层已锁定：${id}`);
    delete layer.finishLink;
  }
  for (const { id, patch } of updates) {
    const layer = project.design.layers.find(l => l.id === id);
    if (!layer) throw Error(`目标图层不存在：${id}（ID 类型须匹配）`);
    if (['id', 'kind', 'img'].some(key => key in patch)) throw Error('不能修改图层身份、类型或运行时图片对象');
    assertLayerFields(patch);
    if (layer.finishLink) {
      if (patch.finish === 'none') throw Error('请用 remove 移除该工艺版，或先用 unlinkFinishLayerIds 解除关联再改为普通印刷。');
      const linked = layer.finishLink.mode === 'placement' ? FINISH_PLACEMENT_FIELDS : FINISH_ARTWORK_FIELDS;
      if (Object.keys(patch).some(key => linked.includes(key))) throw Error(`图层 ${id} 跟随原图稿；修改源图层 ${layer.finishLink.sourceLayerId} 或先 unlinkFinishLayerIds`);
    }
    if (layer.locked && !(Object.keys(patch).length === 1 && patch.locked === false)) throw Error(`目标图层已锁定：${id}`);
    const absolute=['panelId','scope','x','y','rot'];
    if (patch.placement && absolute.some(k=>k in patch)) throw Error('placement 与绝对坐标冲突');
    // 旧稿省略的默认值不补写，也不因此解除定位或触发重排。
    const changes = Object.fromEntries(Object.entries(patch).filter(([key, value]) => value !== (layer[key] ?? layerDefaults[key])));
    if (changes.finish) delete layer.finishMaterial;
    if (changes.imgSrc && !patch.pattern) delete layer.pattern;
    // 历史稿允许同时留有面 ID 与整版标记。只有明确指定新范围才解除另一种绑定。
    if ('panelId' in patch && layer.scope==='sheet') {
      delete layer.scope;
      delete layer.placement;
    }
    if (patch.scope==='sheet') delete layer.panelId;
    if (!changes.placement && [...absolute,'w','h','size'].some(k=>k in changes)) {
      const placement=layer.placement?.faceId && movedPaperPlacement({...layer,...changes},geometryOf(project));
      if(placement)layer.placement=placement;
      else delete layer.placement;
    }
    const reflow = ['placement','content','scaleX','scaleY'].some(k=>k in changes && JSON.stringify(layer[k])!==JSON.stringify(changes[k]));
    Object.assign(layer,changes);
    if (layer.placement && reflow) {
      const placed=placeLayer(layer,geomOf(stateOf(project),thickness(stateOf(project))));
      if (placed.scope==='sheet') delete layer.panelId;
      else delete layer.scope;
      Object.assign(layer,placed);
    }
  }
  for (const id of remove) {
    const index = project.design.layers.findIndex(l => l.id === id);
    if (index < 0) throw Error(`目标图层不存在：${id}`);
    if (project.design.layers[index].locked) throw Error(`目标图层已锁定：${id}`);
    project.design.layers.splice(index, 1);
  }
  // 面内排版会校验整个工程，先清掉随原稿删除的工艺版。新层不能接管本次删除的身份。
  if (remove.length) project.design.layers = synchronizeFinishLinks(project.design.layers, project.appearance?.material);
  addLayers(project, layers, original.design);
  applyMaterials(project, materials, remove.length ? original.design.layers : undefined);
  if (remove.length) project.design.seq = seqAfterRemoval(original.design.layers, project.design.seq);
  applyPreviewEffects(project, previewEffects);
  project.scene=sceneForShot(project.scene,{scenePresetId,lighting,background});
  project.design.layers = synchronizeFinishLinks(project.design.layers, project.appearance?.material);
  verifyPreserved(original,project,preserve);
  validateArtwork(project);
  if (!overwrite || project.meta.name !== original.meta.name ||
      ['box','design','appearance','scene'].some(k => JSON.stringify(project[k]) !== JSON.stringify(original[k]))) {
    project.meta.updatedAt = new Date().toISOString();
    project.meta.thumbnail = '';
  }
  return project;
}

function verifyPreserved(before,after,{layerIds=[],logoLayerIds=[],text=false,fonts=false}={}) {
  const old=new Map(before.design.layers.map(l=>[l.id,l])),next=new Map(after.design.layers.map(l=>[l.id,l]));
  for (const id of [...layerIds,...logoLayerIds]) if (!old.has(id)) throw Error(`要保护的图层 ${id} 不存在`);
  for (const [id,l] of old) {
    const n=next.get(id);
    const changed=keys=>!n || keys.some(k=>JSON.stringify(l[k])!==JSON.stringify(n[k]));
    const fields=[...new Set([...Object.keys(l),...Object.keys(n||{})])];
    if (layerIds.includes(id) && changed(fields)) throw Error(`请保留指定图层 ${id}`);
    if (l.locked && changed(fields.filter(k=>k!=='locked'))) throw Error(`不能间接修改锁定图层 ${id}，请先解除锁定`);
    if (l.kind==='text' && (text && changed(['content']) || fonts && changed(['font','weight']))) throw Error(`文字或字体保护冲突，图层 ${id}`);
    if (logoLayerIds.includes(id) && changed(['imgSrc','crop','content','layout','color','font','weight','opacity','visible','maskMode'])) throw Error(`Logo 图层 ${id} 的内容必须保留`);
  }
}

function applyMaterials(project, operations, reservedLayers) {
  if (!Array.isArray(operations)) throw Error('materials: 需要材质操作数组');
  for (const operation of operations) {
    const state = { ...materialToStorePatch(project.appearance?.material), materialSources: project.appearance?.materialSources, layers: project.design.layers, seq: project.design.seq, fx: project.appearance?.fx };
    const { layers, seq, materialSources, fx, ...parameters } = materialEditPatch(state, operation, reservedLayers);
    // 读取时补齐的材质默认值不能因同值操作或仅修改图层而写回旧稿。
    const changed = Object.entries(parameters).some(([key, value]) => state[key] !== value);
    if (changed || materialSources || fx) {
      project.appearance ??= {};
      if (changed) project.appearance.material = { ...project.appearance.material, ...materialToStorePatch({ ...state, ...parameters }) };
      if (materialSources) project.appearance.materialSources = materialSources;
      if (fx) project.appearance.fx = fx;
    }
    if (layers) project.design.layers = layers;
    if (seq != null) project.design.seq = seq;
  }
}

function applyPreviewEffects(project, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw Error('previewEffects 需要对象');
  for (const [key, value] of Object.entries(patch)) if (!PREVIEW_EFFECT_KEYS.includes(key) || typeof value !== 'boolean') throw Error('previewEffects 只支持 ' + PREVIEW_EFFECT_KEYS.join('/') + ' 布尔开关');
  const fx = project.appearance?.fx;
  for (const [key, value] of Object.entries(patch)) {
    if (value !== (fx?.[key] !== false)) {
      project.appearance ??= {};
      project.appearance.fx ??= {};
      project.appearance.fx[key] = value;
    }
  }
}

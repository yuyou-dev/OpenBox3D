import {caseOf} from '../dieline/rigidCase.js';
import {sleeveFitIssue} from '../catalog/assortment.js';
import {assertLayoutLayer} from '../layout/model.js';
import { assertLayerFields } from '../design/layerParameters.js';
import { MATS } from '../dieline/templates.js';
import { assertMaterialParameters } from '../materials/parameters.js';
import { assertMaterialSource } from '../materials/library.js';
import { normalizeManufacturing, manufacturingMaterialOf } from '../manufacturing/materialProfile.js';
import { geomOf } from '../dieline/geom.js';
// v1 共享边界；保留扩展字段，不改变原始坐标和单位。
import { parameterSpecOf } from '../dieline/parameterSpecs.js';
import { assertFeatureParameters, defaultFeatureValuesOf } from '../dieline/featureParameters.js';
import { normalizeRig } from '../render3d/rig.js';
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const invalid = (field, message) => { throw Object.assign(new Error(`${field}: ${message}`), { status: 400 }); };
// 各入口按同一份有效参数读取旧稿。保留原始文档，缺省出血不代填印刷规格。
export function projectBoxOf(box) {
  const parameterValues={...defaultFeatureValuesOf(box.tpl),...box.parameterValues};
  // 扇匣的首版文件未保存尺寸口径，原稿中的 L 和 H 为灰板尺寸。
  if (box.tpl==='custom-moon-fan') parameterValues.moonFanDimensionMode=box.parameterValues?.moonFanDimensionMode??0;
  return {...box, parameterValues, bleed:box.bleed ?? 0, ovr:box.ovr ?? {}, typeOvr:box.typeOvr ?? {}};
}

export function assertProject(doc, id = doc?.meta?.id) {
  if (!object(doc) || doc.schema !== 'box3d-project' || ![1,2].includes(doc.version)) invalid('schema', '需要 box3d-project v1/v2');
  if (doc.scene) { try { normalizeRig(doc.scene); } catch (error) { invalid('scene', error.message); } }
  if (!object(doc.meta) || typeof doc.meta.id !== 'string' || !/^[\w-]{1,80}$/.test(doc.meta.id) || doc.meta.id !== id) invalid('meta.id', '工程身份无效');
  if (typeof doc.meta.name !== 'string' || !doc.meta.name.trim()) invalid('meta.name', '需要工程名称');
  for (const field of ['createdAt','updatedAt','thumbnail']) if (doc.meta[field] !== undefined && typeof doc.meta[field] !== 'string') invalid(`meta.${field}`, '需要字符串');
  if (!object(doc.box)) invalid('box', '需要盒型参数');
  let spec;
  try { spec = parameterSpecOf(doc.box.tpl); } catch { invalid('box.tpl', '未知盒型。当前版本无法打开此结构，请保留原文件，回到创建它的版本继续编辑。'); }
  for (const p of [...spec.dimensions, ...spec.construction]) {
    const v = doc.box[p.key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < p.minimum || v > p.maximum) invalid(`box.${p.key}`, `须在 ${p.minimum}–${p.maximum} ${p.unit}`);
  }
  const fitError=sleeveFitIssue(doc.box);
  if (fitError) invalid('box.sleeveFit',fitError);
  if (doc.box.matId!=null && !MATS.some(mat=>mat.id===doc.box.matId)) invalid('box.matId','未知结构基材：'+doc.box.matId);
  if (doc.box.ovr!=null && (!object(doc.box.ovr)||Object.entries(doc.box.ovr).some(([key,xy])=>!/^\d+-\d+$/.test(key)||!Array.isArray(xy)||xy.length!==2||!xy.every(Number.isFinite)))) invalid('box.ovr','节点位移需要线段号-节点号及两个毫米数值');
  if (doc.box.typeOvr!=null && (!object(doc.box.typeOvr)||Object.entries(doc.box.typeOvr).some(([key,type])=>!/^\d+$/.test(key)||!['cut','crease'].includes(type)))) invalid('box.typeOvr','线型只接受线段号及 cut 或 crease');
  if (doc.box.bleed !== undefined && (!Number.isFinite(doc.box.bleed) || doc.box.bleed < 0)) invalid('box.bleed', '需要非负有限数值');
  if (doc.box.parameterValues !== undefined && !object(doc.box.parameterValues)) invalid('box.parameterValues', '需要对象');
  try { assertFeatureParameters(doc.box,(doc.box.tpl==='rigid-lid-base'||caseOf(doc.box))?manufacturingMaterialOf({...doc.box,manufacturing:doc.manufacturing}).t:undefined); } catch (e) { invalid('box.parameterValues', e.message); }
  if (!object(doc.design) || !Array.isArray(doc.design.layers)) invalid('design.layers', '需要图层数组');
  if(doc.design.seq !== undefined && (!Number.isSafeInteger(doc.design.seq) || doc.design.seq < 0)) invalid('design.seq', '需要非负安全整数');
  for (const source of Object.values(doc.appearance?.materialSources || {})) { try { assertMaterialSource(source); } catch(e) { invalid('appearance.materialSources', e.message); } }
  const ids = new Set();
  doc.design.layers.forEach((l, i) => {
    const at = `design.layers[${i}]`;
    if (!object(l)) invalid(at, '需要图层对象');
    if (!['text','shape','image','layout'].includes(l.kind)) invalid(`${at}.kind`, '未知图层类型');
    if (!['string','number'].includes(typeof l.id) || l.id === '' || ids.has(l.id)) invalid(`${at}.id`, '需要唯一身份');
    ids.add(l.id);
    if (l.finishMaterial) {
      try {
        if (l.finishMaterial.schemaVersion !== 1) throw Error('不支持的工艺材质版本');
        if (!['foil','silver','uv','gloss','emboss','holo','texture','sanding','flock','luminous','thermal'].includes(l.finish)) throw Error('局部材质需要有效工艺');
        assertMaterialParameters(l.finishMaterial.parameters, l.finish);
        if (l.finishMaterial.source) { assertMaterialSource(l.finishMaterial.source); if (l.finishMaterial.source.category !== l.finish) throw Error('来源材质类别与图层工艺不一致'); }
      } catch(e) { invalid(`${at}.finishMaterial`, e.message); }
    }
    for (const key of ['x','y', ...(l.kind === 'text' ? ['size'] : ['w','h'])]) {
      if (!Number.isFinite(l[key]) || (!['x','y'].includes(key) && l[key] < 0)) invalid(`${at}.${key}`, '无效尺寸或坐标');
    }
    if(l.kind==='layout'){if(doc.version<2)invalid(at,'排版容器需要工程 v2');try{assertLayoutLayer(l);}catch(e){invalid(at,e.message);}}
    if (l.kind === 'text' && typeof l.content !== 'string') invalid(`${at}.content`, '需要文字');
    if (l.imgSrc !== undefined && !validImageReference(l.imgSrc)) invalid(`${at}.imgSrc`, '无效图片引用格式');
    if (l.kind === 'image' && l.imgSrc === undefined) invalid(`${at}.imgSrc`, '需要保留图片引用');
    for(const key of ['crop','maskMode','scope']) if(l[key]!==undefined) {
      try { assertLayerFields({[key]:l[key]}); }
      catch(e) { invalid(at,e.message); }
    }
    for (const key of ['rot','opacity','scaleX','scaleY']) if(l[key] !== undefined && !Number.isFinite(l[key])) invalid(`${at}.${key}`, '需要有限数值');
    if(l.opacity !== undefined && (l.opacity < 0 || l.opacity > 1)) invalid(`${at}.opacity`, '须在 0–1');
  });
  // 未绑定的旧图层保留原稿坐标。明确的单面裁切不能因盒面缺失而退化为整版。
  const bound=doc.design.layers.filter(l=>l.panelId!=null && l.scope!=='sheet');
  if ((doc.manufacturing || bound.length)) {
    let geometry;
    try {
      const state={...projectBoxOf(doc.box),manufacturing:normalizeManufacturing(doc.manufacturing)};
      geometry=geomOf(state,manufacturingMaterialOf(state).t);
    } catch(e) { invalid(doc.manufacturing?'manufacturing':'box',e.message); }
    const ids=new Set(geometry.panels.map(p=>p.panelId));
    for(const l of bound) if(!ids.has(l.panelId)) invalid('design.layers',`图层 ${l.id} 引用了不存在的面板 ${l.panelId}，请在原稿副本中重新指定盒面。`);
  }
  for (const l of doc.design.layers) if (l.finishLink) {
    const source = doc.design.layers.find(x => x.id === l.finishLink.sourceLayerId);
    if (!source || source.id === l.id || source.finishLink || !['artwork','placement'].includes(l.finishLink.mode)) invalid('finishLink', '需要有效源图层和 artwork / placement 模式，不允许关联链');
    if (l.finishLink.mode === 'artwork' && l.kind !== source.kind || l.finishLink.mode === 'placement' && source.kind === 'text') invalid('finishLink', '关联类型与源图稿尺寸不兼容');
  }
  function finite(v, at) {
    if (typeof v === 'number' && !Number.isFinite(v)) invalid(at, '需要有限数值');
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) finite(x, `${at}.${k}`);
  }
  finite(doc, 'project');
  return doc;
}

function validImageReference(value) {
  if (typeof value !== 'string') return false;
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(value)) return true;
  if (/^\/api\/project\/assets\/content\?key=[a-f0-9]{64}\.(png|jpg|webp)$/.test(value)) return true;
  return false;
}

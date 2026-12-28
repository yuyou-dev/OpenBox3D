import { hasCoverage } from '../design/artworkStatus.js';
import { boxCatalogEntryOf, reviewOnly } from '../catalog/boxCatalog.js';
import { specialtyEntryOf } from '../dieline/specialtyRegistry.js';
import { imageResolution, dpiLabel } from './imageResolution.js';
import { FIN_NAMES, dpiDetailsOf } from '../design/layers.js';
import { plateFor as plateKeyOf } from '../interop/portable/finish.js';
import { DEFAULT_MATERIAL, pickParameters } from '../materials/parameters.js';

// Stable per-process identities. A reference colour is not a supplier foil specification.
export const PROCESS_PLATES = [
  ['foil', 'Foil_Gold'], ['silver', 'Foil_Silver'], ['uv', 'Spot_UV'], ['gloss', 'Spot_Gloss'],
  ['holo', 'Holo_Foil'], ['texture', 'Texture'], ['sanding', 'Sanding'], ['flock', 'Flock'],
  ['luminous', 'Luminous'], ['thermal', 'Thermal'], ['emboss-up', 'Emboss'], ['emboss-down', 'Deboss']
].map(([key, name]) => ({ key, name, label: key === 'emboss-up' ? '击凸' : key === 'emboss-down' ? '击凹' : FIN_NAMES[key] }));
export { plateKeyOf };

export function finishIssue(layer) {
  if (layer.finish && layer.finish !== 'none') {
    if (!Object.hasOwn(FIN_NAMES, layer.finish)) return {code:'UNKNOWN_FINISH', message:'无法识别的工艺，请选择受支持的工艺后重新分版'};
  } else if (layer.finishLink) {
    return {code:'LINKED_INK', message:'关联工艺层已成为普通印刷，请移除该版或解除关联并核对四色图稿'};
  }
}

export function printPlanOf(state) {
  const layers = state.layers.filter(hasCoverage), warnings = [], errors = [], plates = [];
  const warn = (code, message, layerId = null) => warnings.push({ code, message, layerId });
  for (const spec of PROCESS_PLATES) {
    const ls = layers.filter(l => plateKeyOf(l, state.embDir) === spec.key);
    if (!ls.length) continue;
    const colorKey = { foil:'foilColor3d', silver:'silverColor3d', holo:'holoColor3d' }[spec.key];
    const depths = spec.key.startsWith('emboss-') ? [...new Set(ls.map(l => l.finishMaterial?.parameters?.embDepth ?? state.embDepth ?? DEFAULT_MATERIAL.embDepth))] : [];
    const groups = new Map();
    for (const l of ls) {
      const parameters = pickParameters({...DEFAULT_MATERIAL,...state,...l.finishMaterial?.parameters}, l.finish);
      const source = l.finishMaterial?.source || state.materialSources?.[l.finish];
      const material = source ? Object.fromEntries(['provider','id','revision','digest'].filter(k=>source[k]!=null).map(k=>[k,source[k]])) : null;
      const recipe = {process:spec.key,material,parameters};
      const recipeKey = JSON.stringify(recipe);
      if (!groups.has(recipeKey)) groups.set(recipeKey,{recipe,layerIds:[]});
      groups.get(recipeKey).layerIds.push(l.id);
    }
    [...groups.entries()].sort(([a],[b])=>a.localeCompare(b,'en')).forEach(([recipeKey,group],i)=>{
      const suffix = groups.size > 1 ? `_${i+1}` : '';
      plates.push({...spec,key:spec.key+suffix,name:spec.name+suffix,process:spec.key,...group,recipeKey,
        colors:colorKey?[group.recipe.parameters[colorKey]]:[],appearanceDepthsMm:spec.key.startsWith('emboss-')?[group.recipe.parameters.embDepth]:[],
        parameterRoles:{appearance:group.recipe.parameters,production:{},note:'保留有效预览配方；毫米参数亦不等于已确认模具规格'},
        splitReasons:groups.size>1?['同通道的材料来源或有效参数不同；保持独立，是否合版由印厂确认']:[],productionStatus:'unverified'});
    });
    if (groups.size > 1) warn('FINISH_RECIPE_SPLIT', `${spec.label}按 ${groups.size} 种有效配方拆版；外观差异也会拆版，版数不等于加工道数`);
    if (depths.length > 1) warn('MULTIPLE_RELIEF_DEPTHS', `${spec.label}包含多种预览深度；覆盖版不编码模具高度，须另行确认模具`);
    for (const l of ls) if (l.opacity != null && l.opacity < 1) warn('PARTIAL_FINISH', '工艺包含半透明覆盖；是否可制版须按印厂工艺确认', l.id);
  }
  for (const l of layers) {
    const issue = finishIssue(l);
    if (issue) errors.push({...issue,layerId:l.id});
    if (l.kind !== 'image') continue;
    const {minimumDpi:dpi} = dpiDetailsOf(l), resolution = imageResolution(dpi, l.finish);
    if (resolution.severity) (resolution.severity === 'error' ? errors : warnings).push({
      code:resolution.code, message:`图片${resolution.label} · ${dpiLabel(dpi)}`, layerId:l.id
    });
  }
  const projection = specialtyEntryOf(state.tpl)?.outputPolicy.dxf === false;
  if (!projection && state.bleed < 3) warn('BLEED_REVIEW', '当前出血小于 3 mm；按印厂和盒型要求确认');
  return { units:'mm', plates, errors, warnings, colorManagement:{ icc:false, pdfxDeclared:false },
    plateFormat:'300 DPI DeviceGray coverage, black=process; no annotation or dielines',
    dieLines:projection || reviewOnly(boxCatalogEntryOf(state.tpl)) ? null : { cut:'CutContour', crease:'Crease', processingStepsDeclared:false },
    productionStatus:'unverified', certifiedForPrint:false };
}

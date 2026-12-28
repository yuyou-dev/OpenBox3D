// 同一盒型的参数/材料提交边界：先求解再提交，不能静默迁走消失零件上的设计。
import { sleeveFitIssue } from '../catalog/assortment.js';
import { hasWrapTabs } from './rigidWrapDesign.js';
import { featureParameterError } from './featureParameters.js';
import { geomOf } from './geom.js';
import { containerOfLayer, containerById, reflowLayersToContainers } from '../design/containers.js';
import { manufacturingMaterialOf } from '../manufacturing/materialProfile.js';

// 结构与图稿助手都按当前盒型的范围提交，再走同一套装配、零件和图层校验。
export function dimensionPatch(state, {key,minimum,maximum}, value, thickness) {
  if (!Number.isFinite(value)) return null;
  const size = Math.min(maximum, Math.max(minimum, value));
  return structureParameterPatch(state, {[key]: size}, thickness);
}

// 材料推荐出血只用于初始化。换基材按新厚度重算，不覆盖工程的独立出血值。
export function substratePatch(state, matId) {
  const before = manufacturingMaterialOf(state);
  const after = manufacturingMaterialOf({...state, matId});
  return structureParameterPatch(state, {matId}, before.t, after.t);
}

export function structureParameterPatch(state,patch,oldThickness,nextThickness=oldThickness) {
 try {
  const next={...state,...patch};
  if(next.tpl!==state.tpl)throw Error('换盒型须使用显式确认流程');
  if(hasWrapTabs(state)!==hasWrapTabs(next))throw Error('整纸修角和旧稿坐标不同，请另建天地盖工程');
  const error=sleeveFitIssue(next) || featureParameterError(next,nextThickness);if(error)throw Error(error);
  const oldG=geomOf(state,oldThickness),nextG=geomOf(next,nextThickness);
  if(!!oldG.rigidProduction!==!!nextG.rigidProduction && state.layers.length)
    throw Error('旧分面与整纸图稿坐标不同，请使用整纸校对副本，保留原稿');
  for(const layer of state.layers){
   const panel=containerOfLayer(oldG,layer);
   if(panel&&!containerById(nextG,panel.panelId))throw Error(`零件 ${panel.panelId} 上仍有设计，请先转移或删除该设计，再减少零件数量`);
  }
  return {...patch,parameterError:'',layers:reflowLayersToContainers(state.layers,oldG,nextG)};
 } catch(error) { if(error?.then)throw error; return {parameterError:error.message}; }
}

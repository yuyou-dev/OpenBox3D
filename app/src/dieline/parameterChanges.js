// 同一盒型的参数/材料提交边界：先求解再提交，不能静默迁走消失零件上的设计。
import { sleeveFitIssue } from '../catalog/assortment.js';
import { featureParameterError } from './featureParameters.js';
import { geomOf } from './geom.js';
import { containerOfLayer, containerById, reflowLayersToContainers } from '../design/containers.js';

export function structureParameterPatch(state,patch,oldThickness,nextThickness=oldThickness) {
 try {
  const next={...state,...patch};
  if(next.tpl!==state.tpl)throw Error('换盒型须使用显式确认流程');
  const error=sleeveFitIssue(next) || featureParameterError(next,nextThickness);if(error)throw Error(error);
  const oldG=geomOf(state,oldThickness),nextG=geomOf(next,nextThickness);
  for(const layer of state.layers){
   const panel=containerOfLayer(oldG,layer);
   if(panel&&!containerById(nextG,panel.panelId))throw Error(`零件 ${panel.panelId} 上仍有设计，请先转移或删除该设计，再减少零件数量`);
  }
  return {...patch,parameterError:'',layers:reflowLayersToContainers(state.layers,oldG,nextG)};
 } catch(error) { if(error?.then)throw error; return {parameterError:error.message}; }
}

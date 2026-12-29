// Only an explicit choice creates a new structure. Opening a file never calls this.
import { rigidPaperIssue } from '../design/rigidPaper.js';
import {CASES} from './rigidCase.js';
import { hasWrapTabs } from './rigidWrapDesign.js';
import { assortmentOf, sleeveFitIssue, sleeveFitOf, styleOf } from '../catalog/assortment.js';
import { boxCatalogEntryOf, requireSelectable } from '../catalog/boxCatalog.js';
import { manufacturingMaterialOf } from '../manufacturing/materialProfile.js';
import { reflowLayersToContainers } from '../design/containers.js';
import { defaultParameterValuesOf, parameterSpecOf } from './parameterSpecs.js';
import { MATS } from './templates.js';
import { geomOf } from './geom.js';

export function initialBox(tpl, styleId, supportMm) {
  const entry = boxCatalogEntryOf(tpl);
  if (entry?.availability !== 'available') throw Error(`未知或未实现盒型：${tpl}`);
  const mat = MATS.find(x=>x.id===entry.defaultMatId);
  return { tpl, sleeveFit:sleeveFitOf(tpl,styleId,supportMm), matId:mat.id, bleed:mat.bleed,
    // 旧圆筒等模板只声明两轴。通用核型和折叠仍读取三轴默认值。
    L:80,W:40,H:120,glue:14, ...defaultParameterValuesOf(tpl),
    ...styleOf(tpl,styleId)?.box, ovr:{}, typeOvr:{} };
}

export function changeTemplate(state, tpl, styleId, supportMm) {
  requireSelectable(tpl);
  if((tpl==='rigid-lid-base'||CASES[tpl])&&state.tpl===tpl&&!hasWrapTabs(state))
    throw Error('旧稿保留原有灰板和裱纸坐标，请另建 L1 整纸工程');
  const group = assortmentOf(tpl);
  const variant = group && group===assortmentOf(state.tpl) && !styleId;
  const box = initialBox(tpl, styleId, supportMm);
  const material = manufacturingMaterialOf(state);
  if ((!CASES[tpl]||material.t===2)&&boxCatalogEntryOf(tpl).materialSystems.includes(material.materialSystemId)) {
    box.matId=material.id;
    box.bleed=state.bleed;
  }
  if (variant) {
    const spec = parameterSpecOf(tpl);
    for (const {key,minimum,maximum} of [...spec.dimensions,...spec.construction]) {
      if (state[key]<minimum || state[key]>maximum) throw Error(`${key} 须在 ${minimum}–${maximum} mm，请先调整尺寸`);
      box[key]=state[key];
    }
    for (const key of Object.keys(box.parameterValues)) {
      if (state.parameterValues?.[key]!=null) box.parameterValues[key]=state.parameterValues[key];
    }
  }
  const issue=sleeveFitIssue(box);
  if (issue) throw Error(issue);
  const next={...state,...box};
  const g = geomOf(next,manufacturingMaterialOf(next).t);
  const layers = reflowLayersToContainers(state.layers,geomOf(state,material.t),g);
  if(g.rigidProduction?.fit){
    const error=rigidPaperIssue({layers},g);
    if(error)throw Error(error);
  }
  return {box,layers,g};
}

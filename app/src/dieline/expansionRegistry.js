// 本轮图册扩展注册。模块只依赖纯结构家族，避免模板/状态/几何之间的循环引用。
import * as slotted from './expansionSlotted.js';
import * as telescope from './expansionTelescope.js';
import * as folders from './expansionFolders.js';
import * as features from './expansionFeatures.js';
const modules=[slotted,telescope,folders,features];
export const EXPANSION_ENTRIES=modules.flatMap(module=>module.entries.map(e=>({...e,definitionId:`box3d:${e.id}`})));
export const expansionEntryOf=tpl=>EXPANSION_ENTRIES.find(e=>e.id===tpl)||null;
// Geometry and paper sampling follow the tube carton parent, including archived variants.
export function tuckEndCount(tpl) {
  const base=expansionEntryOf(tpl)?.baseTpl || tpl;
  if (base==='ste' || base==='rte') return 2;
  if (base==='auto-bottom' || base==='lock-bottom') return 1;
  return 0;
}

const moduleOf=tpl=>modules.find(module=>module.entries.some(e=>e.id===tpl));
export const expansionGenerate=(ctx,s,t)=>moduleOf(s.tpl).generate(ctx,s,t);
export const expansionPieces=(s,t)=>moduleOf(s.tpl).pieces(s,t);
export const expansionHolesFor=features.holesFor;
export function expansionError(s) {
 const e=expansionEntryOf(s.tpl);if(!e)return '';
 for(const p of [...e.parameters.dimensions,...e.parameters.construction])if(!Number.isFinite(s[p.key])||s[p.key]<p.minimum||s[p.key]>p.maximum)return `${p.label}须在 ${p.minimum}–${p.maximum} mm 范围内`;
 return moduleOf(s.tpl).validate(s)||'';
}

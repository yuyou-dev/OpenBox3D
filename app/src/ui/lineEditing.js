import { expansionEntryOf } from '../dieline/expansionRegistry.js';
import { specialtyEntryOf } from '../dieline/specialtyRegistry.js';
import { cartonDetailEditsActive } from '../dieline/featureParameters.js';

// 结构栏、刀线显示和画布拾取共用准入。换型及撤销后，旧编辑状态不能强制显示禁编刀版。
export function canEditLineTypes(s, g) {
  return !g.displayOnly && !g.rigidProduction && s.tpl !== 'rigid-rope-handle'
    && !expansionEntryOf(s.tpl) && !specialtyEntryOf(s.tpl) && !cartonDetailEditsActive(s);
}

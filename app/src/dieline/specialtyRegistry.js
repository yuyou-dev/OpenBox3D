// 不同制造体系使用独立生成器，共享参数/面板注册契约。
import * as bags from './paperBagTemplates.js';
import * as compositeBags from './compositeBagTemplates.js';
import * as tubes from './roundTubeTemplates.js';
import * as cartons from './cartonFamilyTemplates.js';
import * as cupSleeves from './cupSleeveTemplates.js';
import * as plannedCartons from './plannedCartonTemplates.js';
import * as plannedCases from './plannedCaseTemplates.js';
import * as plannedRigid from './plannedRigidTemplates.js';
import * as plannedBags from './plannedBagTemplates.js';
import * as plannedTubes from './plannedTubeTemplates.js';
import * as plannedFitments from './plannedFitmentTemplates.js';
import * as customRound from './customDiamondRoundTemplates.js';
import * as customSquare from './customDiamondSquareTemplates.js';
import * as customRoundTuck from './customDiamondRoundTuckTemplates.js';
import * as customSquareTuck from './customDiamondSquareTuckTemplates.js';
import * as customDrawer from './customDiamondDrawerTemplates.js';
import * as customMoonFan from './customMoonFanTemplates.js';
import * as heartRigid from './heartRigidTemplates.js';
const modules=[compositeBags,heartRigid,bags,tubes,cartons,cupSleeves,plannedCartons,plannedCases,plannedRigid,plannedBags,plannedTubes,plannedFitments,customRound,customSquare,customRoundTuck,customSquareTuck,customDrawer,customMoonFan];
const limits={
 'paper-tube':'贴面与芯管尺寸参考，非卷管工艺文件；外贴面周长不等于中性层卷料宽。连续卷曲仅作几何成型示意，非螺旋绕管工艺仿真，配合间隙须打样。',
 'paper-bag':'袋体与提手连接为装配参考，不是物理折底仿真；底糊、提手粘接、补强、绳带下料及承重须另行核定。',
 'folding-carton':'当前为压线制造尺寸的结构草案；胶封、挂板承重、材料补偿与闭合顺序须核型打样，未映射完整 ECMA 编号。'
};
const draftPolicy={pdfModes:['rgb'],separations:false,ar:false,manualOverrides:false};
export const SPECIALTY_ENTRIES=modules.flatMap(m=>m.entries.map(e=>({...e,definitionId:`box3d:${e.id}`,manufacturingLimit:e.manufacturingLimit||limits[e.productClass],outputPolicy:{...draftPolicy,...e.outputPolicy}})));
const entriesById=new Map(SPECIALTY_ENTRIES.map(e=>[e.id,e]));
const modulesById=new Map(modules.flatMap(m=>m.entries.map(e=>[e.id,m])));
if(entriesById.size!==SPECIALTY_ENTRIES.length)throw new Error('结构家族注册含重复盒型标识');
export const specialtyEntryOf=tpl=>entriesById.get(tpl)||null;
const moduleOf=tpl=>modulesById.get(tpl);
export const specialtyGenerate=(ctx,s,t)=>moduleOf(s.tpl).generate(ctx,s,t);
export const specialtyPieces=(s,t)=>moduleOf(s.tpl).pieces(s,t);
export const specialtyError=s=>moduleOf(s.tpl)?.validate(s)||'';
export const specialtyLimitOf=tpl=>specialtyEntryOf(tpl)?.manufacturingLimit||'';

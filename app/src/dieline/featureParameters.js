// 扩展参数以具名键保存，不再复用 glue；当前只开放已接通几何或提绳预览的参数。
import { EXPANSION_ENTRIES, expansionError } from './expansionRegistry.js';
import { SPECIALTY_ENTRIES, specialtyError } from './specialtyRegistry.js';
import { contractParameterSpec, resolveTemplateParameters } from '../parametric/runtime.js';
import { cartonTuckRootCutOf } from './cartonProfiles.js';
import {CASES,CASE_DESIGN} from './rigidCase.js';
import { RLB_DESIGN } from './rigidWrapDesign.js';
import { RIGID_PRODUCTION_SPECS, rigidProductionError } from './rigidProduction.js';
const mm = (key, label, meaning, minimum, maximum, defaultValue, step = 1) => ({ key, label, meaning, role: 'feature', unit: 'mm', minimum, maximum, default: defaultValue, step });
const TUCK_ROOT_TEMPLATES = ['rte','ste','auto-bottom','lock-bottom'];
export const FEATURE_PARAMETER_SPECS = {
  'rigid-lid-base': RIGID_PRODUCTION_SPECS,
  ...Object.fromEntries(Object.entries(CASES).map(([tpl,c])=>[tpl,
    RIGID_PRODUCTION_SPECS.filter(p=>!['lidLiner','lidClearance'].includes(p.key)).map(p=>({
      ...p,...(['baseLiner','rigidInsert'].includes(p.key)&&{default:0}),
      ...(p.key==='lidOpen'&&{label:c.kind==='book'?'开盖展示（%）':'抽出展示（%）',meaning:'仅改变装配展示姿态，尺寸保持不变'}),
      ...(p.key==='baseLiner'&&{label:c.kind==='book'?'底托内贴':'内抽内贴',meaning:'可选内贴纸，尺寸待打样核实'}),
      ...(p.key==='linerInset'&&{meaning:c.kind==='book'?'底托内贴相对底板四边收进，不影响书壳里纸':'内抽内贴相对底板四边收进'}),
      ...(p.key==='rigidProduction'&&{meaning:'内盒与外壳分别使用连续裱纸，新建时启用'})
    }))])),
  ...Object.fromEntries(SPECIALTY_ENTRIES.map(e=>[e.id,e.featureSpecs])),
  ...Object.fromEntries(EXPANSION_ENTRIES.map(e=>[e.id,e.featureSpecs||[]])),
  ...Object.fromEntries(TUCK_ROOT_TEMPLATES.map(id=>[id,[
    mm('tuckRootCut','插舌根部单侧切长','根部左右各一段横向零宽裁切；0关闭短切，中间至少保留8 mm连接',0,8,0,.5),
    mm('tuckSideInset','插舌单侧收进','插舌侧边相对盖片侧边的横向退让；越小越接近齐边',0,8,5,.1),
    mm('tuckShoulderRise','插舌肩部过渡高','根部斜肩沿插舌方向的高度；仅收进为0时可设0，避免裁切与折线重叠',0,4,2.5,.1),
    mm('tuckCornerRadius','插舌端角圆弧尺度','端角圆弧采样控制尺度；0为直角，非压痕弯曲半径',0,8,3.5,.1),
    mm('tuckRootReturnCut','根部竖向短切长','横切末端朝盖片内部的竖切长度；0为纯横切，横切关闭时不生效',0,3,0,.1)
  ]])),
  'fefco-0202': [mm('flapOverlap', '摇盖总搭接量', '对向外摇盖的名义总搭接宽度 o；摇盖名义深度为 (W+o)/2，最终纸厚与压线补偿待核', 2, 150, 30)],
  'rigid-rope-handle': [
    mm('holeDiameter', '穿绳孔径', '前后长侧墙各两个贯穿圆孔，共四孔；不含金属鸡眼外径', 3, 16, 6, 0.5),
    mm('holePitch', '双孔中心距', '同一侧墙两个孔的水平中心距，关于墙板中心对称', 20, 300, 90),
    mm('holeTopInset', '孔中心距盒口', '从底盒墙板上缘量到孔中心；必须避开上盖覆盖区', 12, 180, 45),
    mm('ropeDiameter', '提绳直径', '提绳实体预览直径；必须小于孔径，不代表结头或鸡眼尺寸', 1, 10, 3, 0.5),
    mm('ropeRise', '提绳露出高度', '提绳预览最高点高出盒口的高度；不是下料绳长', 20, 200, 70)
  ]
};
export const featureSpecsOf = tpl => (FEATURE_PARAMETER_SPECS[tpl] || []).map(p=>contractParameterSpec(tpl,p));
export const defaultFeatureValuesOf = tpl => Object.fromEntries(featureSpecsOf(tpl).map(p => [p.key, p.default]));
// 仅新建采用自动模式；历史输入缺少模式时沿用已存数值（含旧版 0），不静默改刀模。
export const initialFeatureValuesOf = tpl => ({...defaultFeatureValuesOf(tpl),...(tpl==='rigid-lid-base'?RLB_DESIGN:CASES[tpl]?CASE_DESIGN:{}),...(TUCK_ROOT_TEMPLATES.includes(tpl)?{tuckRootCutMode:'auto',tuckSideInset:1,tuckShoulderRise:.5,tuckCornerRadius:2,tuckRootReturnCut:.5}:{})});
// 模板建议：按插舌横向对应的盒宽 L，而非盒高缩放；非制造标准或纸厚补偿。
export function featureValuesOf(s) {
  const values={ ...defaultFeatureValuesOf(s.tpl), ...(s.parameterValues || {}) };
  if(TUCK_ROOT_TEMPLATES.includes(s.tpl))values.tuckRootCut=cartonTuckRootCutOf(s);
  return values;
}
export function cartonDetailEditsActive(s) {
  if(!TUCK_ROOT_TEMPLATES.includes(s.tpl))return false;
  const v=featureValuesOf(s);
  return v.tuckRootCut>0||v.tuckSideInset!==5||v.tuckShoulderRise!==2.5||v.tuckCornerRadius!==3.5;
}
export function featureParameterError(s,t) {
  try { resolveTemplateParameters(s,t); } catch(error) { return error.message; }
  const specs = featureSpecsOf(s.tpl), values = featureValuesOf(s);
  const rootMode=s.parameterValues?.tuckRootCutMode;
  if(rootMode!==undefined&&(!['auto','manual'].includes(rootMode)||!TUCK_ROOT_TEMPLATES.includes(s.tpl)))return '插舌根部短切模式仅支持四款插口母型的 auto / manual';
  if(!TUCK_ROOT_TEMPLATES.includes(s.tpl)&&Object.entries({tuckSideInset:5,tuckShoulderRise:2.5,tuckCornerRadius:3.5,tuckRootReturnCut:0}).some(([key,legacy])=>s.parameterValues?.[key]!==undefined&&s.parameterValues[key]!==legacy))return '此盒型尚未支持插舌细节参数，请保留原母型轮廓';
  for (const p of specs) if (!Number.isFinite(values[p.key]) || values[p.key] < p.minimum || values[p.key] > p.maximum) return `${p.label}须在 ${p.minimum}–${p.maximum} mm 范围内`;
  if(TUCK_ROOT_TEMPLATES.includes(s.tpl)){
    if(values.tuckShoulderRise===0&&values.tuckSideInset>0)return '肩部高度为0时，单侧收进也须为0，避免裁切线与折线重叠';
    if(s.L-2*values.tuckSideInset<Math.max(8,2*values.tuckCornerRadius))return '插舌收进后至少保留8 mm宽度，且两个端角不可相交，请减小收进或圆弧尺度';
    if(values.tuckShoulderRise+values.tuckCornerRadius>Math.min(16,s.W*.55))return '肩部过渡高与端角圆弧尺度之和不能超过插舌深度';
    if(values.tuckRootCut>0&&values.tuckRootReturnCut>s.W/4)return '竖向短切不能超过盖片名义深度的四分之一';
    if(cartonDetailEditsActive(s)&&(Object.keys(s.ovr||{}).length||Object.keys(s.typeOvr||{}).length))return '插舌细节参数暂不能与手动节点或线型覆盖同时使用，请在无覆盖副本调整';
  }
  const rootCut=values.tuckRootCut??0;
  if(rootCut!==0){
    if(!TUCK_ROOT_TEMPLATES.includes(s.tpl))return '此盒型尚未支持插舌根部短切，请将单侧切长设为 0';
    if(s.L-2*rootCut<8)return '插舌根部中间至少保留 8 mm 连接（以内长 L 保守校验），请减小单侧切长';
    if(Object.keys(s.ovr||{}).length||Object.keys(s.typeOvr||{}).length)return '插舌根部短切暂不能与手动节点或线型覆盖同时使用，请保留原工程并在无覆盖副本启用';
  }
  const expansionIssue=expansionError(s);if(expansionIssue)return expansionIssue;
  const rigidIssue=rigidProductionError(s,t??resolveTemplateParameters(s,t)?.values?.t??2);if(rigidIssue)return rigidIssue;
  const specialtyIssue=specialtyError(s);if(specialtyIssue)return specialtyIssue;
  if (s.tpl === 'fefco-0202' && values.flapOverlap >= s.W) return '摇盖总搭接量必须小于箱内宽 W；全叠盖请使用 0203';
  if (s.tpl === 'rigid-rope-handle') {
    const { holeDiameter: d, holePitch: p, holeTopInset: e, ropeDiameter: rope } = values;
    if (p <= d + 8) return '双孔之间至少保留 8 mm 灰板';
    if ((s.L - p - d) / 2 < 8) return '穿绳孔到左右板边至少保留 8 mm；请增加盒宽或减小孔距';
    if (e - d / 2 < s.glue + 5) return '孔的上边缘须低于上盖覆盖区至少 5 mm；请增大孔距盒口距离或减小盖高';
    if (s.H - e - d / 2 < 8) return '孔的下边缘到盒底至少保留 8 mm；请增加墙高或减小孔距盒口距离';
    if (rope + 1 > d) return '孔径至少比提绳直径大 1 mm';
  }
  return '';
}
export function assertFeatureParameters(s,t) { const error = featureParameterError(s,t); if (error) throw new Error(error); return featureValuesOf(s); }

// 坐标为板件开料局部坐标；前墙上缘在 y=0，后墙上缘在 y=H。
// 与折叠树的 attach/UV 方向相符，两个孔左右对称。
export function ropeHolesOf(s, panelId) {
  if (s.tpl !== 'rigid-rope-handle' || !['base-front', 'base-back'].includes(panelId)) return [];
  const p = assertFeatureParameters(s), y = panelId === 'base-front' ? p.holeTopInset : s.H - p.holeTopInset;
  return [-1, 1].map((sign, index) => ({ id: `${panelId}-rope-hole-${index + 1}`, cx: (s.L + sign * p.holePitch) / 2, cy: y, r: p.holeDiameter / 2 }));
}

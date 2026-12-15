// 制造材料档案与外观材质分开；旧工程继续使用目录参考厚度，不把克重当实测。
import {MATS} from '../dieline/templates.js';
import runtimeLock from '../../catalog/parametric-runtime-lock.json' with {type:'json'};
export const THICKNESS_SOURCES={estimated:'参考估算',supplier:'供应商标称',measured:'实测记录'};
export const REVIEW_STAGES={geometry:'几何人工复核',assembly:'装配路径复核',process:'材料/设备工艺复核',sample:'实物打样',production:'生产试运行'};
export const REVIEW_STATUSES={unchecked:'未检查',unknown:'未知',passed:'通过',warning:'警告',failed:'不通过',notApplicable:'不适用'};
// 制造规则独立于几何依赖锁；规则升级时旧人工结论必须复核。
export const MANUFACTURING_RULESET_VERSION=3;
export function normalizeManufacturing(raw){
 if(raw==null)return null;
 if(raw.schemaVersion!==1)throw Error('不支持的制造档案版本');
 const source=raw.material||{},text=k=>String(source[k]??'').trim().slice(0,500),material={matId:text('matId'),caliperMm:source.caliperMm??null,thicknessSource:source.thicknessSource||'estimated',grainDirection:source.grainDirection||'unknown',fluteDirection:source.fluteDirection||'unknown',supplier:text('supplier'),grade:text('grade'),batch:text('batch'),evidence:text('evidence')};
 if(material.caliperMm!==null&&(!Number.isFinite(material.caliperMm)||material.caliperMm<.05||material.caliperMm>10))throw Error('记录纸厚须为 0.05–10 mm 有限数值；该输入域不是制造推荐范围');
 if(!Object.hasOwn(THICKNESS_SOURCES,material.thicknessSource))throw Error('厚度来源无效');
 for(const k of ['grainDirection','fluteDirection'])if(!['unknown','x','y'].includes(material[k]))throw Error('纹向须为展开 X / Y 或未知');
 if(material.thicknessSource!=='estimated'&&(material.caliperMm===null||!material.evidence))throw Error('标称/实测厚度须填写数值与来源记录');
 if(!Array.isArray(raw.reviews||[])||(raw.reviews||[]).length>100)throw Error('制造复核记录最多 100 条');
 const reviews=(raw.reviews||[]).map(r=>{
  if(!Object.hasOwn(REVIEW_STAGES,r.stage)||!Object.hasOwn(REVIEW_STATUSES,r.status))throw Error('无效的制造复核状态');
  if(typeof r.inputKey!=='string'||!r.inputKey||typeof r.evidence!=='string'||!r.evidence.trim()||typeof r.at!=='string'||!Number.isFinite(Date.parse(r.at)))throw Error('复核记录须包含输入标识、证据说明和日期');
  return {stage:r.stage,status:r.status,inputKey:r.inputKey.slice(0,100),evidence:r.evidence.trim().slice(0,2000),at:r.at};
 });
 return {schemaVersion:1,material,reviews};
}
export function materialProfileOf(s){
 const stored=s.manufacturing?.material;
 const pulp=s.tpl==='fitment-molded-pulp';
 return stored?.matId===s.matId&&(!pulp||stored.caliperMm===s.parameterValues.pulpThickness)?stored:{matId:s.matId,caliperMm:pulp?s.parameterValues.pulpThickness:null,thicknessSource:'estimated',grainDirection:'unknown',fluteDirection:'unknown',supplier:'',grade:'',batch:'',evidence:''};
}
export function manufacturingMaterialOf(s){
 const base=MATS.find(m=>m.id===s.matId)||MATS[0],p=materialProfileOf(s);
 // 模塑壁厚已有专属制造参数，不引入第二个几何厚度权威。
 return {...base,t:s.tpl==='fitment-molded-pulp'?s.parameterValues.pulpThickness:p.caliperMm??base.t};
}
// 仅用于识别证据是否过期，不是签名。忽略镜头/折叠进度，纳入所有制造输入和图稿。
export function manufacturingInputKey(s){
 const layers=(s.layers||[]).map(({img,...rest})=>rest),data=JSON.stringify([MANUFACTURING_RULESET_VERSION,runtimeLock.templates[0].generator.digest,s.tpl,s.L,s.W,s.H,s.glue,s.bleed,s.matId,s.parameterValues,s.ovr,s.typeOvr,materialProfileOf(s),s.embDir||'up',s.embDepth??.3,s.fx||{},layers]);
 let a=2166136261,b=5381;for(let i=0;i<data.length;i++){a=Math.imul(a^data.charCodeAt(i),16777619);b=Math.imul(b,33)^data.charCodeAt(i);}return `inputs-v1-${(a>>>0).toString(16)}-${(b>>>0).toString(16)}`;
}
export function reviewStatesOf(s){
 const key=manufacturingInputKey(s),records=s.manufacturing?.reviews||[];
 return Object.keys(REVIEW_STAGES).map(stage=>{const record=records.findLast(r=>r.stage===stage),stale=!!record&&record.inputKey!==key;return {stage,record,stale,status:stale?'unchecked':record?.status||'unchecked'};});
}

// Stable interop view; keep native v1 manufacturing fields and geometry intact.
export function physicalReferenceOf(s){
 const material=manufacturingMaterialOf(s),profile=materialProfileOf(s);
 return {thicknessMm:material.t,basisWeightGsm:material.gsm??null,basis:({estimated:'design',supplier:'nominal',measured:'measured'})[profile.thicknessSource]||'unknown',source:{kind:profile.thicknessSource||'estimated',materialId:material.id,supplier:profile.supplier||'',grade:profile.grade||'',batch:profile.batch||'',note:profile.evidence||'工程采用的结构厚度；目录参考不等于实测'}};
}

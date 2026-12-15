// 渐进接入：仅已注册契约进入求值器，旧盒型继续走原有可信生成器。
// 不加载工程指定的路径/代码，不将派生结果写回 parameterValues。
import bag from './contracts/paper-bag-rope.json' with { type: 'json' };
import shaker from './contracts/paper-tube-shaker.json' with { type: 'json' };
import lattice from './contracts/fitment-interlocking-lattice.json' with { type: 'json' };
import cup from './contracts/fitment-cup-sleeve.json' with { type: 'json' };
import rigid from './contracts/rigid-lid-base.json' with { type: 'json' };
import { evaluateContract } from './evaluate.js';

const freeze = value => { if(value && typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value; };
export const PARAMETER_CONTRACTS = freeze([bag,shaker,lattice,cup,rigid]);
const byId = new Map(PARAMETER_CONTRACTS.map(c=>[c.id,c]));
const stateKeys = new Set(['L','W','H','glue']);
const resolvedCache = new Map(); // 有界且只保存标量结果，不缓存可变几何/three 对象。
export const parameterContractOf = tpl => byId.get(tpl) || null;

export function resolveTemplateParameters(s,t) {
 const contract=parameterContractOf(s.tpl);if(!contract)return null;
 const inputs={};
 const features=s.parameterValues ?? {};
 if(!features || typeof features!=='object' || Array.isArray(features))throw Error('盒型特征参数必须为具名对象');
 const featureIds=new Set(contract.parameters.filter(p=>!stateKeys.has(p.id)&&p.id!=='t').map(p=>p.id));
 for(const key of Object.keys(features))if(!featureIds.has(key))throw Error(`盒型 ${s.tpl} 未声明特征参数 ${key}`);
 for(const p of contract.parameters){
  const value=p.id==='t'?t:stateKeys.has(p.id)?s[p.id]:features[p.id];
  if(value!==undefined)inputs[p.id]=value;
 }
 // 先拒绝非标量，避免 JSON 序列化把 NaN/Infinity 等折成相同缓存键。
 for(const value of Object.values(inputs))if(!['number','boolean','string'].includes(typeof value)||(typeof value==='number'&&!Number.isFinite(value)))throw Error('盒型输入必须是有限数值或声明的布尔/枚举值');
 const key=JSON.stringify([contract.id,contract.version,inputs]);
 if(resolvedCache.has(key)){const result=resolvedCache.get(key);resolvedCache.delete(key);resolvedCache.set(key,result);return result;}
 const result=freeze(evaluateContract(contract,inputs));resolvedCache.set(key,result);
 if(resolvedCache.size>64)resolvedCache.delete(resolvedCache.keys().next().value);
 return result;
}

// 兼容表单/旧存储键，范围、默认值、单位由同一份 JSON 提供。
export function contractParameterSpec(tpl,spec) {
 const p=parameterContractOf(tpl)?.parameters.find(p=>p.id===spec.key);
 return p?{...spec,...p,key:spec.key,unit:p.unit==='1'?'count':p.unit}:spec;
}

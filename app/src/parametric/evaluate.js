// 受信任生成器共用的 JSON 参数求值器：只解释白名单 AST，不执行脚本。
const UNITS = new Set(['1', 'mm', 'mm2', 'rad', 'deg']);
const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);
const ARITY = {add:[2,16],sub:[2,2],mul:[2,16],div:[2,2],min:[2,16],max:[2,16],hypot:[2,16],sqrt:[1,1],sin:[1,1],cos:[1,1],tan:[1,1],toRad:[1,1],eq:[2,2],ne:[2,2],gt:[2,2],gte:[2,2],lt:[2,2],lte:[2,2],and:[2,16],or:[2,16],not:[1,1]};
const fail = message => { throw new Error(`参数契约：${message}`); };
const finite = value => typeof value === 'number' && Number.isFinite(value);
function object(value, allowed, required, context) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype,null].includes(Object.getPrototypeOf(value))) fail(`${context} 必须是普通对象`);
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string' || FORBIDDEN.has(key) || (allowed && !allowed.includes(key))) fail(`${context} 含未知字段 ${String(key)}`);
    const descriptor = Object.getOwnPropertyDescriptor(value,key);
    if (!descriptor.enumerable || !Object.hasOwn(descriptor,'value')) fail(`${context} 不接受访问器或隐藏字段`);
  }
  for (const key of required) if (!Object.hasOwn(value,key)) fail(`${context} 缺少 ${key}`);
}
function array(value, maximum, context) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype || value.length > maximum) fail(`${context} 数组超限或格式错误`);
  if (Reflect.ownKeys(value).length !== value.length + 1) fail(`${context} 不接受稀疏数组或额外字段`);
  for (let i=0;i<value.length;i++) if (!Object.hasOwn(Object.getOwnPropertyDescriptor(value,String(i)) || {},'value')) fail(`${context} 不接受访问器`);
}
function identifier(value, context) {
  if (typeof value !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,127}$/.test(value) || FORBIDDEN.has(value)) fail(`${context} 标识符非法`);
}
function unit(value) { if (!UNITS.has(value)) fail('不支持的单位'); }
function scalar(value) { return finite(value) || typeof value === 'boolean' || (typeof value === 'string' && value.length <= 512); }
function typed(value, measure='1') {
  if (!scalar(value)) fail('表达式结果必须是有限数值、布尔或短文本');
  if (typeof value !== 'number' && measure !== '1') fail('非数值不能携带物理单位');
  return {value,unit:measure};
}
function numeric(value) { if (!finite(value.value)) fail('数值运算遇到非数值'); }
function boolean(value) { if (typeof value.value !== 'boolean' || value.unit !== '1') fail('条件表达式必须返回布尔值'); return value.value; }
function same(a,b) { if (typeof a.value !== typeof b.value || a.unit !== b.unit) fail('表达式类型或单位不匹配'); }
function combined(a,b,division=false) {
  if (b === '1') return a;
  if (!division && a === '1') return b;
  if (division && a === b) return '1';
  if (!division && a === 'mm' && b === 'mm') return 'mm2';
  if (division && a === 'mm2' && b === 'mm') return 'mm';
  fail(`无法表示的单位运算 ${a} ${division?'/':'×'} ${b}`);
}
function validateValue(spec,value) {
  if (!scalar(value)) fail(`${spec.id} 值非法`);
  if (spec.kind === 'boolean') { if (typeof value !== 'boolean') fail(`${spec.id} 必须是布尔值`); }
  else if (spec.kind === 'enum') { if (!spec.values.includes(value)) fail(`${spec.id} 不在枚举选项中`); }
  else {
    if (!finite(value) || (spec.kind === 'integer' && !Number.isInteger(value))) fail(`${spec.id} 必须是${spec.kind === 'integer'?'整数':'有限数值'}`);
    if ((spec.minimum !== undefined && value < spec.minimum) || (spec.maximum !== undefined && value > spec.maximum)) fail(`${spec.id} 超出允许范围`);
  }
  return typed(value,spec.unit);
}

/** 输入只含可编辑参数；派生值只读。visible 仅控制展示，不丢弃隐藏参数。 */
export function evaluateContract(contract,input={}) {
  object(contract,['schemaVersion','id','version','parameters','derived','constraints'],['schemaVersion','id','version','parameters','derived','constraints'],'契约');
  if (contract.schemaVersion !== 1) fail('不支持的 schemaVersion');
  identifier(contract.id,'契约');
  if (typeof contract.version !== 'string' || !/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(contract.version) || contract.version.length > 80) fail('version 必须是版本字符串');
  array(contract.parameters,128,'parameters'); array(contract.derived,256,'derived'); array(contract.constraints,256,'constraints');
  object(input,null,[],'输入');
  const specs = new Map(), formulas = new Map(), resolved = new Map(), active = new Set(), references = new Set();
  let nodes=0, operations=0;
  function ast(node,depth=0) {
    if (++nodes > 20000 || depth > 64) fail('表达式节点或深度超出预算');
    object(node,['ref','value','unit','op','args'],[],'表达式');
    if (Object.hasOwn(node,'ref')) {
      object(node,['ref'],['ref'],'引用'); identifier(node.ref,'引用'); references.add(node.ref);
    } else if (Object.hasOwn(node,'value')) {
      object(node,['value','unit'],['value'],'常量'); unit(node.unit ?? '1'); typed(node.value,node.unit ?? '1');
    } else {
      object(node,['op','args'],['op','args'],'运算');
      if (typeof node.op !== 'string' || !Object.hasOwn(ARITY,node.op)) fail('未知运算');
      array(node.args,16,'运算参数');
      if (node.args.length < ARITY[node.op][0] || node.args.length > ARITY[node.op][1]) fail(`${node.op} 参数数量错误`);
      for (const child of node.args) ast(child,depth+1);
    }
  }
  for (const spec of contract.parameters) {
    object(spec,['id','kind','unit','default','minimum','maximum','values','visibleWhen','label','meaning','role','step'],['id','kind','unit','default'],'参数');
    identifier(spec.id,'参数'); if (specs.has(spec.id)) fail(`重复参数 ${spec.id}`);
    if (!['number','integer','boolean','enum'].includes(spec.kind)) fail(`${spec.id} 类型不支持`);
    unit(spec.unit);
    if (['boolean','enum'].includes(spec.kind) && spec.unit !== '1') fail(`${spec.id} 必须使用无量纲单位`);
    for (const key of ['minimum','maximum']) if (Object.hasOwn(spec,key) && (!finite(spec[key]) || !['number','integer'].includes(spec.kind))) fail(`${spec.id} 范围定义非法`);
    if (spec.minimum > spec.maximum) fail(`${spec.id} 范围倒置`);
    for (const key of ['label','meaning','role']) if (Object.hasOwn(spec,key) && (typeof spec[key] !== 'string' || !spec[key].trim() || spec[key].length > 1024)) fail(`${spec.id} ${key} 必须是非空短文本`);
    if (Object.hasOwn(spec,'step') && (!['number','integer'].includes(spec.kind) || !finite(spec.step) || spec.step <= 0 || spec.kind === 'integer' && !Number.isInteger(spec.step))) fail(`${spec.id} step 必须是正数且符合参数类型`);
    if (spec.kind === 'enum') {
      array(spec.values,128,`${spec.id} 枚举`);
      if (!spec.values.length || spec.values.some(value => !(finite(value) || typeof value === 'string' && value.length <= 512)) || new Set(spec.values).size !== spec.values.length) fail(`${spec.id} 枚举选项非法或重复`);
    } else if (Object.hasOwn(spec,'values')) fail(`${spec.id} 非枚举参数不能定义选项`);
    validateValue(spec,spec.default); specs.set(spec.id,spec);
    if (Object.hasOwn(spec,'visibleWhen')) ast(spec.visibleWhen);
  }
  for (const derived of contract.derived) {
    object(derived,['id','unit','expression'],['id','unit','expression'],'派生参数'); identifier(derived.id,'派生参数'); unit(derived.unit);
    if (specs.has(derived.id) || formulas.has(derived.id)) fail(`重复参数 ${derived.id}`);
    formulas.set(derived.id,derived); ast(derived.expression);
  }
  const constraintIds=new Set();
  for (const constraint of contract.constraints) {
    object(constraint,['id','expression','message','when'],['id','expression','message'],'约束'); identifier(constraint.id,'约束');
    if (constraintIds.has(constraint.id)) fail(`重复约束 ${constraint.id}`); constraintIds.add(constraint.id);
    if (typeof constraint.message !== 'string' || !constraint.message.trim() || constraint.message.length > 1024) fail('约束提示必须是非空短文本');
    ast(constraint.expression); if (Object.hasOwn(constraint,'when')) ast(constraint.when);
  }
  for (const ref of references) if (!specs.has(ref) && !formulas.has(ref)) fail(`未知引用 ${ref}`);
  for (const key of Object.keys(input)) { identifier(key,'输入'); if (!specs.has(key)) fail(`${key} 是未知或只读参数`); }
  function resolve(id,depth=0) {
    if (depth > 64) fail('参数依赖深度超出预算');
    if (resolved.has(id)) return resolved.get(id);
    if (active.has(id)) fail(`循环依赖 ${id}`);
    active.add(id);
    let result;
    if (specs.has(id)) { const spec=specs.get(id); result=validateValue(spec,Object.hasOwn(input,id)?input[id]:spec.default); }
    else {
      const derived=formulas.get(id); if (!derived) fail(`未知引用 ${id}`);
      result=evaluate(derived.expression,depth+1); numeric(result); if (result.unit !== derived.unit) fail(`${id} 派生单位不匹配`);
    }
    active.delete(id); resolved.set(id,result); return result;
  }
  function evaluate(node,depth=0) {
    if (++operations > 40000 || depth > 128) fail('求值运算或深度超出预算');
    if (Object.hasOwn(node,'ref')) return resolve(node.ref,depth+1);
    if (Object.hasOwn(node,'value')) return typed(node.value,node.unit ?? '1');
    const args=node.args.map(child=>evaluate(child,depth+1)), [a,b]=args, op=node.op;
    if (op === 'not') return typed(!boolean(a));
    if (op === 'and' || op === 'or') { const values=args.map(boolean); return typed(op === 'and'?values.every(Boolean):values.some(Boolean)); }
    if (op === 'eq' || op === 'ne') { same(a,b); return typed(op === 'eq'?a.value===b.value:a.value!==b.value); }
    args.forEach(numeric);
    if (['add','sub','min','max','hypot','gt','gte','lt','lte'].includes(op)) args.slice(1).forEach(value=>same(a,value));
    if (op === 'gt') return typed(a.value>b.value);
    if (op === 'gte') return typed(a.value>=b.value);
    if (op === 'lt') return typed(a.value<b.value);
    if (op === 'lte') return typed(a.value<=b.value);
    if (op === 'add') return typed(args.reduce((sum,value)=>sum+value.value,0),a.unit);
    if (op === 'sub') return typed(a.value-b.value,a.unit);
    if (op === 'min' || op === 'max' || op === 'hypot') return typed(Math[op](...args.map(value=>value.value)),a.unit);
    if (op === 'mul') return args.reduce((product,value)=>typed(product.value*value.value,combined(product.unit,value.unit)));
    if (op === 'div') { if (b.value === 0) fail('除数不能为零'); return typed(a.value/b.value,combined(a.unit,b.unit,true)); }
    if (op === 'sqrt') { if (a.value < 0 || !['1','mm2'].includes(a.unit)) fail('sqrt 只接受非负无量纲值或面积'); return typed(Math.sqrt(a.value),a.unit==='mm2'?'mm':'1'); }
    if (op === 'toRad') { if (a.unit !== 'deg') fail('toRad 只接受角度 deg'); return typed(a.value*Math.PI/180,'rad'); }
    if (['sin','cos','tan'].includes(op)) { if (a.unit !== 'rad') fail(`${op} 只接受弧度 rad`); return typed(Math[op](a.value)); }
    fail(`未知运算 ${op}`);
  }
  const values={}, visible={};
  for (const id of [...specs.keys(),...formulas.keys()]) values[id]=resolve(id).value;
  for (const spec of specs.values()) visible[spec.id]=Object.hasOwn(spec,'visibleWhen')?boolean(evaluate(spec.visibleWhen)):true;
  for (const constraint of contract.constraints) {
    const enabled=Object.hasOwn(constraint,'when')?boolean(evaluate(constraint.when)):true;
    const passed=boolean(evaluate(constraint.expression));
    if (enabled && !passed) fail(`[${constraint.id}] ${constraint.message}`);
  }
  return {values,visible};
}

/** 重复部件从 1 起编号；数量缩减再恢复时，未删除部分的标识不漂移。 */
export function repeatItems(count,prefix,build) {
  if (!Number.isInteger(count) || count < 0 || count > 256) fail('重复部件数量必须为 0～256 的整数');
  identifier(prefix,'重复部件前缀');
  if (typeof build !== 'function') fail('重复部件需要受信任的生成函数');
  return Array.from({length:count},(_,index)=>{
    const id=`${prefix}-${index+1}`, result=build(index,id);
    object(result,null,[],'重复部件');
    if (Object.hasOwn(result,'id') && result.id !== id) fail('生成函数不能改变重复部件稳定标识');
    return {...result,id};
  });
}

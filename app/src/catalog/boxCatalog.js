import {rigidHolds} from './rigidReview.js';
// 专业盒型目录：可浏览目录与可执行几何注册分离，planned 项绝不进入 TPLS。
import { CASES } from '../dieline/rigidCase.js';
import { MATS, TPLS } from '../dieline/templates.js';
import { EXPANSION_ENTRIES } from '../dieline/expansionRegistry.js';
import { SPECIALTY_ENTRIES } from '../dieline/specialtyRegistry.js';
import { PLANNED_RECOMMENDATIONS, RECOMMENDED_AVAILABLE_ORDER } from './recommended100.js';
import ruleReview from '../../catalog/rule-review.json' with { type: 'json' };

// 定制集合独立于制造体系，同一款仍保留其真实结构家族。
export const CUSTOMER_CUSTOM_COLLECTION = 'customer-custom';
export const CATALOG_COLLECTIONS = [
  { id: 'professional', name: '专业结构', description: '按制造体系和结构家族选择专业包装。' },
  { id: CUSTOMER_CUSTOM_COLLECTION, name: '定制盒型', description: '按特殊使用场景开发的结构；沿用参数、刀版、设计、3D 成型与工程保存流程。' }
];

export const PRODUCT_CLASSES = [
  { id: 'paper-bag', code: 'BAG', name: '礼品手提纸袋', shortName: '纸袋', description: '纸张侧褶、折口、糊底与提手组合；按制袋工艺归类，礼赠是用途，不套用纸盒编号。' },
  { id: 'paper-tube', code: 'TUBE', name: '卷制圆筒纸盒', shortName: '圆筒', description: '连续正圆卷制纸管与独立端盖装配；不同于卡纸压痕形成的多棱近似圆筒。' },
  { id: 'folding-carton', code: 'CARTON', name: '折叠彩盒', shortName: '彩盒', description: '卡纸经模切、压痕、折叠与糊盒成型，主要参考 ECMA。' },
  { id: 'corrugated-case', code: 'CORR', name: '瓦楞纸箱', shortName: '瓦楞', description: '瓦楞纸板运输、电商与陈列包装，主要参考 FEFCO。' },
  { id: 'rigid-set-up-box', code: 'RIGID', name: '灰板裱纸精装盒', shortName: '精装盒', aliases: ['硬盒', '礼盒'], description: '灰板、面纸与里纸组合裱糊的多部件硬盒；礼赠属于用途标签，不套用折叠彩盒模型。' },
  { id: 'fitment-accessory', code: 'FIT', name: '内件与附件', shortName: '内件', description: '与主包装配合的隔板、内托、衬垫与缓冲件，可使用不同材料体系。' }
];

export const MATERIAL_SYSTEMS = [
  { id: 'paper-tube-board', name: '卷制纸管' },
  { id: 'paperboard', name: '卡纸' },
  { id: 'corrugated-board', name: '瓦楞纸板' },
  { id: 'greyboard-wrap', name: '灰板裱纸' },
  { id: 'molded-pulp', name: '模塑纸浆' },
  { id: 'foam', name: '泡棉' },
  { id: 'plastic', name: '塑料' },
  { id: 'mixed', name: '复合材料' }
];

export const STRUCTURAL_FAMILIES = [
  { id: 'conical-sleeve', name: '圆台杯套与围套' },
  { id: 'gusset-bag', name: '侧褶手提袋' },
  { id: 'round-tube', name: '卷制圆筒' },
  { id: 'pad', name: '平垫板' },
  { id: 'liner', name: '围衬与套衬' },
  { id: 'tube', name: '管式盒' },
  { id: 'ready-glued', name: '预粘成型盒' },
  { id: 'telescope', name: '套合盒' },
  { id: 'slide', name: '抽拉与套筒' },
  { id: 'specialty', name: '异形结构' },
  { id: 'slotted', name: '开槽箱' },
  { id: 'folder', name: '折叠包裹箱' },
  { id: 'tray', name: '托盘' },
  { id: 'lid-base', name: '精装天地盖' },
  { id: 'book-style', name: '书型与磁吸', aliases: ['书型盒', '翻盖盒'] },
  { id: 'shoulder-neck', name: '肩颈盒' },
  { id: 'collapsible', name: '可折叠精装盒' },
  { id: 'divider', name: '隔板' },
  { id: 'folded-insert', name: '折叠内托' },
  { id: 'cushion', name: '衬垫与缓冲' }
];

const CURRENT_META = {
  ...Object.fromEntries(SPECIALTY_ENTRIES.map(e=>[e.id,{name:e.name,catalogCollection:e.catalogCollection||'professional',aliases:e.aliases||[e.standardCode?`FEFCO ${e.standardCode}`:e.productClass==='paper-bag'?'纸袋':e.productClass==='paper-tube'?'圆柱盒':e.name],summary:e.summary,useCases:e.useCases||PLANNED_RECOMMENDATIONS.find(r=>r.id===`planned:${e.id}`)?.useCases||['礼赠','零售包装'],standard:e.standardCode?{authority:'FEFCO',code:e.standardCode,mappingStatus:'unverified'}:null}])),
  ...Object.fromEntries(EXPANSION_ENTRIES.map(e=>[e.id,{name:e.name,aliases:e.standardCode?[`FEFCO ${e.standardCode}`]:[`${e.baseTpl} 功能变体`],summary:e.summary,useCases:e.productClass==='fitment-accessory'?['内衬','分隔防护']:e.productClass==='corrugated-case'?['运输','电商包装']:['礼赠','零售包装'],functionalVariant:!!e.functionalVariant,baseTpl:e.baseTpl||null,standard:e.standardCode?{authority:'FEFCO',code:e.standardCode,mappingStatus:'unverified'}:null}])),
  'fefco-0202': { name: '搭接摇盖开槽箱', aliases: ['OSC', 'FEFCO 0202'], summary: '上下摇盖等深，对向外摇盖部分搭接；搭接量独立可调。', useCases: ['运输', '仓储', '长条产品'], standard: { authority: 'FEFCO', code: '0202', mappingStatus: 'unverified' } },
  'fefco-0204': { name: '内外摇盖对口箱', aliases: ['CSSC', 'FEFCO 0204'], summary: '外摇盖按 W/2、内摇盖按 L/2 展开，内外两层分别对口。', useCases: ['运输', '易损品', '底面覆盖'], standard: { authority: 'FEFCO', code: '0204', mappingStatus: 'unverified' } },
  'rigid-rope-handle': { name: '穿绳提手天地盖', aliases: ['打孔提绳礼盒', '双侧穿绳盒'], summary: '前后长侧墙各开两个圆孔，配两根提绳；孔径、孔距、孔位与提绳预览独立可调。', useCases: ['礼赠', '文创', '伴手礼'], standard: null },
  rte: {
    name: '反向插口折叠彩盒', aliases: ['反插盒', 'RTE'], summary: '单片管式盒，顶底插口方向相反。',
    useCases: ['美妆', '日化', '食品'], standard: { authority: 'ECMA', code: 'A 类', mappingStatus: 'unverified' }
  },
  ste: {
    name: '同向插口折叠彩盒', aliases: ['直插盒', 'STE'], summary: '单片管式盒，顶底插口方向一致。',
    useCases: ['药品', '电子', '日化'], standard: { authority: 'ECMA', code: 'A 类', mappingStatus: 'unverified' }
  },
  mailer: {
    name: '一片式折叠邮寄盒', aliases: ['飞机盒', 'Mailer'], summary: '瓦楞一片成型、侧耳插锁的免胶邮寄结构。',
    useCases: ['电商', '订阅盒', '礼赠'], standard: { authority: 'FEFCO', code: '04 系列', mappingStatus: 'unverified' }
  },
  'fefco-0200': {
    name: '半开槽箱', aliases: ['HSC', 'FEFCO 0200'], summary: '一端开放、另一端设对口摇盖，可配独立盖或用于套合包装。',
    useCases: ['家电', '展示', '套合箱'], standard: { authority: 'FEFCO', code: '0200', mappingStatus: 'unverified' }
  },
  'fefco-0201': {
    name: '普通开槽箱', aliases: ['RSC', 'FEFCO 0201'], summary: '上下外摇盖对口的常用运输与仓储瓦楞纸箱。',
    useCases: ['运输', '电商', '仓储'], standard: { authority: 'FEFCO', code: '0201', mappingStatus: 'unverified' }
  },
  'fefco-0203': {
    name: '全叠盖开槽箱', aliases: ['FOL', 'FEFCO 0203'], summary: '上下外摇盖完整重叠，增加顶部、底部的覆盖与缓冲。',
    useCases: ['重物', '运输', '堆码'], standard: { authority: 'FEFCO', code: '0203', mappingStatus: 'unverified' }
  },
  'fefco-0409': {
    name: '五片式包裹箱', aliases: ['Five Panel Folder', 'FEFCO 0409'], summary: 'H-W-H-W-H 五片纵向板围绕扁平或长条产品包裹，两端设封口翼。',
    useCases: ['书籍', '画框', '印刷品'], standard: { authority: 'FEFCO', code: '0409', mappingStatus: 'unverified' }
  },
  'fefco-0427': {
    name: '滚边邮寄盒', aliases: ['披萨式邮寄盒', 'Roll-end Mailer', 'FEFCO 0427'], summary: '铰接盖、滚折侧墙与插锁耳组成的一片式免胶邮寄结构。',
    useCases: ['电商', '披萨', '订阅盒'], standard: { authority: 'FEFCO', code: '0427', mappingStatus: 'unverified' }
  },
  'corrugated-retail-display': {
    name: '货架展示托盘', aliases: ['开放式瓦楞陈列托盘', 'Display Tray'], summary: '带四枚粘接耳的开放式瓦楞陈列托盘；当前不包含运输罩和撕裂转换。',
    useCases: ['零售', '陈列', '快消'], standard: { authority: 'FEFCO', code: '08 系列参考', mappingStatus: 'unverified' }
  },
  'rigid-lid-base': {
    name: '灰板裱纸天地盖', aliases: ['精装天地盖','精装礼盒','RLB','rigid box','rigid lid and base'], summary: 'L1 设计审稿。盖、底各一张连续面纸，分件灰板直拼。未经工厂签样，禁止投产。',
    useCases: ['珠宝', '礼赠', '数码'], standard: null
  },
  'rigid-drawer': {
    name: '精装抽屉礼盒', aliases: ['火柴盒式礼盒','精装抽屉盒','RDR','rigid drawer'], summary: 'L1 审稿。内抽与齐口套筒独立裱纸。2 mm 灰板，宽高总间隙各 1.6 mm。禁止投产。',
    useCases: ['珠宝', '美妆', '礼赠'], standard: null
  },
  'rigid-book-magnetic': {
    name: '书型磁吸礼盒', aliases: ['翻盖磁吸盒','书型磁吸盒','书型盒','RBM','rigid magnetic','rigid book','magnetic box'], summary: 'L1 审稿。四片书壳共用一张裱纸，另有书壳里纸和底托裱纸。磁位仅示意，禁止投产。',
    useCases: ['酒类', '珠宝', '高端礼赠'], standard: null
  },
  'rigid-shoulder-neck': {
    name: '肩颈天地盖', aliases: ['肩盒'], summary: '底盒、凸出内颈与上盖组成的三层精装套合关系。',
    useCases: ['香水', '珠宝', '高端礼赠'], standard: null
  },
  'rigid-collapsible': {
    name: '可折叠精装盒', aliases: ['折叠磁吸礼盒'], summary: '灰板面板以软连接和磁吸前襟组成，可平折运输后再撑开。',
    useCases: ['电商礼赠', '服饰', '酒类'], standard: null
  },
  'fitment-divider': {
    name: '单组开槽十字隔板', aliases: ['四格十字隔板', 'Cross Divider'], summary: '两片开口方向相反的隔板互插形成固定四格；当前不生成可变井字格。',
    useCases: ['瓶装', '玻璃器皿', '运输防护'], standard: { authority: 'FEFCO', code: '09 系列参考', mappingStatus: 'unverified' }
  },
  'fitment-folded-insert': {
    name: '一片式折叠围边内托', aliases: ['无开孔卡纸内托', 'Folded Insert'], summary: '一片卡纸由承托底面、四片围边与四枚角部粘接耳组成；不包含产品孔位或卡槽。',
    useCases: ['美妆', '电子', '文创'], standard: null
  },
  'fitment-cushion': {
    name: '成对瓦楞 U 型端撑', aliases: ['瓦楞端部缓冲', 'U Cushion Pair'], summary: '两件相同的三片式瓦楞 U 型端撑组成几何缓冲组件；不推定跌落或运输性能。',
    useCases: ['家电', '数码', '易碎品'], standard: null
  },
  lidbase: {
    name: '卡纸折叠天地盖', aliases: ['天地盖', '双托盘'], summary: '两片卡纸折叠托盘套合，不等同灰板精装天地盖。',
    useCases: ['食品', '轻礼盒', '服饰'], standard: null
  },
  drawer: {
    name: '卡纸折叠抽屉盒', aliases: ['抽屉盒', '套筒盒'], summary: '折叠内托与卡纸套筒组合，不等同精装抽屉礼盒。',
    useCases: ['饰品', '文创', '小礼品'], standard: null
  },
  'auto-bottom': {
    name: '自动锁底插口盒', aliases: ['自动底盒', 'Auto-bottom'], summary: '预粘后撑开成底；当前联动折叠为软件近似，尚未完成生产核型。',
    useCases: ['美妆', '保健品', '咖啡'], standard: { authority: 'ECMA', code: 'A60.20.00.03', mappingStatus: 'unverified' }
  },
  'lock-bottom': {
    name: '1-2-3 锁底插口盒', aliases: ['锁底盒', 'Snap-lock'], summary: '先折前底片，再收两侧翼，最后扣入后锁舌。分步预览尚未模拟插槽穿入与纸厚干涉。',
    useCases: ['食品', '瓶装', '日化'], standard: { authority: 'ECMA', code: 'A55 series', mappingStatus: 'unverified' }
  },
  'open-sleeve': {
    name: '独立卡纸套筒', aliases: ['腰封', 'Sleeve'], summary: '两端开口的四面套筒，可配内托或作为产品腰封。',
    useCases: ['食品', '文创', '组合包装'], standard: { authority: 'ECMA', code: 'A01.01.00.00', mappingStatus: 'unverified' }
  },
  pillow: {
    name: '枕头盒', aliases: ['Pillow Box'], summary: '弧线端部刀版与连续曲面 3D 成型，适用于小型轻质产品。',
    useCases: ['饰品', '糖果', '促销品'], standard: { authority: 'ECMA', code: 'F70.01.00.00', mappingStatus: 'unverified' }
  },
  cyl: {
    name: '24 棱近似圆筒折叠盒', aliases: ['近似圆筒盒', 'CYL'], summary: '以 24 段压痕近似圆筒，不是卷管精装圆筒。',
    useCases: ['茶叶', '香氛', '文创'], standard: null
  },
  hex: {
    name: '六棱筒式折叠盒', aliases: ['六边形盒', 'HEX'], summary: '单片纵向糊口的六棱异形筒盒。',
    useCases: ['糖果', '礼赠', '文创'], standard: { authority: 'ECMA', code: 'C/D 类', mappingStatus: 'unverified' }
  }
};

const STANDARD_META = {
  ECMA: { edition: 'revised-2009', sourceUrl: 'https://ecma.org/uploads/Bestanden/ECMA%20Sales%20Toolkit/ECMA%20Support%20Tools/New%202022/ECMA%20Codes%20EN%202022.pdf' },
  FEFCO: { edition: '12', sourceUrl: 'https://www.fefco.org/technical-information/fefco-code' }
};
const standardSummary = standard => standard ? { ...STANDARD_META[standard.authority], ...standard, mappingStatus: 'unverified' } : null;

const available = TPLS.map(tpl => {
  const meta = CURRENT_META[tpl.id];
  const recommendation = PLANNED_RECOMMENDATIONS.find(e=>e.id===`planned:${tpl.id}`);
  return {
    id: tpl.definitionId,
    tplId: tpl.id,
    definitionId: tpl.definitionId,
    productClass: tpl.productClass,
    familyId: tpl.familyId,
    defaultMatId: tpl.defaultMatId,
    materialSystems: tpl.materialSystemIds,
    catalogCollection: 'professional',
    availability: 'available',
    capabilityLabel: '参数化可用',
    validationSummary: { softwareContract: 'passed', ruleReview: ruleReview.templates[tpl.id]?.status || 'not-run', expertGeometryReview: 'not-reviewed', physicalSample: 'not-tested' },
    ...meta,
    ...(tpl.id.startsWith('custom-diamond-counter-') ? { aliases: [...new Set([...(meta.aliases || []), '手机钻石计数盒'])], useCases: ['钻石计数', '手机俯拍'] } : {}),
    ...(recommendation ? {selectionReason:recommendation.selectionReason,sourceScope:recommendation.sourceScope,sourceUrls:recommendation.sourceUrls} : {}),
    standard: standardSummary(meta.standard)
  };
});

const implementedIds = new Set(available.map(e=>e.tplId));
// 计划提升为可用时由实际注册自动去重；不删除来源与推荐理由，目录总数不靠重复记录增长。
const planned = PLANNED_RECOMMENDATIONS.filter(e=>!implementedIds.has(e.id.replace(/^planned:/,''))).map(e=>({...e,catalogCollection:'professional',tplId:null,definitionId:null,availability:'planned',capabilityLabel:'待开发 · 不可创建',validationSummary:{softwareContract:'not-run',ruleReview:'not-run',expertGeometryReview:'not-reviewed',physicalSample:'not-tested'}}));

const order = new Map(RECOMMENDED_AVAILABLE_ORDER.map((id,index)=>[id,index]));
export const BOX_CATALOG = available.sort((a,b)=>(order.get(a.tplId)??999)-(order.get(b.tplId)??999)).concat(planned);

export const boxCatalogEntryOf = tplId => tplId ? BOX_CATALOG.find(x => x.tplId === tplId) || null : null;

// TPLS 和 BOX_CATALOG 仍供旧工程解码和几何回归。精装结构尚无经核定的工厂版本，
// 不能由工程字段、理论规则、印前检查或用户签名自行解锁。
export const RIGID_HOLD = '该精装盒尚未完成结构审核和工厂签样，已暂停新建。历史工程仅供校对，禁止投产。';
export const reviewOnly = entry => entry?.productClass === 'rigid-set-up-box';
// 新建与生产是两项独立权限。L1 只能设计并导出校对件，所有精装仍受 reviewOnly 约束。
export const isDesignProof = id => ['rigid-lid-base','rigid-drawer','rigid-book-magnetic'].includes(id);
export const selectionHeld = entry => reviewOnly(entry) && !isDesignProof(entry.tplId??entry.id);
export const SELECTABLE_CATALOG = BOX_CATALOG.filter(entry => !selectionHeld(entry) && entry.availability === 'available');
export const holdReason = tpl => RIGID_HOLD+(rigidHolds[tpl]||'');
export function requireSelectable(tpl) {
  const entry = boxCatalogEntryOf(tpl);
  if (selectionHeld(entry)) throw Error(holdReason(tpl));
  if (entry?.availability !== 'available') throw Error(`未知或未实现盒型：${tpl}`);
  return entry;
}

// 界面和 Agent 共用的可选范围。旧工程中的既有值照常读取。
export const stocksOf = (tpl,legacy=false) => MATS.filter(mat => (legacy||!CASES[tpl]||mat.t===2) && boxCatalogEntryOf(tpl).materialSystems.includes(mat.materialSystemId));
export const BLEED_SPEC = { key: 'bleed', label: '出血', unit: 'mm', minimum: 0, maximum: 10 };

export const productClassOf = id => PRODUCT_CLASSES.find(x => x.id === id) || null;
export const structuralFamilyOf = id => STRUCTURAL_FAMILIES.find(x => x.id === id) || null;
export const materialSystemOf = id => MATERIAL_SYSTEMS.find(x => x.id === id) || null;

export function standardLabelOf(entry) {
  if(entry?.catalogCollection===CUSTOMER_CUSTOM_COLLECTION)return '定制结构 · 实物打样待验证';
  if(entry?.availability==='planned'&&!entry.standard)return '选型规划 · 无精确标准映射';
  if(entry?.functionalVariant)return '功能变体 · 非独立标准编号';
  if (!entry || !entry.standard) return '自定义结构 · 尚未映射标准';
  if (String(entry.standard.code).includes('系列参考')) return `${entry.standard.authority} ${entry.standard.code} · 非精确代码`;
  const suffix = entry.standard.mappingStatus === 'verified-metadata-only' ? '元数据已核' : '结构待核对';
  return `${entry.standard.authority} ${entry.standard.code} · ${suffix}`;
}

import { ASSORTMENT, assortmentOf } from './assortment.js';
import { BOX_CATALOG, SELECTABLE_CATALOG, selectionHeld, productClassOf, structuralFamilyOf } from './boxCatalog.js';

const TABS = {
  simple: e => !!assortmentOf(e.tplId),
  rigid: e => e.productClass==='rigid-set-up-box',
  custom: e => e.catalogCollection==='customer-custom'
};

const textOf = e => {
  const group=assortmentOf(e.tplId), type=productClassOf(e.productClass);
  return [e.name,e.tplId,...e.aliases,e.standard?.code,...e.useCases,type?.name,...type?.aliases||[],
    ...structuralFamilyOf(e.familyId)?.aliases||[],group?.name,group?.variants.find(v=>v.tpl===e.tplId)?.name,
    ...group?.uses||[],...group?.styles.map(p=>p.name)||[]].join(' ').toLocaleLowerCase();
};

// 同一族里也有普通卡纸天地盖。仅拦截明确指定精装工艺或已下线结构的查询。
export function heldBoxQuery(query) {
  const q=query?.trim().toLowerCase();
  if(!q)return false;
  if(SELECTABLE_CATALOG.some(e=>e.name.toLowerCase()===q||e.tplId===q))return false;
  if(/磁吸|书型盒|magnetic/.test(q))return true;
  if(/精装|灰板|硬盒|\brigid\b/.test(q) && /抽屉|提手|提绳|穿绳|肩颈|翻盖|折叠|开窗|双门|心形|八边|半圆|drawer|window|handle|shoulder|hinge|book|collapsible/.test(q))return true;
  return BOX_CATALOG.some(e=>selectionHeld(e)&&[e.tplId,e.name,...e.aliases].some(s=>s&&q.includes(s.toLowerCase())));
}

// 搜索覆盖全部可选盒型，当前入口的结果排在前面。
export function filterBoxCatalog(catalog, { tab='all', category='all', family='all', availability='all', query='' } = {}) {
  const q=query.trim().toLocaleLowerCase();
  if(heldBoxQuery(q))return [];
  const inTab=TABS[tab] || (()=>true);
  const matches=catalog.filter(e=>!selectionHeld(e) && (q || inTab(e))
    && (category==='all' || e.productClass===category) && (family==='all' || e.familyId===family)
    && (availability==='all' || e.availability===availability) && textOf(e).includes(q));
  const exact=matches.find(e=>e.tplId===q);
  const found=exact ? [exact] : [...matches.filter(inTab),...matches.filter(e=>!inTab(e))];
  if(tab!=='simple')return found;
  const featured=ASSORTMENT.flatMap(group=>{
    const variants=group.variants.filter(v=>found.some(e=>e.tplId===v.tpl));
    const first=found.find(e=>e.tplId===variants[0]?.tpl);
    return first?[{...first,name:exact?first.name:group.name,group,variants}]:[];
  });
  return [...featured,...found.filter(e=>!inTab(e))];
}

// 需求多为短语，例如“磁吸精装酒盒”。按中文双字和英文单词比对同一份搜索文字，只留重合最多的盒型。
export function boxesForUse(catalog, use) {
  if(heldBoxQuery(use))return [];
  const words=use.toLocaleLowerCase().match(/[a-z0-9]+|[\u4e00-\u9fff]+/g) || [];
  const parts=[...new Set(words.flatMap(word=>/[a-z0-9]/.test(word) ? /^box(es)?$/.test(word)?[]:[word] : [...word.slice(1)].map((char,i)=>word[i]+char)))];
  const scored=catalog.filter(entry=>!selectionHeld(entry)).map(entry=>{
    const text=textOf(entry);
    return {entry,score:parts.filter(part=>text.includes(part)).length};
  });
  const best=Math.max(0,...scored.map(item=>item.score));
  return best ? scored.filter(item=>item.score===best).map(item=>item.entry) : [];
}

import { ASSORTMENT, assortmentOf } from './assortment.js';
import { productClassOf, structuralFamilyOf } from './boxCatalog.js';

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

// 入口只限定浏览范围。搜索覆盖全部盒型，当前入口的结果排在前面。
export function filterBoxCatalog(catalog, { tab='all', category='all', family='all', availability='all', query='' } = {}) {
  const q=query.trim().toLocaleLowerCase();
  const inTab=TABS[tab] || (()=>true);
  const matches=catalog.filter(e=>(q || inTab(e))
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
  const words=use.toLocaleLowerCase().match(/[a-z0-9]+|[\u4e00-\u9fff]+/g) || [];
  const parts=[...new Set(words.flatMap(word=>/[a-z0-9]/.test(word) ? /^box(es)?$/.test(word)?[]:[word] : [...word.slice(1)].map((char,i)=>word[i]+char)))];
  const scored=catalog.map(entry=>{
    const text=textOf(entry);
    return {entry,score:parts.filter(part=>text.includes(part)).length};
  });
  const best=Math.max(0,...scored.map(item=>item.score));
  return best ? scored.filter(item=>item.score===best).map(item=>item.entry) : [];
}

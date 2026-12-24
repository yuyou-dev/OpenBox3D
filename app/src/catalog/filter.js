import { ASSORTMENT, assortmentOf } from './assortment.js';
import { productClassOf, structuralFamilyOf } from './boxCatalog.js';

const TABS = {
  simple: e => !!assortmentOf(e.tplId),
  rigid: e => e.productClass==='rigid-set-up-box',
  custom: e => e.catalogCollection==='customer-custom'
};

// 入口只限定浏览范围。搜索覆盖全部盒型，当前入口的结果排在前面。
export function filterBoxCatalog(catalog, { tab='all', category='all', family='all', availability='all', query='' } = {}) {
  const q=query.trim().toLocaleLowerCase();
  const inTab=TABS[tab] || (()=>true);
  const matches=catalog.filter(e=>{
    const group=assortmentOf(e.tplId);
    const variant=group?.variants.find(v=>v.tpl===e.tplId);
    const type=productClassOf(e.productClass);
    return (q || inTab(e))
      && (category==='all' || e.productClass===category) && (family==='all' || e.familyId===family)
      && (availability==='all' || e.availability===availability)
      && [e.name,e.tplId,...e.aliases,e.standard?.code,...e.useCases,type?.name,...type?.aliases||[],
        ...structuralFamilyOf(e.familyId)?.aliases||[],group?.name,variant?.name,
        ...group?.uses||[],...group?.styles.map(p=>p.name)||[]].join(' ').toLocaleLowerCase().includes(q);
  });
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

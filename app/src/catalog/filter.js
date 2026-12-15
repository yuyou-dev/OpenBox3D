import { ASSORTMENT, assortmentOf } from './assortment.js';
export function filterBoxCatalog(catalog, { tab='all', category='all', family='all', availability='all', query='' } = {}) {
  const q=query.trim().toLocaleLowerCase();
  const matches=catalog.filter(e=>{
    const group=assortmentOf(e.tplId);
    const variant=group?.variants.find(v=>v.tpl===e.tplId);
    return (tab!=='simple' || group) && (tab!=='archive' || !group)
      && (tab!=='custom' || e.catalogCollection==='customer-custom')
      && (category==='all' || e.productClass===category) && (family==='all' || e.familyId===family)
      && (availability==='all' || e.availability===availability)
      && [e.name,e.tplId,...e.aliases,e.standard?.code,...e.useCases,group?.name,variant?.name,
        ...group?.uses||[],...group?.styles.map(p=>p.name)||[]].join(' ').toLocaleLowerCase().includes(q);
  });
  const exact=matches.find(e=>e.tplId===q);
  if (exact) return tab==='simple' ? [{...exact,group:assortmentOf(q),variants:assortmentOf(q).variants.filter(v=>v.tpl===q)}] : [exact];
  if(tab!=='simple')return matches;
  return ASSORTMENT.flatMap(group=>{
    const variants=group.variants.filter(v=>matches.some(e=>e.tplId===v.tpl));
    return variants.length?[{...matches.find(e=>e.tplId===variants[0].tpl),name:group.name,group,variants}]:[];
  });
}

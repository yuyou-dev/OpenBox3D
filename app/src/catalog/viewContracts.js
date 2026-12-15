// 新盒型跨视图准入声明：显式登记，不从“已经注册”推断已经验收。
import document from '../../catalog/view-contracts.json' with { type: 'json' };
export const VIEW_CONTRACTS = document;
export const viewContractOf = tplId => document.templates[tplId] || null;
export const viewContractLimitationsOf = tplId => viewContractOf(tplId)?.limitations || ['尚未登记跨视图规范，不得标记适配通过。'];
export function assertViewContractCoverage(catalog, data = document) {
  const entries = catalog.filter(e => e.tplId), ids = new Set(entries.map(e => e.tplId));
  for (const entry of entries) {
    const item = data.templates[entry.tplId];
    if (!item) throw new Error(`${entry.tplId} 缺少跨视图准入声明`);
    if (item.family !== entry.productClass || !data.families[item.family]) throw new Error(`${entry.tplId} 制造体系声明不匹配`);
    if (item.design.status === 'pending-adaptation' && (item.design.strategy !== 'source-layout' || !item.limitations.length)) throw new Error(`${entry.tplId} 待适配必须保留源排版并说明限制`);
  }
  for (const id of Object.keys(data.templates)) if (!ids.has(id)) throw new Error(`${id} 跨视图声明没有对应运行盒型`);
  return entries.length;
}

// JSON-only release adaptation shared by UI, API and project provenance.
export const MATERIAL_METADATA_FIELDS = ['provider', 'providerVersion', 'release', 'digest', 'physicalReference', 'processRequirements', 'deliveryProfiles', 'evidence', 'renderProfile', 'derivedFrom', 'extensions', 'entrySnapshot', 'providerInfo'];
export function materialMetadata(value) {
  return Object.fromEntries(MATERIAL_METADATA_FIELDS.filter(key => value[key] !== undefined).map(key => [key, structuredClone(value[key])]));
}
export const materialIdentity = value => [value.provider || 'box3d-pro-local', value.id, value.revision, value.digest || ''].join(':');
export function materialFromEntry(manifest, entry, envelope) {
  return { ...envelope.definition, ...materialMetadata(envelope), provider: manifest.provider.id,
    providerVersion: manifest.provider.version, providerInfo: structuredClone(manifest.provider), entrySnapshot: structuredClone(envelope), release: structuredClone(manifest.release), digest: entry.digest, builtin: true };
}
export function materialSupportReport(material) {
  const warnings = [...(material.processRequirements?.warnings || [])];
  for (const category of ['paper', 'film']) if (material.renderProfile?.[category] && material.renderProfile[category].id !== (material.parameters || material.snapshot)?.[category + '3d']) warnings.push({code:'snapshot-profile-conflict',severity:'warning',message:'历史材质的选择与渲染快照不一致；保留原外观，请确认后另存修复副本。'});
  if (Object.keys(material.extensions || {}).length) warnings.push({code:'extensions-retained',severity:'warning',message:'扩展元数据随工程保留；当前渲染器未消费这些扩展字段。'});
  const production = material.evidence?.status || material.processRequirements?.productionStatus || 'unverified';
  if (production !== 'verified' && !warnings.some(w => w.code === 'production-unverified')) warnings.push({ code: 'production-unverified', severity: 'warning', message: '生产适性尚未核验；允许展示和导出，生产前需供应商及印厂确认。' });
  if (material.renderProfile?.paper?.transmission > 0) warnings.push({ code: 'transmission-preview', severity: 'warning', message: '透光为实时渲染近似；实际透射率、背印与多层遮挡需实物确认。' });
  if (['luminous', 'thermal', 'flock', 'texture'].includes(material.category)) warnings.push({ code: 'special-process-preview', severity: 'warning', message: '屏幕效果只表达材料状态；输出保留专用工艺覆盖和参数，不声明生产性能。' });
  return { identity: materialIdentity(material), software: 'supported', preview: 'supported', editable: true, exportAllowed: true, production, warnings };
}

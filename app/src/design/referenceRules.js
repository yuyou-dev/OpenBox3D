// 共用参考图顺序、角色和数量约束。图源限制由各入口另行校验。
export const MAX_REFERENCES = 4;
export function imageReferences(body, { required = false } = {}, checkSource) {
  const refs = body.images === undefined ? (body.image ? [{ id: 'primary', role: 'target', source: body.image, purpose: '' }] : []) : body.images;
  if (!Array.isArray(refs) || refs.length > MAX_REFERENCES || (required && !refs.length)) throw new Error('参考图须为 1–4 张（含主图）');
  const ids = new Set();
  refs.forEach((r, i) => {
    if (!r || typeof r.id !== 'string' || !r.id.trim() || ids.has(r.id)) throw new Error(`images[${i}].id 为空或重复`);
    ids.add(r.id);
    if (!['target','style','brand','product'].includes(r.role)) throw new Error(`images[${i}].role 无效`);
    if (typeof r.source !== 'string' || !r.source.trim()) throw new Error(`images[${i}].source 为空`);
    checkSource?.(r);
    if (r.purpose !== undefined && (typeof r.purpose !== 'string' || r.purpose.length > 500)) throw new Error(`images[${i}].purpose 超过 500 字或无效`);
  });
  if (refs.length && (refs[0].role !== 'target' || refs.slice(1).some(r => r.role === 'target'))) throw new Error('第一张须为唯一编辑主图，其余指定参考用途');
  return refs;
}

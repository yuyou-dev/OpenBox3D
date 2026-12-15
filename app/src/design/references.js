export const MAX_REFERENCES = 4;
export function imageReferences(body, { required = false } = {}) {
  const refs = body.images === undefined ? (body.image ? [{ id: 'primary', role: 'target', source: body.image, purpose: '' }] : []) : body.images;
  if (!Array.isArray(refs) || refs.length > MAX_REFERENCES || (required && !refs.length)) throw new Error('参考图须为 1–4 张（含主图）');
  const ids = new Set();
  let bytes = 0, pixels = 0;
  refs.forEach((r, i) => {
    if (!r || typeof r.id !== 'string' || !r.id.trim() || ids.has(r.id)) throw new Error(`images[${i}].id 为空或重复`);
    ids.add(r.id);
    if (!['target','style','brand','product'].includes(r.role)) throw new Error(`images[${i}].role 无效`);
    if (typeof r.source !== 'string' || !r.source.trim()) throw new Error(`images[${i}].source 为空`);
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(r.source)) throw Error('请直接选择本机参考图片。');
    // The picker only keeps a thumbnail. Count the original file against the limit.
    bytes += r.bytes ?? Math.floor((r.source.length - r.source.indexOf(',') - 1) * .75) -
      (r.source.endsWith('==') ? 2 : r.source.endsWith('=') ? 1 : 0);
    pixels += r.pixels || 0;
    if (bytes > 24 * 1024 * 1024 || pixels > 32_000_000) throw Error('参考图片合计超过 24 MB 或 3200 万像素。');
    if (r.purpose !== undefined && (typeof r.purpose !== 'string' || r.purpose.length > 500)) throw new Error(`images[${i}].purpose 超过 500 字或无效`);
  });
  if (refs.length && (refs[0].role !== 'target' || refs.slice(1).some(r => r.role === 'target'))) throw new Error('第一张须为唯一编辑主图，其余指定参考用途');
  return refs;
}

export const referenceRoles = {target:'编辑主图', style:'风格', brand:'品牌', product:'产品'};

// Only the roles and user-entered purposes go on the clipboard.
export function referencePrompt(images) {
  const refs = imageReferences({images});
  if (!refs.length) return '';
  return refs.map((r,i) => '参考图 ' + (i+1) + ' · ' + referenceRoles[r.role] +
    (r.purpose?.trim() ? ' · ' + r.purpose.trim() : '')).join('\n');
}

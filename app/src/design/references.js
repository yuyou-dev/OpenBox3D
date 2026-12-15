import { imageReferences as orderedReferences } from './referenceRules.js';
export { MAX_REFERENCES } from './referenceRules.js';

export function imageReferences(body, options) {
  let bytes = 0, pixels = 0;
  return orderedReferences(body, options, r => {
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(r.source)) throw Error('请直接选择本机参考图片。');
    // The picker only keeps a thumbnail. Count the original file against the limit.
    bytes += r.bytes ?? Math.floor((r.source.length - r.source.indexOf(',') - 1) * .75) -
      (r.source.endsWith('==') ? 2 : r.source.endsWith('=') ? 1 : 0);
    pixels += r.pixels || 0;
    if (bytes > 24 * 1024 * 1024 || pixels > 32_000_000) throw Error('参考图片合计超过 24 MB 或 3200 万像素。');
  });
}

export const referenceRoles = {target:'编辑主图', style:'风格', brand:'品牌', product:'产品'};

// Only the roles and user-entered purposes go on the clipboard.
export const referenceRolesEn = {target:'Main image', style:'Style', brand:'Brand', product:'Product'};
export function referencePrompt(images, language = 'zh') {
  const refs = imageReferences({images});
  if (!refs.length) return '';
  const roles = language === 'en' ? referenceRolesEn : referenceRoles;
  return refs.map((r,i) => (language === 'en' ? 'Reference ' : '参考图 ') + (i+1) + ' · ' + roles[r.role] +
    (r.purpose?.trim() ? ' · ' + r.purpose.trim() : '')).join('\n');
}

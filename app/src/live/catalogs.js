import { validateDefinition } from '../materials/library.js';
import { assertRenderProfile } from '../materials/renderProfile.js';
import { materialFromEntry, materialSupportReport } from '../materials/release.js';
import { atomic, digest, failure, read } from './storage.js';

const safe = part => typeof part === 'string' && /^[\w.-]{1,100}$/.test(part) && !['.','..'].includes(part);
const identity = ({provider,release}) => JSON.stringify([provider.id,release.id,release.version]);

// Check the same original bytes that the local library verifies. No fetch of
// filenames or URLs supplied in a manifest, including imported asset paths.
export async function releaseOf({manifest,files}) {
  if (manifest?.schema !== 'box3d-interop-bundle' || manifest.schemaVersion !== 1) throw failure('不支持的交换包版本');
  if (![manifest.provider?.id,manifest.release?.id,manifest.release?.version].every(safe)) throw failure('发布包 provider/release 标识无效');
  if (!Array.isArray(manifest.entries) || !manifest.entries.length || !files) throw failure('材质清单不能为空');
  const ids = new Set(), paths = new Set();
  async function verify({path,digest:expected}) {
    if (typeof path !== 'string' || !path.split('/').every(safe)) throw failure('发布包需要安全的相对文件路径');
    if (paths.has(path) || !Object.hasOwn(files,path)) throw failure('发布包文件重复或缺失：' + path);
    paths.add(path);
    const value = files[path];
    const bytes = typeof value === 'string' ? new TextEncoder().encode(value)
      : value?.encoding === 'base64' && typeof value.data === 'string' ? Uint8Array.from(atob(value.data),c=>c.charCodeAt(0)) : null;
    if (!bytes || 'sha256:' + await digest(bytes) !== expected) throw failure('文件摘要不匹配：' + path);
    return bytes;
  }
  const materials = await Promise.all(manifest.entries.map(async entry => {
    if (entry.kind !== 'material' || entry.schema !== 'box3d-material-definition' || entry.schemaVersion !== 1) throw failure('当前目录导入只接受材质定义');
    const envelope = JSON.parse(new TextDecoder().decode(await verify(entry)));
    const definition = validateDefinition(envelope.definition);
    if (definition.id !== entry.id || definition.revision !== entry.revision) throw failure('材质身份与清单不一致：' + entry.path);
    if (!envelope.renderProfile) throw failure('缺少材质渲染配置');
    assertRenderProfile(envelope.renderProfile,definition.parameters);
    for (const key of ['thicknessMm','basisWeightGsm']) {
      const value = envelope.physicalReference?.[key];
      if (value != null && (!Number.isFinite(value) || value <= 0)) throw failure('physicalReference.' + key + ' 需要正数或 null');
    }
    const id = entry.id + ':' + entry.revision;
    if (ids.has(id)) throw failure('清单中材质身份重复：' + id);
    ids.add(id);
    return materialFromEntry(manifest,entry,envelope);
  }));
  for (const asset of manifest.assets || []) await verify(asset);
  return {manifest,files,materials,reports:materials.map(materialSupportReport)};
}

// Bundle the two checked-in catalogs as raw text, preserving their digests.
// Node checks pass the same raw files to bundledCatalogs without a Vite build.
const bundledFiles = import.meta.env ? import.meta.glob('../../public/material-catalog/{1.0.0,1.1.0}/**/*.json',
  {query:'?raw', import:'default', eager:true}) : {};
export function bundledCatalogs(files) {
  return Promise.all(Object.keys(files).filter(path=>path.endsWith('/manifest.json')).sort().map(path => {
    const manifest = JSON.parse(files[path]);
    const dir = path.slice(0,-'manifest.json'.length);
    const raw = Object.fromEntries(manifest.entries.map(e => [e.path,files[dir + e.path]]));
    return releaseOf({manifest,files:raw});
  }));
}

let bundled;
const defaults = () => bundled ||= bundledCatalogs(bundledFiles);
export const catalogs = async db => [...await defaults(), ...await read(db,'catalogs')];

export async function importCatalog(db,payload) {
  let incoming;
  try { incoming = await releaseOf(payload); }
  catch (e) { throw failure(e.message); }
  const existing = await defaults();
  return atomic(db,['catalogs'],[['catalogs']],(table,items) => {
    const all = [...existing,...items], materials = all.flatMap(c=>c.materials);
    for (const item of incoming.materials) {
      const same = materials.find(m=>m.id===item.id && m.provider===item.provider && m.revision===item.revision);
      if (same && same.digest !== item.digest) throw failure('同一材质身份不可改写，请发布新修订。',409);
    }
    const key = identity(incoming.manifest), previous = all.find(c=>identity(c.manifest)===key);
    if (previous && JSON.stringify(previous.manifest) !== JSON.stringify(incoming.manifest)) throw failure('同一发布版本不可改写，请发布新版本。',409);
    if (!previous) table('catalogs').add(incoming,key);
    return {imported:!previous,materials:incoming.materials,reports:incoming.reports};
  });
}

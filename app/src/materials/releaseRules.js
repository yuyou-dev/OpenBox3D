import { validateDefinition } from './library.js';
import { assertRenderProfile } from './renderProfile.js';
import { materialFromEntry, materialSupportReport } from './release.js';

const safeId = value => typeof value === 'string' && /^[\w.-]{1,100}$/.test(value) && !['.', '..'].includes(value);
export const materialReleaseKey = ({ provider, release }) => JSON.stringify([provider.id, release.id, release.version]);

// Validate every name before the first disk read. Definitions, attachments and
// manifest.json share one namespace, including on case-insensitive volumes.
export function materialReleaseFiles(manifest) {
  if (manifest?.schema !== 'box3d-interop-bundle' || manifest.schemaVersion !== 1) throw Error('不支持的交换包版本');
  if (![manifest.provider?.id, manifest.release?.id, manifest.release?.version].every(safeId)) throw Error('发布包 provider/release 标识无效');
  if (!Array.isArray(manifest.entries) || !manifest.entries.length) throw Error('材质清单不能为空');
  const { entries, assets = [] } = manifest;
  if (!Array.isArray(assets)) throw Error('发布包资产清单需要数组');
  const files = [...entries, ...assets], names = new Set(['manifest.json']), folders = new Set();
  for (const file of files) {
    const path = file?.path;
    if (typeof path !== 'string' || !path.split('/').every(safeId)) throw Error('发布包需要安全的相对文件路径');
    const name = path.toLowerCase();
    if (names.has(name) || folders.has(name)) throw Error('发布包文件重复或路径冲突：' + path);
    for (let i = name.indexOf('/'); i >= 0; i = name.indexOf('/', i + 1)) {
      const parent = name.slice(0, i);
      if (names.has(parent)) throw Error('发布包文件与目录重名：' + path);
      folders.add(parent);
    }
    names.add(name);
  }
  for (const entry of entries) {
    if (entry.kind !== 'material' || entry.schema !== 'box3d-material-definition' || entry.schemaVersion !== 1) throw Error('当前目录导入只接受材质定义');
  }
  const ids = new Set();
  for (const asset of assets) {
    if (asset.id == null) continue;
    if (ids.has(asset.id)) throw Error('清单中资产身份重复：' + asset.id);
    ids.add(asset.id);
  }
  return files;
}

// webkitdirectory includes subfolders in filesystem order. Never pick an
// arbitrary release. File.text() would silently remove a BOM before hashing.
export async function materialDirectoryPayload(selection) {
  const all = Array.from(selection);
  const manifests = all.filter(f => f.name === 'manifest.json');
  if (!manifests.length) throw Error('请选择含 manifest.json 的发布目录');
  const roots = manifests.filter(f => f.webkitRelativePath.split('/').length === 2);
  if (roots.length !== 1 && manifests.length > 1) throw Error('目录包含多个版本，请只选择一个含 manifest.json 的版本目录');
  const file = roots[0] || manifests[0];
  const prefix = file.webkitRelativePath.slice(0, -file.name.length);
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  const manifest = JSON.parse(decoder.decode(await file.arrayBuffer()));
  const entries = materialReleaseFiles(manifest);
  const byPath = new Map(all.map(f => [f.webkitRelativePath, f]));
  const files = Object.create(null);
  for (const [i, { path }] of entries.entries()) {
    const part = byPath.get(prefix + path);
    if (!part) throw Error('缺少发布文件：' + path);
    const bytes = new Uint8Array(await part.arrayBuffer());
    if (i < manifest.entries.length) {
      files[path] = decoder.decode(bytes);
    } else {
      let binary = '';
      for (let offset = 0; offset < bytes.length; offset += 32768) binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
      files[path] = { encoding: 'base64', data: btoa(binary) };
    }
  }
  return { manifest, files };
}

function fileBytes(value, path) {
  if (typeof value === 'string') return new TextEncoder().encode(value);
  if (value?.encoding !== 'base64' || typeof value.data !== 'string') throw Error('发布包文件编码无效：' + path);
  let data;
  try { data = atob(value.data); }
  catch { throw Error('发布包文件 Base64 无效：' + path); }
  const bytes = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) bytes[i] = data.charCodeAt(i);
  return bytes;
}

// Freeze the submitted data before Web Crypto or the store queue can yield.
// The adapter hashes the exact bytes below, synchronously or asynchronously.
export function prepareMaterialRelease(payload) {
  const { manifest, files } = structuredClone({ manifest: payload?.manifest, files: payload?.files });
  const list = materialReleaseFiles(manifest);
  if (!files || typeof files !== 'object' || Array.isArray(files)) throw Error('缺少发布包文件');
  const parts = list.map(({ path, digest }) => {
    if (!Object.hasOwn(files, path)) throw Error('发布包文件缺失：' + path);
    return { path, digest, bytes: fileBytes(files[path], path) };
  });
  if (Object.keys(files).length !== list.length) throw Error('发布包中存在清单未声明的文件');
  return { manifest, files, parts };
}

export function verifyMaterialRelease({ manifest, files, parts }, digests) {
  for (const [i, part] of parts.entries()) {
    if ('sha256:' + digests[i] !== part.digest) throw Error('发布包文件摘要不匹配：' + part.path);
  }
  const ids = new Set(), decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  const materials = manifest.entries.map((entry, i) => {
    let envelope;
    try { envelope = JSON.parse(decoder.decode(parts[i].bytes)); }
    catch { throw Error('材质文件需要有效的 UTF-8 JSON：' + entry.path); }
    const definition = validateDefinition(envelope?.definition);
    if (definition.id !== entry.id || definition.revision !== entry.revision) throw Error('材质身份与清单不一致：' + entry.path);
    const identity = entry.id + ':' + entry.revision;
    if (ids.has(identity)) throw Error('清单中材质身份重复：' + identity);
    ids.add(identity);
    if (!envelope.renderProfile) throw Error('缺少材质渲染配置');
    assertRenderProfile(envelope.renderProfile, definition.parameters);
    for (const key of ['thicknessMm', 'basisWeightGsm']) {
      const value = envelope.physicalReference?.[key];
      if (value != null && (!Number.isFinite(value) || value <= 0)) throw Error('physicalReference.' + key + ' 需要正数或 null');
    }
    return materialFromEntry(manifest, entry, envelope);
  });
  return { manifest, files, materials, reports: materials.map(materialSupportReport) };
}

// Run against the current records inside the local queue or IndexedDB transaction.
export function materialImportResult(existing, { manifest, materials, reports }) {
  const all = existing.flatMap(c => c.materials);
  for (const item of materials) {
    const same = all.find(m => m.provider === item.provider && m.id === item.id && m.revision === item.revision);
    if (same && same.digest !== item.digest) throw Object.assign(Error('同一材质身份不可改写：' + item.provider + '/' + item.id + '@' + item.revision + '；请发布新修订。'), { status: 409 });
  }
  const key = materialReleaseKey(manifest);
  const previous = existing.find(c => materialReleaseKey(c.manifest) === key);
  if (previous && JSON.stringify(previous.manifest) !== JSON.stringify(manifest)) throw Object.assign(Error('同一发布版本不可改写；请发布新版本。'), { status: 409 });
  return { imported: !previous, materials, reports };
}

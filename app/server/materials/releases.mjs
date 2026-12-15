import { assertRenderProfile } from '../../src/materials/renderProfile.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { validateDefinition } from '../../src/materials/library.js';
import { materialFromEntry, materialIdentity, materialSupportReport } from '../../src/materials/release.js';

export const BUNDLED_CATALOG = fileURLToPath(new URL('../../public/material-catalog/1.1.0/', import.meta.url));
const fileBytes = value => typeof value === 'string' ? Buffer.from(value, 'utf8') : value?.encoding === 'base64' && typeof value.data === 'string' ? Buffer.from(value.data, 'base64') : null;
const digestOf = bytes => 'sha256:' + createHash('sha256').update(bytes).digest('hex');
const safeId = value => typeof value === 'string' && /^[\w.-]{1,100}$/.test(value) && !['.', '..'].includes(value);
function assertPath(value) {
  if (typeof value !== 'string' || value.startsWith('/') || value.split('/').some(part => !safeId(part))) throw Error('发布包需要安全的相对文件路径');
}
export async function readMaterialRelease(directory) {
  const manifestText = await fs.readFile(path.join(directory, 'manifest.json'), 'utf8'), manifest = JSON.parse(manifestText);
  const files = {};
  for (const entry of manifest.entries || []) { assertPath(entry.path); files[entry.path] = await fs.readFile(path.join(directory, entry.path), 'utf8'); }
  for (const asset of manifest.assets || []) { assertPath(asset.path); files[asset.path] = { encoding: 'base64', data: (await fs.readFile(path.join(directory, asset.path))).toString('base64') }; }
  return validateMaterialRelease({ manifest, files });
}
export function validateMaterialRelease({ manifest, files }) {
  if (manifest?.schema !== 'box3d-interop-bundle' || manifest.schemaVersion !== 1) throw Error('不支持的交换包版本');
  if (!safeId(manifest.provider?.id) || !safeId(manifest.release?.id) || !safeId(manifest.release?.version)) throw Error('发布包 provider/release 标识无效');
  if (!Array.isArray(manifest.entries) || !manifest.entries.length) throw Error('材质清单不能为空');
  const materials = [], ids = new Set();
  for (const entry of manifest.entries) {
    assertPath(entry.path);
    if (entry.kind !== 'material' || entry.schema !== 'box3d-material-definition' || entry.schemaVersion !== 1) throw Error('当前目录导入只接受材质定义');
    const bytes = fileBytes(files[entry.path]);
    if (!bytes || digestOf(bytes) !== entry.digest) throw Error(`材质文件摘要不匹配：${entry.path}`);
    const envelope = JSON.parse(bytes.toString('utf8')), definition = validateDefinition(envelope.definition);
    if (definition.id !== entry.id || definition.revision !== entry.revision) throw Error(`材质身份与清单不一致：${entry.path}`);
    if (envelope.renderProfile?.schema !== 'box3d-material-render-profile' || envelope.renderProfile.schemaVersion !== 1) throw Error('不支持的材质渲染配置版本');
    assertRenderProfile(envelope.renderProfile, definition.parameters);
    for (const key of ['thicknessMm', 'basisWeightGsm']) {
      const value = envelope.physicalReference?.[key];
      if (value != null && (!Number.isFinite(value) || value <= 0)) throw Error(`physicalReference.${key} 需要正数或 null`);
    }
    const identity = `${entry.id}:${entry.revision}`;
    if (ids.has(identity)) throw Error(`清单中材质身份重复：${identity}`);
    ids.add(identity);
    materials.push(materialFromEntry(manifest, entry, envelope));
  }
  for (const asset of manifest.assets || []) {
    assertPath(asset.path); const bytes = fileBytes(files[asset.path]);
    if (!bytes || digestOf(bytes) !== asset.digest) throw Error(`资产文件摘要不匹配：${asset.path}`);
    if (manifest.entries.some(entry => entry.path === asset.path)) throw Error('资产不能覆盖定义文件');
  }
  return { manifest: structuredClone(manifest), files: { ...files }, materials, reports: materials.map(materialSupportReport) };
}
export function createMaterialReleaseStore(directory) {
  let queue = Promise.resolve(), bundled;
  async function catalogs() {
    bundled ||= Promise.all([new URL('../../public/material-catalog/1.0.0/', import.meta.url), new URL('../../public/material-catalog/1.1.0/', import.meta.url)].map(url => readMaterialRelease(fileURLToPath(url))));
    const result = [...await bundled];
    const names = await fs.readdir(directory).catch(e => { if (e.code === 'ENOENT') return []; throw e; });
    for (const name of names) if (!name.startsWith('.')) result.push(await readMaterialRelease(path.join(directory, name)));
    return result;
  }
  async function importRelease(payload) {
    const incoming = validateMaterialRelease(payload);
    const operation = queue.then(async () => {
      const existing = await catalogs();
      const all = existing.flatMap(c => c.materials);
      for (const material of incoming.materials) {
        const same = all.find(m => m.provider === material.provider && m.id === material.id && m.revision === material.revision);
        if (same && same.digest !== material.digest) throw Object.assign(Error(`同一材质身份不可改写：${material.provider}/${material.id}@${material.revision}；请发布新修订。`), { status: 409 });
      }
      const release = incoming.manifest;
      const sameRelease = existing.find(c => c.manifest.provider.id === release.provider.id && c.manifest.release.id === release.release.id && c.manifest.release.version === release.release.version);
      if (sameRelease) {
        if (JSON.stringify(sameRelease.manifest) !== JSON.stringify(release)) throw Object.assign(Error('同一发布版本不可改写；请发布新版本。'), { status: 409 });
        return { imported: false, materials: incoming.materials, reports: incoming.reports };
      }
      await fs.mkdir(directory, { recursive: true });
      const temporary = path.join(directory, '.' + randomUUID());
      const destination = path.join(directory, `${release.provider.id}--${release.release.id}--${release.release.version}`);
      await fs.mkdir(temporary);
      try {
        for (const entry of [...release.entries, ...(release.assets || [])]) { const file = path.join(temporary, entry.path); await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, fileBytes(incoming.files[entry.path])); }
        await fs.writeFile(path.join(temporary, 'manifest.json'), JSON.stringify(release, null, 2) + '\n');
        await fs.rename(temporary, destination);
      } finally { await fs.rm(temporary, { recursive: true, force: true }); }
      return { imported: true, materials: incoming.materials, reports: incoming.reports };
    });
    queue = operation.catch(() => {});
    return operation;
  }
  return { catalogs, importRelease, async materials() { return [...new Map((await catalogs()).flatMap(c => c.materials).map(m => [materialIdentity(m), m])).values()]; } };
}

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { materialIdentity } from '../../src/materials/release.js';
import { materialImportResult, materialReleaseFiles, materialReleaseKey, prepareMaterialRelease, verifyMaterialRelease } from '../../src/materials/releaseRules.js';

export const BUNDLED_CATALOG = fileURLToPath(new URL('../../public/material-catalog/1.1.0/', import.meta.url));
const digestOf = bytes => createHash('sha256').update(bytes).digest('hex');
const folder = ({ provider, release }) => [provider.id, release.id, release.version].join('--');

async function readDirectory(directory, stored) {
  const manifest = JSON.parse(await fs.readFile(path.join(directory, 'manifest.json'), 'utf8'));
  // Old local stores could contain an identical attachment descriptor twice.
  // Deduplicate those records in memory only, never on new imports or disk.
  if (stored && Array.isArray(manifest.assets)) {
    manifest.assets = [...new Map(manifest.assets.map(asset => [JSON.stringify(asset), asset])).values()];
  }
  const files = Object.create(null), decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  for (const [i, entry] of materialReleaseFiles(manifest).entries()) {
    const bytes = await fs.readFile(path.join(directory, entry.path));
    files[entry.path] = i < manifest.entries.length ? decoder.decode(bytes) : { encoding: 'base64', data: bytes.toString('base64') };
  }
  return validateMaterialRelease({ manifest, files });
}
export const readMaterialRelease = directory => readDirectory(directory, false);
const verify = input => verifyMaterialRelease(input, input.parts.map(part => digestOf(part.bytes)));
export const validateMaterialRelease = payload => verify(prepareMaterialRelease(payload));

export function createMaterialReleaseStore(directory) {
  let queue = Promise.resolve(), bundled;
  async function catalogs() {
    bundled ||= Promise.all([new URL('../../public/material-catalog/1.0.0/', import.meta.url), new URL('../../public/material-catalog/1.1.0/', import.meta.url)].map(url => readMaterialRelease(fileURLToPath(url))));
    const result = [...await bundled];
    const names = await fs.readdir(directory).catch(e => { if (e.code === 'ENOENT') return []; throw e; });
    for (const name of names) if (!name.startsWith('.')) result.push(await readDirectory(path.join(directory, name), true));
    return result;
  }
  async function importRelease(payload) {
    const input = prepareMaterialRelease(payload);
    const incoming = verify(input);
    const operation = queue.then(async () => {
      const existing = await catalogs();
      const result = materialImportResult(existing, incoming);
      if (!result.imported) return result;
      const release = incoming.manifest;
      // Keep readable directory names unless the filesystem would hide,
      // truncate or merge distinct provider/release/version tuples.
      let name = folder(release);
      if (name.startsWith('.') || name.length > 255 || existing.some(c => folder(c.manifest).toLowerCase() === name.toLowerCase())) {
        name = 'release-' + digestOf(materialReleaseKey(release));
      }
      await fs.mkdir(directory, { recursive: true });
      const temporary = path.join(directory, '.' + randomUUID());
      await fs.mkdir(temporary);
      try {
        for (const part of input.parts) {
          const file = path.join(temporary, part.path);
          await fs.mkdir(path.dirname(file), { recursive: true });
          await fs.writeFile(file, part.bytes, { flag: 'wx' });
        }
        await fs.writeFile(path.join(temporary, 'manifest.json'), JSON.stringify(release, null, 2) + '\n', { flag: 'wx' });
        await fs.rename(temporary, path.join(directory, name));
      } finally { await fs.rm(temporary, { recursive: true, force: true }); }
      return result;
    });
    queue = operation.catch(() => {});
    return operation;
  }
  return { catalogs, importRelease, async materials() { return [...new Map((await catalogs()).flatMap(c => c.materials).map(m => [materialIdentity(m), m])).values()]; } };
}

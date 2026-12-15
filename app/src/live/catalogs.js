import { materialImportResult, materialReleaseFiles, materialReleaseKey, prepareMaterialRelease, verifyMaterialRelease } from '../materials/releaseRules.js';
import { atomic, digest, failure, read } from './storage.js';

// Web Crypto supplies the original byte digests. The same rules validate
// local and browser releases, without fetching any manifest paths.
export async function releaseOf(payload) {
  try {
    const input = prepareMaterialRelease(payload);
    return verifyMaterialRelease(input, await Promise.all(input.parts.map(part => digest(part.bytes))));
  } catch (e) { throw failure(e.message); }
}

// Bundle the two checked-in catalogs as raw text, preserving their digests.
// Node checks pass the same raw files to bundledCatalogs without a Vite build.
const bundledFiles = import.meta.env ? import.meta.glob('../../public/material-catalog/{1.0.0,1.1.0}/**/*.json',
  {query:'?raw', import:'default', eager:true}) : {};
export function bundledCatalogs(files) {
  return Promise.all(Object.keys(files).filter(path=>path.endsWith('/manifest.json')).sort().map(path => {
    const manifest = JSON.parse(files[path]);
    const dir = path.slice(0,-'manifest.json'.length);
    const raw = Object.fromEntries(materialReleaseFiles(manifest).map(e => [e.path,files[dir + e.path]]));
    return releaseOf({manifest,files:raw});
  }));
}

let bundled;
const defaults = () => bundled ||= bundledCatalogs(bundledFiles);
export const catalogs = async db => [...await defaults(), ...await read(db,'catalogs')];

export async function importCatalog(db,payload) {
  const incoming = await releaseOf(payload);
  const existing = await defaults();
  return atomic(db,['catalogs'],[['catalogs']],(table,items) => {
    const result = materialImportResult([...existing,...items],incoming);
    if (result.imported) table('catalogs').add(incoming,materialReleaseKey(incoming.manifest));
    return result;
  });
}

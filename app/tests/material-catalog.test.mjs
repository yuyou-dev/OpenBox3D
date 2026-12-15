import { materialDirectoryPayload } from '../src/materials/releaseRules.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createCanvas } from '@napi-rs/canvas';
import * as THREE from 'three';
import { readMaterialRelease, BUNDLED_CATALOG, createMaterialReleaseStore, validateMaterialRelease } from '../server/materials/releases.mjs';
import { materialEditPatch, assertMaterialSource, inspectMaterials } from '../src/materials/library.js';
import { DEFAULT_MATERIAL, MATERIAL_FIELDS } from '../src/materials/parameters.js';
import { resolvePaper, paperPreset } from '../src/materials/substrates.js';
import { bakeAtlas } from '../src/render3d/bake.js';
import { makeAtlasTextures, applyFaceMaterial, disposeTextures } from '../src/render3d/materials.js';
import { textureHeightField } from '../src/materials/materialLab/texturePatterns.js';

const release = await readMaterialRelease(BUNDLED_CATALOG);
const baseState = () => ({ ...DEFAULT_MATERIAL, layers: [{ id: 1, kind: 'shape', x: 2, y: 2, w: 6, h: 6, visible: true, finish: 'none', color: '#4e6688', scope: 'sheet' }], fx: { foil: true, suv: true, emb: true }, thickness: .47, materialSources: {} });
function apply(definition) {
  const state = baseState();
  return { ...state, ...materialEditPatch(state, { definition, category: definition.category, target: ['paper', 'film', 'composite'].includes(definition.category) ? { scope: 'surface' } : { scope: 'layers', layerIds: [1] } }) };
}
const argsOf = state => ({ layers: state.layers, panels: [], sbb: [0, 0, 12, 12], paperId: state.paper3d, filmId: state.film3d, materialSources: state.materialSources, materialFx: state.fx, materialParameters: state, grainStrength: state.grainStrength, grainScale: state.grainScale, embDepth: state.embDepth, embDir: 'up', embOn: true, holoStrength: state.holoStrength3d });
const rgbAt = (c, x = 5, y = 5) => [...c.getContext('2d').getImageData((x + 2) * 8, (y + 2) * 8, 1, 1).data].slice(0, 3);
const withCanvas = fn => { const old = globalThis.document; globalThis.document = { createElement: () => createCanvas(1, 1) }; try { return fn(); } finally { globalThis.document = old; } };

test('完整发布50条全部可应用、冻结来源并烘焙真实通道；生产未核验只有警告', () => withCanvas(() => {
  assert.equal(release.materials.length, 50);
  assert.equal(release.materials.filter(m => m.category === 'paper').length, 22);
  assert.equal(release.materials.filter(m => m.category === 'film').length, 6);
  for (const definition of release.materials) {
    const state = apply(definition), source = state.materialSources[definition.category] || state.layers[0].finishMaterial.source;
    assertMaterialSource(source);
    assert.equal(source.provider, release.manifest.provider.id);
    assert.equal(source.digest, definition.digest);
    assert.deepEqual(source.renderProfile, definition.renderProfile);
    assert.equal(state.thickness, .47, '表面参考厚度不能改变结构厚度');
    const report = inspectMaterials(state).report;
    assert.equal(report.exportAllowed, true);
    assert.ok(report.warnings.some(w => w.code === 'production-unverified'));
    const baked = bakeAtlas(argsOf(state));
    for (const channel of ['colorC', 'roughC', 'metalC', 'normalFull']) assert.equal(baked[channel].width, baked.W, definition.id);
    if (definition.id === 'finish-emboss-down') assert.equal(state.layers[0].embDir, 'down');
    for (const value of baked.relief?.heights || []) assert.ok(Number.isFinite(value), definition.id);
  }
}));

test('同ID旧工程外观不变；工程renderProfile副本优先且纸张引用不会覆盖结构', () => {
  const old = paperPreset('black-card');
  assert.equal(old.name, '黑卡纸'); assert.equal(old.specularIntensity, .72);
  const definition = structuredClone(release.materials.find(m => m.id === 'paper-black-card'));
  definition.renderProfile.paper.color = '#112233';
  const state = apply(definition), source = state.materialSources.paper;
  definition.renderProfile.paper.color = '#ffffff';
  assert.equal(resolvePaper('black-card', state.materialSources).color, '#112233');
  assert.equal(resolvePaper('black-card', {}).color, '#24211e');
  assert.equal(source.physicalReference.basis, 'design');
  assert.equal(source.physicalReference.thicknessMm, .52);
  assert.equal(state.thickness, .47);
});

test('五类扩展工艺实际改写各自通道，夜光强度逐层独立且关闭检查无残留', () => withCanvas(() => {
  const material = category => release.materials.find(m => m.category === category);
  const b = category => bakeAtlas(argsOf(apply(material(category))));
  for (const category of ['texture', 'sanding', 'flock']) {
    const baked = b(category);
    assert.ok(baked.relief.heights.some(v => Math.abs(v) > .00001), category);
    assert.equal(baked.hasSurfaceRelief, true);
  }
  assert.ok(rgbAt(b('sanding').roughC)[0] > 200);
  assert.deepEqual(rgbAt(b('flock').colorC), [122, 36, 52]);
  assert.ok(rgbAt(b('flock').sheenC).some(v => v > 0));
  assert.deepEqual(rgbAt(b('flock').sheenC, 11, 11), [0, 0, 0]);
  const state = apply(material('luminous'));
  state.layers[0].finishMaterial.parameters.lumStrength3d = 0;
  state.layers.push({ ...structuredClone(state.layers[0]), id: 2, x: 9, w: 2, finishMaterial: { schemaVersion: 1, parameters: { lumStrength3d: 3 } } });
  const lum = bakeAtlas(argsOf(state));
  assert.deepEqual(rgbAt(lum.emissiveC), [0, 0, 0]);
  assert.ok(rgbAt(lum.emissiveC, 10, 5).some(v => v > 0));
  const thermal = apply(material('thermal'));
  const cold = bakeAtlas(argsOf(thermal)); thermal.layers[0].finishMaterial.parameters.thermState3d = 1;
  assert.notDeepEqual(rgbAt(cold.colorC), rgbAt(bakeAtlas(argsOf(thermal)).colorC));
  const tex = makeAtlasTextures(lum), face = new THREE.MeshPhysicalMaterial();
  applyFaceMaterial(face, { paperId: state.paper3d, filmId: state.film3d }, tex, { localMaterials: true });
  assert.ok(face.emissiveMap); assert.equal(face.emissiveIntensity, 4);
  applyFaceMaterial(face, { paperId: state.paper3d, filmId: state.film3d }, tex, { check: 'foil' });
  assert.equal(face.emissiveMap, null); assert.equal(face.transmission, 0); assert.equal(face.sheenColorMap, null);
  disposeTextures(tex); face.dispose();
}));

test('纸纹、透光纸、镭射纸与膜实际驱动物理材质，禁用压凸不隐藏独立纹理', () => withCanvas(() => {
  for (const id of ['paper-linen-paper', 'paper-laid-paper', 'paper-leatherette']) {
    const baked = bakeAtlas(argsOf(apply(release.materials.find(m => m.id === id))));
    assert.ok(baked.relief); assert.equal(baked.relief.amplitude, 0, '原生纸纹只进法线，不改盒体几何');
  }
  for (const id of ['paper-holo-card', 'film-holo-film']) {
    const state = apply(release.materials.find(m => m.id === id)), baked = bakeAtlas(argsOf(state));
    assert.ok(rgbAt(baked.metalC, 11, 11)[0] > 100, id);
  }
  const state = apply(release.materials.find(m => m.id === 'paper-vellum')), baked = bakeAtlas(argsOf(state)), tex = makeAtlasTextures(baked), face = new THREE.MeshPhysicalMaterial();
  applyFaceMaterial(face, { paperId: state.paper3d, filmId: state.film3d, materialSources: state.materialSources }, tex, {});
  assert.equal(face.transmission, .55); assert.equal(face.thickness, .09); assert.equal(face.ior, 1.4);
  applyFaceMaterial(face, { paperId: 'coated-white', filmId: 'none' }, tex, {});
  assert.equal(face.transmission, 0); assert.equal(face.thickness, 0); assert.equal(face.ior, 1.5);
  disposeTextures(tex); face.dispose();
  const textured = apply(release.materials.find(m => m.category === 'texture'));
  const independent = bakeAtlas({ ...argsOf(textured), embOn: false });
  assert.equal(independent.hasSurfaceRelief, true); assert.ok(independent.relief.amplitude > 0);
}));

test('纹理ROI采用完整图集坐标，砂粒和拉丝不随裁切边界改变相位', () => {
  for (const pattern of MATERIAL_FIELDS.texPattern3d.enum) {
    const full = textureHeightField(pattern, 60, 50, 2, 8), roi = textureHeightField(pattern, 10, 12, 2, 8, { x: 20 / 8, y: 10 / 8, widthMm: 60 / 8, heightMm: 50 / 8 });
    for (let y = 0; y < 12; y++) for (let x = 0; x < 10; x++) assert.equal(roi[y * 10 + x], full[(y + 10) * 60 + x + 20], pattern);
  }
});

test('目录导入不改定义字节，二进制附件原样保留，多版本父目录不按文件顺序选包', async () => {
  const file = (name, data) => Object.assign(new File([data], path.basename(name)), { webkitRelativePath: name });
  const manifest = structuredClone(release.manifest);
  const bytes = Uint8Array.of(0, 0xef, 0xbb, 0xbf, 0xfe, 255);
  const asset = { id: 'sample', path: 'assets/sample.bin', digest: 'sha256:' + createHash('sha256').update(bytes).digest('hex') };
  manifest.assets = [asset];
  const selection = [file('a/manifest.json', JSON.stringify(manifest)), file('a/' + asset.path, bytes),
    ...manifest.entries.map(entry => file('a/' + entry.path, release.files[entry.path]))];
  const first = manifest.entries[0].path;
  const payload = await materialDirectoryPayload(selection);
  assert.equal(validateMaterialRelease(payload).materials.length, manifest.entries.length);
  assert.deepEqual(atob(payload.files[asset.path].data), String.fromCharCode(...bytes));
  const other = file('b/manifest.json', '{}');
  for (const order of [[selection[0], other], [other, selection[0]]]) {
    await assert.rejects(materialDirectoryPayload(order), /多个版本/);
    const parent = order.map(f => file('versions/' + f.webkitRelativePath, f));
    await assert.rejects(materialDirectoryPayload(parent), /多个版本/);
  }
  selection[2] = file('a/' + first, '\ufeff' + release.files[first]);
  const changed = await materialDirectoryPayload(selection);
  assert.equal(changed.files[first].charCodeAt(0), 0xfeff);
  assert.throws(() => validateMaterialRelease(changed), /摘要不匹配/);
  selection[2] = file('a/' + first, Uint8Array.of(0xff));
  await assert.rejects(materialDirectoryPayload(selection), TypeError);
});

test('离线发布目录完整持久化，拒绝摘要篡改和身份重写；新修订可并存', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'box3d-release-'));
  try {
    const store = createMaterialReleaseStore(directory);
    const before = await store.materials();
    assert.equal((await store.importRelease(release)).imported, false);
    const corrupted = structuredClone(release); corrupted.files[release.manifest.entries[0].path] += ' ';
    assert.throws(() => validateMaterialRelease(corrupted), /摘要/);
    const changed = structuredClone(release), entry = changed.manifest.entries[0];
    const record = JSON.parse(changed.files[entry.path]); record.definition.name += ' 修订';
    changed.files[entry.path] = JSON.stringify(record); entry.digest = 'sha256:' + createHash('sha256').update(changed.files[entry.path]).digest('hex');
    changed.manifest.release.version = '1.0.1';
    await assert.rejects(store.importRelease(changed), /身份不可改写/);
    record.definition.revision += 1; entry.revision = record.definition.revision; changed.files[entry.path] = JSON.stringify(record); entry.digest = 'sha256:' + createHash('sha256').update(changed.files[entry.path]).digest('hex');
    assert.equal((await store.importRelease(changed)).imported, true);
    const persisted = createMaterialReleaseStore(directory);
    assert.equal((await persisted.materials()).length, before.length + 1);
    assert.equal((await persisted.materials()).filter(m => m.id === entry.id).length, before.filter(m => m.id === entry.id).length + 1);
    assert.equal(await fs.readFile(path.join(directory, 'box3d-material-lab--material-catalog--1.0.1', entry.path), 'utf8'), changed.files[entry.path]);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('材质发布拒绝附件重名或缺损，修正后同版本能重试，旧库重复记录只读兼容', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'box3d-attachments-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const store = createMaterialReleaseStore(directory);
  const { manifest, files } = structuredClone(release);
  manifest.provider.id = 'sample-publisher';
  const bytes = Buffer.from([0, 255, 196, 10, 17]);
  const asset = { id: 'swatch', path: 'assets/swatch.bin', digest: 'sha256:' + createHash('sha256').update(bytes).digest('hex') };
  files[asset.path] = { encoding: 'base64', data: bytes.toString('base64') };
  manifest.assets = [asset, { ...asset }];
  const oldManifest = JSON.stringify(manifest);
  await assert.rejects(store.importRelease({ manifest, files }), /文件重复/);
  for (const name of ['manifest.json', 'assets', 'assets/SWATCH.bin', manifest.entries[0].path]) {
    manifest.assets[1] = { ...asset, id: 'other', path: name };
    assert.throws(() => validateMaterialRelease({ manifest, files }), /重复|重名|冲突/);
  }
  manifest.assets.pop();
  const upload = data => store.importRelease({ manifest, files: { ...files, [asset.path]: data } });
  await assert.rejects(upload({ ...files[asset.path], data: files[asset.path].data + '!' }), /Base64/);
  await assert.rejects(upload('corrupted'), /摘要/);
  await assert.rejects(store.importRelease({ manifest, files: release.files }), /缺失/);
  assert.deepEqual(await fs.readdir(directory), []);
  const valid = { manifest, files };
  assert.equal((await store.importRelease(valid)).imported, true);
  const [name] = await fs.readdir(directory), folder = path.join(directory, name);
  assert.deepEqual(await fs.readFile(path.join(folder, asset.path)), bytes);
  const file = path.join(folder, 'manifest.json');
  await fs.writeFile(file, oldManifest);
  await assert.rejects(readMaterialRelease(folder), /文件重复/);
  const reopened = createMaterialReleaseStore(directory);
  assert.equal((await reopened.importRelease(valid)).imported, false);
  assert.equal((await reopened.catalogs()).length, 3);
  assert.equal(await fs.readFile(file, 'utf8'), oldManifest);
});

test('50条经Agent编辑与工程保存恢复保留全部来源，不依赖实验室在线', async () => {
  const { createDesign, editDesign } = await import('../src/agent/design.js');
  const { projectStateOf, makeProject } = await import('../src/projects/projects.js');
  const project = createDesign({ name: '全目录兼容', tpl: 'rte', layers: [{ kind: 'shape', x: 10, y: 10, w: 10, h: 10 }] });
  for (const definition of release.materials) {
    const edited = editDesign(project, { materials: [{ definition, category: definition.category, target: ['paper', 'film', 'composite'].includes(definition.category) ? { scope: 'surface' } : { scope: 'layers', layerIds: [1] } }] });
    const state = await projectStateOf(edited), saved = makeProject(state), restored = await projectStateOf(saved);
    const before = state.materialSources[definition.category] || state.layers[0].finishMaterial.source;
    const after = restored.materialSources[definition.category] || restored.layers[0].finishMaterial.source;
    assert.deepEqual(after, before, definition.id);
    assert.deepEqual(after.entrySnapshot, JSON.parse(release.files[release.manifest.entries.find(e => e.id === definition.id).path]));
  }
});

test('真实HTTP目录导入、provider区分同ID、只读发布与二进制资产完整持久化', async () => {
  const { default: connect } = await import('connect');
  const { default: http } = await import('node:http');
  const { registerMaterialsApi } = await import('../server/materials/api.mjs');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'box3d-catalog-api-'));
  const app = connect(), server = http.createServer(app);
  registerMaterialsApi({ middlewares: app }, { directory, projectDirectory: path.join(directory, 'projects') });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const request = async (route, method = 'GET', body) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/materials${route}`, { method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, body: await response.json() };
  };
  try {
    const list = await request(''); assert.equal(list.body.materials.filter(m => m.provider === 'box3d-material-lab').length, 50);
    const legacy = await request('/paper-black-card'), published = await request('/paper-black-card?provider=box3d-material-lab&revision=1');
    assert.equal(legacy.body.material.provider, undefined); assert.equal(published.body.material.provider, 'box3d-material-lab');
    assert.equal(published.body.report.exportAllowed, true);
    assert.equal((await request('/paper-black-card?provider=box3d-material-lab', 'PUT', {})).status, 400);
    assert.equal((await request('/catalogs/import', 'POST', release)).body.imported, false);
    const payload = structuredClone(release); payload.manifest.provider.id = 'proof-supplier';
    const bytes = Buffer.from([0, 255, 196, 10, 17]);
    payload.manifest.assets = [{ id: 'swatch', path: 'assets/swatch.bin', mediaType: 'application/octet-stream', digest: 'sha256:' + createHash('sha256').update(bytes).digest('hex') }];
    payload.files['assets/swatch.bin'] = { encoding: 'base64', data: bytes.toString('base64') };
    const imported = await request('/catalogs/import', 'POST', payload); assert.equal(imported.status, 200); assert.equal(imported.body.materials.length, 50);
    assert.deepEqual(await fs.readFile(path.join(directory, 'catalogs/proof-supplier--material-catalog--1.1.0/assets/swatch.bin')), bytes);
    assert.equal((await request('/catalogs')).body.catalogs.length, 3);
    const tampered = structuredClone(payload); tampered.files[payload.manifest.entries[0].path] += ' ';
    assert.equal((await request('/catalogs/import', 'POST', tampered)).status, 400);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); await fs.rm(directory, { recursive: true, force: true }); }
});

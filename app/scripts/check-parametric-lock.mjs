// 本机构建漂移检查，不是发布签名，也不提供旧工程版本回放。
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parse } from '@babel/parser';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOCK_FILE = 'catalog/parametric-runtime-lock.json';
const ENTRY_POINTS = ['src/dieline/geom.js', 'src/render3d/fold.js'];
const TEMPLATE_IDS = ['fitment-cup-sleeve', 'fitment-interlocking-lattice', 'paper-bag-rope', 'paper-tube-shaker', 'rigid-lid-base'];
const hash = bytes => `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
const digestPattern = /^sha256:[a-f0-9]{64}$/;

// 使用工程已有的 Babel 解析器读取 import/export，不执行任何被检查的源文件。
export function staticModuleSources(source, filename) {
  const ast = parse(source, { sourceType: 'module', plugins: ['importAttributes', 'deprecatedImportAssert'] });
  const sources = new Set();
  function walk(node) {
    if (!node || typeof node !== 'object') return;
    assert.notEqual(node.type, 'ImportExpression', `${filename} 含动态导入，必须先明确锁定算法边界`);
    if (node.type === 'CallExpression') {
      assert.notEqual(node.callee?.type, 'Import', `${filename} 含动态导入，必须先明确锁定算法边界`);
      assert.notEqual(node.callee?.name, 'require', `${filename} 含 require，不能绕过静态算法依赖锁`);
    }
    if (['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration'].includes(node.type) && node.source) {
      assert.equal(typeof node.source.value, 'string', `${filename} 的模块路径须为字面量`);
      sources.add(node.source.value);
    }
    for (const [key, value] of Object.entries(node)) {
      if (['loc', 'start', 'end', 'extra', 'comments', 'tokens'].includes(key)) continue;
      if (Array.isArray(value)) value.forEach(walk); else if (value && typeof value === 'object') walk(value);
    }
  }
  walk(ast.program);
  return [...sources].sort();
}

export async function createRuntimeLock() {
  const realRoot = await fs.realpath(root), records = new Map(), dependencies = {};
  const manifest = JSON.parse(await fs.readFile(path.join(root, '../package.json'), 'utf8'));
  const threeVersion = manifest.dependencies?.three;
  assert.match(threeVersion ?? '', /^\d+\.\d+\.\d+$/, 'three 必须使用 package.json 中固定的精确版本');
  async function readFile(relative) {
    assert.equal(typeof relative, 'string');
    assert.ok(!path.isAbsolute(relative), `不得读取绝对路径：${relative}`);
    const absolute = path.resolve(root, relative), canonical = await fs.realpath(absolute);
    assert.ok(absolute.startsWith(root + path.sep) && canonical.startsWith(realRoot + path.sep), `算法依赖不得越出工程目录：${relative}`);
    const file = path.relative(root, absolute).split(path.sep).join('/');
    assert.ok(['.js', '.mjs', '.json'].includes(path.extname(file)), `未支持的算法依赖类型：${file}`);
    return { file, bytes: await fs.readFile(canonical) };
  }
  async function visit(relative) {
    const { file, bytes } = await readFile(relative);
    if (records.has(file)) return;
    assert.ok(records.size < 512, '静态算法依赖数量超过 512，请复核算法边界');
    records.set(file, { file, digest: hash(bytes) });
    if (file.endsWith('.json')) { JSON.parse(bytes.toString('utf8')); return; }
    for (const source of staticModuleSources(bytes.toString('utf8'), file)) {
      if (source.startsWith('./') || source.startsWith('../')) await visit(path.join(path.dirname(file), source));
      else {
        assert.ok(source === 'three' || source.startsWith('three/'), `未登记的外部算法依赖：${source}`);
        dependencies.three = threeVersion;
      }
    }
  }
  for (const entry of ENTRY_POINTS) await visit(entry);
  const actualContracts = (await fs.readdir(path.join(root, 'src/parametric/contracts'))).filter(f => f.endsWith('.json')).sort();
  assert.deepEqual(actualContracts, TEMPLATE_IDS.map(id => `${id}.json`), '参数契约目录出现未登记盒型，请明确增加锁定目标');
  const contracts = [];
  for (const id of TEMPLATE_IDS) {
    const { file, bytes } = await readFile(`src/parametric/contracts/${id}.json`);
    assert.ok(records.has(file), `${id} 契约没有进入实际运行依赖闭包，不能仅登记未接入 JSON`);
    const contract = JSON.parse(bytes.toString('utf8'));
    assert.equal(contract.id, id, `${file} 内部 ID 与文件名不一致`);
    assert.match(contract.version ?? '', /^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/);
    contracts.push({ id, version: contract.version, digest: hash(bytes), file });
  }
  const files = [...records.values()].sort((a,b) => a.file < b.file ? -1 : a.file > b.file ? 1 : 0);
  const generatorDigest = hash(JSON.stringify({ entryPoints: ENTRY_POINTS, externalDependencies: dependencies, files }));
  return {
    schemaVersion: 1,
    purpose: 'local-runtime-drift-check',
    scope: '五款试点共用 2D/3D 静态依赖闭包；任一依赖变化会共同失效。不代表制造审核、发布签名或旧工程回放。',
    entryPoints: ENTRY_POINTS,
    externalDependencies: dependencies,
    files,
    templates: contracts.map(contract => ({
      templateId: contract.id,
      contract,
      generator: { id: `box3d:generator:${contract.id}`, version: '1.0.0', digest: generatorDigest, files: files.map(row => row.file) }
    }))
  };
}

export function verifyRuntimeLock(locked, current) {
  assert.ok(locked && Array.isArray(locked.templates), '运行锁缺少 templates');
  const ids = locked.templates.map(row => row.templateId);
  assert.equal(new Set(ids).size, ids.length, '运行锁出现重复盒型 ID');
  assert.deepEqual([...ids].sort(), TEMPLATE_IDS, '运行锁出现未知或缺失的盒型 ID');
  for (const row of locked.templates) {
    assert.equal(row.contract?.id, row.templateId, '契约 ID 与盒型 ID 不一致');
    assert.match(row.contract?.digest ?? '', digestPattern, '契约摘要格式非法');
    assert.match(row.generator?.digest ?? '', digestPattern, '算法摘要格式非法');
    assert.ok(Array.isArray(row.generator.files), '算法锁缺少依赖文件列表');
    assert.equal(new Set(row.generator.files).size, row.generator.files.length, '算法锁出现重复依赖路径');
    for (const file of row.generator.files) assert.ok(typeof file === 'string' && !path.isAbsolute(file) && !file.split(/[\\/]/).includes('..'), '算法锁依赖路径越界');
  }
  assert.deepEqual(locked, current, '参数契约或算法闭包已变化。先完成相应回归，再用 --print 查看候选锁并人工核准；不会自动更新锁或制造审核状态。');
}

async function main(args) {
  assert.ok(args.length === 0 || (args.length === 1 && ['--print', '--help'].includes(args[0])), '用法：node scripts/check-parametric-lock.mjs [--print|--help]');
  if (args[0] === '--help') { console.log('默认只读校验本地运行锁；--print 仅打印候选 JSON，需回归及人工复核后更新，不更改任何审核状态。'); return; }
  const current = await createRuntimeLock();
  if (args[0] === '--print') { console.log(JSON.stringify(current, null, 2)); return; }
  const locked = JSON.parse(await fs.readFile(path.join(root, LOCK_FILE), 'utf8'));
  verifyRuntimeLock(locked, current);
  console.log(`参数运行锁通过：${current.templates.length} 款契约，${current.files.length} 个静态依赖文件；three ${current.externalDependencies.three}。`);
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
}

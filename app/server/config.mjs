import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../../', import.meta.url)).replace(/[\\/]$/, '');
export const dataDir = path.resolve(process.env.OPENBOX3D_DATA_DIR || path.join(root, 'data'));
export const readJSON = file => JSON.parse(readFileSync(file, 'utf8'));
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const version = readJSON(path.join(root, 'package.json')).version;
export const service = 'openbox3d';
export const protocol = 1;

export function writeJSON(file, value) {
  const temp = file + '.' + randomUUID() + '.tmp';
  writeFileSync(temp, JSON.stringify(value) + '\n', { flag:'wx', mode:0o600 });
  renameSync(temp, file);
}

export class LocalError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function check(condition, code, message, status) {
  if (!condition) throw new LocalError(code, message, status);
}

// Resolve the nearest existing ancestor before creating a library or profile.
function destination(directory) {
  let parent = path.resolve(directory);
  while (!existsSync(parent)) parent = path.dirname(parent);
  return path.join(realpathSync(parent), path.relative(parent, directory));
}

export function checkPrivatePath(directory, build = path.join(root,'dist')) {
  const target = destination(directory);
  const folders = ['app/public','dist','dist-pages','node_modules','.git'].map(d => path.join(root,d));
  for (const base of new Set([build, ...folders])) {
    const rel = path.relative(destination(base), target);
    check(rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel),
      'DIRECTORY','Keep private files outside the public build, dependencies and Git / 请将私有文件放在构建、依赖和 Git 目录之外');
  }
}

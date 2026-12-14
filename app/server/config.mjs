import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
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

import {createHash} from 'node:crypto';
import {realpathSync} from 'node:fs';
import {mkdir, readdir, readFile, writeFile, lstat} from 'node:fs/promises';
import {homedir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {AGENT_VERSION} from '../src/agent/version.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const hash = dir => createHash('sha256').update(realpathSync(dir)).digest('hex');
export const DATA_DIR = path.resolve(process.env.OPENBOX3D_DATA_DIR || path.join(homedir(), '.openbox3d', 'library-v2'));
export const libraryIdentity = directory => ({
  service:'openbox3d', protocol:2, version:AGENT_VERSION,
  workspaceId:hash(root), libraryId:hash(directory)
});

export async function prepareLibrary(directory = DATA_DIR) {
  await mkdir(directory, {recursive:true, mode:0o700});
  const name = '.openbox3d-library.json', marker = path.join(directory, name);
  const names = await readdir(directory);
  if (!names.length) {
    await writeFile(marker, JSON.stringify({service:'openbox3d',schema:2}), {flag:'wx', mode:0o600});
    return;
  }
  if (names.includes(name) && (await lstat(marker)).isFile()) {
    const value = JSON.parse(await readFile(marker,'utf8'));
    if (value.service === 'openbox3d' && value.schema === 2) return;
  }
  throw Error('工程目录已有其他文件或版本不符。请使用空目录或现有 OpenBox3D v2 项目库，未改动已有文件。');
}

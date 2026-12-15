import {createHash} from 'node:crypto';
import {existsSync, realpathSync} from 'node:fs';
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

// Canonicalize existing parents, including macOS /tmp and symlinked folders.
export function destination(directory) {
  let parent = path.resolve(directory);
  while (!existsSync(parent)) parent = path.dirname(parent);
  return path.join(realpathSync(parent), path.relative(parent, directory));
}

export function checkPrivateDirectory(directory) {
  const location = destination(directory);
  const workspace = realpathSync(root);
  const rel = path.relative(workspace, location);
  const first = rel.split(path.sep)[0].toLowerCase();
  if (!rel || ['app','public','dist','dist-pages','.git','node_modules','plugins','.agents','examples','docs'].includes(first)) {
    throw Error('Keep private data outside application code and public assets. / 请将私有数据放在独立目录。');
  }
}

// Finder can create this file as soon as the user opens a new folder.
export const libraryEntry = entry => entry.name !== '.DS_Store' || !entry.isFile();

export async function prepareLibrary(directory = DATA_DIR) {
  checkPrivateDirectory(directory);
  await mkdir(directory, {recursive:true, mode:0o700});
  const name = '.openbox3d-library.json', marker = path.join(directory, name);
  const names = (await readdir(directory, {withFileTypes:true})).filter(libraryEntry).map(entry => entry.name);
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

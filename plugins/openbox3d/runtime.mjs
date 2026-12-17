// This module travels with the plugin. It uses only Node built-ins so that the
// installer can validate the package before installing application dependencies.
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

export const folder = fileURLToPath(new URL('.', import.meta.url));
export const service = 'openbox3d';
export const protocol = 2;
export const readJSON = file => JSON.parse(readFileSync(file, 'utf8'));
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const version = readJSON(path.join(folder,'plugin.json')).version;
export const profile = process.env.OPENBOX3D_PROFILE || path.join(homedir(), '.openbox3d', 'agent-v2');
export const connection = path.join(profile, 'connection.json');
export const defaultLibrary = () => process.env.OPENBOX3D_DATA_DIR || path.join(homedir(), '.openbox3d', 'library-v2');
export const files = ['plugin.json', 'mcp.json', '.mcp.json', '.codex-plugin/plugin.json',
  'assets/icon.png', 'start.mjs', 'runtime.mjs', 'LICENSE',
  ...['composition','finishes','workspace'].map(name => 'skills/' + name + '/SKILL.md')].sort();

export function check(condition, code, message) {
  if (!condition) throw Object.assign(Error(code + ' · ' + message), {code});
}

export function fileInventory(root, relative = '') {
  const list = [];
  check(lstatSync(root).isDirectory(), 'FILES', 'Choose an actual plugin directory.');
  for (const name of readdirSync(path.join(root, relative))) {
    const sub = relative + name;
    const stat = lstatSync(path.join(root, sub));
    if (stat.isDirectory()) list.push(...fileInventory(root, sub + '/'));
    else {
      check(stat.isFile(), 'FILES', 'Use real package files. Symbolic links are unsupported.');
      if (name !== '.DS_Store') list.push(sub);
    }
  }
  return list.sort();
}

export function pluginHash(root) {
  check(isDeepStrictEqual(fileInventory(root), files), 'FILES',
    'Unexpected companion contents. Inspect the package before installing.');
  return sha(JSON.stringify(files.map(file => [file, sha(readFileSync(path.join(root, file)))])));
}

export function selection(workspace, dataDirectory, pluginSha256) {
  return {createdBy:'OpenBox3D', service, protocol, version, workspace, dataDirectory, pluginSha256};
}

export function descriptor({workspace, dataDirectory}) {
  const file = path.join(dataDirectory, '.service.json');
  check(existsSync(file), 'OFFLINE', `Run npm start in ${workspace}. / 请在 ${workspace} 运行 npm start 启动工作台。`);
  const identity = readJSON(file);
  check(/^http:\/\/127\.0\.0\.1:\d+$/.test(identity.origin) && new URL(identity.origin).origin === identity.origin &&
    identity.service === service && identity.protocol === protocol && identity.version === version &&
    identity.instanceId && Number.isInteger(identity.pid), 'VERSION',
  'Wrong service identity. Restart the matching OpenBox3D workbench. / 服务或版本不匹配。');
  check(identity.workspaceId === sha(realpathSync(workspace)), 'WORKSPACE', 'Start the selected checkout. / 请核对安装目录。');
  check(identity.libraryId === sha(realpathSync(dataDirectory)), 'LIBRARY', 'Check OPENBOX3D_DATA_DIR. / 请核对工程库。');
  return identity;
}

// A task cannot silently follow a switch, uninstall/reinstall or a restarted
// workbench. A fresh host task performs a new handshake.
function activation() {
  check(existsSync(connection), 'CONFIG', 'Run npm run plugin:configure or plugin:install. / 请先配置工作台。');
  const {dev,ino,ctimeNs} = statSync(connection,{bigint:true});
  return [dev, ino, ctimeNs].join('/');
}

export function resolveSelection(direct = false) {
  check(path.isAbsolute(profile), 'PATH', 'OPENBOX3D_PROFILE must be absolute.');
  const stamp = direct ? null : activation();
  const digest = pluginHash(folder);
  const selected = direct ? selection(path.resolve(folder, '../..'), defaultLibrary(), digest) : readJSON(connection);
  const {workspace, dataDirectory} = selected;
  check(path.isAbsolute(workspace) && path.isAbsolute(dataDirectory) &&
    isDeepStrictEqual(selected, selection(workspace, dataDirectory, digest)),
  'CONFIG', 'Plugin or connection changed. Verify the selected version and reopen the task. / 请检查插件与工作台版本。');
  const pkg = readJSON(path.join(workspace, 'package.json'));
  check(pkg.name === service && pkg.version === version && pluginHash(path.join(workspace,'plugins',service)) === digest,
    'VERSION', 'Use the matching OpenBox3D source and package. / 请使用对应的发行目录。');
  let instance;
  return {workspace, dataDirectory, checkSelection() {
    if (!direct) check(activation() === stamp, 'CONFIG', 'Selection changed. Reopen the task. / 连接已切换，请重新打开任务。');
    const current = descriptor(selected);
    instance ??= current;
    check(isDeepStrictEqual(current, instance), 'INSTANCE', 'Service changed. Reopen the task. / 服务已重启，请重新绑定。');
  }};
}

// Registration snapshots contain only the repository catalog and plugin.
// The installed entry point resolves the native MCP adapter from the selected app.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { check, connection, defaultLibrary, descriptor, fileInventory, files, folder, pluginHash,
  profile, protocol, readJSON, selection, service, sha, version } from '../../../plugins/openbox3d/runtime.mjs';

export const sourcePlugin = path.resolve(folder);
export const root = path.resolve(folder, '../..');
export const dataDir = path.resolve(defaultLibrary());
export const host = process.env.CODEX_HOME || path.join(homedir(), '.codex');
export const market = 'openbox3d';
export const selector = 'openbox3d@' + market;
export const manager = path.join(profile, 'manager.json');
export const optional = file => existsSync(file) ? readJSON(file) : null;
export const executable = name => spawnSync(name, ['--version'], {encoding:'utf8', cwd:homedir(), timeout:8000}).stdout?.trim() || null;
export const selected = () => selection(root, dataDir, pluginHash(sourcePlugin));
const marketFile = '.agents/plugins/marketplace.json';
const snapshotFiles = [marketFile, ...files.map(file => 'plugins/openbox3d/' + file)].sort();

export function writeJSON(file, value) {
  const temp = file + '.' + randomUUID() + '.tmp';
  writeFileSync(temp, JSON.stringify(value) + '\n', {flag:'wx', mode:0o600});
  renameSync(temp, file);
}

// Canonicalize existing parents, including macOS /tmp and symlinked folders.
function destination(directory) {
  let parent = path.resolve(directory);
  while (!existsSync(parent)) parent = path.dirname(parent);
  return path.join(realpathSync(parent), path.relative(parent, directory));
}

export function checkPaths() {
  for (const key of ['OPENBOX3D_DATA_DIR','OPENBOX3D_PROFILE','CODEX_HOME']) {
    check(!process.env[key] || path.isAbsolute(process.env[key]), 'PATH', key + ' must be an absolute path / 请使用绝对路径');
  }
  for (const dest of [dataDir,profile]) {
    for (const base of ['app/public','dist','dist-pages','.git','node_modules','plugins','.agents']) {
      const rel = path.relative(destination(path.join(root,base)), destination(dest));
      check(rel === '..' || rel.startsWith('..'+path.sep) || path.isAbsolute(rel),
        'DIRECTORY', 'Keep private data outside public assets, plugin files, builds and Git. / 请将私有数据放在独立目录。');
    }
  }
  check(destination(profile) !== destination(dataDir), 'DIRECTORY', 'Keep the profile and project library separate. / 连接配置与工程库请分开。');
}

export const sameFolder = (left, right) => Boolean(left && right && existsSync(left) &&
  existsSync(right) && realpathSync(left) === realpathSync(right));

export function sourceIdentity(source) {
  const dir = path.join(source, 'plugins', service);
  const digest = pluginHash(dir);
  const plugin = readJSON(path.join(dir,'plugin.json'));
  const legacy = readJSON(path.join(dir,'.codex-plugin/plugin.json'));
  const mcp = readJSON(path.join(dir,'mcp.json')).mcpServers;
  const fallback = readJSON(path.join(dir,'.mcp.json')).mcpServers;
  const catalog = readJSON(path.join(source,marketFile));
  const entry = catalog.plugins[0];
  check(plugin.name === service && plugin.version === legacy.version && plugin.name === legacy.name &&
    plugin.license === legacy.license && plugin.repository === legacy.repository && plugin.description === legacy.description &&
    legacy.skills === './skills/' && legacy.mcpServers === './.mcp.json' &&
    isDeepStrictEqual(plugin.extensions['com.openai'].interface, legacy.interface) &&
    catalog.name === market && catalog.plugins.length === 1 && entry.name === plugin.name &&
    isDeepStrictEqual(entry.source, {source:'local',path:'./plugins/openbox3d'}) &&
    isDeepStrictEqual(entry.policy, {installation:'AVAILABLE', authentication:'ON_USE'}) &&
    isDeepStrictEqual(mcp, {openbox3d:{type:'stdio',command:'node',args:['${PLUGIN_ROOT}/start.mjs'],cwd:'${PLUGIN_ROOT}'}}) &&
    isDeepStrictEqual(fallback, {openbox3d:{command:'node',args:['./start.mjs'],cwd:'.'}}),
  'MANIFEST', 'Check marketplace, launchers and plugin versions before installing.');
  if (source === root) {
    const pkg = readJSON(path.join(root,'package.json'));
    check(pkg.name === service && pkg.version === plugin.version && pkg.license === plugin.license &&
      existsSync(path.join(root,'app/server/agent-mcp.mjs')), 'VERSION',
    'Use the matching application, plugin and native MCP adapter. / 请核对发行版、插件和服务入口。');
  }
  return {digest, release:sha(digest + sha(readFileSync(path.join(source,marketFile)))), version:plugin.version};
}

export function snapshot(release) {
  check(/^[0-9a-f]{64}$/.test(release), 'RELEASE', 'Invalid release record.');
  return path.join(profile, 'sources', release);
}

export function verifySnapshot(release) {
  const source = snapshot(release);
  check(sourceIdentity(source).release === release && isDeepStrictEqual(snapshotFiles, fileInventory(source)) &&
    realpathSync(source) === path.join(realpathSync(profile), 'sources', release),
  'RELEASE', 'The retained companion has changed. Inspect it before proceeding.');
  return source;
}

export function keepSnapshot(release) {
  const source = snapshot(release);
  if (!existsSync(source)) {
    const temp = source + '.' + randomUUID();
    mkdirSync(path.dirname(source), {recursive:true, mode:0o700});
    check(!lstatSync(path.dirname(source)).isSymbolicLink(), 'RELEASE', 'Use an independent profile directory.');
    for (const file of snapshotFiles) {
      mkdirSync(path.dirname(path.join(temp,file)), {recursive:true, mode:0o700});
      copyFileSync(path.join(root,file), path.join(temp,file));
    }
    renameSync(temp,source);
  }
  return verifySnapshot(release);
}

export function removeSnapshot(release) {
  if (existsSync(snapshot(release))) rmSync(verifySnapshot(release), {recursive:true});
}

// Codex manages its own configuration. No shell evaluation or config.toml edits.
export function codex(...args) {
  const run = spawnSync('codex', ['plugin', ...args], {cwd:homedir(), encoding:'utf8', timeout:30_000});
  check(run.status === 0, 'CODEX', 'Codex plugin ' + args[0] + ' failed. Check codex plugin --help and registered sources.');
  return args.includes('--json') ? JSON.parse(run.stdout) : run.stdout;
}

export function registered() {
  const marketplaces = codex('marketplace', 'list', '--json').marketplaces;
  const installed = codex('list','-m',market,'--json').installed;
  return {source:marketplaces.find(m => m.name === market)?.root, plugin:installed.find(p => p.pluginId === selector)};
}

export function readManager() {
  const prior = optional(manager);
  check(!existsSync(manager) || (prior?.createdBy === 'OpenBox3D' && prior.host === host &&
    prior.current?.selection?.protocol === protocol && prior.current.release),
    'OWNER', 'Use the original CODEX_HOME and OpenBox3D profile. No changes made.');
  return prior;
}

export function managedCache(prior = readManager(), {allowDisabled=false} = {}) {
  const {source,plugin} = registered();
  check(prior?.current && sameFolder(source,snapshot(prior.current.release)) &&
    plugin?.version === prior.current.version && (plugin.enabled || allowDisabled) && plugin.marketplaceSource?.source === source,
  'SOURCE', 'Verify the installed marketplace, enabled state and cache. Do not replace an unrelated registration.');
  const {cache} = prior.current;
  check(sameFolder(path.dirname(cache), path.join(host,'plugins','cache',market,service)) &&
    [prior.current.version,'local'].includes(path.basename(cache)) &&
    (!existsSync(cache) || fileInventory(cache).every(file => files.includes(file))),
  'CACHE', 'Unexpected cache location or files. Preserve them and inspect the registration.');
  return cache;
}

export async function online() {
  checkPaths();
  const info = descriptor(selected());
  const response = await fetch(info.origin + '/api/agent', {
    headers:{Origin:info.origin}, redirect:'error', signal:AbortSignal.timeout(3000)
  });
  const status = await response.json();
  check(response.ok && status.ok && ['service','protocol','version','workspaceId','libraryId','pid','instanceId']
    .every(key => status[key] === info[key]), 'VERSION', 'Unexpected service. Restart this workbench. / 请重启对应的工作台。');
  return info;
}

export function checkInstalled(dir) {
  check(isDeepStrictEqual(selected(), optional(connection)), 'CONFIG',
    'Select this workspace and library with plugin:configure or plugin:install. / 请核对工程库与版本。');
  const identity = sourceIdentity(root);
  check(existsSync(dir) && pluginHash(dir) === identity.digest, 'CACHE',
    'Companion version or bytes differ. Verify the release and reinstall before opening a fresh task.');
  return identity;
}

export function checkStatus(actual, expected) {
  check(actual.instanceId === expected.instanceId && actual.origin === expected.origin &&
    actual.client?.pluginVersion === version && actual.client.version === version &&
    actual.service === service && actual.protocol === protocol && actual.version === version &&
    sameFolder(actual.client.workspace,root) && sameFolder(actual.client.dataDirectory,dataDir),
  'INSTANCE', 'Wrong plugin or service. Reopen the task after updating. / 请更新后重新打开任务。');
}

export async function diagnose(dir, status) {
  const identity = checkInstalled(dir);
  const {connectMcp} = await import('./client.mjs');
  const {call,close,tools} = await connectMcp(dir);
  try {
    const actual = await call('box3d_status');
    checkStatus(actual,status);
    const {sessions} = await call('box3d_context');
    const pages = sessions.map(({sessionId,projectId,revision,view,selectedLayerId,dirty,saving,presentation,bindingId}) =>
      ({sessionId,projectId,revision,view,selectedLayerId,dirty,saving,presentation,bound:Boolean(bindingId)}));
    console.log(JSON.stringify({service,version,protocol,url:actual.origin,instanceId:actual.instanceId,
      workspace:root,dataDirectory:dataDir,pluginVersion:actual.client.pluginVersion,
      pluginSha256:identity.digest,entry:dir,stdio:true,tools:tools.map(tool => tool.name),pages}, null, 2));
    if (!pages.length) console.log('Open the workbench URL to begin. / 打开工作台后再绑定。');
    else if (!pages.some(page => page.bound)) console.log('Open a fresh task and bind the intended tab. / 请在新任务绑定目标标签页。');
  } finally { await close(); }
}

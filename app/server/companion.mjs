import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { check, dataDir, protocol, readJSON, root, service, sha, version } from './config.mjs';

export const profile = path.resolve(process.env.OPENBOX3D_PROFILE || path.join(homedir(), '.openbox3d'));
export const host = path.resolve(process.env.CODEX_HOME || path.join(homedir(), '.codex'));
export const market = 'openbox3d-local';
export const selector = 'openbox3d@' + market;
export const sourcePlugin = path.join(root, 'plugins', 'openbox3d');
export const connection = path.join(profile, 'connection.json');
export const manager = path.join(profile, 'manager.json');
export const selected = {createdBy:'OpenBox3D', service, protocol, version, workspace:root, dataDirectory:dataDir};
export const optional = file => existsSync(file) ? readJSON(file) : null;
export const executable = name => spawnSync(name, ['--version'], {encoding:'utf8', cwd:homedir()}).stdout?.trim() || null;

const marketFile = '.agents/plugins/marketplace.json';
const files = ['plugin.json', 'mcp.json', '.mcp.json', '.codex-plugin/plugin.json', 'assets/icon.png', 'start.mjs', 'LICENSE',
  ...['composition', 'finishes', 'workspace'].map(name => 'skills/' + name + '/SKILL.md')].sort();

// The Codex CLI canonicalizes local catalog paths, including macOS /tmp.
export const sameFolder = (left, right) => Boolean(left && right && existsSync(left) &&
  existsSync(right) && realpathSync(left) === realpathSync(right));

export function fileInventory(folder, relative = '') {
  const list = [];
  check(lstatSync(folder).isDirectory(), 'FILES', 'Select a real package directory.');
  for (const name of readdirSync(path.join(folder, relative))) {
    if (name === '.DS_Store') continue;
    const sub = relative + name;
    const stat = lstatSync(path.join(folder, sub));
    check(stat.isFile() || stat.isDirectory(), 'FILES', 'Use real package files. Symbolic links are not supported.');
    if (stat.isDirectory()) list.push(...fileInventory(folder, sub + '/'));
    else list.push(sub);
  }
  return list.sort();
}

export function pluginHash(folder) {
  check(isDeepStrictEqual(fileInventory(folder), files), 'FILES', 'Unexpected companion contents. Inspect the package before installing.');
  return sha(JSON.stringify(files.map(file => [file, sha(readFileSync(path.join(folder, file)))])));
}

export function sourceIdentity(source) {
  const folder = path.join(source, 'plugins', 'openbox3d');
  const digest = pluginHash(folder);
  const plugin = readJSON(path.join(folder, 'plugin.json'));
  const legacy = readJSON(path.join(folder, '.codex-plugin/plugin.json'));
  const mcp = readJSON(path.join(folder, 'mcp.json')).mcpServers;
  const fallback = readJSON(path.join(folder, '.mcp.json')).mcpServers;
  const catalog = readJSON(path.join(source, marketFile));
  const entry = catalog.plugins[0];
  check(plugin.name === 'openbox3d' && plugin.version === legacy.version && plugin.name === legacy.name &&
    plugin.license === legacy.license && plugin.repository === legacy.repository && plugin.description === legacy.description &&
    legacy.skills === './skills/' && legacy.mcpServers === './.mcp.json' &&
    isDeepStrictEqual(plugin.extensions['com.openai'].interface, legacy.interface) &&
    catalog.name === market && catalog.plugins.length === 1 && entry.name === plugin.name &&
    isDeepStrictEqual(entry.source, {source:'local',path:'./plugins/openbox3d'}) &&
    isDeepStrictEqual(entry.policy, {installation:'AVAILABLE', authentication:'ON_USE'}) &&
    isDeepStrictEqual(mcp, {openbox3d:{type:'stdio',command:'node',args:['${PLUGIN_ROOT}/start.mjs'],cwd:'${PLUGIN_ROOT}'}}) &&
    isDeepStrictEqual(fallback, {openbox3d:{command:'node',args:['./start.mjs'],cwd:'.'}}),
  'MANIFEST', 'Check marketplace, launchers and plugin versions before installing.');
  return {digest, release:sha(digest + sha(readFileSync(path.join(source, marketFile)))), version:plugin.version};
}

export function snapshot(release) {
  check(/^[0-9a-f]{64}$/.test(release), 'RELEASE', 'Invalid release record.');
  return path.join(profile, 'sources', release);
}

export function verifySnapshot(release) {
  const source = snapshot(release);
  const expected = [marketFile, ...files.map(p => 'plugins/openbox3d/' + p)].sort();
  check(sourceIdentity(source).release === release && isDeepStrictEqual(expected, fileInventory(source)) &&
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
    for (const file of [marketFile, ...files.map(p => 'plugins/openbox3d/' + p)]) {
      mkdirSync(path.dirname(path.join(temp, file)), {recursive:true, mode:0o700});
      copyFileSync(path.join(root, file), path.join(temp, file));
    }
    renameSync(temp, source);
  }
  return verifySnapshot(release);
}

export function removeSnapshot(release) {
  if (existsSync(snapshot(release))) rmSync(verifySnapshot(release), {recursive:true});
}

// The host owns config.toml. Only its own CLI manages this one catalog and plugin.
export function codex(...args) {
  const run = spawnSync('codex', ['plugin', ...args], {cwd:homedir(), encoding:'utf8', timeout:30_000});
  check(run.status === 0, 'CODEX', 'Codex plugin ' + args[0] + ' failed. Check codex plugin --help and registered sources.');
  return args.includes('--json') ? JSON.parse(run.stdout) : run.stdout;
}

export function registered() {
  const marketplaces = codex('marketplace', 'list', '--json').marketplaces;
  const installed = codex('list', '-m', market, '--json').installed;
  return {source:marketplaces.find(m => m.name === market)?.root, plugin:installed.find(p => p.pluginId === selector)};
}

export function readManager() {
  const prior = optional(manager);
  check(!existsSync(manager) || (prior?.createdBy === 'OpenBox3D' && prior.host === host && prior.current?.release),
    'OWNER', 'Use the original CODEX_HOME and OpenBox3D profile. No changes made.');
  return prior;
}

export function managedCache(prior = readManager(), {allowDisabled = false} = {}) {
  const {source, plugin} = registered();
  check(prior?.current && sameFolder(source, snapshot(prior.current.release)) &&
    plugin?.version === prior.current.version && (plugin.enabled || allowDisabled) && plugin.marketplaceSource?.source === source,
  'SOURCE', 'Verify the installed marketplace, enabled state and cache. Do not replace an unrelated registration.');
  const {cache} = prior.current;
  check(sameFolder(path.dirname(cache), path.join(host, 'plugins', 'cache', market, 'openbox3d')) &&
    [prior.current.version,'local'].includes(path.basename(cache)) &&
    (!existsSync(cache) || fileInventory(cache).every(f => files.includes(f))),
  'CACHE', 'Unexpected cache location or files. Preserve them and inspect the registration.');
  return cache;
}

export async function online() {
  const descriptor = optional(path.join(dataDir, '.service.json'));
  check(descriptor && /^http:\/\/127\.0\.0\.1:\d+$/.test(descriptor.url), 'OFFLINE',
    'Start npm start with the selected OPENBOX3D_DATA_DIR / 请先用相同数据目录启动本机服务');
  const response = await fetch(descriptor.url + '/api/agent/status', {redirect:'error', signal:AbortSignal.timeout(3000)});
  const status = await response.json();
  check(response.ok && status.service === service && status.protocol === protocol &&
    status.version === version && status.instanceId === descriptor.instanceId,
  'VERSION', 'Wrong application version or instance. Restart the matching workbench.');
  check(status.workspaceId === sha(realpathSync(root)), 'WORKSPACE', 'Wrong checkout. Start this copy or switch to the selected one.');
  check(status.libraryId === sha(realpathSync(dataDir)), 'LIBRARY', 'Wrong library. Check OPENBOX3D_DATA_DIR.');
  return status;
}

export async function diagnose(folder, status) {
  check(isDeepStrictEqual(selected, optional(connection)), 'CONFIG', 'Select this workspace and library with plugin:configure.');
  const identity = sourceIdentity(root);
  check(identity.version === version && pluginHash(folder) === identity.digest, 'CACHE',
    'Companion version or bytes differ. Verify the release and reinstall before opening a fresh task.');
  const {connectMcp} = await import('./client.mjs');
  const {call, close, tools} = await connectMcp(folder);
  try {
    const actual = await call('box3d_status');
    check(actual.instanceId === status.instanceId && actual.client.pluginVersion === version && actual.version === version,
      'INSTANCE', 'Wrong plugin or service. Reopen the task after updating.');
    const {sessions} = await call('box3d_context');
    const pages = sessions.map(({sessionId, projectId, revision, view, selectedLayerId, dirty, saving, visible, bound, pluginVersion}) =>
      ({sessionId, projectId, revision, view, selectedLayerId, dirty, saving, visible, bound, pluginVersion}));
    console.log(JSON.stringify({service, version, protocol, url:actual.url, instanceId:actual.instanceId,
      pluginVersion:actual.client.pluginVersion, pluginSha256:identity.digest, stdio:true,
      tools:tools.map(t => t.name), pages, pressCompiler:'not included · unsigned drafts only'}, null, 2));
    if (!pages.length) console.log('Open the workbench URL to begin. / 打开工作台后再绑定。');
    else if (!pages.some(page => page.bound)) console.log('Open a fresh task and bind the intended tab. / 请在新任务绑定目标标签页。');
  } finally { await close(); }
}

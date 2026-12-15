import { existsSync, lstatSync, mkdirSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs';
import { libraryEntry } from '../server/paths.mjs';
import { isDeepStrictEqual } from 'node:util';
import path from 'node:path';
import { check, connection, pluginHash, profile, protocol, service, version } from '../../plugins/openbox3d/runtime.mjs';
import { checkPaths, codex, dataDir, diagnose, executable, host, installer, keepSnapshot, managedCache, manager, market, online,
  optional, readManager, registered, removeSnapshot, root, selected as currentSelection, selector, snapshot, writeJSON,
  sameFolder, sourceIdentity, verifySnapshot } from './plugin/companion.mjs';

let selected;

const [command, option, ...extra] = process.argv.slice(2);
const replace = option === '--replace';
const backup = path.join(profile, 'connection.previous.json');
const ownerFile = path.join(profile, '.openbox3d-profile.json');
const sources = path.join(profile,'sources');
const owner = {createdBy:'OpenBox3D',profile};

function ensureProfile() {
  if (mkdirSync(profile, {recursive:true, mode:0o700})) writeJSON(ownerFile,owner);
}

const owned = value => value?.createdBy === 'OpenBox3D' && value.service === service &&
  value.protocol === protocol && value.pluginSha256 && value.workspace && value.dataDirectory;

function libraryState(directory = dataDir) {
  const entries = existsSync(directory) ? readdirSync(directory,{withFileTypes:true}).filter(libraryEntry).map(entry => entry.name) : [];
  if (!entries.length) return 'new';
  const file = path.join(directory,'.openbox3d-library.json');
  const marker = lstatSync(file,{throwIfNoEntry:false})?.isFile() && optional(file);
  if (marker?.service !== service || marker.schema !== protocol) return 'occupied by other data';
  return entries.includes('.service.json') ? 'service descriptor present' : 'existing';
}

function checkSource() {
  const identity = sourceIdentity(root);
  check(identity.version === version, 'VERSION', 'Plugin and workbench versions must match.');
  return identity;
}

function preflight() {
  const cli = executable('codex');
  const identity = checkSource();
  const configured = optional(connection);
  const library = libraryState();
  const [major, minor] = process.versions.node.split('.').map(Number);
  console.log(JSON.stringify({
    version, node:process.version, npm:executable('npm'), codex:cli || 'not detected',
    workspace:root, dataDirectory:dataDir, profile, codexHome:host,
    pluginSha256:identity.digest, marketplace:market, selector,
    localConfig:existsSync(connection), managedInstall:existsSync(manager), library,
    selectedWorkspace:owned(configured) ? configured.workspace : undefined,
    selectedLibrary:owned(configured) ? configured.dataDirectory : undefined,
    built:existsSync(path.join(root, 'dist', 'local', 'index.html')),
    optional:'Use WebGL without Blender. Local design needs no hosted account.'
  }, null, 2));
  check((major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major > 22,
    'NODE', 'Use Node 20.19+ on the 20 line, or Node 22.12+.');
  if (cli) {
    try {
      const {source,plugin} = registered();
      console.log('Registered source:', source || 'none', '· plugin:', plugin?.version || 'none');
    } catch {
      console.log('Check codex plugin --help or use plugin:configure for standard MCP.');
    }
  } else console.log('Use plugin:configure for standard MCP. Codex installation requires codex plugin.');
  console.log('Install writes only the selected profile and this plugin’s registration/cache in the chosen Codex home.');
}

function writeConnection(value) {
  if (value) writeJSON(connection, value);
  else if (existsSync(connection)) unlinkSync(connection);
}

function checkConnection() {
  check(libraryState() !== 'occupied by other data', 'LIBRARY',
    'Use a new empty directory or an OpenBox3D v2 library. / 请选择独立空目录或本版工程库。');
  const previous = optional(connection);
  check(!existsSync(connection) || owned(previous), 'CONFIG',
    'The selected profile is already in use. Choose another OPENBOX3D_PROFILE.');
  check(!previous || isDeepStrictEqual(previous, selected) || replace, 'CONFIG',
    'A different checkout or library is selected. Inspect plugin:preflight, then use --replace to switch deliberately.');
  return previous;
}

function configure() {
  checkSource();
  const previous = checkConnection();
  check(!readManager() || isDeepStrictEqual(previous, selected), 'MANAGED', 'Use plugin:install -- --replace for a managed installation.');
  if (isDeepStrictEqual(previous, selected)) return console.log('Workspace already selected.');
  ensureProfile();
  if (previous) {
    check(!existsSync(backup) || owned(optional(backup)), 'CONFIG', 'An unrelated backup exists. Choose a separate profile.');
    // Direct configuration can precede the first launch. Never silently
    // restore a formerly initialized library as an empty new one.
    const initialized = existsSync(path.join(previous.dataDirectory, '.openbox3d-library.json'));
    writeJSON(backup, {...previous, initialized});
  }
  writeConnection(selected);
  console.log('Workspace selected. Use node plugins/openbox3d/start.mjs as a stdio server.');
}

function detach(release) {
  const {source, plugin} = registered();
  check(!source || sameFolder(source, snapshot(release)), 'OWNER', 'Registration changed. Keep it and review plugin:preflight.');
  if (plugin) {
    check(source && plugin.marketplaceSource?.source === source, 'OWNER', 'Unrecognized plugin. Leaving it intact.');
    codex('remove', selector);
  }
  if (source) codex('marketplace', 'remove', market);
}

function attach(record) {
  const source = verifySnapshot(record.release);
  codex('marketplace', 'add', source);
  const added = codex('add', selector, '--json');
  check(added.pluginId === selector && added.version === record.version &&
    pluginHash(added.installedPath) === record.digest, 'CACHE', 'Installed cache differs from the approved snapshot.');
  return {...record, cache:added.installedPath};
}

// Keep our package bytes and connection record, never a copy of host credentials.
// The CLI changes exactly one source. Rollback uses the retained prior package.
async function switchTo(prior, current, status, createdSources = prior?.createdSources) {
  const old = prior?.current;
  const previousConnection = optional(connection);
  const releases = [...new Set([...(prior?.releases || []), current.release])];
  if (old) {
    managedCache(prior);
    verifySnapshot(old.release);
    check(isDeepStrictEqual(previousConnection, old.selection), 'OWNER', 'Connection changed outside the installer. Review this profile.');
  }
  try {
    if (old) detach(old.release);
    const active = attach(current);
    writeConnection(active.selection);
    if (status) await diagnose(managedCache({current:active}), status);
    const repair = old?.release === current.release && isDeepStrictEqual(old.selection, current.selection);
    // Restoring a legacy record also restores its installer's ownership format.
    const createdBy = active.installer === installer ? installer : 'OpenBox3D';
    writeJSON(manager, {createdBy, host, createdSources, current:active, previous:repair ? prior.previous : old, releases});
  } catch (error) {
    const {source} = registered();
    if (old && sameFolder(source, snapshot(old.release))) detach(old.release);
    else detach(current.release);
    if (old) {
      const restored = attach(old);
      writeJSON(manager, {...prior, current:restored});
    }
    writeConnection(previousConnection);
    if (!prior?.releases.includes(current.release)) removeSnapshot(current.release);
    throw error;
  }
}

async function install() {
  const identity = checkSource();
  const status = await online();
  const configured = checkConnection();
  const prior = readManager();
  if (prior) {
    const cache = managedCache(prior);
    const current = prior.current;
    let intact = false;
    try { intact = existsSync(cache) && pluginHash(cache) === identity.digest; }
    catch (error) { if (error.code !== 'FILES') throw error; }
    if (current.release === identity.release && isDeepStrictEqual(current.selection, selected) &&
      intact) {
      console.log('Verified existing registration. No changes.');
      return diagnose(cache, status);
    }
    check(replace, 'UPDATE', 'Review plugin:preflight, then rerun plugin:install -- --replace to update.');
    console.log('Previous SHA-256:', current.digest, '· selected SHA-256:', identity.digest);
  } else {
    check(!existsSync(backup) && (!configured || isDeepStrictEqual(configured, selected)), 'CONFIG',
      'Keep the direct connection and backup. Choose a separate OPENBOX3D_PROFILE for this installation. / 请保留原直连配置，另选连接目录。');
    const {source, plugin} = registered();
    check(!source && !plugin, 'OWNER', 'An unmanaged registration exists. Choose an isolated profile and CODEX_HOME.');
  }
  check(!existsSync(snapshot(identity.release)) || prior?.releases.includes(identity.release),
    'OWNER', 'An unmanaged snapshot exists. Choose an independent profile.');
  ensureProfile();
  const createdSources = prior?.createdSources || !existsSync(sources);
  keepSnapshot(identity.release);
  await switchTo(prior, {...identity, selection:selected, installer}, status, createdSources);
  console.log('Installed ' + selector + '. Start a fresh task and verify the selected workbench.');
}

function verifyPrevious(previous, initialized, record) {
  check(owned(previous) && path.isAbsolute(previous.workspace) && path.isAbsolute(previous.dataDirectory) &&
    existsSync(previous.workspace), 'BACKUP', 'Keep the previous workbench and library available. / 请保留上一版工作台和工程库。');
  const {workspace, dataDirectory} = previous;
  checkPaths(dataDirectory);
  const identity = sourceIdentity(workspace);
  check(isDeepStrictEqual(previous, {...selected, workspace, dataDirectory, version:identity.version, pluginSha256:identity.digest}) &&
    (!record || record.release === identity.release && record.version === identity.version && record.digest === identity.digest),
  'BACKUP', 'The previous checkout or plugin changed. Restore the matching files first. / 请先恢复原应用及插件。');
  const state = libraryState(dataDirectory);
  check(state !== 'occupied by other data' && (!initialized || state !== 'new'), 'LIBRARY',
    'Restore the previous OpenBox3D library before switching. / 请先恢复原工程库。');
}

async function restore() {
  const prior = readManager();
  check(isDeepStrictEqual(optional(connection), selected), 'OWNER', 'Run restore from the selected checkout and library.');
  if (!prior) {
    const {initialized, ...previous} = optional(backup) || {};
    verifyPrevious(previous, initialized);
    writeConnection(previous);
    unlinkSync(backup);
    console.log('Restored the previous connection. Select the matching checkout and restart your host.');
    return;
  }
  check(prior.previous && (prior.previous.release !== prior.current.release ||
    !isDeepStrictEqual(prior.previous.selection, selected)), 'BACKUP', 'No previous managed companion. No changes made.');
  verifyPrevious(prior.previous.selection, true, prior.previous);
  verifySnapshot(prior.previous.release);
  await switchTo(prior, prior.previous);
  console.log('Restored the previous companion and selection. Start the matching checkout and run plugin:check there.');
}

function uninstall() {
  const prior = readManager();
  const active = optional(connection);
  if (!prior && !active) return console.log('No managed installation. No changes.');
  check(isDeepStrictEqual(active, selected) && (!prior || isDeepStrictEqual(active, prior.current.selection)),
    'OWNER', 'The selection changed. Inspect this profile before uninstalling.');
  // Read all ownership records before changing the host or disconnecting.
  const removeBackup = owned(optional(backup));
  const removeOwner = isDeepStrictEqual(optional(ownerFile), owner);
  if (prior) {
    managedCache(prior, {allowDisabled:true});
    for (const release of prior.releases) verifySnapshot(release);
    detach(prior.current.release);
    for (const release of prior.releases) removeSnapshot(release);
    unlinkSync(manager);
  }
  writeConnection(null);
  if (removeBackup) unlinkSync(backup);
  if (prior?.createdSources && existsSync(sources) && !readdirSync(sources).length) rmdirSync(sources);
  if (removeOwner) {
    unlinkSync(ownerFile);
    if (!readdirSync(profile).length) rmdirSync(profile);
  }
  console.log('Removed the managed companion. Project data, source and unrelated plugins were retained.');
}

try {
  checkPaths();
  selected = currentSelection();
  check(!extra.length && (!option || (replace && ['install','configure'].includes(command)) || command === 'check'),
    'USAGE', 'Use plugin:install or plugin:configure with optional --replace. plugin:check accepts an installed directory.');
  switch (command) {
    case 'preflight': preflight(); break;
    case 'configure': configure(); break;
    case 'install': await install(); break;
    case 'restore': await restore(); break;
    case 'uninstall': uninstall(); break;
    case 'check': {
      const status = await online();
      const folder = option ? path.resolve(option) : managedCache();
      await diagnose(folder, status);
      break;
    }
    default: throw Error('Choose preflight, configure, install, check, restore or uninstall.');
  }
} catch (error) {
  console.error(['AbortError','TimeoutError'].includes(error.name) || error.message === 'fetch failed' ?
    'Service offline. Restart npm start in the selected checkout. / 服务离线，请重启。' : error.message);
  process.exitCode = 1;
}

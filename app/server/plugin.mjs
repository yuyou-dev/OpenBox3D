import { existsSync, mkdirSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import path from 'node:path';
import { check, checkPrivatePath, dataDir, root, version, writeJSON } from './config.mjs';
import { codex, connection, diagnose, executable, host, keepSnapshot, managedCache, manager, market, online,
  optional, pluginHash, profile, readManager, registered, removeSnapshot, selected, selector, snapshot,
  sameFolder, sourceIdentity, verifySnapshot } from './companion.mjs';

const [command, option, ...extra] = process.argv.slice(2);
const replace = option === '--replace';
const backup = path.join(profile, 'connection.previous.json');
const ownerFile = path.join(profile, '.openbox3d-profile.json');
const sources = path.join(profile,'sources');
const owner = {createdBy:'OpenBox3D',profile};

function ensureProfile() {
  if (mkdirSync(profile, {recursive:true, mode:0o700})) writeJSON(ownerFile,owner);
}

const owned = value => value?.createdBy === 'OpenBox3D' && value.service === selected.service;

function checkSource() {
  const identity = sourceIdentity(root);
  check(identity.version === version, 'VERSION', 'Plugin and workbench versions must match.');
  return identity;
}

function preflight() {
  const cli = executable('codex');
  const identity = checkSource();
  const configured = optional(connection);
  const entries = existsSync(dataDir) ? readdirSync(dataDir).filter(f => f !== '.DS_Store') : [];
  const marker = optional(path.join(dataDir,'.openbox3d.json'));
  const library = !entries.length ? 'new' : marker?.service !== selected.service || marker.schema !== 1 ?
    'occupied by other data' : entries.includes('.openbox3d.lock') ? 'locked' : 'existing';
  const [major, minor] = process.versions.node.split('.').map(Number);
  console.log(JSON.stringify({
    version, node:process.version, npm:executable('npm'), codex:cli || 'not detected',
    workspace:root, dataDirectory:dataDir, profile, codexHome:host,
    pluginSha256:identity.digest, marketplace:market, selector,
    localConfig:existsSync(connection), managedInstall:existsSync(manager), library,
    selectedWorkspace:owned(configured) ? configured.workspace : undefined,
    selectedLibrary:owned(configured) ? configured.dataDirectory : undefined,
    built:existsSync(path.join(root, 'dist', 'index.html')),
    optional:'No Blender, AI account or press compiler required for manual drafts.'
  }, null, 2));
  check((major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major > 22,
    'NODE', 'Use Node 20.19+ on the 20 line, or Node 22.12+.');
  if (cli) {
    const {source, plugin} = registered();
    console.log('Registered source:', source || 'none', '· plugin:', plugin?.version || 'none');
  } else console.log('Use plugin:configure for standard MCP. Codex installation requires codex plugin.');
  console.log('Install writes only the selected profile and this plugin’s registration/cache in the chosen Codex home.');
}

function writeConnection(value) {
  if (value) writeJSON(connection, value);
  else if (existsSync(connection)) unlinkSync(connection);
}

function checkConnection() {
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
    writeJSON(backup, previous);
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
    if (status) await diagnose(active.cache, status);
    writeJSON(manager, {createdBy:'OpenBox3D', host, createdSources, current:active, previous:old, releases});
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
  checkConnection();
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
    const {source, plugin} = registered();
    check(!source && !plugin, 'OWNER', 'An unmanaged registration exists. Choose an isolated profile and CODEX_HOME.');
  }
  check(!existsSync(snapshot(identity.release)) || prior?.releases.includes(identity.release),
    'OWNER', 'An unmanaged snapshot exists. Choose an independent profile.');
  ensureProfile();
  const createdSources = prior?.createdSources || !existsSync(sources);
  keepSnapshot(identity.release);
  await switchTo(prior, {...identity, selection:selected}, status, createdSources);
  console.log('Installed ' + selector + '. Start a fresh task and verify the selected workbench.');
}

async function restore() {
  const prior = readManager();
  if (!prior) {
    const previous = optional(backup);
    check(owned(previous) && isDeepStrictEqual(optional(connection), selected),
      'BACKUP', 'No previous connection for this profile. No changes made.');
    writeConnection(previous);
    unlinkSync(backup);
    console.log('Restored the previous connection. Select the matching checkout and restart your host.');
    return;
  }
  check(prior?.previous, 'BACKUP', 'No previous managed companion. No changes made.');
  verifySnapshot(prior.previous.release);
  await switchTo(prior, prior.previous);
  console.log('Restored the previous companion and selection. Start the matching checkout and run plugin:check there.');
}

function uninstall() {
  const prior = readManager();
  const active = optional(connection);
  if (!prior && !active) return console.log('No managed installation. No changes.');
  check(isDeepStrictEqual(active, prior?.current.selection || selected), 'OWNER', 'The selection changed. Inspect this profile before uninstalling.');
  if (prior) {
    managedCache(prior, {allowDisabled:true});
    for (const release of prior.releases) verifySnapshot(release);
    detach(prior.current.release);
    for (const release of prior.releases) removeSnapshot(release);
    unlinkSync(manager);
  }
  writeConnection(null);
  if (existsSync(backup) && owned(optional(backup))) unlinkSync(backup);
  if (prior?.createdSources && existsSync(sources) && !readdirSync(sources).length) rmdirSync(sources);
  if (isDeepStrictEqual(optional(ownerFile),owner)) {
    unlinkSync(ownerFile);
    if (!readdirSync(profile).length) rmdirSync(profile);
  }
  console.log('Removed the managed companion. Project data, source and unrelated plugins were retained.');
}

try {
  for (const key of ['OPENBOX3D_PROFILE', 'CODEX_HOME']) {
    check(!process.env[key] || path.isAbsolute(process.env[key]), 'PATH',
      key + ' must be an absolute path / 请使用绝对路径');
  }
  checkPrivatePath(dataDir);
  checkPrivatePath(profile);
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
  console.error(error.name === 'AbortError' || error.message === 'fetch failed' ?
    'Service offline. Restart npm start in the selected checkout. / 服务离线，请重启。' : error.message);
  process.exitCode = 1;
}

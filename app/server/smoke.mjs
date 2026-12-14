import { connectMcp } from './client.mjs';
import { managedCache, online, pluginHash, sourcePlugin } from './companion.mjs';
import { check, version } from './config.mjs';

const options = process.argv.slice(2);
check(options.every(s => ['--source','--create'].includes(s)), 'FLAGS', 'Use --source for a direct stdio check or --create to add a tea carton.');
const expected = await online();
const folder = options.includes('--source') ? sourcePlugin : managedCache();
check(pluginHash(folder) === pluginHash(sourcePlugin), 'CACHE', 'Run plugin:check before using the installed companion.');
const {call, tools, close} = await connectMcp(folder);
try {
  const status = await call('box3d_status');
  check(status.instanceId === expected.instanceId && status.version === version && status.client.pluginVersion === version, 'VERSION', 'Update companion and workbench together.');
  const catalog = await call('box3d_catalog', {tpl:'ste', box:{L:80,W:40,H:120}});
  const result = {version, url:status.url, tools:tools.length, panels:catalog.geometry.panels.map(panel => panel.panelId)};
  if (options.includes('--create')) {
    const {planId,digest} = await call('box3d_prepare', {action:'create', name:'春涧 · First draft', example:'tea'});
    const {id, revision, openUrl} = await call('box3d_apply', {planId,digest});
    const draft = await call('box3d_project', {id});
    const review = await call('box3d_inspect', {id});
    check(draft.revision === revision && review.revision === revision, 'STALE', 'Read the latest saved revision.');
    result.draft = {id, revision, openUrl, layers:draft.layers.length, plates:review.plates,
      diagnostics:review.diagnostics, verified:'saved project only · open it to verify the page'};
  }
  console.log(JSON.stringify(result, null, 2));
} finally { await close(); }

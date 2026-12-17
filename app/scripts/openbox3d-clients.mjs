// Print a local, paste-ready entry. Never edit a client's project or global config.
import path from 'node:path';
import { profile } from '../../plugins/openbox3d/runtime.mjs';
import { checkPaths, sourcePlugin } from './plugin/companion.mjs';

checkPaths();

const host = process.argv[2];
const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
if (!['claude','codex','cursor','generic'].includes(host)) {
  console.error('Choose claude, codex, cursor or generic');
  process.exitCode = 1;
} else {
  const server = {
    ...(host === 'cursor' ? {} : {type:'stdio'}),
    command:process.execPath, args:[path.join(sourcePlugin, 'start.mjs')],
    env:{OPENBOX3D_PROFILE:profile}
  };
  // Codex takes a command line; the others take a JSON entry.
  if (host === 'codex') console.log(['codex mcp add openbox3d --env', quote('OPENBOX3D_PROFILE=' + profile), '--',
    quote(server.command), ...server.args.map(quote)].join(' '));
  else console.log(JSON.stringify(host === 'generic' ? server : {mcpServers:{openbox3d:server}}, null, 2));
}

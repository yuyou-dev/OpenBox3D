// Self-contained stdio bridge. Never import modules or run startup scripts from
// the current directory, an arbitrary checkout or the user's project library.
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { homedir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';

const profile = process.env.OPENBOX3D_PROFILE || path.join(homedir(), '.openbox3d');
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const identity = value => createHash('sha256').update(realpathSync(value)).digest('hex');
const {version} = read(new URL('./plugin.json', import.meta.url));
const client = randomUUID();
const repair = 'Start the matching OpenBox3D workbench, run npm run plugin:configure there and reopen the task. / 请在目标目录启动服务并重新配置，然后新开任务。';

async function connect() {
  if (!path.isAbsolute(profile)) throw Error(repair);
  const config = path.join(profile, 'connection.json');
  const selected = read(config);
  if (selected.protocol !== 1 || !path.isAbsolute(selected.workspace) || !path.isAbsolute(selected.dataDirectory)) throw Error(repair);
  const file = path.join(selected.dataDirectory, '.service.json');
  const info = read(file);
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(info.url) || selected.service !== 'openbox3d' ||
    info.service !== selected.service || info.protocol !== 1 || info.version !== version ||
    selected.version !== version || info.workspaceId !== identity(selected.workspace) ||
    info.libraryId !== identity(selected.dataDirectory)) throw Error(repair);
  const response = await fetch(info.url + '/api/agent/status', {
    redirect:'error', signal:AbortSignal.timeout(3000)
  });
  const status = await response.json();
  for (const key of ['service', 'instanceId', 'protocol', 'version', 'workspaceId', 'libraryId']) {
    if (!response.ok || status[key] !== info[key]) throw Error(repair);
  }
  return {file, info, config, selected};
}

async function serve() {
  const {file, info, config, selected} = await connect();
  const headers = {
    'Content-Type':'application/json', Accept:'application/json, text/event-stream',
    Authorization:'Bearer ' + info.token, 'X-OpenBox3D-Client':client,
    'X-OpenBox3D-Version':version, 'X-OpenBox3D-Plugin':version
  };
  const input = createInterface({input:process.stdin, crlfDelay:Infinity});
  for await (const line of input) {
    if (!line.trim()) continue;
    let message;
    try {
      message = JSON.parse(line);
      // An old process can outlive a library switch or uninstall.
      if (!isDeepStrictEqual(read(config), selected) || read(file).instanceId !== info.instanceId) throw Error(repair);
      const response = await fetch(info.url + '/api/agent/mcp', {
        method:'POST', headers, body:line, redirect:'error', signal:AbortSignal.timeout(60000)
      });
      if (!response.ok) throw Error(repair);
      if (response.status === 202) continue;
      const result = await response.json();
      if (message.method === 'initialize' && result.result?.protocolVersion) {
        headers['MCP-Protocol-Version'] = result.result.protocolVersion;
      }
      process.stdout.write(JSON.stringify(result) + '\n');
    } catch {
      if (message && !Object.hasOwn(message, 'id')) continue;
      process.stdout.write(JSON.stringify({
        jsonrpc:'2.0', id:message?.id ?? null, error:{code:-32000, message:repair}
      }) + '\n');
    }
  }
}

serve().catch(() => { console.error(repair); process.exitCode = 1; });

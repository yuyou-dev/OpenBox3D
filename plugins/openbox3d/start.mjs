// Stdio belongs to the workbench's native MCP server. Never load code from cwd.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { check, resolveSelection, version } from './runtime.mjs';

try {
  const args = process.argv.slice(2);
  check(!args.length || (args.length === 1 && args[0] === '--source'), 'USAGE', 'Only --source is supported.');
  const {workspace, dataDirectory, checkSelection} = resolveSelection(args[0] === '--source');
  process.env.OPENBOX3D_DATA_DIR = dataDirectory;
  const entry = path.join(workspace, 'app/server/agent-mcp.mjs');
  const {startAgentMcp} = await import(pathToFileURL(entry).href);
  await startAgentMcp({pluginVersion:version, checkSelection});
} catch (error) {
  console.error('OpenBox3D · ' + error.message);
  console.error('Check the selected checkout and npm run plugin:preflight. / 请核对安装目录和连接配置。');
  process.exitCode = 1;
}

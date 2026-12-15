import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { check, profile, version } from '../../../plugins/openbox3d/runtime.mjs';
import { dataDir, sourcePlugin } from './companion.mjs';

// Call only with the repository companion or a byte-verified installation.
// This fixed command intentionally ignores arbitrary commands from host config.
export async function connectMcp(pluginDirectory = sourcePlugin, {direct=false} = {}) {
  const transport = new StdioClientTransport({
    command:'node', args:[path.join(pluginDirectory, 'start.mjs'), ...(direct ? ['--source'] : [])], cwd:pluginDirectory,
    env:direct ? {OPENBOX3D_DATA_DIR:dataDir} : {OPENBOX3D_PROFILE:profile}, stderr:'pipe'
  });
  const client = new Client({name:'openbox3d-check', version});
  const close = () => client.close();
  try {
    await client.connect(transport, {timeout:12_000});
    const server = client.getServerVersion();
    check(server?.name === 'openbox3d' && server.version === version, 'VERSION', 'Unexpected MCP version');
    const {tools} = await client.listTools();
    for (const required of ['box3d_status','box3d_context','box3d_catalog','box3d_capabilities',
      'box3d_bind','box3d_prepare','box3d_apply','box3d_inspect','box3d_preview','box3d_render_material']) {
      check(tools.some(tool => tool.name === required), 'TOOLS', 'Missing tool ' + required);
    }
    const call = async (name, args = {}) => {
      const result = await client.callTool({name, arguments:args});
      if (result.isError) {
        const error = result.structuredContent;
        throw Error(error?.error || result.content[0]?.text || 'MCP request failed');
      }
      return result.structuredContent;
    };
    return {call, tools, close};
  } catch (error) {
    await close().catch(() => {});
    throw error;
  }
}

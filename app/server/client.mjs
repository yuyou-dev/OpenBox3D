import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { check, LocalError, version } from './config.mjs';

import { profile, sourcePlugin } from './companion.mjs';

// Call only with the repository companion or a byte-verified installation.
// This fixed command intentionally ignores arbitrary commands from host config.
export async function connectMcp(pluginDirectory = sourcePlugin, selectedProfile = profile) {
  const transport = new StdioClientTransport({
    command:'node', args:[path.join(pluginDirectory, 'start.mjs')], cwd:pluginDirectory,
    env:{OPENBOX3D_PROFILE:selectedProfile}, stderr:'pipe'
  });
  const client = new Client({name:'openbox3d-check', version});
  const close = () => client.close();
  try {
    await client.connect(transport, {timeout:12_000});
    const server = client.getServerVersion();
    check(server?.name === 'openbox3d' && server.version === version, 'VERSION', 'Unexpected MCP version');
    const {tools} = await client.listTools();
    const call = async (name, args = {}) => {
      const result = await client.callTool({name, arguments:args});
      if (result.isError) {
        const error = result.structuredContent;
        throw new LocalError(error?.code || 'MCP', error?.error || result.content[0]?.text || 'MCP request failed');
      }
      return result.structuredContent;
    };
    return {call, tools, close};
  } catch (error) {
    await close().catch(() => {});
    throw error;
  }
}

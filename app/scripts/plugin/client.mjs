import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { check, profile, version } from '../../../plugins/openbox3d/runtime.mjs';
import { dataDir, sourcePlugin } from './companion.mjs';

// This release exposes one complete, fixed tool list. Verify the live adapter
// independently of the plugin cache, which only contains its launcher.
const requiredTools = [
  'box3d_status', 'box3d_context', 'box3d_bind', 'box3d_capabilities', 'box3d_catalog',
  'box3d_projects', 'box3d_project', 'box3d_prepare', 'box3d_apply', 'box3d_inspect',
  'box3d_exports', 'box3d_image_guide', 'box3d_import_image', 'box3d_creative', 'box3d_pattern',
  'box3d_materials', 'box3d_save_material', 'box3d_delete_material', 'box3d_preview', 'box3d_render_material'
];

export function checkTools({tools, nextCursor}) {
  const names = new Set(tools.map(tool => tool.name));
  for (const name of requiredTools) check(names.has(name), 'TOOLS', 'Missing tool ' + name);
  check(!nextCursor && tools.length === requiredTools.length, 'TOOLS', 'Unexpected MCP tool list. Verify the matching release.');
}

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
    const list = await client.listTools();
    checkTools(list);
    const call = async (name, args = {}) => {
      const result = await client.callTool({name, arguments:args});
      if (result.isError) {
        const error = result.structuredContent;
        throw Error(error?.error || result.content[0]?.text || 'MCP request failed');
      }
      return result.structuredContent;
    };
    return {call, tools:list.tools, close};
  } catch (error) {
    await close().catch(() => {});
    throw error;
  }
}

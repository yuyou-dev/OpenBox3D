// Exercise the repository companion entry point with the caller’s data directory.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export async function withBox3dMcp(run, directory = process.env.OPENBOX3D_DATA_DIR) {
  const root = fileURLToPath(new URL('../../',import.meta.url));
  const client = new Client({name:'box3d-mcp-check',version:'1.0.0'});
  await client.connect(new StdioClientTransport({command:process.execPath,
    args:[path.join(root,'plugins/openbox3d/start.mjs'),'--source'],
    env:{...process.env,...(directory && {OPENBOX3D_DATA_DIR:directory})}}));
  try {
    const call = async (name, args={}) => {
      const result = await client.callTool({name,arguments:args});
      if (result.isError) throw Error(result.content[0].text);
      return result.structuredContent;
    };
    return await run(call,client);
  } finally { await client.close(); }
}

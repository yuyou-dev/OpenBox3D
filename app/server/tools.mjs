import { toolInventory } from './mcp.mjs';
import { version } from './config.mjs';

const rows = toolInventory();
console.log('# OpenBox3D tools · ' + version);
console.log('\n' + rows.length + ' tools on the **openbox3d** server. Use `tools/list` for the current argument schemas. All distances are in millimetres unless marked otherwise. IDs preserve their original types.');
console.log('\n| Tool | Effect | Purpose |\n| --- | --- | --- |');
for (const tool of rows) {
  const action = tool.readOnlyHint ? 'Read' : tool.destructiveHint ? 'Apply' :
    {box3d_bind:'Bind page', box3d_prepare:'Stage', box3d_export:'Archive'}[tool.name];
  console.log('| `' + tool.name + '` | ' + action + ' | ' + tool.description + ' |');
}
console.log(`
## Scope and receipts

- **Discovery** uses this local library. Keep numeric and string IDs distinct. Panel placement uses u,v fractions in reading direction, millimetre offsets and degrees. Image resolution is measured in dpi.
- **Selection** pairs a task, client connection, tab and project. A lost heartbeat (15 seconds), project switch or manual release invalidates the binding. Recheck the visible tab before rebinding.
- **Edits** require the current revision and a clean, visible bound page. Review-only returns a draft without a plan. Otherwise send the exact plan ID and digest once. Repeat only that pair on the same connection. A lost or evicted plan needs a fresh project read.
- **Receipt** requires the submitted plan ID and revision in the bound context with state synced. An editing, background, pending or conflicting page needs inspection. Save local work before resolving a conflict. A copy or new project returns its own ID and openUrl.
- **Export** requests a browser-generated ZIP. Match request ID, project and revision within two minutes. Recheck the selected archive key, per-file status, checksums and diagnostics. A historical ZIP belongs to the earlier revision.
- **Optional tools** include a browser for visual checking and Poppler for independent [PDF readback](../delivery.md). No specialist print compiler is bundled.

Read the [workflow](README.md) or [Chinese guide](zh-CN.md). Use the [client settings](clients.md) for stdio. Regenerate this table with \`node app/server/tools.mjs\`.`);

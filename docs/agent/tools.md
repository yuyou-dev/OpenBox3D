# OpenBox3D tools · 1.0.0-rc.1

14 tools on the **openbox3d** server. Use `tools/list` for the current argument schemas. All distances are in millimetres unless marked otherwise. IDs preserve their original types.

| Tool | Effect | Purpose |
| --- | --- | --- |
| `box3d_status` | Read | Identify this local OpenBox3D application, stdio plugin and workbench address. |
| `box3d_capabilities` | Read | Read workflow, placement, finish and delivery limits. |
| `box3d_catalog` | Read | List actual box structures, boards and example keys. Pass tpl and box for sheet panels and reading directions in mm. |
| `box3d_materials` | Read | Discover supported stock, paper, film and finish choices. Appearance is not a manufacturing certificate. |
| `box3d_pattern` | Read | Check a 300 dpi wave recipe in mm, then pass the recipe as pattern on an image layer. No file is written. |
| `box3d_projects` | Read | List local projects with unique IDs. Never select a target by name alone. |
| `box3d_project` | Read | Read one project, its typed layer IDs, revision, geometry, finish plates and openUrl. |
| `box3d_inspect` | Read | Check saved artwork, decoded inline image DPI, bleed settings and plate candidates. Review actual output separately. |
| `box3d_context` | Read | List live browser tabs or read the bound tab, selected layer, dirty flags and matching submission receipt. |
| `box3d_bind` | Bind page | Bind a specific local workbench tab and project to this task. Use IDs observed in context and the visible page. |
| `box3d_prepare` | Stage | Stage create, edit or copy. Use example:tea for a complete editable draft. For an edit use exact id, bindingId and revision. Use reviewOnly to return a proposal without an applicable plan. |
| `box3d_apply` | Apply | Commit the prepared plan once. Inspect context for a matching foreground receipt. A saved response is not a visible-page receipt. |
| `box3d_export` | Archive | Request a draft ZIP from the bound browser. Read context and exports for its completion. Keep the page in the foreground. |
| `box3d_exports` | Read | List ZIP downloads for this project. Recheck an archive and its PDF hashes by key, defaulting to the latest. |

## Scope and receipts

- **Discovery** uses this local library. Keep numeric and string IDs distinct. Panel placement uses u,v fractions in reading direction, millimetre offsets and degrees. Image resolution is measured in dpi.
- **Selection** pairs a task, client connection, tab and project. A lost heartbeat (15 seconds), project switch or manual release invalidates the binding. Recheck the visible tab before rebinding.
- **Edits** require the current revision and a clean, visible bound page. Review-only returns a draft without a plan. Otherwise send the exact plan ID and digest once. Repeat only that pair on the same connection. A lost or evicted plan needs a fresh project read.
- **Receipt** requires the submitted plan ID and revision in the bound context with state synced. An editing, background, pending or conflicting page needs inspection. Save local work before resolving a conflict. A copy or new project returns its own ID and openUrl.
- **Export** requests a browser-generated ZIP. Match request ID, project and revision within two minutes. Recheck the selected archive key, per-file status, checksums and diagnostics. A historical ZIP belongs to the earlier revision.
- **Optional tools** include a browser for visual checking and Poppler for independent [PDF readback](../delivery.md). No specialist print compiler is bundled.

Read the [workflow](README.md) or [Chinese guide](zh-CN.md). Use the [client settings](clients.md) for stdio. Regenerate this table with `node app/server/tools.mjs`.

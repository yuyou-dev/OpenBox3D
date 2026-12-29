# Native design tools · 原生设计工具

[Install](README.md) · [中文安装](zh-CN.md) · [Clients](clients.md) · [Privacy](privacy.md)

The `openbox3d` server exposes the workbench's own parameter contract over MCP stdio. Discover input schemas with `tools/list`. Query the running version for dimensions, allowed fields, units, presets and limits. The plugin carries no alternate box catalog or geometry engine.

工具名保留 `box3d_` 前缀。连接时须核对来自 `openbox3d` 的本地实例、版本、目录和页面。所有图层 ID 按原始类型传回。工程 `revision` 是字符串，材质库修订是数值。

## Discovery and targeting · 选择结构与页面

| Tool | Use |
| --- | --- |
| `box3d_status` | Verify `service`, `protocol`, `version`, `instanceId`, `origin` and client workspace, data directory and plugin version. 核对服务与插件身份。 |
| `box3d_context` | Without arguments, list current sessions. With `bindingId`, inspect the selected page, receipt, saved revision, view and unsaved state. 选页与回执。 |
| `box3d_bind` | Bind one task using the intended page’s exact `sessionId` and `projectId`. Supply a distinct `taskId` for your current task. 明确目标，不凭焦点猜测。 |
| `box3d_capabilities` | Read available domains, then call with `domain` and optional material `category`. 按领域查看参数用途、单位与范围。 |
| `box3d_catalog` | Start with `scope:"featured"` and measured `needs`. When the user names a structure, search available boxes with `query` or `category`. Select `tpl`, then pass `box:{}` for geometry, bridges, openings, compatible stocks and delivery. 查看精选，或按名称、用途和制造体系搜索可选盒型。 |
| `box3d_projects` | List locally saved projects. 列出本机工程。 |
| `box3d_project` | Read `id`, revision, `project.design.layers`, panel map, preflight, `print.plates`, available delivery and URLs. 读实际图层、面板与分版。 |

For example, call `box3d_catalog` with each of these objects in turn. Values in `box` are millimetres here. Check each template's dimension semantics before reusing them.

```json
{"scope":"featured","needs":{"packing":"tuck"}}
```

```json
{"category":"folding-carton"}
```

```json
{"tpl":"ste","box":{"L":80,"W":40,"H":120}}
```

The `rigid-set-up-box` family offers `rigid-lid-base`, `rigid-drawer` and `rigid-book-magnetic` for L1 design review. Request `box:{}` and use the placement returned by `geometry.paperTargets` for each reading direction. Keep artwork on the wraps and selected liners. All rigid structures are blocked from production. 精装仅标准天地盖、[精装抽屉和书型磁吸](../rigid-case-review.md)可新建审稿。其余 14 款暂停，保留历史工程校对与另存副本。[Delivery checks](../delivery.md)

## Make and check a change · 预检与应用

| Tool | Use |
| --- | --- |
| `box3d_prepare` | Stage `create`, `edit`, `copy` or `delete`. Saves a plan and may store generated assets. The project stays unchanged. 预检并保存含摘要的设计计划。 |
| `box3d_apply` | Apply the exact `planId` and `digest`. On an uncertain response, inspect first and retry this same pair if needed. 重试同一计划，核对工程及网页回执。 |
| `box3d_inspect` | Read the saved revision's real image evidence, effective materials, DPI, preflight and warnings. 可附 `layerIds`。 |
| `box3d_exports` | List files saved by the workbench, optionally filtered by project `id`. 核对实际导出文件，单纯查询不会生成新文件。 |

Treat `geometry-and-metadata` as an estimate. A saved image can have stale dimensions. Use `box3d_inspect` on the same revision for decoded pixels, cropped DPI on both axes and actual coverage. Recheck after any change.

快速检查可能沿用旧尺寸。交付前用 `box3d_inspect` 核实同一修订的解码像素、裁后双轴 DPI 和覆盖情况。保留原稿，按低值轴判断，工艺遮罩另行核版。

A minimal new-project plan uses a real front panel and editable text. Check `summary.mode`, `project`, `print` and `preflight` before applying. A successful apply returns `projectId` and `revision`. Read back via `box3d_project({id:projectId})` and open the returned `openUrl`. Use `reviewUrl` to see the folded box.

```json
{
  "action": "create",
  "name": "First steep",
  "tpl": "ste",
  "box": {"L": 80, "W": 40, "H": 120},
  "layers": [
    {"kind":"text","content":"春涧","size":12,"color":"#183D37","placement":{"panelId":"front","v":0.3}}
  ]
}
```

For an edit, verify the full session ID in the workbench's connection details. Bind to that page and project. Wait for a clean page and matching saved revision. The following JavaScript assumes `call(name, args)` returns the tool's structured result. The target is the one original front title. An ambiguous match stops the edit.

```js
const {session} = await call('box3d_context', {bindingId});
const id = session.projectId;
const {project, revision} = await call('box3d_project', {id});
if (session.dirty || session.saving || session.revision !== revision) {
  throw Error('Preserve the current page and check its saved revision first.');
}
const titles = project.design.layers.filter(layer =>
  layer.panelId === 'front' && !layer.finishLink && layer.content === '春涧');
if (titles.length !== 1) throw Error('Select the exact source title.');
const plan = await call('box3d_prepare', {
  action:'edit', bindingId, id, revision,
  updates:[{id:titles[0].id, patch:{content:'春山'}}],
  preserve:{layerIds:project.design.layers.filter(layer => layer.panelId === 'back').map(layer => layer.id)}
});
```

Inspect the actual change set, including any linked relief. Only then apply `{planId:plan.planId,digest:plan.digest}`. Check `box3d_context({bindingId})` again for the same plan ID, applied revision and current revision. Read back the artwork and inspect the visible result. Keep local changes intact on conflicts. Repeat the full read and preflight if the source changed.

MCP 与命令行的计划输入拒绝未声明的字段。新建时用 layers 提供完整图稿，保护与移除仅用于改稿或另存。请用 edit/remove 删除图层。delete 仅接受 action、bindingId、id、revision，将整个工程移入回收站。编辑、复制和删除均需准确的 `bindingId/id/revision`。`updates` 局部改，`layers` 新增，`remove` 仅删除图层。`copy` 创建另一工程，`delete` 把整个工程移入回收站。每项独立撤销的操作单独规划。`synced` 表示已收到该修订，`synced-then-updated` 表示收到后已有后续变化。`pending` 和 `conflict` 不能视为同步。另查 `session.presentation`，区分后台、可见和细化完成。

## Images, materials and inspection · 素材、材质与观察

| Tool | Use |
| --- | --- |
| `box3d_pattern` | Store a mathematical pattern as an image asset. Its recipe may also go directly into an image layer in `prepare`. 可编辑配方与 PNG 回退同存。 |
| `box3d_image_guide` | Read the creative workflow and evidence requirements. 查看宿主图像工作流。 |
| `box3d_import_image` | Import a specified local PNG, JPEG or WebP. Check actual transparency, size and digest. 只导入已授权文件。 |
| `box3d_creative` | Use a bound page for real reference geometry, register a concept and assets, then stage a composition. 整盒创意与素材映射。 |
| `box3d_materials` | List definitions or read a specific revision, provider and digest. 查看真实材质库。 |
| `box3d_save_material` | Save a custom definition. Include the current revision of that material when updating. 写入自定义库，既有工程保留快照。 |
| `box3d_delete_material` | Remove a custom entry only on explicit request, with its current revision. 仅按明确要求删除自定义条目。 |
| `box3d_preview` | Use `set/get` for temporary page controls. Compare one to four plans or saved revisions with `compose`, open its URL and retrieve files with `get` and `displayId`. 陈列与观察设置。 |
| `box3d_render_material` | Request a bound page render with `start`. Use `get` and `commandId` for results. Check the actual views, masks and focused details. 绑定工作台实际验纹。 |

For a real selected title, add a relief operation to a plan with `materials:[{category:"emboss",mode:"overlay",direction:"up",target:{scope:"layers",layerIds:[titleId]}}]`. Read `finishLink.sourceLayerId` and the actual `print.plates`. For `preview` comparisons, use `items:[{planId,digest},{id,revision}]`, with one pair per item. For a saved project's close-up, use `{operation:"start",bindingId,projectId,revision,focus:{layerId,spanMm:24}}`. Keep the selected workbench available. The response contains `command.commandId`. Check the images before describing their appearance.

更多操作说明见 [工作台](../../plugins/openbox3d/skills/workspace/SKILL.md)、[整体视觉](../../plugins/openbox3d/skills/composition/SKILL.md) 和 [材质](../../plugins/openbox3d/skills/finishes/SKILL.md)。API 响应、保存修订、网页回执、画面细化、真实文件和印厂验收分别核对。正式许可与签样需由有权人士决定。

## Command line diagnostics · 命令行排障

Run `npm run --silent plugin:check` after managed installation to get one JSON object. For a standard MCP selection, add `-- ./plugins/openbox3d`. Look at `pages` and `next` as well as `stdio`. A connected server can have no bound page.

Use MCP with explicit binding, staging and review for interactive work. The separate `npm run agent` command exposes direct operations for diagnostics. Direct `create` and `edit` can write without the workbench handshake and reviewed plan. Do not substitute them for a bound task.

日常改稿请走工作台绑定、预检和应用。排障命令 `npm run agent` 的直接新建及编辑可跳过页面握手与计划审阅，不应用于正常代改。

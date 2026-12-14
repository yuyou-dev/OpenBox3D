# Local MCP clients · 本机客户端

[English quick start](README.md) · [中文安装](zh-CN.md) · [Available tools](tools.md) · [Privacy](privacy.md)

Use the trusted **1.0.0-rc.1** application and companion together. The local service speaks OpenBox3D protocol 1. The launcher uses the [MCP stdio transport](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) with the installed SDK. The host negotiates its MCP version at initialization. The server is named `openbox3d`. Look for `box3d_status` under that server.

| Client | Connection and capabilities | Scope of checks |
| --- | --- | --- |
| Codex CLI | Repository marketplace, three skills, icon, same stdio tools | Isolated CLI 0.166.0 registration, installed cache and SDK calls. New desktop task and natural-language tool selection still need a host test. |
| Claude Code | Private project setting, same tools. Read the [workspace guide](../../plugins/openbox3d/skills/workspace/SKILL.md) for the edit procedure. | Generated stdio entry. Host pending. |
| Cursor | Project MCP entry, same tools. Open the returned local address in your browser. | Generated stdio entry. Host pending. |
| Other MCP clients | Node process over stdin/stdout. Tool discovery and results require a capable host. | Tested with the Node MCP SDK client. |
| Live site / development preview | Interactive browser workspace with a separate local browser library | File exchange by importing a copy. No local plugin connection. |

## Direct stdio

Complete the first terminal steps in the [installation guide](README.md). Use another terminal with the same working directory and environment. With the service running, select this installation and verify the direct source launcher.

```sh
npm run plugin:configure
npm run plugin:check -- ./plugins/openbox3d
npm run agent:smoke -- --source
```

For a first saved tea carton, run `npm run agent:smoke -- --source --create` and open the printed address. If you already installed the managed Codex plugin, reuse its selected workspace. Keep the local service running during all tool calls.

The following commands print settings with absolute paths from **your** machine. They never change an editor configuration. Merge only the `openbox3d` entry. Keep generated paths private. Use one connection per host. Set custom `OPENBOX3D_PROFILE` and `CODEX_HOME` to absolute paths. Restart the client after switching the selected library. A host with no browser should return the exact workbench address and describe which visual checks remain.

### Claude Code

```sh
node app/server/clients.mjs claude
```

Use the generated entry with the host’s MCP settings. Alternatively, when using the default connection profile, run this from the verified checkout on macOS or Linux.

```sh
claude mcp add --transport stdio --scope local openbox3d -- node "$PWD/plugins/openbox3d/start.mjs"
claude mcp get openbox3d
```

The [Claude Code local scope](https://code.claude.com/docs/en/mcp) stores a private setting for this directory. To remove only this registration, run `claude mcp remove --scope local openbox3d` there.

### Cursor

```sh
node app/server/clients.mjs cursor
```

Merge the generated `mcpServers.openbox3d` value into your private project's `.cursor/mcp.json`. Check [your version's MCP settings](https://cursor.com/docs/context/mcp) before enabling it. Remove just that entry to disconnect. Do not commit the generated paths.

### Another stdio host

```sh
node app/server/clients.mjs generic
```

Supply the printed command, argument array and environment as a local stdio server. The raw command is `node plugins/openbox3d/start.mjs` from the source root. It waits for an MCP client. Do not pipe shell banners to its standard output.

For all three clients, reopen the conversation. Ask “Which panels can I use for an 80 × 40 × 120 mm straight-tuck carton?” Check the reported template and dimensions. Then ask for the tea example and open the returned link. Follow the [first brief and edit](README.md). No plugin-specific skill loading is assumed.

To move a direct configuration, preserve the previous installation and library. Select the new checkout with `npm run plugin:configure -- --replace`, regenerate the paths and verify them. Use `npm run plugin:restore` to reselect the previous connection before starting its matching checkout. To remove this connection after removing it from **all** clients, run `npm run plugin:uninstall`. A shared managed Codex installation will also be removed by that command.

## Manual Codex registration

The managed [quick start](README.md) keeps a snapshot and supports rollback. For developers inspecting the [repository marketplace](https://developers.openai.com/plugins/build/plugins), the separate flow below tracks this checkout directly. Use it only in a clean, isolated Codex profile without an existing OpenBox3D registration. Do not combine it with the managed install.

```sh
npm run plugin:configure
codex plugin marketplace add "$PWD"
codex plugin add openbox3d@openbox3d-local --json
```

Read `installedPath` from the result. Pass that exact directory to `npm run plugin:check -- "DIRECTORY"`. A mismatch prevents the launcher from running. Remove the explicit registration before moving this checkout.

```sh
codex plugin remove openbox3d@openbox3d-local
codex plugin marketplace remove openbox3d-local
npm run plugin:uninstall
```

The source marketplace, a managed organization installation and a [public desktop plugin submission](https://developers.openai.com/plugins/deploy/desktop-only) are separate distribution channels. This candidate uses the first only. No public listing or workspace publication is implied.

## Reproduce the checks

```sh
node --test app/tests/agent-*.test.mjs
node --test app/tests/agent-install.mjs
```

The second command requires the Codex CLI on PATH and a POSIX shell environment. It exercises a temporary home, a second independent plugin, a damaged cache, a failed update, recovery and removal. These commands do not launch a browser or an authenticated conversation. Verify real browser receipt and installed-host discovery separately.

## 中文操作要点

- 按[安装说明](zh-CN.md)运行本机服务。Claude Code、Cursor 和其他 MCP 客户端使用上方 Direct stdio 的三条命令，再按宿主名称打印本机配置。先核对路径，只合并 openbox3d 项。配置不会自动写到编辑器里。
- Claude Code 可改用当前目录的私有设置。Cursor 将生成项合并到私有项目的 `.cursor/mcp.json`。它们共用同一组本机工具。插件图标、技能自动发现、浏览器工具和自然语言调度取决于宿主，两款客户端实机均待验。
- 新建对话后先问“80 × 40 × 120 mm 的直插盒有哪些可排版的面？”，再创建茶盒案例，打开本机链接。请助手按[工作台技能](../../plugins/openbox3d/skills/workspace/SKILL.md)核对实际页面和修订，继续改标题、查分版和下载。没有浏览器工具时由你打开页面目检。
- 手动注册的 Codex 插件直接指向源码目录，移动前要解除注册。日常使用优先选带备份和回退的[自动安装](zh-CN.md)，不要和手动注册混用。多个客户端共用连接时，停用某一个只移除该客户端的条目。

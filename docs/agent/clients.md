# Local clients · 本地客户端

[English setup](README.md) · [中文安装](zh-CN.md) · [Tool reference](tools.md) · [Privacy](privacy.md)

Use the application and companion from the same commit. Read their version in the root [package.json](../../package.json). The workbench discovery protocol is **2**. The MCP client negotiates its transport protocol separately. The server name is `openbox3d` and its native tool names begin with `box3d_`.

| Client | Connection | What to verify |
| --- | --- | --- |
| Codex | Repository marketplace, skills and stdio | Check the actual cached launcher. Test a new signed-in conversation and its first request separately. |
| Claude Code | Private MCP entry | Verify the generated command with the SDK, then check tool discovery in the actual host. Host testing pending. |
| Cursor | Project MCP settings | Verify the generated transport, then enable and check it in the actual client. Host testing pending. |
| Other MCP hosts | Node over stdin/stdout | Verify that the host supports the tool schemas, local process and required file and browser access. |
| Static demo | Browser-only project storage | Use a portable project copy. No local plugin connection. |

## Direct stdio

Use separate absolute paths for the project library (`OPENBOX3D_DATA_DIR`), connection profile (`OPENBOX3D_PROFILE`) and host (`CODEX_HOME`). Keep them outside one another. The defaults already do this. To use a direct client with another workbench, choose a separate connection profile. A managed install will preserve your direct selection and its backup.

Complete the first terminal steps in the [setup guide](README.md). In a second terminal with the same environment, select the reviewed checkout. If the same profile already manages a Codex installation, keep its current selection.

```sh
npm run plugin:configure
npm run plugin:check -- ./plugins/openbox3d
```

The next commands **print** settings using your absolute Node, launcher and profile paths. Merge only the `openbox3d` entry into your private settings. Keep generated machine paths out of shared files. Avoid two copies of the same tool set in one host. A custom `OPENBOX3D_PROFILE` must reach the actual launcher process.

### Claude Code

```sh
node app/scripts/openbox3d-clients.mjs claude
```

Use the printed `mcpServers.openbox3d` object in a private project setting supported by your client. For a CLI that supports local-scope registration, check `claude mcp add --help` first. With the default profile and Node on the host's PATH, the following is a local registration alternative on macOS or Linux.

```sh
claude mcp add --transport stdio --scope local openbox3d -- node "$PWD/plugins/openbox3d/start.mjs"
claude mcp get openbox3d
```

To remove only that local entry, use `claude mcp remove --scope local openbox3d` in the same folder. Check your [Claude Code MCP settings](https://code.claude.com/docs/en/mcp) for the current client version.

### Codex without the plugin marketplace

```sh
node app/scripts/openbox3d-clients.mjs codex
```

Use this when `npm run plugin:install` cannot load Codex's plugin marketplaces, for example because another registered marketplace is broken. It prints a `codex mcp add` command with absolute paths. Check `codex mcp get openbox3d` first and run the command only if no entry exists. The plugin's skills are not loaded this way. Remove the entry with `codex mcp remove openbox3d`.

### Cursor

```sh
node app/scripts/openbox3d-clients.mjs cursor
```

Merge the printed entry into a private project's `.cursor/mcp.json`. Preserve existing servers. Check [Cursor MCP settings](https://cursor.com/docs/context/mcp) for your installed version before enabling the local process. Remove only that entry to disconnect Cursor.

### Another MCP host

```sh
node app/scripts/openbox3d-clients.mjs generic
```

Use the printed command, arguments and environment as a local stdio server. From the application root the raw entry is `node plugins/openbox3d/start.mjs`. It waits for MCP requests. Keep shell banners off stdout. A trusted launcher imports `app/server/agent-mcp.mjs` from the selected application. It does not use the host's current folder to locate code.

### First client check

Reopen the host task. Ask which panels an 80 × 40 × 120 mm straight-tuck carton provides. Verify the `openbox3d` server, application, plugin version and selected library. Next, try the [first edit](README.md) following the [workspace skill](../../plugins/openbox3d/skills/workspace/SKILL.md). A standard MCP connection does not guarantee skill discovery or browser control.

For a direct checkout move, retain the old folder and library. Use `npm run plugin:configure -- --replace` in the new copy and regenerate absolute paths. Use `npm run plugin:restore` to restore the previous recorded selection, then restore the matching client paths. To remove an unused connection after all its clients have been disconnected, run `npm run plugin:uninstall`. This command also removes a managed Codex installation sharing the profile.

## Manual Codex inspection

The [managed installer](README.md) includes snapshot checks and rollback. To inspect a direct repository marketplace instead, use a clean isolated `CODEX_HOME` with no existing registration for this plugin. Use the same absolute `OPENBOX3D_PROFILE` for the host and installer. Keep this separate from managed installation.

```sh
npm run plugin:configure
codex plugin marketplace add "$PWD"
codex plugin add openbox3d@openbox3d --json
```

Verify the returned `installedPath` with `npm run plugin:check -- "ACTUAL_INSTALLED_PATH"`. Supply the real path instead of the placeholder. The check compares package bytes before starting the launcher. To undo this manual registration in the same isolated environment, use the following commands after closing the task.

```sh
codex plugin remove openbox3d@openbox3d
codex plugin marketplace remove openbox3d
npm run plugin:uninstall
```

This local repository marketplace is independent of the public plugin directory. It requires the installed application and runtime.

## Checks for maintainers

Run the standalone package test from the repository root. With the local workbench running, use the second command to check the native stdio path directly from this checkout. The `--source` mode explicitly selects this source and `OPENBOX3D_DATA_DIR` without using a saved profile or installed cache.

```sh
node --test app/tests/plugin-package.test.mjs
npm run agent:smoke -- --source
```

For the separate Codex integration test, build the local app first. The following command needs a POSIX environment and a compatible Codex CLI. It starts two temporary workbenches with isolated data folders, uses a temporary home and Codex profile, and tests client entries with the Node MCP SDK. It checks installation, a separate control plugin, a damaged cache, update failure, recovery, rollback and removal.

```sh
npm run test:plugin
```

These checks do not launch a browser or sign into an account. Verify the real foreground receipt, fresh conversational discovery, human first-run experience and any public listing independently.

## 中文操作要点

工程库 `OPENBOX3D_DATA_DIR`、连接配置 `OPENBOX3D_PROFILE` 和宿主 `CODEX_HOME` 使用互不嵌套的绝对路径。默认目录已分开。直连客户端与托管插件如需选择不同工作台，请分别指定连接配置。托管安装会保留已有的直连选择与备份。

1. 按[中文安装](zh-CN.md)启动本机工作台。在相同环境中运行 `npm run plugin:configure` 和 `npm run plugin:check -- ./plugins/openbox3d`。托管安装已选定相同目录时可以复用。
2. 分别运行 `node app/scripts/openbox3d-clients.mjs claude`、`node app/scripts/openbox3d-clients.mjs codex`、`node app/scripts/openbox3d-clients.mjs cursor` 或 `node app/scripts/openbox3d-clients.mjs generic` 生成本机设置。Codex 打印的是 `codex mcp add` 命令，用于插件市场无法加载时直连，不会加载插件中的技能。命令只打印内容。先核对绝对路径，按宿主要求合并单个 `openbox3d` 条目。Claude Code 可用本项目的私有设置，Cursor 可用私有项目中的 `.cursor/mcp.json`。
3. 重开会话，先问“80 × 40 × 120 mm 的直插盒有哪些可以排版的面？”，再做茶盒和改稿。无浏览器能力时用工具返回的本机链接查看工程。安装缓存、SDK 调用、真实宿主自然语言与真人首次试用分别验证。Claude Code 和 Cursor 真机待验。
4. 迁移直连配置时保留旧目录，`npm run plugin:configure -- --replace` 后重新生成路径。`npm run plugin:restore` 可恢复上次选择，宿主路径需对应切回。只停用一个客户端时移除它的单个条目。手动 Codex 注册与托管安装不可混用。
5. 开发者直接验证源码用 `npm run agent:smoke -- --source`，它绕过已保存连接。验证托管插件用 `npm run plugin:check` 和 `npm run agent:smoke`。隔离实装回归 `npm run test:plugin` 需要已构建的本机应用和可用 Codex CLI。

# Install OpenBox3D · 安装 OpenBox3D

[English guide](docs/agent/README.md) · [中文指南](docs/agent/zh-CN.md) · [Other MCP clients](docs/agent/clients.md)

For an assistant with local terminal access, such as Codex or Claude Code. Use the user's language. No fork, sign-in or version number is needed. Keep the user's projects, host settings and other plugins. Tested on macOS and Linux. On Windows use WSL. If you cannot run local commands, give the [manual steps](README.md#run-locally) and explain what remains.

给能运行本机命令的助手，例如 Codex 或 Claude Code。无需 fork、登录或填写版本号。保留用户原有工程、配置和其他插件。已在 macOS 和 Linux 上测试，Windows 请用 WSL。无法运行本机命令时，请给出[手动运行步骤](docs/zh-CN/README.md#手动运行)，说明哪一步还没完成。

The host may ask the user to approve network access (Git, npm), writes outside the current project and a background process. Ask once, in plain words, before the first such step.

宿主可能会请用户批准联网（Git、npm）、写入当前项目之外的目录及后台进程。第一次需要时，用简单的话一次说明。

## 1. Get the source · 获取源码

Use Git, npm and a Node version allowed by `engines` in [package.json](package.json). Clone into the user's home folder unless they name another place. The plugin keeps pointing at this folder, so never use a temporary or project folder. If `~/OpenBox3D` already exists, check whether it is a clean OpenBox3D checkout and reuse it, or clone into a new name. Never reset, delete or overwrite an existing folder.

默认克隆到用户主目录，用户另行指定除外。插件会一直指向这个目录，不要放进临时目录或其他工程。若 `~/OpenBox3D` 已存在，先确认它是干净的 OpenBox3D 副本再复用，否则换一个新目录名。不得重置、删除或覆盖已有目录。

```sh
cd ~
git clone --depth 1 https://github.com/yuyou-dev/OpenBox3D.git OpenBox3D
cd OpenBox3D
git remote get-url origin
git rev-parse HEAD
git status --short
```

Check the official origin and a clean checkout. Record the commit. Read **version** from the root package.json of this checkout and use its bundled plugin. If this guide, the plugin or the scripts below are missing, stop and report the incompatible revision. Never substitute a similarly named registry package.

核对官方来源和干净的工作区，记录提交号。从这份源码根目录的 package.json 读取 **version**，使用同一提交随附的插件。若缺少本指南、插件或下列脚本，说明该版本不支持此流程并停止。不要改用同名 npm 包。

## 2. Start the workbench · 启动工作台

```sh
node -p "require('./package.json').version"
npm run plugin:preflight
npm run check:upstream
npm ci
npm run build
npm run start:background
```

`start:background` prints the workbench URL. The service runs in its own session, so it keeps running after this command, terminal or agent task ends. It binds to `127.0.0.1` on a free port and logs to `openbox3d-server.log`. If this checkout's service is already running, the command reuses it. A lock left by a crash is cleared automatically. Do not wrap it in `nohup`, `launchctl` or another service manager. If it reports the data folder is in use by another service, stop and tell the user. Never delete the library.

`start:background` 会打印工作台地址。服务在独立会话中运行，命令、终端或助手任务结束后仍会继续运行。服务只监听 `127.0.0.1` 上的空闲端口，日志写入 `openbox3d-server.log`。本副本的服务已在运行时直接复用。异常退出留下的锁会自动清除。不要再套用 `nohup`、`launchctl` 等服务管理方式。若提示数据目录被其他服务占用，停止并告诉用户。不得删除工程库。

## 3. Open it · 打开工作台

Open the URL in this host's built-in browser, such as the Codex in-app browser or the browser pane in the Claude app. Otherwise open the system browser (`open` on macOS, `xdg-open` on Linux) or give the user the link. Keep this tab open. The agent binds to it later.

在当前宿主的内置浏览器中打开该地址，例如 Codex 应用内浏览器或 Claude 应用的浏览器面板。没有内置浏览器时，用系统浏览器打开（macOS 用 `open`，Linux 用 `xdg-open`），或把链接交给用户。保留这个标签页，之后助手会绑定它。

## 4. Connect this assistant · 连接当前助手

**Codex** · 当前助手为支持插件的 Codex 时运行

```sh
codex plugin --help
npm run plugin:install
npm run plugin:check
npm run agent:smoke
```

If `plugin:install` reports that another marketplace failed to load, keep that marketplace and its settings unchanged, and tell the user which one is broken. Connect directly instead. `npm run clients -- codex` prints the command for this checkout. If `codex mcp get openbox3d` finds no entry, run the printed command, then check again.

若 `plugin:install` 报告其他插件市场无法加载，不要改动那个市场及其设置，告诉用户是哪一个出错，然后改用直连。`npm run clients -- codex` 会打印这份副本对应的命令。`codex mcp get openbox3d` 没有找到条目时，运行打印出的命令，再重新检查。

```sh
npm run plugin:configure
npm run clients -- codex
codex mcp get openbox3d
npm run agent:smoke -- --source
```

**Claude Code** · 当前助手为 Claude Code 时运行。先查是否已有同名条目。

```sh
npm run plugin:configure
npm run plugin:check -- ./plugins/openbox3d
npm run agent:smoke -- --source
claude mcp get openbox3d
```

If `claude mcp get` finds no entry, register this checkout for the user. Use the absolute Node path because desktop apps may not inherit the shell's PATH. If an entry already exists, keep it and report it.

若没有同名条目，为用户注册这份副本。用 Node 的绝对路径，因为桌面应用不一定继承终端的 PATH。已有条目时保留并说明。

```sh
claude mcp add --transport stdio --scope user openbox3d -- "$(command -v node)" "$PWD/plugins/openbox3d/start.mjs"
claude mcp list
```

If the `claude` command is unavailable, run `npm run clients -- claude` and ask the user to add the printed `openbox3d` entry in the app's MCP settings.

如果没有 `claude` 命令，运行 `npm run clients -- claude`，请用户在应用的 MCP 设置中添加打印出的 `openbox3d` 条目。

**Other local MCP clients** · 其他本地 MCP 客户端：运行 `npm run plugin:configure`，再按[客户端指南](docs/agent/clients.md)只添加当前宿主需要的 OpenBox3D 条目。仅打印配置还不算完成接入。宿主不支持本机工具时，保留原设置并提供工作台链接。

Stop on any conflict. An existing older installation reports an update. Explain it and point to [update and removal](docs/agent/README.md#reopen-update-or-remove). Replace a managed installation only after the user agrees.

遇到冲突即停止。已有旧版安装会提示需要更新，请向用户说明并指向[更新与卸载](docs/agent/zh-CN.md)。只有用户同意后才替换托管安装。

## 5. Verify and hand over · 验证并交给用户

Report the actual URL, version, commit, connection type and check results. Check for `stdio: true`, matching versions and an open workbench page. In Claude Code, `claude mcp list` should show OpenBox3D as connected. Tools load in a **new** conversation or task. Tell the user to start one and say, for example:

返回实际地址、版本、提交号、连接方式和检查结果。核对 `stdio: true`、版本匹配和已打开的工作台页面。Claude Code 中 `claude mcp list` 应显示已连接。工具要在**新对话或新任务**中才会加载。请用户新开一个，例如发送：

> Bind my open OpenBox3D tab and make an editable 80 × 40 × 120 mm tea carton with a raised gold title.
>
> 绑定我打开的 OpenBox3D 页面，做一个 80 × 40 × 120 mm 的可编辑茶盒，标题烫金击凸。

Do not create a project during installation. Next time, run `npm run start:background` in this folder, or ask the assistant to start OpenBox3D. To remove it, see [update and removal](docs/agent/README.md#reopen-update-or-remove). Claude Code users also run `claude mcp remove openbox3d --scope user`. Codex users connected directly also run `codex mcp remove openbox3d`.

安装时不要创建工程。下次使用时，在这个目录运行 `npm run start:background`，或让助手启动 OpenBox3D。卸载见[更新与卸载](docs/agent/zh-CN.md)，Claude Code 用户另运行 `claude mcp remove openbox3d --scope user`，直连 Codex 的用户另运行 `codex mcp remove openbox3d`。

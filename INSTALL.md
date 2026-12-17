# Install OpenBox3D · 安装 OpenBox3D

[English guide](docs/agent/README.md) · [中文指南](docs/agent/zh-CN.md) · [Other MCP clients](docs/agent/clients.md)

For an assistant with local terminal access. Use the user's language. No fork or sign-in to the public repository is needed. Keep their original projects, host settings and other plugins. If you cannot run local commands, give the [manual steps](README.md#run-locally) and explain what remains.

给能运行本机命令的助手。无需用户先下载或 fork。保留原有工程、配置和其他插件。如果无法运行本机命令，请给出[手动运行步骤](docs/zh-CN/README.md#手动运行)，说明哪一步还没完成。

## 1. Get the source · 获取源码

Use Git, npm and a Node version supported by [package.json](package.json). Start in a writable parent folder outside the user's projects. Clone into a **new** directory. If the user supplied a trusted checkout or pinned revision, use that version instead. Never reset or overwrite an existing folder. For an existing installation, check its workspace and connection before changing anything.

在用户工程之外的可写目录下新建独立副本。若用户指定可信副本或固定提交，优先用该版本。已有安装先查工作台与连接，勿覆盖已有目录。需要 Git、npm 和符合 [package.json](package.json) 中 engines 的 Node。

```sh
git clone --depth 1 https://github.com/yuyou-dev/OpenBox3D.git OpenBox3D
cd OpenBox3D
git remote get-url origin
git rev-parse HEAD
git status --short
```

Check the official origin and clean checkout. Record the commit. Read **version** from the root package.json of this checkout. Use its bundled plugin. If INSTALL.md, the plugin or the required scripts are missing, stop and report the incompatible revision. Never substitute a similarly named registry package. For a pinned distribution, compare the independent commit or checksum before running code.

核对官方来源和干净的工作区，记录提交号。从这份源码根目录的 package.json 读取 **version**，插件用同一提交随附的版本。若缺少 INSTALL.md、插件或安装脚本，请说明该版本不支持此流程并停止。不要猜测同名 npm 包。若指定发行版，先比对独立提供的提交号或校验值。

## 2. Start locally · 启动本机工作台

```sh
node -p "require('./package.json').version"
npm run plugin:preflight
npm run check:upstream
npm ci
npm run build
npm start
```

Keep the service running. Open the printed loopback URL. Use the same directory and environment for the next commands in another terminal. Reuse an already running matching instance. Stop on any error or profile conflict. Never force replacement.

保留服务进程，打开终端打印的本机地址。在同一目录和环境中另开终端继续。若同一副本的服务已经在运行，直接复用。出错或配置冲突时停止并说明原因，勿强制替换。

## 3. Connect this assistant · 连接当前助手

**Codex with plugin support** · 当前助手为支持插件的 Codex 时运行

```sh
codex plugin --help
npm run plugin:install
npm run plugin:check
npm run agent:smoke
```

**Other local MCP clients** · 其他支持本地 MCP 的助手，改用以下步骤

```sh
npm run plugin:configure
npm run plugin:check -- ./plugins/openbox3d
npm run agent:smoke -- --source
npm run clients -- generic
```

For direct MCP, follow the [client guide](docs/agent/clients.md) to register only the new OpenBox3D entry in the selected host. Generating settings alone does not connect a client. Leave the host untouched if it cannot use local tools.

直连时按[客户端指南](docs/agent/clients.md)只添加当前宿主需要的 OpenBox3D 条目。仅打印配置还未完成接入。宿主不支持本机工具时，保留原设置并提供本机工作台链接。

## 4. Verify · 验证

Report the actual URL, version, commit, connection type and check results. Check for `stdio: true`, matching versions and a workbench page. Confirm tool discovery from the current assistant with `box3d_status` and `box3d_catalog` when available. If a new conversation or host restart is required, say so. Leave design creation for the user's next request.

返回实际地址、版本、提交号、连接方式和检查结果。核对 `stdio: true`、版本匹配和已打开的工作台会话。能调用时，在当前助手里用 `box3d_status` 和 `box3d_catalog` 确认工具已加载。若需重开对话或重启宿主，请明确说明。安装时不自动创建工程。

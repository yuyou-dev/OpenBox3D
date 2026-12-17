# Local data and support · 本机数据与支持

[English setup](README.md) · [中文安装](zh-CN.md) · [Clients](clients.md) · [Tools](tools.md)

## What the local companion accesses

- The selected local application loads its native MCP adapter and uses its own project library. The launcher verifies the selected version, plugin bytes, application and library identities. The service uses a loopback address. Choose a trusted application folder, operating-system account and MCP host.
- Your library can contain saved projects, backups, trash, imported assets, material definitions, design plans, receipts, concept references, previews and exported drafts. The default is `~/.openbox3d/library-v2`. The application records the currently running service there. Keep the directory private.
- The connection profile at `~/.openbox3d/agent-v2` contains absolute local paths, package digests and managed plugin snapshots. A managed installation uses the selected Codex home for marketplace registration and the host's cache. It does not copy the host's account credentials into the package.
- While open, a local workbench reports its session and project IDs, name, revision, selection, view, focus and save state to the loopback service. Connected assistants can read this context. On close, the page may send its session ID to that same service to release its binding.
- An authorized client can read project content and metadata, request changes and import a specified local image. Review the files, selected workbench and host permissions. A tool response can contain text, image references, local paths, project identifiers and file links. Your agent host may transmit conversation and tool content under its own settings.
- Dependency installation normally contacts the package registry. The plugin does not include an image-generation account, a remote design service or an automatic upload route. Obtain permission before using any external host feature with private materials. Optional Blender rendering requires a compatible local installation.
- Stop the application before making a complete library backup or moving data. Uninstalling the managed plugin keeps projects and application files. A portable project helps transfer the design. Protect the complete library separately to keep history, working files and exports.
- Keep diagnostics private. For support, provide application and plugin versions, operating system, reproduction steps and a redacted error. Remove account details, absolute paths, client artwork, identifiers and private links. Follow the [project's support and reporting guidance](../../README.md). Never publish a full project or local configuration to report an issue.

## 数据和权限

打开的本机工作台会定期把会话与工程 ID、工程名、修订、选中对象、视图、焦点和保存状态发给本机回环服务，已连接的助手可以读取。关闭页面时可能向同一服务发送会话 ID 来解除绑定。

- 插件从选定的本机应用加载原生 MCP 工具。工作台仅监听本机回环地址。请使用可信的应用目录、系统账号和宿主。核对实际工程库与目标页，限制宿主的文件和工具权限。
- `~/.openbox3d/library-v2` 可包含工程、备份、回收站、素材、材质、设计计划、回执、概念参考、预览、实际交付文件和运行服务记录。`~/.openbox3d/agent-v2` 存放连接路径、摘要和托管插件快照。Codex 的注册项与缓存由它自己的 CLI 管理。
- 经授权的客户端可读取设计内容、发起改稿、导入指定本机图片。工具结果可能包含文案、路径、工程标识和本机链接。宿主如何处理对话和工具内容取决于其设置。私有素材交给外部图像工具前须获得授权。
- 首次安装依赖通常会访问包仓库。插件不附云端图像账户或远程设计服务。可选摄影需要自行具备兼容的本机 Blender 环境。软件预览不构成正式印刷签样。
- 迁移前停止服务并备份完整工程库。卸载保留工程和应用文件。便携工程可用于交换，但项目历史、过程记录和交付文件应另行备份。
- 反馈时按[项目说明](../../README.md)提供系统、版本、复现步骤及脱敏错误。删除账号、绝对路径、客户资料、作品、工程和会话标识、私有链接。不公开上传整库、项目配置或私有素材。

The companion plugin uses the [MIT License](../../LICENSE). See [third-party terms and scope](../rights.md). 配套插件采用 MIT 许可，第三方组件保留各自许可。

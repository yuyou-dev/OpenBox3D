# Privacy and support · 隐私与支持

[Install guide](README.md) · [中文安装](zh-CN.md) · [Tools](tools.md)

## What stays on this computer

- The workbench listens on `127.0.0.1`. It keeps local project records, embedded pictures, one previous revision and archived ZIP batches in the selected library. By default that is `data/`. Closing the program keeps this library. Stop the server before copying the whole folder. Back up portable `.boxproj` files separately.
- The launcher reads the chosen installation and library from `~/.openbox3d/connection.json` or the selected `OPENBOX3D_PROFILE`. It verifies the running service and uses a temporary local credential in the library's `.service.json`. Never share that file. Tabs, bindings and prepared edits expire or disappear on restart.
- The managed installer retains the selected plugin files and earlier connection for recovery. The Codex CLI manages its own registration and cache. See [removal instructions](README.md). Project data stays available after uninstall. To remove local data, first verify your backups and the exact folder, then delete only your chosen project library while stopped. Other copies and browser downloads remain.
- The standalone Live site uses browser storage for its own origin. Clearing that site’s data can remove projects. Back them up first. Loading a hosted page also sends ordinary web requests to its hosting provider.

## What a host can see

A configured MCP client can list projects and read their names, text, sizes, layer properties, pattern settings, digests, tab IDs, diagnoses and download links. The project tool omits embedded image data. A host with browser, local file or command access can independently see more, including rendered designs. A local service can be reached by other processes running on this machine. Use a trusted machine, an isolated library and a trusted client.

Model hosts may process prompts, tool outputs and screenshots remotely under their own policies. Check their terms, retention and costs. The first tea carton uses bundled assets and locally calculated lines. It needs no external image service. The application has no account system or built-in telemetry. Installing npm dependencies and using an AI host may require network access.

## Get help safely

Use the [troubleshooting steps](README.md) first. Share only the app version, platform, relevant command, sanitized error and a minimal synthetic example. Do not include customer designs, absolute paths, host configuration, session information or credentials. See [contributing](../../.github/CONTRIBUTING.md), [security reports](../../.github/SECURITY.md) and [usage terms](../rights.md). Public support and policy links for a directory listing are pending.

## 中文说明

本机服务只监听 `127.0.0.1`。默认库 `data/` 保存工程、内嵌图片、上一修订和导出 ZIP。先另存可编辑文件，停机后再复制整库。卸载默认保留数据。如需彻底删除，先验证备份，停机后只删除本人选定的工程库。浏览器下载件和其他副本另行处理。静态 Live 使用独立的浏览器存储，清除站点数据前也请备份。访问托管站点会向托管方发送常规网页请求。

配套插件从 `~/.openbox3d/connection.json` 或指定配置目录读取工作区与库位置。服务凭据只供本机连接，切勿分享 `.service.json`。安装器保留可回退的插件副本和连接。Codex 自己管理注册与缓存。重启后页面绑定和待提交计划失效。

宿主能读取工程列表、文案、尺寸、图层属性、图案配方、摘要、标签标识、诊断和下载链接。工程查询会省略内嵌图像数据。有浏览器、文件或命令权限的宿主还能另行看到画面和文件。本机其他进程也可能访问回环服务，请使用可信电脑、独立工程库和可信客户端。

模型宿主可能远程处理对话、工具结果与画面。请先了解其隐私、留存和收费政策。首件茶盒用内置素材与本机计算的图案，无需外部生图。工作台没有账户系统和内置遥测。安装依赖或使用模型宿主可能联网。

先按[中文排障说明](zh-CN.md)核查。求助时只提供版本、平台、相关命令、脱敏错误和最小虚构样本。请勿公开客户稿、绝对路径、宿主配置、会话信息或凭据。另见[贡献说明](../../.github/CONTRIBUTING.md)、[安全报告](../../.github/SECURITY.md)和[授权说明](../rights.md)。官方目录要求的公开支持和政策网址仍待确认。

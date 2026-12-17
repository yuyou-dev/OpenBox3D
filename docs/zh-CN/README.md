**OpenBox3D**　说出包装需求，得到可编辑的设计。 [English](../../README.md)<br>
**[在线试用](https://yuyou-dev.github.io/OpenBox3D/?lang=zh)** · **[让助手安装](#让助手安装)** · **[手动运行](#手动运行)** · [MIT 许可](../../LICENSE) · [企业支持](#交流与反馈)

# [![OpenBox3D · 日蚀黑卡整面烫金、引力银箔压纹抽屉盒、棱光镭射天地盖](../assets/hero.webp)](https://yuyou-dev.github.io/OpenBox3D/?example=umbra&view=three&lang=zh)

转动[日蚀](https://yuyou-dev.github.io/OpenBox3D/?example=umbra&view=three&lang=zh)，看整面金箔上的凹纹怎样随光线变化。打开[引力](https://yuyou-dev.github.io/OpenBox3D/?example=flux&view=three&lang=zh)，拉出银箔抽屉。再转动[棱光](https://yuyou-dev.github.io/OpenBox3D/?example=nova&view=three&lang=zh)，看镭射盒盖从冰蓝变到紫色。

**想自己改一版？** [下载日蚀工程](../../examples/umbra.boxproj?raw=1)，在图稿中把 UMBRA 改成 SOLAR，观察击凸版跟着变字，再试试撤销。在线站点可能运行其他版本，可[本机预览当前版本](#预览本版-live)。

## 让助手安装

把这句话发给能在你电脑上运行命令的助手。无需先下载、fork 或填写版本号。

```text
帮我从 https://github.com/yuyou-dev/OpenBox3D 安装并打开 OpenBox3D。
请按仓库里的 INSTALL.md 连上当前助手，确认能用，保留我原有的项目和设置。
```

助手会按[安装指南](../../INSTALL.md)从同一份源码读取版本、启动工作台并检查连接。宿主可能需要你确认本机操作，或新开对话才能加载插件。[更新与卸载](../agent/zh-CN.md) · [其他客户端](../agent/clients.md)

## 手动运行

准备 Node.js 20.x 中的 20.19 及以上版本，或 22.12 及以上版本，以及 npm。进入已核验的应用目录，依次执行

```sh
npm run check:upstream
npm ci
npm run build
npm start
```

打开终端打印的 `127.0.0.1` 地址。点**手动选盒型**从零开始，或用**导入工程**打开副本。点**项目**回到首页。在终端按 Ctrl+C 停止服务。工程库默认位于 `~/.openbox3d/library-v2`，请另存便携备份。手动设计无需安装插件、接入生图服务或安装 Blender。

## 预览本版 Live

用支持 WebGL 2 的浏览器打开[静态工作台](https://yuyou-dev.github.io/OpenBox3D/?lang=zh)。要预览相同版本，可在已完成 `npm ci` 的目录运行

```sh
npm run build:pages
npm run preview
```

打开终端打印的以 `/OpenBox3D/` 结尾的地址。Live 使用同一套编辑器，在当前浏览器保存改动。网址、端口或浏览器配置不同，项目库也会不同。清理站点数据或换设备前，通过**工程文件**下载 **.boxproj**。导入本机版后，即可接着用助手和本机项目库。

## 黑卡系列

| UMBRA · 日蚀 | FLUX · 引力 | NOVA · 棱光 |
| --- | --- | --- |
| [![UMBRA · 日蚀](../assets/umbra.webp)](https://yuyou-dev.github.io/OpenBox3D/?example=umbra&view=three&lang=zh) | [![FLUX · 引力](../assets/flux.webp)](https://yuyou-dev.github.io/OpenBox3D/?example=flux&view=three&lang=zh) | [![NOVA · 棱光](../assets/nova.webp)](https://yuyou-dev.github.io/OpenBox3D/?example=nova&view=three&lang=zh) |
| 直插盒 · 烫金、击凸与击凹 | 抽屉盒 · 整面烫银与压纹 | 天地盖 · 镭射与烫银 |
| [打开](https://yuyou-dev.github.io/OpenBox3D/?example=umbra&view=three&lang=zh) · [下载工程](../../examples/umbra.boxproj?raw=1) | [打开](https://yuyou-dev.github.io/OpenBox3D/?example=flux&view=three&lang=zh) · [下载工程](../../examples/flux.boxproj?raw=1) | [打开](https://yuyou-dev.github.io/OpenBox3D/?example=nova&view=three&lang=zh) · [下载工程](../../examples/nova.boxproj?raw=1) |

[查看六份案例与可复用的设计输入](../../examples/README.md)。整面烫箔接近折线和裁切线，生产前请印厂核对套准、开裂和刀距并打样。预览效果不代表实物签样。

## 经典案例与操作实录

[春涧茶盒](https://yuyou-dev.github.io/OpenBox3D/?example=tea&view=three&lang=zh) ([工程](../../examples/tea.boxproj?raw=1)) · [雾庭香氛](https://yuyou-dev.github.io/OpenBox3D/?example=mist&view=three&lang=zh) ([工程](../../examples/mist.boxproj?raw=1)) · [折线可可](https://yuyou-dev.github.io/OpenBox3D/?example=cocoa&view=three&lang=zh) ([工程](../../examples/cocoa.boxproj?raw=1))

以春涧为例，查看[改稿前后](../assets/revision.webp)、[工作台图层](../assets/workbench.webp)和[成盒过程](../assets/fold.webp)。[观看 29 秒实录](../assets/demo.mp4?raw=1) · [双语字幕](../assets/demo.vtt) · [静态封面](../assets/poster.webp) · [跟着做一遍](../../examples/README.md#walkthrough)

春涧可导出校对 PDF、DXF 刀版、烫金与击凸分版和诊断报告。其他盒型和工艺的输出范围见[交付说明](../delivery.md)。

## 开发与旧工程

- [原生 MCP 工具](../agent/tools.md) · [Codex 安装](../agent/zh-CN.md) · [Claude Code、Cursor 与标准客户端](../agent/clients.md) · [隐私说明](../agent/privacy.md)
- [运行检查与贡献盒型](../../.github/CONTRIBUTING.md) · [共同源码清单](../upstream.json) · [提交核对表](../../.github/PULL_REQUEST_TEMPLATE.md)
- **早期工程。** 保留原工程库，用对应版本打开原件。将支持的工程副本导入新版，核对尺寸、图稿和工艺版。Classic 工程可能需要重新制作。[历史版本](https://github.com/yuyou-dev/OpenBox3D/tree/d4c6ff6) · [Classic 的 MIT 声明](../Classic-MIT.txt)

<!-- openbox3d:community -->
## 交流与反馈

**企业支持**　如需企业部署、系统集成或培训支持，可用微信或企业微信扫码加入 OpenBox3D 官方交流群咨询。入群和获取支持完全自愿，商用无需入群或购买服务。

<img src="../community/wecom-group.png" width="180" alt="OpenBox3D 官方交流群二维码">

2026-12-15 更新

[反馈问题或提出建议](https://github.com/yuyou-dev/OpenBox3D/issues/new/choose)前，请移除个人信息和客户资料。安全问题请按[安全说明](../../.github/SECURITY.md)私下报告。
<!-- /openbox3d:community -->

## 使用与署名

OpenBox3D 和配套插件按 [MIT 许可](../../LICENSE)开源，可免费商用、自行部署、集成、修改和转售。分发软件副本或实质性部分时，请保留版权和许可声明。[许可范围](../rights.md) · [第三方声明](../../app/public/THIRD-PARTY-NOTICES.txt)

Made by **SUVA**.

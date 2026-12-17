**OpenBox3D**　说出包装需求，得到可编辑的设计。 [English](../../README.md)<br>
**[在线试用](https://yuyou-dev.github.io/OpenBox3D/?lang=zh)** · **[让助手安装](#让助手安装)** · **[手动运行](#手动运行)** · [MIT 许可](../../LICENSE) · [企业支持](#交流与反馈)

# [![OpenBox3D · SUVA · 春涧茶盒在侧光下的金箔与击凸，右侧是同一工程展开后的刀版](../assets/hero.webp)](https://yuyou-dev.github.io/OpenBox3D/?example=tea&view=three&lang=zh)

**候选版。** 在线站点可能运行其他版本。可以[预览本版 Live](#预览本版-live)，或[下载春涧工程](../../examples/tea.boxproj?raw=1)。 新手操作可切换中英文，高级设置、部分诊断和案例原文保留中文。

> 给春涧绿茶做一只 80 × 40 × 120 mm 的直插盒。用绿色细线画出延伸到两侧的水波，正面标题烫金并击凸，让它在侧光下亮起来。

把这段话发给已经连接工作台的编程助手，或从首页选择**试用春涧茶盒**。在**图稿**中选中正面题字，把“春涧”改成“春山”。击凸版会跟着改。转到背面，确认依然写着“春涧”，再回到图稿试试撤销。手机上先打开图层选择题字，再打开属性改字。

![从左到右依次是原稿、改成春山后保留双工艺、单独移除击凸后保留金箔](../assets/revision.webp)

[观看 29 秒实录](../assets/demo.mp4?raw=1) · [双语字幕](../assets/demo.vtt) · [静态封面](../assets/poster.webp) · [跟着做一遍](../../examples/README.md#walkthrough)

## 让助手安装

在编程助手中打开已核验的副本，用复制按钮把下方整句话粘贴到对话中。请使用同一份源码中的应用和配套插件。

```text
请核验 OpenBox3D 1.0.0-rc.17，
按 docs/agent/zh-CN.md
隔离安装工作台和插件，检查连接，
保留原有工程和配置，不外发文件，
做可编辑的春涧茶盒，试改正面题字，
教我撤销和重开，不代我签约或签样。
```

如果粘贴内容不符，在工作台安装按钮下点「查看原文并手动复制」，也可以直接选取上方整句。[完整安装句与指南](../agent/zh-CN.md)还包括来源校验、锁定版本、更新、卸载和恢复旧版。安装后可能需要新开任务才能加载插件。允许改稿前请核对本机地址、插件版本和当前工程。实录通过 MCP 工具执行预先准备的设计输入，新宿主对自然语言的理解可能不同。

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

## 打开三个案例，亲手改一处

| 春涧 · 茶盒 | 雾庭 · 香氛 | 折线 · 可可 |
| --- | --- | --- |
| [![直插茶盒与金色题字](../assets/tea.webp)](https://yuyou-dev.github.io/OpenBox3D/?example=tea&view=three&lang=zh) | [![半开的浅紫色抽屉盒与内盒文字](../assets/mist.webp)](https://yuyou-dev.github.io/OpenBox3D/?example=mist&view=three&lang=zh) | [![琥珀色套筒与连续的橘红色带](../assets/cocoa.webp)](https://yuyou-dev.github.io/OpenBox3D/?example=cocoa&view=three&lang=zh) |
| 只移除击凸，保留金箔。 | 拉开内盒，只改外套副标题。 | 一次改色，检查三面接缝。 |
| [打开](https://yuyou-dev.github.io/OpenBox3D/?example=tea&view=three&lang=zh) · [下载工程](../../examples/tea.boxproj?raw=1) | [打开](https://yuyou-dev.github.io/OpenBox3D/?example=mist&view=three&lang=zh) · [下载工程](../../examples/mist.boxproj?raw=1) | [打开](https://yuyou-dev.github.io/OpenBox3D/?example=cocoa&view=three&lang=zh) · [下载工程](../../examples/cocoa.boxproj?raw=1) |

[查看正侧背面、展开图、中英文首句和可复用的设计输入](../../examples/README.md)。如果 GitHub 打开文件预览页，请用 **Download raw file** 保存原件。

## 从图稿到校对文件

![图稿工作区的 25 层设计，当前选中烫金题字，右侧可查看关联的击凸版](../assets/workbench.webp)

选择盒型和结构用纸，输入尺寸，在刀版上编辑文字、图像和关联工艺。进入**材质与预览**折叠成盒，查看纸张、反光与接缝。切换到**审稿**逐面检查。确认修订已保存，再打开**交付**。

[![工作台实际折叠纸盒并转到侧光下的正面](../assets/fold.webp)](../assets/demo.mp4?raw=1)

春涧案例可生成 RGB 评审稿 PDF、刀模 DXF、烫金和击凸两份独立 PDF，以及交付诊断。其他盒型和工艺以实际显示的输出范围为准。[检查单位、出血、覆盖和警示](../delivery.md)。生产前仍需印厂核型和实物打样。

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

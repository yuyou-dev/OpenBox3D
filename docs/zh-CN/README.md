[![OpenBox3D。左侧是可编辑的刀版，右侧是工作台折出的春涧茶盒。点击打开案例。](../assets/hero.webp)](https://yuyou-dev.github.io/OpenBox3D/?example=tea)

# OpenBox3D · [English](../../README.md)

说出你的想法，得到一份能继续修改的包装设计。转一转盒子，检查每个面，再把工程带走。

**[在线试用](https://yuyou-dev.github.io/OpenBox3D/?example=tea)** · **[Agent 安装](#让-agent-帮我安装)** · **[手动运行](#手动运行)**

**1.0.0-rc.1** · 本地候选 · Made by SUVA。公网链接和默认分支可能仍是 Classic。体验这份候选时请使用已核对的本地目录。[使用和授权范围](../rights.md)

## 让 Agent 帮我安装

在编程助手中打开已核对的目录，把这句话复制到**助手的对话输入框**。安装后，在工作台里看成品、动手改稿。

```text
按这份 OpenBox3D 1.0.0-rc.1 的
docs/agent/zh-CN.md 在本机安装，
保留既有工程与其他插件。
验证连接，
打开一份能继续修改的春涧茶盒。
```

[完整提示词与手动安装](../agent/zh-CN.md) · [更新与卸载](../agent/zh-CN.md#以后怎么用) · [其他 MCP 客户端](../agent/clients.md)

保持本机工作台运行，在新任务里选中 OpenBox3D 插件。第一句可以这样说。

> 给春涧绿茶做一只 80 × 40 × 120 mm 的直插盒。用茶盒案例，米白纸、深绿字、细线水波，标题烫金并击凸。给我能继续改的稿子，看看正面和背面。

看完首稿，再告诉助手。

> 只把正面题字从春涧改为春山，保留两道工艺、水波和背标。

[![正面题字仅变化一个字，朱印、山水和下方文字保持原位。](../assets/tea-edit.webp)](examples.md#春涧--溪山初醒)

核对当前工程、已保存的修订和两层关联题字，点**撤销**应能回到春涧。图中是实际工程。本机 MCP 调用与页面回执已经实测，全新宿主按自然语言选择工具仍待验证。

## 在线手动体验

[进入 Live 工作台](https://yuyou-dev.github.io/OpenBox3D/)，选**春涧**。网页版免登录，无需安装插件或本机服务。

小屏点右下角的**观察**，选择**展开**、**播放**，再点**完成**。轻点盒面题字，按底栏名称 ↗ 就能编辑。在**图稿**页，**图层**和**编辑**也在底栏。点 **↓** 下载，点左上角的盒标回首页**导入工程**。

1. 在 **3D** 中点**展开**和**播放**。旋转盒子，点选正面题字。在**图稿**中选烫金源层改字，关联的击凸版同步更新。
2. 查看正面、背面。第一次编辑会创建个人副本，重选首页案例可从原稿重新开始。
3. 等待**浏览器已保存**，再点**下载工程**。通过**导入工程**重开 `.boxproj`，也可带回本机。清除站点数据会使浏览器里的副本丢失。
4. 进入**交付**，点**批量生成**和**下载 ZIP**。检查结构刀版、RGB 评审稿、工艺分版和诊断单。可编辑工程要单独保存。

<details>
<summary>展开短动图，看茶盒折叠与改字</summary>

![真实刀版逐步折叠、旋转，题字从春涧改为春山。](../assets/fold.webp)

</details>

[静态封面和演示步骤](../demo.md) · [每份 PDF 可以检查什么](../delivery.md)

## 手动运行

准备可信候选的全新副本，安装 Node.js 和 npm。Node 20 系列至少 20.19，也可使用 22.12 或更高版本。在项目根目录运行

```sh
npm ci
npm run build
npm start
```

打开终端显示的 `127.0.0.1` 地址，点**新建纸盒**或导入副本。本机工程库默认在 `data/`。按 Ctrl+C 停止，再次运行 `npm start` 即可重开。移动目录前请备份工程。[存储、备份与旧稿迁移](../migration.md)

手动设计不需要 AI、Blender 或专业印前编译器。首次安装会下载依赖。三维预览需要 WebGL 2，三维不可用时仍能编辑平面稿并备份。插件连接本机服务，Live 和开发预览分别使用对应网址的浏览器存储。

## 从三只盒子开始

| [春涧](https://yuyou-dev.github.io/OpenBox3D/?example=tea) | [雾庭](https://yuyou-dev.github.io/OpenBox3D/?example=mist) | [折线](https://yuyou-dev.github.io/OpenBox3D/?example=cocoa) |
| --- | --- | --- |
| [![直插绿茶盒](../../app/public/gallery/tea.webp)](examples.md#春涧--溪山初醒) | [![香氛抽屉盒和内托](../../app/public/gallery/mist.webp)](examples.md#雾庭--晨雾香氛) | [![几何可可套筒](../../app/public/gallery/cocoa.webp)](examples.md#折线--72-可可) |
| 改烫金击凸题字。 | 拉开抽屉，仅改外套副标题。 | 给跨面色带换色。 |
| [茶盒工程](../../examples/tea.boxproj) | [香氛工程](../../examples/mist.boxproj) | [套筒工程](../../examples/cocoa.boxproj) |

[案例指南](examples.md)提供每款的首句、改稿句、展开图、多角度预览、素材来源和核对要点。在 GitHub 文件页点 **Download raw file** 下载工程。

## 从结构到评审

从[八种盒型](../templates.md)中选款，设定尺寸和基材厚度，把文字、图片和形状放到指定面，按需锁定或隐藏。切换光线观察纸张、覆膜、金箔、击凸和局部 UV。核对同一修订的实际分版。预览参数和近似 CMYK 稿均不能用于签样，量产前请与印厂核对公差、纸材、颜色和实样。

## 开发与贡献

- [插件与本地安装源](../agent/zh-CN.md) · [14 个 MCP 工具](../agent/tools.md) · [隐私与支持](../agent/privacy.md)
- [运行检查与预览静态站](../testing.md) · [新增盒型](../../.github/CONTRIBUTING.md) · [品牌与媒体源文件](../brand/README.md)
- [导入 Classic 旧稿](../migration.md) · [Classic 原始提交](https://github.com/yuyou-dev/OpenBox3D/tree/d4c6ff6ee6f06cd53671facc42d49d941c8e6934)

## 社区

[问题反馈](https://github.com/yuyou-dev/OpenBox3D/issues) · [代码贡献](https://github.com/yuyou-dev/OpenBox3D/pulls) · [安全报告](../../.github/SECURITY.md)。反馈时带上版本号和去除私人信息的示例，请勿公开客户图稿。

**企业微信技术交流群 · 二维码待提供**。自愿加入，不影响设计和反馈。[社区入口维护](../community.md)

## 使用与署名

**源码可见政策正在审阅。** 拟允许个人设计、接单和企业员工在单机进行普通设计时免费使用。共享部署、系统集成、托管、转售和白标需要另行授权。权利人尚未签发新增内容的正式许可，候选暂缓分发。Classic 继续保留 MIT 声明。

[当前声明](../../LICENSE) · [使用及商业授权说明](../rights.md) · [Classic MIT](../Classic-MIT.txt) · [第三方署名](../THIRD-PARTY-NOTICES.txt)

Made by SUVA

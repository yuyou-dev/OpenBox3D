# Check a candidate locally · 本机验证

[Home](../README.md) · [中文首页](zh-CN/README.md) · [Contribution guide](../.github/CONTRIBUTING.md) · [Agent checks](agent/clients.md#reproduce-the-checks)

Use a clean copy of the version you intend to test, a separate user profile and an empty library. Run from the source root with Node.js 20.19+ on the 20 line or 22.12+ and npm. No globally installed build tool is needed. Keep your current service and projects separate. Stop the test server before rebuilding the same copy.

```sh
npm ci
npm run check
```

The check runs the Node test suite, a template consistency check and both production builds. It does not drive a browser, install a plugin or deploy a site. For the individual checks use `npm test` and `npm run check:template-sync`. The latter compares eight templates at three sizes. Inspect actual folds, placements and exported files separately.

## Choose one launch mode

| Goal | Command | What to open |
| --- | --- | --- |
| Development | `npm run dev` | Printed loopback URL. Browser library, hot reload, no agent backend. |
| Local production | `npm run build` then `npm start` | Printed loopback URL. Disk library and local MCP service. |
| Static preview | `npm run build:pages` then `npm run preview` | The printed address with `/OpenBox3D/`. Serve only `dist-pages/` at this path. Browser library, no local API. |

Use Ctrl+C between modes. Avoid testing two modes against a shared library. The [repository workflow](../.github/workflows/pages.yml) is manually triggered and builds only. A live release needs a separate decision.

## Try a round trip

1. Open `?example=tea` at the end of the static URL. Verify the 3D view, refresh and go back. In the network panel confirm the assets use the deployment base and no local service is needed.
2. Edit the front title. Download the project, import it in local production and verify the text, gold foil, relief, other layers and artwork. Return a newly downloaded file to a fresh browser library. Repeat with the [drawer and sleeve exercises](examples.md).
3. Import a [Classic copy](migration.md). Test two tabs, an unavailable WebGL context and a failed save. Preserve a backup before any recovery step.
4. Check desktop and narrow views, keyboard focus, reduced motion and zoom. Use **Export** to generate a batch. Match the ZIP’s diagnostic revision and PDF hashes to the project.
5. For optional PDF readback, install Poppler separately and keep the ZIP private. From the repository root, pass its path to `node app/tests/delivery-readback.mjs`. See [delivery](delivery.md) for the exact checks. The app does not require Poppler to create review files.

The [local companion instructions](agent/README.md) cover installation and recovery. Test the installed cache, actual tool calls, the browser’s matching revision and a fresh host task separately. Never include credentials, local configuration or client work in a public report.

## 中文步骤

在空白副本和独立用户环境中安装依赖后运行 `npm run check`。它包含自动测试、八款各三组尺寸的结构检查和两种生产构建，浏览器、插件安装及实际文件回读另测。重新构建同一目录前，先保存工程并停止该服务。

- 开发用 `npm run dev`。本机版先 `npm run build`，再 `npm start`，打开终端显示的回环地址。只有本机版使用磁盘工程库和 Agent 服务。
- 静态版先 `npm run build:pages`，再 `npm run preview`，从 `/OpenBox3D/` 访问。仅挂载 `dist-pages/`。在没有本机后端时测试案例、刷新、后退与资源路径。仓库工作流保留人工构建入口，不自动部署。
- 用[三款案例](zh-CN/examples.md)往返导入，检查题字、原图、非目标图层、工艺和分版。验证[旧稿](migration.md)、两标签冲突、无法保存的备份路径、WebGL 失败、窄屏、缩放和键盘。评审 ZIP 可用独立的 Poppler 回读。生成 PDF 无需安装它。
- [安装诊断](agent/zh-CN.md)、真实 MCP 工具调用、页面回执、全新宿主对话和外部用户试用分别记录。不要在反馈中公开本机配置或客户项目。

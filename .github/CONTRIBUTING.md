# Contributing to OpenBox3D

Start with the smallest reproducible example. For a defect, give the version or Git commit, local or static mode, browser, box type, dimensions in mm, steps, expected result and actual result. Use fictional text and your own simple shapes. For security concerns follow the [private reporting guidance](SECURITY.md).

## Check a change locally

From a trusted checkout with Node 20.19+ on the 20 line, or 22.12+, and npm, run the following commands at the repository root.

```sh
npm ci
npm run check
npm run dev
```

Open the printed loopback URL. The development preview uses browser storage tied to that address. For the local service and Agent tools, stop the preview and run `npm start` after the check has built the app. Set `OPENBOX3D_DATA_DIR` to a fresh test directory for the service and its clients. Follow the [Agent guide](../docs/agent/README.md) to test a connection.

Try a fresh project, a copy of a Classic file, undo, export and reimport. Check desktop and narrow screens. For finish changes, compare actual PDFs as described in [delivery](../docs/delivery.md). Record what you verified and what remains untested. A build alone says little about a folded box.

For a new box type, first check the existing templates. A different size or artwork may be enough. A new net needs a stable ID in [templates](../app/src/dieline/templates.js), matching sheet evaluation in [geometry](../app/src/dieline/geom.js) and corresponding fold topology in [3D](../app/src/render3d/fold.js). Define panel IDs, printable orientation, cuts, creases and stock allowances. Preserve saved IDs. Add tests for representative dimensions, layer placement and the exported sheet. Run `npm run check:template-sync` and the full check. Inspect real flat, halfway and folded views, then verify a backup reopens with the same orientation. A new catalog entry alone cannot define the fold.

## Origin and reuse

Read the [candidate notice](../LICENSE) and [policy](../docs/rights.md) first. While terms are pending, keep candidate modifications local and avoid uploading restricted materials. For a future patch, name each author, identify upstream commits and licenses, preserve notices and confirm authority from any employer or client. Keep unrelated work and generated output out of the patch. Document changes and tests using the [PR format](PULL_REQUEST_TEMPLATE.md).

Authors retain their rights subject to applicable licenses and agreements. Identify the permitted uses for the contribution. The project reviews attribution, distribution and downstream integration separately. A submission alone does not establish permission to relicense for a proprietary edition. A maintainer needs an applicable license or a separate agreement before such reuse.

## 中文贡献指南

问题反馈请给出最小复现步骤、版本或提交、静态或本机模式、浏览器、盒型、毫米尺寸、期望结果和实际表现。使用虚构文案和自制图形。敏感问题见[安全报告说明](SECURITY.md)。

在可信源码根目录按上方命令安装并检查。开发预览的数据属于打开的浏览器地址。验证本机服务或 Agent 时，先停开发预览，给服务和客户端指定同一全新测试目录 `OPENBOX3D_DATA_DIR`，在上方检查构建完成后运行 `npm start`。连接步骤见[中文 Agent 指南](../docs/agent/zh-CN.md)。

打开终端输出的本机地址，验证空白工程、Classic 副本、撤销、导出与重新导入，分别检查桌面和窄屏。工艺改动请按[交付说明](../docs/delivery.md)回读实件，记录已测和未测范围。

新增盒型前，先判断现有款能否通过尺寸或图稿满足需求。新刀版需要稳定的款式 ID、面板 ID 和阅读方向，也需要对应刀线、压线、基材余量、展开几何和折叠拓扑。代码入口见上方链接。保留老工程 ID，补代表尺寸、贴面和输出测试。执行 `npm run check:template-sync` 与完整检查，实看展开、半折和成型，再用备份重开核对方向。

先读[候选声明](../LICENSE)与[使用政策](../docs/rights.md)。正式条款待核期间保留本地改动，避免上传受限材料。后续补丁应按[模板](PULL_REQUEST_TEMPLATE.md)写明作者、来源提交、许可、署名、雇主或客户授权、改动和测试。贡献者按适用许可和协议保留权利。维护者分别检查署名、分发和下游复用范围。仅提交请求不能证明已有闭源再许可权，需另查适用许可或授权书。

# Contributing to OpenBox3D

Contribute original work under the [MIT License](../LICENSE). Keep third-party notices intact. Use a fictional project and your own artwork when documenting a problem. Record the app and [core](../docs/upstream.json) versions, browser, local or static mode, box type, stock and dimensions in mm, steps, expected result and observed result. Remove private data and follow the [security guide](SECURITY.md) for sensitive reports.

Run `npm ci` and `npm run check` on a trusted clean checkout with Node 20.19 on the 20 line, or 22.12 and newer. Use a fresh empty directory for `OPENBOX3D_DATA_DIR` when testing. Run `npm run dev` for local editing or `npm start` after a production build. Open the printed loopback address. Both local modes use a file library. The static edition has a separate browser library.

[CI](workflows/ci.yml) runs on pull requests, pushes to main and manual requests. It checks Node 22 and 24 on Linux. Maintainers run `npm run check:local` on a Mac before pushing. It repeats the full check and the plugin test in a temporary clone of the committed HEAD, without touching the working copy, library or Codex profile. `npm run check` verifies community links, structure, tests, both builds and the source inventory. The two checksum lists are `dist/local.sha256` and `dist/pages.sha256`. To verify one, run `(cd dist/pages && shasum -a 256 -c ../pages.sha256)`. The summary records the SHA-256 of each list and the inventory. After a push to main, the [Pages workflow](workflows/pages.yml) runs the same check and publishes `dist/pages` as the Live site.

For plugin changes, also run `npm run test:plugin` with Codex CLI 0.177.4 after the build. CI does this on Linux, and `check:local` does it on macOS. The test uses temporary profiles, synthetic projects and random loopback ports. Check browser interactions separately.

The shared source inventory pins the common workbench. Keep a proposed patch separate and preserve its original base. During edits, run `npm test`, `npm run build` and targeted tests. The full upstream check reports a modified shared file until the maintainer reviews and returns it to the shared core. Do not edit checksums to hide a difference.

Test new and existing designs on wide and narrow screens. Save a copy, undo, reopen, export and inspect real output. A new structure needs a stable ID, parameter units, fold relationships and a documented output policy. Compare cuts, creases, printed faces, hinges, openings and folded results across dimensions. Document limitations and untested physical assumptions.

For a concrete example, follow the straight tuck end box (`ste`). Start with the [template and parameters](../app/src/dieline/templates.js) and [catalog entry](../app/src/catalog/boxCatalog.js). Trace `genTuck` in the [dieline](../app/src/dieline/geom.js) and compare the lid hinges with `makePieces` in the [folding code](../app/src/render3d/fold.js). Check the [export diagnostics](../app/src/export/preflight.js) and use the [tuck tests](../app/tests/tuck-sampling.test.mjs) as an example for your own cases.

Record the author, source, permission for integration and redistribution, and attribution for each contribution. Review the [policy](../docs/rights.md) and [contribution checklist](PULL_REQUEST_TEMPLATE.md). Do not upload customer files, credentials or proprietary templates.

## 中文贡献指南

原创贡献采用 [MIT 许可](../LICENSE)，请保留第三方声明。用自制样例记录版本、运行环境、入口、盒型、纸厚、毫米尺寸、复现步骤、期望与实测结果。敏感问题请依照[安全说明](SECURITY.md)处理。

先在干净副本安装和全检，设置独立的空目录作为 `OPENBOX3D_DATA_DIR`。开发与生产的本机服务都使用本机文件库，静态版另用浏览器库。修改时可分开运行测试和构建。上游清单会报告共用文件的变动，由维护者核实来源与权限后回流。请勿自行抹平摘要差异。

[CI](workflows/ci.yml) 在拉取请求、推送到 main 和手动触发时运行，覆盖 Linux 的 Node 22、24。维护者推送前在 Mac 上运行 `npm run check:local`，它在临时副本中对已提交的版本重跑全检和插件测试，不改动工作目录、工程库或 Codex 配置。`npm run check` 核验群码和双语说明、结构、测试、两种构建及来源清单。产物校验表位于 `dist/local.sha256` 和 `dist/pages.sha256`，CI 记录两张表及来源清单的摘要。推送到 main 后，[Pages 工作流](workflows/pages.yml)会再跑同一套检查，并把 `dist/pages` 发布为在线试用站点。插件改动还应在构建后用 Codex CLI 0.177.4 运行 `npm run test:plugin`。CI 与 `check:local` 用临时配置、合成工程和随机回环端口测试插件。浏览器交互另行验收。

可从直插盒（`ste`）入手。在[模板及参数](../app/src/dieline/templates.js)和[目录登记](../app/src/catalog/boxCatalog.js)里找到这个标识，沿[刀版生成](../app/src/dieline/geom.js)的 `genTuck` 调用核对压线，再对照[折叠实现](../app/src/render3d/fold.js)的 `makePieces` 确认上下盖挂接在哪一面。检查[导出预检](../app/src/export/preflight.js)，参照[插盒测试](../app/tests/tuck-sampling.test.mjs)补充新结构的用例。

验证新建、现有工程副本、撤销、重开、桌面与窄屏，按[交付说明](../docs/delivery.md)检查实件。新增结构应列出稳定标识、单位、尺寸边界、面板关系、开合与输出范围，记录未核实的物理假设。[补丁清单](PULL_REQUEST_TEMPLATE.md)需有作者、原始来源、可用范围、再分发授权与署名要求。

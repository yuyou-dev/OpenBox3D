# Contributing to OpenBox3D

Please keep changes local while [distribution terms](../LICENSE) are pending. Use a fictional project and your own artwork when documenting a problem. Record the app and [core](../docs/upstream.json) versions, browser, local or static mode, box type, stock and dimensions in mm, steps, expected result and observed result. Remove private data and follow the [security guide](SECURITY.md) for sensitive reports.

Run `npm ci` and `npm run check` on a trusted clean checkout with Node 20.19 on the 20 line, or 22.12 and newer. Use a fresh empty directory for `OPENBOX3D_DATA_DIR` when testing. Run `npm run dev` for local editing or `npm start` after a production build. Open the printed loopback address. Both local modes use a file library. The static edition has a separate browser library.

The shared source inventory pins the common workbench. Keep a proposed patch separate and preserve its original base. During edits, run `npm test`, `npm run build` and targeted tests. The full upstream check reports a modified shared file until the maintainer reviews and returns it to the shared core. Do not edit checksums to hide a difference.

Test new and existing designs on wide and narrow screens. Save a copy, undo, reopen, export and inspect real output. A new structure needs a stable ID, parameter units, fold relationships and a documented output policy. Compare cuts, creases, printed faces, hinges, openings and folded results across dimensions. Document limitations and untested physical assumptions.

Record the author, source, permission for integration and redistribution, and attribution for each contribution. Review the [policy](../docs/rights.md) and [contribution checklist](PULL_REQUEST_TEMPLATE.md). Do not upload customer files, credentials or proprietary templates.

## 中文贡献指南

许可待定期间，请在本机保留改动。用自制样例记录版本、运行环境、入口、盒型、纸厚、毫米尺寸、复现步骤、期望与实测结果。敏感问题请依照[安全说明](SECURITY.md)处理。

先在干净副本安装和全检，设置独立的空目录作为 `OPENBOX3D_DATA_DIR`。开发与生产的本机服务都使用本机文件库，静态版另用浏览器库。修改时可分开运行测试和构建。上游清单会报告共用文件的变动，由维护者核实来源与权限后回流。请勿自行抹平摘要差异。

验证新建、现有工程副本、撤销、重开、桌面与窄屏，按[交付说明](../docs/delivery.md)检查实件。新增结构应列出稳定标识、单位、尺寸边界、面板关系、开合与输出范围，记录未核实的物理假设。[补丁清单](PULL_REQUEST_TEMPLATE.md)需有作者、原始来源、可用范围、再分发授权与署名要求。

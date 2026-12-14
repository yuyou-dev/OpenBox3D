# Keep a portable project · 工程备份和旧稿迁移

[Home](../README.md) · [中文首页](zh-CN/README.md) · [Classic source](https://github.com/yuyou-dev/OpenBox3D/tree/d4c6ff6ee6f06cd53671facc42d49d941c8e6934) · [Review guide](delivery.md)

## Before you edit

Download a **copy** of the original `.boxproj` and keep the original unchanged. Retain any separately referenced artwork you have permission to use. A PDF, screenshot or review ZIP cannot restore your editable project.

1. Choose **Open file**. Importing creates a separate project. The library distinguishes same-name projects by ID and revision. Confirm the name and short ID before editing.
2. A Classic sample may reference `/preset/` PNGs. Choose **Select original PNGs** and select all the matching files together from your Classic `public/preset` folder. The importer checks [known original filenames and SHA-256 values](../app/src/projects/classic.json). Keep the original names and bytes. OpenBox3D does not download the images. Other external references and unsupported layout containers require a portable export from their originating editor.
3. Compare the material ID, dimensions, print faces, image placement, type, creases, linked finishes and fold direction. Font substitution and older paper settings can affect appearance. Inspect the actual artwork and PDFs.
4. Change one layer. Wait for **Saved locally** or **Saved in browser**. Download a fresh `.boxproj` with embedded images, then open it in another library. Check that the change is the only intended one. Keep both copies. Opening this newer document in Classic can lose features.

## Where the files live

| Mode | Persistence | Recovery |
| --- | --- | --- |
| Live and development preview | IndexedDB for this browser profile and origin, including the port. Private windows or storage policies can limit it. | Download before clearing site data, changing profile or switching addresses. Import the backup at the new address. |
| Local workbench | A separate library under `data/` by default. A different `OPENBOX3D_DATA_DIR` must also be used by the companion. | Download portable files. To back up the entire library, stop the service and preserve the data directory privately. Never publish a working library. |
| Sample | The built-in source stays intact. An edit creates your personal copy. | Choose the sample on the home page again to start over. |

**Edited**, **Saving** and **Not saved** need attention. If another tab has saved first, preserve your current edits with a download or **Save copy**. Open the latest saved project separately to compare. A previous revision, where available, opens as a copy. If storage is full, keep the page open while you download. A truncated ID is a visual cue. Use the full project and revision in diagnostics when comparing two exports.

If the previous installation is needed, stop the new service and reopen the preserved version with its own library. Follow [plugin recovery](agent/README.md#reopen-update-and-remove) separately. Never downgrade your only data copy.

## 中文步骤

1. 用旧程序导出 `.boxproj`，保留原件及有权使用的原始图片。用**导入工程**打开副本。核对短编号和修订，避免同名串稿。PDF 和交付 ZIP 都不能恢复图层。
2. 旧示例如果引用 `/preset/`，点击**选择全部原图**，从原 Classic 的 `public/preset` 一次多选对应的 PNG。程序按文件名及 [SHA-256 清单](../app/src/projects/classic.json)检查。不要改名或重新压缩。程序不会自动联网取图。其他外链或不支持的排版容器需回原编辑器另存兼容稿。
3. 对照尺寸、纸材、面板、文字位置、图片、工艺、刀线与折叠方向。旧字体或纸张设置可能影响外观。改一层，等**本机已保存**或**浏览器已保存**，下载包含原图的新工程，换一个库重新打开，对比改动和实际分版。旧程序可能无法识别新功能。
4. Live 与开发预览用 IndexedDB，按浏览器配置和来源地址隔离，端口变化也会切换库。换地址、清站点数据、关无痕窗口前先下载工程。首次改示例会留个人副本，回首页重选可重置。网页和本机用便携文件双向交换。
5. 本机默认使用 `data/`，工作台和插件需共用同一 `OPENBOX3D_DATA_DIR`。整库备份前先停服务，私下保存整个目录。恢复旧版时另用保留的旧库和程序，插件按[回退步骤](agent/zh-CN.md)另行恢复。
6. 看到**已修改**、**保存中**或**未保存**时先别关闭。多标签冲突先下载、另存副本，再单独打开最新版本比较。**上版副本**只在可用时恢复上一版。存储不足先下载备份。核对交付文件时以诊断单的完整工程编号和修订为准。

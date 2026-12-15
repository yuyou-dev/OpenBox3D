---
name: finishes
description: "Use OpenBox3D to choose stock, paper, coatings and local finishes, manage material revisions and inspect coverage in 3D. 查询真实材质参数、处理关联工艺与微距验纹。"
---

# 材质、关联工艺与观察

Follow [workspace](../workspace/SKILL.md) to target the right project and revision. Inspect the actual material, its coverage and saved draft separately. Keep visual settings distinct from manufacturing specifications.

## 作用范围

1. `box3d_capabilities({domain:"materials",category})` 读取单位、范围、消费者和局部限制。`box3d_materials({operation:"list"})` 查真实来源。用 `get` 读取确切 `id/revision`，按返回值带上 `provider/digest`。`box3d_project` 核对图层与面板，`box3d_inspect` 核对实际参数和预览显隐。
2. 结构基材及厚度影响几何。纸张、覆膜和复合表面用 `target.scope:"surface"`。工程默认工艺用 `finish-default`。目标图层用 `{scope:"layers",layerIds:[…]}`。附件仅在契约与结构支持时使用 `accessory`。观察环境和灯光单独对待。
3. `box3d_prepare({action:"edit",bindingId,id,revision,materials:[…]})`。选库定义传 `presetId/presetRevision`，有来源和摘要时带 `presetProvider/presetDigest`，以预检复制实际快照。`parameters` 只覆盖需改的内容。已有局部参数不会被工程默认更新直接覆盖。
4. 需要替换图层本身的工艺用 `mode:"replace"`。保留原稿另加工艺用 `mode:"overlay"`，目标选源图层，重复调用复用同类关联版。一个标题可有金箔并叠加 `category:"emboss",direction:"up"`。核对 `finishLink.sourceLayerId`、覆盖和实际分版。文字直接复用轮廓，带宽高的图片或矩形可用 `coverageImage` 独立遮罩。需要独立移动先 `unlinkFinishLayerIds`。删除原稿会清除跟随版，预检时检查完整删除集合。
5. 工艺覆盖与灰度高度分开。透明轮廓用 `maskMode:"alpha"`。`luminance-alpha` 会再乘亮度，深色图案要特别核对。图片压纹可用 `embHeightSource3d:"luminance"` 做黑零白满的灰度高度。新图优先查毫米高度场的深度、边宽、剖面、柔边和方向。细线可能达不到平顶，旧模型倍率不能直接换算成毫米。多个压纹按层次覆盖。
6. 改镭射先调其本身强度、金属感和粗糙度。不要误加烫银。`previewEffects` 只控制观察，`opacity` 则会改变覆盖。查看 `summary.updatedLayers`、`actualAddedLayerIds`、`removedLayers`、`processChanges` 和 `materialChanges`，确认 `print.plates`。应用后查页面回执并读回同一修订。
7. 维护自定义库时，用 `box3d_save_material` 保存，更新带库条目的数值 `revision`，冲突重读。内置材质先另存。仅在用户要求删除条目时使用 `box3d_delete_material`。此类操作影响同库用户，已保存工程仍保留既有快照。

## 实际验纹与拍摄

- 查 `box3d_capabilities({domain:"inspection"})`。绑定页保持在线。`box3d_render_material({operation:"start",bindingId,projectId,revision})` 后，用同工具 `{operation:"get",commandId}` 查询返回的 `command.commandId`。完成后实际查看正反面、斜角、顶视、刀版、掠射光、近景、覆盖和高度图。命令失败要说明，不能用数值代替看图。
- 指定 `focus:{layerId,spanMm:24}` 或 `focus:{panelId,u,v,spanMm:20}` 看 `detail` 和 `detailRaking`。金箔看 `foil`，银箔看 `silver`，亮面看 `gloss`，击凸和击凹看 `emboss-up` 与 `emboss-down`。核对工艺版和实际可见范围。近景不足时回到工作台放大。`fold` 控制折叠，支持开合的双件结构在 `fold:100` 时用 `opening` 比较合拢和移开。
- 查 `box3d_capabilities({domain:"preview"})` 后试 `scenePresetId`、`lighting` 和 `background`。`areas` 为毫米矩形光，程序化灯箱可用能量为零的黑卡。数组整体替换。仅在需要持久化时通过设计计划保存。若本机已具备兼容的 Blender，可在同一焦点追加 `render:"cycles"` 对照 `detailCycles` 及实际诊断。默认 WebGL 即可查稿，不擅自下载安装渲染器。
- 工程参数、观察效果、交付通道和工艺实样分别说明。毫米高度场与表面效果不能代替模具参数、纸样、光泽度实测或正式签样。

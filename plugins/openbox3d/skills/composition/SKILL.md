---
name: composition
description: "Use OpenBox3D for cross-panel packaging concepts, reference geometry, asset import and editable artwork. 在真实白模基础上组织整盒视觉、拆分素材与多面映射。"
---

# 从结构到可编辑图稿

Start with [workspace](../workspace/SKILL.md). Keep the user's original identity assets and editable copy. Generate or share imagery only when authorized. If the host has no such capability, use supplied assets, editable type and mathematical patterns, or identify the missing material.

1. 区分局部改稿和整体视觉设计。换文字或既有贴图走局部更新。几何、点列和参数纹样可直接设计。整盒概念先读 `box3d_image_guide`，整理受众、品牌、读序、比例、原文、Logo 规范、参考图权限、必备元素、跨面关系、工艺与材料。明确哪些素材可供当前宿主处理。
2. 在已保存的正确盒型上绑定工作台。调用 `box3d_creative({operation:"start",bindingId,projectId,revision,brief,mode:"automatic"})`。用户明确要求先审概念才用 `mode:"review-concept"`。用 `{operation:"get",runId}` 检查命令和 `run.references`。失联后先核对当前修订，重绑并 `resume(runId,bindingId)`。修订变化先重审任务。避免重复新建工程。
3. 查看工作台从真实折叠几何生成的白模与 `run.references.layout`。保持开窗、折线、部件、比例和开合关系。若用户已授权且宿主可生成图像，以真实白模和允许使用的风格素材为参考设计整体概念。尊重本次会话的素材外发限制。工具不会提供云端凭据，也不自动调用付费服务。无法生成时说明缺口，继续处理已授权素材或转入本地原生图层流程。
4. `box3d_import_image({path})` 只读用户指定或本次授权生成的本机素材。静态 PNG、JPEG、WebP，最大 12 MiB、1600 万像素，先规范旋转方向。核对 `evidence` 的摘要、像素和透明度。用 `box3d_creative({operation:"concept",runId,image:layerImage,rationale})` 登记整体参考。自动模式按授权继续，先审模式须用户明确选择后才 `approve(runId,conceptId)`。概念采用不等于制造签样。
5. 根据真实面板和孔位拆成跨面主图、独立装饰、艺术字和工艺遮罩。透视效果图不能直接裁成生产用贴图。Logo 用原文件，文字保持独立可编辑。`asset` 操作传 `runId/name/role/layerImage/placements`。`role` 选 `artwork`、`artistic-type`、`foil-mask` 或 `uv-mask`。每个位置给 `panelId` 和毫米 `x/y/w/h`，可附 `rot` 与归一化 `crop:[左,上,宽,高]`。核对孔位、糊缝、读向、遮挡和跨折线的拼接。
6. 需要透明底时导入指定 `requireAlpha:true`，实际看边缘。棋盘格图片不能代表透明度。明确的纯黑底白图遮罩可用 `mode:"white-on-black-mask"` 并传十六进制油墨 `color`，按亮度生成 alpha。禁止把普通彩色图、阴影或彩色金属纹理误作遮罩。独立击凸、镭射和关联版按 [finishes](../finishes/SKILL.md) 继续。
7. `box3d_creative({operation:"compose",runId,layers,updates,remove})` 产生本工程的编辑计划。用 `layers` 添加精确前景文字。只有授权替换的旧图层才传 `updates/remove`。长时间处理后重新核对绑定与修订，再按工作台步骤审查摘要，用 `box3d_apply` 应用并查页面回执。源修订已变时保留素材并重新审阅。
8. 逐项对照原要求、概念和真正保存的图层。先看平面稿读序、原文、Logo、DPI 和跨面拼缝，再看实际 3D、材料反射和近景遮罩。说明素材来历、原稿与概念差异、未审部分及交付物。不得把模型猜测、工具调用成功、概念图或未经查看的截图当成视觉验收。

# OpenBox3D v1.0.0-rc.20 · 2026-12-28

## 精装盒继续暂停新建，修正标准天地盖内翻预览

**17 款精装盒均已下线，其他 16 个家族的 92 款仍可新建。** 卡纸折叠天地盖、卡纸抽屉盒和瓦楞箱不在本次暂停范围内。历史精装工程只供校对，未经结构审核和工厂签样，标有 `DRAFT_UNVERIFIED` 的文件不可直接投产。

- **修复旧稿的内翻预览。** 标准灰板裱纸天地盖的分面旧稿此前固定显示 1.5 mm 内翻。现在结构和三维视图共用展开包边，分别标明上盖和底盒的预计内翻。可在「结构 → 结构细节」调整包边。
- **核对测量起点。** 展开包边包含板厚。以 2 mm 灰板为例，内深足够时，展开 18 mm 对应内翻 16 mm，展开 20 mm 对应内翻 18 mm。余量超出内深时预览会提示，毛坯不会自动裁短。纸厚、胶层、折弯和套合公差仍待打样。
- **核对画稿。** 旧稿只延展板边颜色。请用“转为整纸校对副本”检查跨边图案。盖、底各用一张外裱纸，内贴和内托独立选择。俯视盖顶时正面位于下方。手动旋转过 180° 的图层默认保留角度，请逐层复核。
- **更新。** 在线版保存工程后刷新。本机用户请先备份工程，应用和随附插件同时更新到 `1.0.0-rc.20` 后重启。共享核心为 `1.0.0-rc.31`。

[在线使用](https://yuyou-dev.github.io/OpenBox3D/?lang=zh) · [交付核对](https://github.com/yuyou-dev/OpenBox3D/blob/v1.0.0-rc.20/docs/delivery.md) · [问题 #8](https://github.com/yuyou-dev/OpenBox3D/issues/8) · [上一版完整说明](https://github.com/yuyou-dev/OpenBox3D/releases/tag/v1.0.0-rc.19)

## Rigid boxes remain on hold. Lid and base proofs now share one wrap measurement.

All 17 rigid structures remain unavailable for new projects and template changes. **92 other structures in 16 families remain selectable**, including folding lid-and-base cartons, paperboard drawers and corrugated boxes. Existing rigid projects are for review only. Keep `DRAFT_UNVERIFIED` files out of production pending structural sign-off and factory sample approval.

- **Legacy previews** previously showed a fixed 1.5 mm inner return on standard wrapped rigid lid-and-base boxes. The structure and 3D views now use the same flat allowance and show separate estimates for the lid and base.
- **Measurements** include the board edge. With 2 mm board and sufficient wall depth, 18 mm and 20 mm flat allowances yield 16 mm and 18 mm returns. A warning appears when the preview reaches the inner wall limit. Sheet sizes stay unchanged by this limit. Check paper, glue, bend and fit on a physical sample.
- **Artwork** on legacy board panels extends edge colours only. Save a separate wrap proof to inspect graphics across folds. The lid and base each use one outer sheet. Liners and the insert are optional. The lid front sits below the top in the flat view. Check any manual 180° rotations retained from earlier work.
- **Update** by saving your project and reloading Live. For local use, back up projects, update both the app and bundled plugin to `1.0.0-rc.20`, then restart. Shared core version is `1.0.0-rc.31`.

[Try Live](https://yuyou-dev.github.io/OpenBox3D/?lang=en) · [Delivery checklist](https://github.com/yuyou-dev/OpenBox3D/blob/v1.0.0-rc.20/docs/delivery.md) · [Issue #8](https://github.com/yuyou-dev/OpenBox3D/issues/8) · [Previous release](https://github.com/yuyou-dev/OpenBox3D/releases/tag/v1.0.0-rc.19)

---

# OpenBox3D v1.0.0-rc.19 · 2026-12-28

## 精装盒暂停新建，保留旧工程校对

17 款灰板裱纸精装盒尚缺结构审核和工厂签样。本版已暂停这些款式的新建、换型、推荐和生产放行。助手和模板直达链接遵循同一限制。**其余 16 个家族的 92 款盒型仍可新建**，包括卡纸折叠天地盖、卡纸抽屉盒、飞机盒和瓦楞箱。

- **已有工程**仍可打开校对。历史标准灰板裱纸天地盖可选择“转为整纸校对副本”，保留原件。盒盖和底盒各用一张外裱纸，灰板分件单独查看。其他精装款的灰板分件图不能用作面纸刀模。
- **正面读向**已校正。俯视盒盖展开图，正面位于顶面下方。曾手工旋转 180° 的图层会保留原角度，请在副本逐层复核，并在三维视图确认文字和盖裙遮挡。
- **输出修正**包括补齐矩形槽口缺失的短边，按工艺配方分别输出校对版，以及用直径和单半托深标注半圆双瓣盒。精装校对文件标有 `DRAFT_UNVERIFIED`，不可直接投产。
- **更新方式** · 在线版保存工程后刷新页面。本机版请先备份工程，更新应用及随附插件至同一版本后重启。恢复具体精装款式前，需核对工厂刀模、材料和工艺，并完成白样和彩样签核。

[在线使用](https://yuyou-dev.github.io/OpenBox3D/?lang=zh) · [交付核对](https://github.com/yuyou-dev/OpenBox3D/blob/v1.0.0-rc.19/docs/delivery.md) · [本机更新](https://github.com/yuyou-dev/OpenBox3D/blob/v1.0.0-rc.19/docs/agent/zh-CN.md)

## Rigid boxes on hold, existing projects available for review

All 17 wrapped rigid boxes are on hold pending structural review and factory sample approval. The workbench and assistant block new designs, template changes, recommendations and production approval for these structures. Direct template links follow the same rule. **92 structures in 16 families remain selectable**, including folding lid-and-base cartons, paperboard drawers, mailers and corrugated boxes.

- **Existing projects** still open for review. For the standard rigid lid-and-base box, save a separate proof copy with one outer wrap for the lid and another for the base. The original remains intact. Board parts are separate from printed wraps.
- **Artwork orientation** now places the lid front below the top panel in the flat view. Check layers that you previously rotated by 180°. The copy preserves these rotations by default. Inspect the folded lettering and lid overlap in 3D.
- **Proofs** now close rectangular slot cuts, separate finishes by recipe and label the semicircular box by diameter and single-tray depth. Rigid proofs marked `DRAFT_UNVERIFIED` must stay out of production.
- **To update**, save your work and reload Live. For a local installation, back up projects, update the app and bundled plugin together, then restart.

[Try Live](https://yuyou-dev.github.io/OpenBox3D/?lang=en) · [Delivery checklist](https://github.com/yuyou-dev/OpenBox3D/blob/v1.0.0-rc.19/docs/delivery.md) · [Local installation](https://github.com/yuyou-dev/OpenBox3D/blob/v1.0.0-rc.19/INSTALL.md)

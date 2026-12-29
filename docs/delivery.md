# Checking an export · 核对交付

Choose a project, inspect the structure in mm and save a revision before exporting. Check the output policy of the actual structure. Download the project as a portable copy before moving to a different library.

1. Open the report and check effective image resolution after cropping, bleed, folds, holes, seams and finishing warnings.
2. Reopen the PDF. Check scale, page boxes, paths, stroke colors and artwork. With a DXF reader, check the units, layer names and open or duplicated segments.
3. Compare each process plate to its source layers and independent masks. Check opacity, unprinted and glue areas. Keep linked finishes and visible ink distinct.
4. Compare the flat layout and folded views. Inspect text orientation, adjacent faces, caps and openings. A render cannot certify manufacturing.

## 从工程到审阅

保存修订，核对实际盒型的输出范围。跨库迁移前请先下载内嵌图片的便携工程。

- 对照报告复核有效分辨率、出血、安全距离、孔位、糊口和工艺警告。
- 用独立阅读器回读 PDF 的页面框、真实尺寸、刀线和压痕。DXF 另查毫米单位、图层、轮廓闭合与重复线段。
- 逐件对照源图层和独立遮罩，检查透明度、留白、糊口与工艺覆盖。关联工艺版和可见印刷分别检查。
- 对照展开和成盒的文字朝向、跨面关系、封盖和开孔。屏幕材质、出血提示和参考输出不能代替打样、印厂复核或签样。

## Rigid box proofs · 精装盒审稿

The [standard lid and base](rlb-review.md), [drawer and magnetic book box](rigid-case-review.md) support L1 design proofs. The other 14 rigid structures, including the two custom models, remain unavailable for new projects. All 17 are blocked from press delivery. No structural sign-off or approved physical sample is on file. This restriction does not cover folding paperboard lid-and-base or drawer cartons.

For a drawer, check the sleeve and tray separately, especially both open ends and the sliding clearance. For a magnetic book box, check the continuous case wrap, inner lining and separate tray wrap. Magnetic circles indicate placement only. Keep them out of the cutting and colour plates. For both designs, start a new project to use these profiles. Preserve old layouts and check each manual rotation before transferring artwork.

In a legacy standard rigid lid-and-base project, use **转为整纸校对副本** to save a separate proof. The lid and base each have one outer sheet. Liners and a three-compartment insert are optional. Old separate board views show board parts. They do not define printed wrap cuts. Never manufacture from the rectangular proof sheets or use their registration guides as crease lines.

For standard rigid lid-and-base proofs, the flat allowance includes the board edge. The estimated return subtracts board thickness and stops at the inner depth of each part. Legacy sheets retain their original allowance. New RLB projects reject a return deeper than the inside wall. Verify all allowances with the factory.

- [灰板裱纸天地盖](rlb-review.md)、[精装抽屉与书型磁吸](rigid-case-review.md)仅开放 L1 设计审稿。其余 14 款精装继续暂停新建。所有精装禁止投产。标准天地盖新建稿有 45° 让角、12.7 mm 搭口和独立纸件轮廓，定位线不能制刀。
- 抽屉分套筒纸、内抽纸，复核双端包口和裱后净空。书型分书壳外纸、里纸和底托纸。磁位只作定位，不可制刀或印刷。两款均须新建整纸工程，保留旧稿，逐层核对旋转和跨棱。未计入的纸胶厚度及选装内贴、内托都需要实测。
- 标准灰板天地盖的展开包边含板厚。旧分面稿和整纸副本都从盒口内侧起算预计内翻。展开量减板厚后以各自内深为限。超出内深时旧稿提示复核，保留毛坯尺寸。新建 L1 会拒绝该组合。旧分面稿只延展边色，不能据此判断连续图案。纸厚、胶层及折弯另行实测。
- 保留原工程。历史标准天地盖可另存整纸校对副本。用不对称文字、箭头和跨棱图案核对四侧读向。顶面下方是盖正面，仰视外底时底盒正面在上方。手动补偿过 180° 的旧图层应逐一核对，默认保留旋转。选择具体成盒面位后，手动移动、改字号和再次对齐仍按该面的阅读方向处理。
- 在 L1 新稿或校对副本选择需要的内贴和内托。盖裙会遮住部分底盒侧墙。独立面纸 PDF 是无 ICC 的 DeviceCMYK 校对稿，图稿不含刀线和压痕。设置出血页框后仍须检查实际底色和透明图，另核工艺版及开料参考。文件标为 `DRAFT_UNVERIFIED`，未提供 PDF/X 或印厂合格证明。
- 纸件工艺按工程中的配方编号拆版，PDF、转曲烫金 SVG 和清单按编号对应。没有可导出的工艺层时停用工艺导出，纸件内无可见覆盖时报告失败。
- 半圆双瓣盒只按直径和单半托深标注。评审 PDF、DXF 文件名及陈列区分灰板 `board` 与含裱纸成品 `wrapped`。旧工程未设口径时沿用灰板尺寸，忽略兼容字段 `W`。陈列 `dimensionsMm` 的两项按 `dimensionAxes` 标明顺序。
- 交付诊断里的 `exportAllowed` 仅代表草案可导出。精装结构的 `outputPolicy` 明确标记 `proofOnly=true` 和 `productionAllowed=false`。灰板尺寸参考 DXF 的文件名和注释同时标明 `DRAFT_UNVERIFIED`，CAD 另存可能丢弃注释。
- 申请 L2 生产放行前，须核定 1∶1 刀模、材料与厚度、纸纹、纸胶补偿、翻边、转角、搭口、间隙、色彩条件、套准及各款专用部件。结构工程师审核后，按实物白样和生产条件彩样签核，记录版本、日期、签署人及适用参数范围。超出范围重新核验。
- 核对依据包括[平版胶印过程控制](https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=AEAFDC245CD08594D310AD51743E4CE8)、[纸质印刷品平压平模切过程控制](https://std.samr.gov.cn/hb/search/stdHBDetailed?id=1E1EE6C9F39BA191E06397BE0A0A7C63)、[包装 PDF 加工步骤](https://www.iso.org/standard/90532.html)与[供应商精装盒排稿实例](https://packmojo.com/help/rigid-box-dieline-design-guide/)。具体工厂的刀模、补偿、工艺验收和签样记录另行确认。

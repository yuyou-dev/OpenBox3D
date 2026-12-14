# Box types and controls · 盒型与操作

[Workbench](../README.md) · [中文首页](zh-CN/README.md) · [Source catalog](../app/src/dieline/templates.js) · [Export limits](delivery.md)

## Eight editable structures

**New box** searches by name or ID. The structure fields use millimetres. For ordinary cartons enter inside dimensions. For the sleeve enter the dimensions of the insert. An outside measurement includes thickness and allowances. Always confirm fit with a physical sample.

| ID | Style · 盒型 | Check before sharing · 核对重点 |
| --- | --- | --- |
| `ste` | Straight tuck · 直插盒 | Both end flaps on the same side. Check top orientation and glue allowance. 上下插口同侧，核对顶盖方向和糊口。 |
| `rte` | Reverse tuck · 反插盒 | Opposing end flaps. Inspect the bottom separately. 上下插口异侧，单独核对底面。 |
| `sleeve` | Open sleeve · 套筒 | Two open ends. Match the insert, top orientation and band crossing. 两端开口，核对内件、顶面朝向与跨面拼接。 |
| `drawer` | Drawer · 抽屉盒 | Sleeve and tray on one sheet. Compare closed, halfway and open positions with framing locked. 内外件同版，锁定取景后查看闭合、半开和全开。 |
| `lidbase` | Lid & base · 天地盖 | Two parts on one sheet. Inspect lid clearance. 上下盖同版，核对套合间隙。 |
| `mailer` | Mailer · 飞机盒 | Check flap overlaps and board caliper. 核对锁舌、翻边与板厚。 |
| `cyl` | Cylinder · 圆柱盒 | Enter diameter and height. The folded approximation has 24 facets. 核对直径、高度、接缝和端盖。成型预览按 24 棱近似。 |
| `hex` | Hexagon · 六边形盒 | Enter edge length and height. Check all six faces and end caps. 输入边长与高度，检查六个面和端盖。 |

The template count describes supported designs. Neither folding nor the three regression sizes per template certify production. Manual **Edit cut lines** offsets adjust output lines only. Folding and artwork still follow the base geometry. Changing templates resets manual line edits and remaps panel-bound layers. Check the new arrangement or undo.

**Board** controls thickness and suggested bleed. **Surface** paper, film and the studio control the look of the preview. The actual finish assignment lives in **Artwork**. Hiding a preview effect keeps the corresponding plate. Hide or remove the artwork layer to change delivery. Choose the source to edit linked text. Check the plate list before and after detaching or removing a finish.

Use **3D** to inspect the result. **Front**, **Side**, **Back**, **Top** and **Iso** stop the automatic turn and align the model. In **Artwork**, with the layer selected and the cursor outside a field, the arrow keys move it by 1 mm or by 5 mm with Shift. Ctrl or Cmd with Z undoes, Shift with the same shortcut redoes, and Ctrl or Cmd with D duplicates. Escape closes a panel, exits review or clears the selection. Input fields keep their own editing shortcuts.

All eight share the review formats. A finish PDF appears for a visible finish in use. Watch for missing images, raster limits and diagnostics. See [the delivery guide](delivery.md) and [how to add a box type](../.github/CONTRIBUTING.md).

## 中文操作要点

点**新建纸盒**，按名称或 ID 搜索。普通盒填内尺寸，套筒填内件尺寸，单位均为毫米。外尺寸还受基材和余量影响。**结构基材**决定厚度与建议出血，三维中的纸张、覆膜和影棚设置用于观察。实际分版以**图稿**中的工艺层为准。关闭预览效果会保留分版，需要变更交付时请核对图层显隐或移除对应工艺。关联文字要从源层修改。

**编辑刀线**的偏移只改变输出线条，图稿和折叠仍按原几何处理。换型会重排绑定图层并重置手调刀线，可撤销。三维预设视角会停下转台并回正盒子。图稿模式选中可编辑图层后，在输入框外用方向键移动 1 mm，按住 Shift 移动 5 mm。Ctrl 或 Cmd 配合 Z 撤销，加 Shift 重做，配合 D 复制。Esc 用来收起面板、退出审稿或取消选中。

八款都支持评审交付，实际工艺版按当前可见图层生成。请查看[交付限制](delivery.md)与[新增盒型说明](../.github/CONTRIBUTING.md)。款式数和回归尺寸均不代表量产核型结果，上机前需要实样验证。

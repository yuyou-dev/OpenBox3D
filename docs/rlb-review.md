# Rigid lid and base · 直拼灰板天地盖

**RLB 1.3.0 · L1 design and review only · 禁止投产**

Choose Rigid boxes or search for RLB. This profile models two butt-jointed five-piece shells, one continuous wrap per shell and optional inside liners and a three-compartment insert. A face on a wrap controls artwork placement. The wrap outline clips the artwork. Check the outside lettering on the closed box and the interior lettering with the lid turned over.

1. Create the default design, enable both liners and leave the insert off. In Artwork, add the orientation proof on the empty sheets. Inspect the front stripes on the closed box, the upright arrows on all sides, and both liners. Enable the insert and check that it covers the base liner. Save, reopen and export all proof types from a single revision.
2. The default inside dimensions are 200 × 150 × 80 mm with a 35 mm lid wall. The 2 mm board gives a 204 × 154 × 82 mm base exterior. A 3 mm total allowance gives a 207 × 157 mm lid opening. The 18 mm flat allowance includes the board edge, leaving a 16 mm inside turn. Check a 321 × 271 mm lid wrap, a 404 × 354 mm base wrap and 3 mm bleed per side. Liner and insert dimensions are estimates.
3. Run the commands at the end of this page from `app/` after installing project dependencies at the repository root. The reference check needs the eight original PDFs linked below. The output check takes proof ZIPs or a folder for one revision. It independently reads CMYK images, arrows, bleed samples, SVG outlines, DXF rectangles, RGB warnings and delivery flags. Do not use arbitrary artwork as the calibration card.
4. Supplier dimensions, finishing allowances and published reference designs are examples. Digital coordinate tolerances only test file fidelity. No physical sample, factory die, press profile, adhesive compensation or structural sign-off is supplied. None of these files authorizes tooling or printing.

## 中文复核记录

本次公开资料复核日期为 2026-12-28。**只用于 L1 设计、审稿和打样沟通。** 本页仅覆盖直拼灰板标准天地盖。[精装抽屉与书型磁吸](rigid-case-review.md)各有独立的审稿依据。所有精装均未取得 L2 工程与签样证据。没有印厂刀模、纸胶补偿和签样时，不得据此安排备料、制刀、制版或印刷。

## 先选对工法

- 底盒、上盖各有一整块底板、两块通长墙和两块被夹在中间的端墙。墙站在底板上。结构页检查十块灰板。图稿页只在两张连续外裱纸和可选内贴上排版。可选三格内托另有七块板。
- 展开时盖正面在顶面下方，底盒正面在外底上方。盖的正、背、左、右文字顺时针转角为 0°、180°、90°、−90°。底盒为 0°、180°、−90°、90°。按成品面落字时系统处理角度，无需反转原图。上盖翻放后，外墙跟着翻转。合盖时核对外墙，开盖时核对内贴。[PackMojo 的方向示例](https://packmojo.com/help/rigid-box-dieline-design-guide/)提供参照。
- 前后墙的角搭口先包到左右墙，左右面纸在上。上盖与底盒各有四个 12.7 mm 搭口、四处 45° 让角，返口两端各让一板厚。纸件为一个闭合多边形，内部分区仅供定位。三维显示外层纹理与包口、内翻，隐藏在端墙下的搭口不采样到外表面。搭口叠厚、折弯应力、胶位与接缝外观需要白样。[JetDieline 包纸示例](https://www.jetdieline.com/en-CA/templates/lid-and-base-box-base-wrap/index.html)及[日方贴盒说明](https://packsm.jp/rigidbox-design-temp/)用于交叉核对贴合顺序与风险。
- 旧分面和矩形稿沿用保存坐标。分面旧稿可另存矩形整纸副本。不要仅修改版本标志把旧文件当作本款。新建 L1 并逐层对位后再审稿。

## 名义尺寸和来源

全部按毫米。L、W、H 为底盒的灰板内宽、内深、墙高。t 为灰板厚，g 为套合总间隙，h 为盖内墙高，a 为平摊包边。先求底盒外形 (L + 2t, W + 2t, H + t)，再求盖内空 (L + 2t + g, W + 2t + g, h)。单侧间隙 g/2。合盖外露侧墙为 H + t − h。未计裱纸、内衬、胶层与设备偏差。

每个壳体用自己的内宽 l、内深 w、墙高 d。底板 (l + 2t) × (w + 2t)，通长墙 (l + 2t) × d 两块，端墙 w × d 两块。面纸中央面同底板，四周各展开 d + t + a。包边先越过厚度 t，内翻余量 a − t。出血另计。软件中的表面和内贴微量偏移只用于防止同面闪烁。

| 依据与适用范围 | 外部基准 | 软件值 | 数字偏差与结论 |
| --- | --- | --- | --- |
| [Selwera 五片直拼](https://www.selwera.com/resources/rigid-box-board-calculator)，300 × 215 × 65，t=2.5 | 305 × 220 一块，305 × 65 两块，215 × 65 两块 | 五块同值，面积合计 134700 mm² | 五块各轴 0，符合该直拼案例 |
| [1Packify 天地盖算例](https://1packify.com/tools/rigid-box-cutting-calculator)，200 × 150 × 80，t=2，h=35，g=3，a=18 | 底纸 404 × 354，盖纸 321 × 271 | 404 × 354，321 × 271 | 各轴 0，符合默认包纸尺寸 |
| 同一算例的 V 槽展开外框 | 底 368 × 318，盖 285 × 235 | 纸张去掉两侧包边后同值 | 各轴 0，仅比外框。直拼板件不使用 V 槽加工 |
| [TruePack 8 × 6 × 3 in 原始 PDF](https://www.truepackglobal.com/templates/rigid-box/truepack-rigid-box-lid-base-8x6x3in.pdf)，内空 203.2 × 152.4 × 76.2 | 底壳 207.2 × 156.4 × 78.2，盖壳 212.8 × 162 × 80.2 | 两壳均同标注 | 对文字标注 0，对矢量坐标最大 0.000212 |
| 同文件两轴总间隙，按盖外宽深减两层板厚再减底盒外宽深 | 1.599783，1.599994 | 1.6，1.6 | +0.000217，+0.000006 |
| 同文件底纸实测 | 399.599856 × 348.800208 | 399.6 × 348.8 | +0.000144，−0.000208 |
| 同文件盖纸实测 | 409.199997 × 358.399997 | 409.2 × 358.4 | 两轴均 +0.000003 |
| 同文件盖纸的盒口、净内翻、角搭口 | 1.999897，16.000236，12.7 | 2，16，12.7 | +0.000103，−0.000236，0 |
| 同文件红色出血轮廓 | 0.125 in = 3.175 | 新建默认 3 | −0.175，明确不等同，不沿用该厂出血设置 |

[TruePack 尺寸样例库](https://www.truepackglobal.com/templates/rigid-box)提供初步设计数据，厂家要求另行工程确认。1 in = 25.4 mm。四个全盖样例共用 t=2、g=1.6、a=18、h=H+t。四组校对纸张外框如下。每张把实际矢量坐标变换到毫米并移到本纸左上角，再逐条匹配 36 个轮廓段和 16 个定位段，分别计 288 和 128 段，允许反向与不同起点，不允许缩放。

| 内空英寸 | 底纸计算 | 盖纸计算 | 全部端点最大距离 |
| --- | --- | --- | --- |
| 6 × 6 × 3 | 348.8 × 348.8 | 358.4 × 358.4 | 0.000355 mm 以内 |
| 8 × 6 × 3 | 399.6 × 348.8 | 409.2 × 358.4 | 0.000355 mm 以内 |
| 10 × 8 × 4 | 501.2 × 450.4 | 510.8 × 460 | 0.000355 mm 以内 |
| 12 × 10 × 4 | 552 × 501.2 | 561.6 × 510.8 | 0.000355 mm 以内 |

**容差口径**　文字标注按发布精度直接比值。原始 PDF 坐标保留至 0.001 pt，换算约 0.000353 mm。两点相减、坐标变换与双轴距离累计采用 0.001 mm 数字比对限。自有 PDF 页框保留 0.01 pt，差值按 0.005 mm 检查。校样条边缘按一个输出像素核对。以上门槛只用于文件复算。实物加工公差尚无签核值。

## 不可互换的工厂案例

岩嵜紙器 16 CHOCO トリュフ 的双页原稿依次为盖、底，单位 mm。原始文件路径标为 2016/01，版本取文件摘要。以 [6 粒](https://total-package.jp/wp-content/uploads/2016/01/f4d5a72951c482eee2833ad625738523.pdf)量出规律，再对 [2 粒](https://total-package.jp/wp-content/uploads/2016/01/8a21e8cec4a95622abe325ff91b48cea.pdf)、[4 粒](https://total-package.jp/wp-content/uploads/2016/01/21a0214499e11082fea5ecab464842b6.pdf)、[8 粒](https://total-package.jp/wp-content/uploads/2016/01/571995370ef09f7fea277ffab690f195.pdf)留出复核。以原图中央成品面为基准，盖墙 24，底墙 33。盖纸在外墙后横向、纵向各留 14、13.5，底纸各留 29、28.5。下表为中央面到纸外框的复算。

| 数量 | 盖 | 底 |
| --- | --- | --- |
| 2 | 82 × 44 → 158 × 119 | 78 × 40 → 202 × 163 |
| 4 | 82 × 82 → 158 × 157 | 78 × 78 → 202 × 201 |
| 6 | 122 × 82 → 198 × 157 | 118 × 78 → 242 × 201 |
| 8 | 160 × 82 → 236 × 157 | 156 × 78 → 280 × 201 |

该组每张轮廓 28 段，角型与横纵留量不同。按这一组自身的规律，留出稿角部端点误差小于 0.0003 mm。该工厂的工法不属于 RLB，不能套用本软件的 12.7 mm 搭口和等距留量，也不能把这些中央成品面当作盒内净空。

## 规范、厂家参数与工程假设

- [GB/T 451.3—2026](https://std.samr.gov.cn/gb/search/gbDetailed?id=52AF72FB01ED403AE06397BE0A0AD6A8)用于纸板厚度测定。[CY/T 59—2024](https://std.samr.gov.cn/hb/search/stdHBDetailed?id=1E1EE6C9F39BA191E06397BE0A0A7C63)覆盖平压平模切工艺与检验。[CY/T 61—2024](https://std.samr.gov.cn/hb/search/stdHBDetailed?id=1E1EE6C9F39DA191E06397BE0A0A7C63)涉及折叠纸盒工艺控制，不能据此推定硬盒套合间隙。
- [GB/T 17934.2—2021](https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=AEAFDC245CD08594D310AD51743E4CE8)用于平版胶印过程控制。[ISO 19593-1:2026](https://www.iso.org/standard/90532.html)涉及 PDF 加工步骤。这里只采用官方公开的适用范围，不宣称通过逐条标准认证、PDF/X 检验或印厂 RIP 验证。输出不含印厂 ICC、生产刀线或生产工艺放行。
- [Ludo Fact USA 制稿手册第 12–13 页](https://ludofactusa.com/wp-content/uploads/2025/09/Ludo_Fact_USA-file_prep_manual_forweb.pdf#page=12)和 [Boda Games](https://www.bodagames.com/resources/artwork-guidelines-online/boxes/)提供包装稿参考。采用独立纸件、3 mm 默认出血以及 5 mm 重要内容避让提示。5 mm 为设计建议，靠近棱线、返口及角位仍需目检。1Packify 建议的机包 15–18、手包 18–20 用于限制本款展开包边。
- **软件选定范围**　内宽 60–305、内深 50–254、内高 20–102，板厚 1.5–3，盖墙高至少 18 且不超过 H+t。内翻不得超过内墙。套合总间隙只取 1.6 或 3。新建采用 1Packify 的名义尺寸、Selwera 的直拼逻辑与 TruePack 的角型。三者组合及区间内插属于设计推导，没有单厂整套背书。
- **推定件**　内贴每边收进 1，三格内托单边净隙 1、板厚 2.5、总高 35、两段净格分配 58% 和 55% 都是可改的示例。默认不开启。装托后底内贴会被遮挡。软件按净高和格宽排除明显干涉，未验证胶厚、摩擦、握持、运输或承载。
- **许可**　供应商网页以查阅日期为版次，PDF 按脚本内 SHA-256 固定。公开阅读、下载模板不等于开源许可。仅记录尺寸事实和独立测量，未随产品分发第三方图稿、刀模、代码或标准正文。复核原文件请按来源条款取得。[packbox](https://github.com/sbarrak/packbox) 是 MIT 项目，其简化厚度假设不适合本款套合核算，未采用其算法。

## 复核步骤

1. 新建「精装礼盒 → 灰板裱纸天地盖」。核对默认值和灰板开料，打开两张内贴，暂不选内托。在空白图稿点「插入跨边读向校样」。校样是可编辑图层，应单独建工程，不能带入实际设计。
2. 在审稿页看两张面纸、正背左右、顶底、内侧和近景。上盖顶面标 A1，底盒底面标 B2，宽窄色带中心分别在两壳中线左侧 71.4 和 59.16 mm。正面合盖时应对齐。内贴橙条在左，箭头朝上。检查后打开三格内托、撤销、重做、保存、重开。再次检查内贴遮挡。换参数验证时请另建项目，已有外露区文字会阻止完全遮挡的变更。
3. 同一修订分别导出裱纸校对稿、灰板尺寸参考 DXF、RGB 评审稿。保留随附诊断。脚本按固定校样检查 4 份纸件 PDF、4 份 SVG、清单、17 个 DXF 矩形、RGB 评审与诊断。校样 CMYK 由屏幕色近似转换，仅用于检查位置和覆盖。720 次采样只覆盖指定轮廓附近，不能证明任意客户稿都满出血。
4. 完成项目根目录的 npm ci 后，以下命令从 `app/` 目录执行。复核原始样例时，把上文四张日方 PDF 分别保存为 `jp2.pdf`、`jp4.pdf`、`jp6.pdf`、`jp8.pdf`。从 TruePack 的 lid & base 模板库取四份 PDF，分别保存为 `true-6x6x3.pdf`、`true.pdf`、`true-10x8x4.pdf`、`true-12x10x4.pdf`。摘要异常须先审查文件变更。导出验证脚本独立读取文件，接受目录或 ZIP，使用 `--render` 时另需 Poppler 的 `pdftoppm`。

```sh
node --test tests/rigid-review-level.test.mjs
python3 -m venv tmp/rlb-tools
tmp/rlb-tools/bin/python -m pip install pypdf==7.4.2 ezdxf==1.4.5
tmp/rlb-tools/bin/python scripts/check-rlb-reference.py tmp/rlb-sources
tmp/rlb-tools/bin/python scripts/check-rlb-proof.py tmp/one-revision --render tmp/readback
```

自动检查在五组装配参数下各取 801 个姿态，检验 10 块灰板、7 块内托板的定向包围盒，每半轴内缩 0.001 mm 排除浮点贴合。另查内贴读向、包覆网格采样、参数拒绝、旧稿与生产禁用。该离散测试不涵盖连续碰撞、柔性纸、纸胶叠厚或真实开合手感。

## 生产放行前

需指定工厂与设备，取得版本化 1∶1 板件和纸件刀模、纸纹与实测厚度、胶层与装配公差。结构工程师复核并签署白样实装结果。按同一稿件与纸张确定 ICC、总墨量、专色、工艺及套准，再由印厂和客户签署彩样。留存人员、日期、文件摘要、允许偏差和覆盖范围。更换算法、材料或工序后按受影响范围重审。

---

OpenBox3D core 1.0.0-rc.32. Chinese measurement notes adapted from the RLB 1.3.0 review at revision `2c67262c38900a4aded17d830180c4ddc085e91f`, SHA-256 `65b016de9b6327b5a87fcc70c5db14d59e98f60017621c07062735eaeb6318ab`. The third-party source files are linked for independent review and are excluded from the software distribution.

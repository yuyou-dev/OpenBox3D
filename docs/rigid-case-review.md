# Rigid drawer and magnetic book box · 精装抽屉盒与书型磁吸盒

**RDR and RBM · L1 design and review only · 禁止投产**

Search for RDR or RBM in Rigid boxes. Start a fresh project for each. Older projects keep their original layouts. Review any rotations that were applied by hand before bringing artwork into a new design. The standard [RLB lid and base](rlb-review.md) has a separate review. The other 14 rigid designs remain unavailable for new projects. No rigid design has [production approval](delivery.md).

| Profile | Continuous printed parts | What to look for |
| --- | --- | --- |
| RDR | Sleeve, drawer | The sleeve runs across left, top, right and bottom. Select the drawer front to place text. It turns 90° on the flat wrap and reads upright on the box. Check both open ends and the sliding fit. |
| RBM | Outer case, inner lining, tray | One sheet spans the flap, lid, spine and base. Select the flap to place text. It turns 180° on the sheet. Check the inner lid and the tray in the open position. The four magnetic registration circles belong on guides only. |

Both default to 152.4 × 101.6 × 50.8 mm inside with 2 mm board. Each has nine board pieces. The tray wrap is 298 × 247.2 mm. RDR has a 351.9 × 192.4 mm sleeve sheet and 0.8 mm nominal clearance on each side. RBM has a 195.575 × 369.975 mm outer case sheet with three 4 mm hinge gaps. A flat allowance of 18 mm includes the board edge. The app defaults to 3 mm bleed, compared with 3.175 mm in these supplier samples. Check the printer’s requirements. Optional liners and dividers are estimates.

1. Enable the optional tray liner and three compartments. On empty sheets, insert the orientation proof. Check 18 layers in RDR and 19 in RBM. Review all six exterior views, the interior, the flat wraps, the partly open box and the closed box. Save, return to Projects and reopen.
2. Download the project, paper proofs, board reference and RGB review from the same revision. Use the filenames and commands below from `app/` after installing dependencies at the repository root. The optional spot check compares the linked UV proof to the lettering using the indicated test artwork.
3. The eight linked TruePack PDFs below are independent examples, with exact vector coordinates compared at full scale. The numerical check is separate from physical tolerances. The six additional QinPrinting examples cover shoulder and folding layouts. Their guides alone cannot establish the cutting paths and wrapped fit. Third-party examples do not certify production.

## 两款精装盒的整纸复核

2026-12-29 · RDR-L1、RBM-L1 · 仅限设计、审稿和打样沟通。**全部精装盒禁止投产。** 工程文件、软件校验和厂家样例都没有工厂放行效力。

## 适用边界

本轮逐款复查标准天地盖以外的 16 款。仅两款具备可按原比例复核的连续纸件轮廓、定位与板件组合，并通过本轮软件复核。另 14 款保留旧稿坐标、结构诊断和参考交付，暂停新建与切换。不得把未审款自动替换为外形相似的盒子。此前已开放的 [RLB 天地盖](rlb-review.md)采用独立基准。

[TruePack Global 样例库](https://www.truepackglobal.com/templates/rigid-box)把样例限定为设计起点，需另向厂家确认板、纸与最终尺寸。以下是样例读数和本项目的名义模型。尺寸为 mm，不含表面覆膜、纸胶叠厚、压缩回弹和设备偏差。板厚固定 2。内盒采用[五片直拼法](https://www.selwera.com/resources/rigid-box-board-calculator)。样例的槽板只比对展开外框，不能把它当作五片板的开料依据。读向另对照 [PackMojo 的贴盒排稿说明](https://packmojo.com/help/rigid-box-dieline-design-guide/)。

- L、W、H 分别为内盒两轴净空及墙高，t 为 2。X=L+2t，Y=W+2t，Z=H+t。内盒底板 X × Y，通长墙 X × H 两块，端墙 W × H 两块。裱纸中央面为 X × Y，四边各加 Z+18。先包通长墙，端墙盖住 12.7 搭口。18 含越过板厚，名义内翻 16。
- **RDR** 的 L 沿抽拉方向。套筒两端齐口，长 X，净截面 (Y+1.6) × (Z+1.6)。外截面 A=Y+1.6+2t，B=Z+1.6+2t。顶底板 A × X 各一块，左右板 (B−2t) × X 各一块。套筒纸依次跨左、顶、右、底，纸宽 2(A+B)+12.7，高 X+36。开口让位每侧 3，深 16。闭合搭口端距纸边 17.99746，保留样例坐标。总间隙 1.6 对应每侧 0.8。实物须测裱后净空、阻力、满载抽拉与倾斜脱出。
- **RBM** 从前襟、盖板、独立书脊至底板，共用一张外纸，另有一张连续里纸和一张底托纸。左右及前伸 E=1.5875，书壳板宽 A=X+2E，盖底深 D=Y+E。四片板沿展开方向依次高 Z、D、Z+t、D，间隔各 4，合计 K。外纸 (A+36) × (K+36)，四角 45° 让角的边长 36−1.5t√2。里纸四边各收进 3.175。里纸粘托区、底托外底和背面不可用作主展示位。紫色虚圆仅是样例定位，直径 12.7。前襟横向中心在 A 的 1/4 与 3/4 位置，底托横向扣除 E，对应自由边内 10.16。须确认埋件、胶、极性、吸力、合盖阶差和铰缝寿命。定位圆不进入灰板刀路或四色稿。
- 两款默认 152.4 × 101.6 × 50.8，允许按 0.1 调整。RDR 三轴分别限制在 101.6–254、101.6–177.8、50.8–76.2。RBM 为 152.4–304.8、101.6–228.6、50.8–101.6。范围取自下表各轴包络，任意组合仅作软件推算。另选内贴、七片三格内托均为尺寸假设。内贴不等于内衬全包。默认出血 3，与样例 1/8 英寸即 3.175 相差 −0.175，须按实际印厂要求设置。

## 原始样例与复算

1 英寸按 25.4 换算。每个链接指向用于量测的原始 PDF。取矢量坐标，按纸件左上角平移对齐，允许反向、不同起点，不缩放。以 0.001 mm 作为 PDF 数值复算阈值，超出即失败。该阈值与生产公差无关。

| 文件名（英寸） | 内盒纸 | 套筒或书壳纸 | 轮廓与定位端点最大差，向上取整到 0.000001 |
| --- | --- | --- | --- |
| [drawer-4x4x2in.pdf](https://www.truepackglobal.com/templates/rigid-box/truepack-rigid-box-drawer-4x4x2in.pdf) | 247.2 × 247.2 | 351.9 × 141.6 | 0.000291 |
| [drawer-6x4x2in.pdf](https://www.truepackglobal.com/templates/rigid-box/truepack-rigid-box-drawer-6x4x2in.pdf) | 298 × 247.2 | 351.9 × 192.4 | 0.000281 |
| [drawer-8x6x2.5in.pdf](https://www.truepackglobal.com/templates/rigid-box/truepack-rigid-box-drawer-8x6x2.5in.pdf) | 374.2 × 323.4 | 478.9 × 243.2 | 0.000365 |
| [drawer-10x7x3in.pdf](https://www.truepackglobal.com/templates/rigid-box/truepack-rigid-box-drawer-10x7x3in.pdf) | 450.4 × 374.2 | 555.1 × 294 | 0.000365 |
| [magnetic-6x4x2in.pdf](https://www.truepackglobal.com/templates/rigid-box/truepack-rigid-box-magnetic-6x4x2in.pdf) | 298 × 247.2 | 195.575 × 369.975 | 0.000260 |
| [magnetic-8x6x3in.pdf](https://www.truepackglobal.com/templates/rigid-box/truepack-rigid-box-magnetic-8x6x3in.pdf) | 399.6 × 348.8 | 246.375 × 522.375 | 0.000357 |
| [magnetic-10x8x3in.pdf](https://www.truepackglobal.com/templates/rigid-box/truepack-rigid-box-magnetic-10x8x3in.pdf) | 450.4 × 399.6 | 297.175 × 623.975 | 0.000357 |
| [magnetic-12x9x4in.pdf](https://www.truepackglobal.com/templates/rigid-box/truepack-rigid-box-magnetic-12x9x4in.pdf) | 552 × 475.8 | 347.975 × 725.575 | 0.000357 |

共比对 432 段轮廓、192 段定位线、32 片壳板和 8 个内盒槽板展开外框。另核对四套书壳的里纸外框、16 个板件位置和 16 个磁位。将纸件轮廓中单个顶点偏移 0.1 的反例应被拒绝。厂商未提供本模型的内贴与内托工艺数据，不对这两项给出实测偏差。

## 图稿和浏览器复核

切换到「整纸编辑」，成盒面只管坐标、读向和对齐，裁切使用整张面纸的轮廓。文字在成盒视角正读。以下角度按展开图顺时针计。图案可以跨折位，重要信息应避开包口、拼角、搭接、磁位及粘贴遮挡。

| 纸件 | 文字自动转角 |
| --- | --- |
| 套筒 | 左 +90°、顶 0°、右 −90°、底 180° |
| 内抽 | 正 +90°、背 −90°、左 0°、右 180°、外底 +90°。正面对应 `base-right` |
| 书壳 | 前襟、翻盖和外底均为 180°，书脊 0°。里纸从内侧读，翻盖标记 0° |
| 底托 | 正 0°、左 −90°、右 +90°。合盖时前墙被前襟挡住 |

1. 从「精装礼盒」分别新建两款。检查每款九块灰板，开启内贴和三格内托，检查新增七块。切到外裱纸与里纸。核对面位、整张轮廓、搭口、定位线及不可见区。
2. 在空白图稿插入跨边读向校样。RDR 应有 18 层，RBM 19 层。预览半抽、半开。检查合拢、完全抽出或展开书壳、装配中段。审稿看正背左右、顶底、成盒、内侧、展开，核对非对称角标、跨棱条带和箭头。保存，回项目列表，重新打开核对图层和开合状态。
3. 从同一修订分别下载工程和三批校对文件。按代码小写命名，如 `rdr.boxproj`、`rdr-paper.zip`、`rdr-dxf.zip`、`rdr-rgb.zip`。RBM 同理。分别验证共七张四色 PDF、七张纸件 SVG、两份 RGB 评审稿和两份毫米参考 DXF。每份参考 DXF 含九块外盒板和七块已选内托板的闭合轮廓。核查纸件独立套版、300 ppi、3 出血、出血框外 6 高提示区和 19 组读向标。
4. 可在两份独立测试副本中点选内抽正面和磁吸前襟，再回图稿。新增「正面 A7 ↑」「前襟 B9 ↑」，用思源黑体 Noto Sans SC、6 mm、#fdfcf7，底对齐。抽屉墙高改为 63.5。各给新增文字关联一道局部 UV。下载同修订的工程、工艺校对稿和四色校对稿，命名为 `rdr-spot.boxproj`、`rdr-spot-uv.zip`、`rdr-spot-print.zip` 及对应 rbm 文件。核对四色与灰度的纸张框、原点、像素尺寸、对应字形边界与覆盖。按本组深色背景下的文字像素计算交并比，须大于 0.995。仅适用于这组校样。

在仓库根目录安装依赖后，从 `app/` 目录执行。Python 3.10+，依赖 pypdf、ezdxf，选用 `--spot` 时需 Pillow，`--render` 时需 Poppler。把上表八份 PDF 按链接标题命名放入 `$SUPPLIER`，脚本校验原始摘要。可省略 `--qin`、`--render`、`--spot`，相应检查需另行完成。脚本不下载或分发厂家图纸。

```sh
node --test tests/rigid-cases.test.mjs
python3 scripts/check-rigid-cases.py "$SUPPLIER" --qin "$QIN"
python3 scripts/check-rigid-case-proof.py "$RECEIPTS" --render "$PROOFS" --spot
```

两款各取六组尺寸，每组检查装配与开合共 801 个离散姿态，核对刚性板件相交、纹理取样和外侧读向。共 9,612 个姿态。硬板接触检测每半轴内缩 0.001，防止数值误报。动画仅示意板件、包覆与开合。该测试不覆盖连续运动的全部状态、柔性纸、胶厚和磁吸力。

## 其余 14 款逐款复核

下表第二列为本地旧稿的基准数据，第三列为外部样例。两者可能采用不同工法。最后一列列出仍缺的关键证据。**这 14 款均继续下线。**

| 型号 | 旧稿结构 | 行业参照和差异 | 恢复前的专项工作 |
| --- | --- | --- | --- |
| RPH 穿绳提手天地盖 | 4 个 Ø6 灰板孔，孔距 90、绳径 3 | [ONO](https://onopackaging.co.uk/custom-rigid-tote-handle-boxes) 列出 2–3.5 灰板选项，[绳提盒供应商](https://www.rigidpaperbox.com/en/products/rigid-rope-handle-carrier/)要求明确绳头固定和补强 | 补里外裱纸穿孔轮廓、补强片与结头净空，核对盖裙避让并测提拉 |
| RSN 肩颈天地盖 | 150 × 100 × 50，t=2.5，四块颈墙只高 12 | [QinPrinting](https://qinprinting.co.uk/box-templates/) 颈带中段 52.5。[MTT](https://mttpackaging.com/packaging/shoulder-neck-boxes) 示例盖颈总间隙 0.6–1.2，须按纸厚选配 | 补深入底盒的颈墙、内颈纸和盖底纸，区分实插量和外露量，再核套合 |
| RCB 可折叠精装盒 | 220 × 160 × 70，t=2，7 块板 | [QinPrinting](https://qinprinting.co.uk/box-templates/) 另有两张 344 × 192 侧翼，每张含两处 72 × 72 斜折区 | 复原独立侧翼、斜折桥与胶带，核对平收叠厚、回弹和反复开合 |
| RLW 盖面圆窗天地盖 | 10 块板，中央 Ø60 | [Tria](https://triapackaging.com/rigid-boxes/window-rigid-box/) 的 1200 g/m² 裱盒含 PET。[CubitPack](https://cubitpack.com/custom-rigid-boxes-with-window) 自有方案给出 0.25–0.40 PET 和至少 20 边框 | 分清灰板孔、面纸让口、内翻与窗膜搭粘区。膜厚和边框值不能跨工法照用 |
| RBW 翻盖圆窗磁吸盒 | 7 块板，中央 Ø60 | [Packfac 磁吸窗盒](https://packfac.com/case-study-magnetic-rigid-gift-box-with-window/) 为 1200 g/m² 灰板配 350 g/m² 单面涂布纸 | 独立核对纸窗、里纸、透明膜、磁位和书脊。标准 RBM 无窗口 |
| RDP 圆指孔抽屉盒 | 内抽端墙完整 Ø24 孔 | [MTT](https://mttpackaging.com/packaging/drawer-boxes) 的 Ø16–22 半圆缺口位于套筒 | 保留端墙圆孔的实际意图，补贯通孔包覆图、抓取净空和耐撕裂证据 |
| RDRB 双穿带孔抽屉盒 | 两个 Ø6 孔，孔距 40 | [JetDieline](https://www.jetdieline.com/zh-Hans/moban/choutihe-choutibiaozhi/index.html) 的 10 宽拉带对应 12 × 3 单长孔、每侧至少 5 的连接桥 | 需同款双孔纸件和板件的套位、穿带路径与结头补强。单槽不能替代双孔 |
| 心形精装天地盖 | 210 × 190 × 60，98 个分件 | [心形盒成品](https://www.giftpackagingbox.com/heart-shaped-rigid-paper-box-for-chocolate-gift-packaging.html) 示例 280 × 220 × 150，2 厚灰板裱 157 g/m² 美术纸 | 重建连续弧墙与接缝，核对心尖、凹口放射修角和全周试套 |
| RDD 双门对开盒 | 10 块板，门缝 3，铰缝 2，止挡宽 18 | [DielineMaker](https://dielinemaker.com/dielines/double-door-rigid-box) 示例内 200 × 160 × 70、外 208.2 × 177.2 × 77.6。[Dekun 实例](https://dekunhk.com/products/double-door-gift-box-19/) 为 200 × 150 × 60 | 补两道独立书脊、内外裱纸、中心止挡和门片对花基准，查开合避让 |
| ROD 双向抽拉盒 | 19 块板，中央间隔 14、展示行程 28 | [SHYC 双端抽盒](https://www.shycpackaging.com/product/vintage-double-ended-matchbox-style-drawer-box/) 提供 1、1.5、2、2.5、3 等厚度，未给出本款止挡轮廓 | 补两端包口、隔断与止挡，分别验证两抽屉行程、摩擦及防脱 |
| RFH 无磁插锁翻盖盒 | 42 × 20 插舌，间隙 1 | [The Mailer Box 无磁翻盖](https://www.themailerbox.com/hinged-lid-rigid-boxes) 列出 1.5–3 灰板、补强脊和铰区包覆 | 仍缺本款插舌、接收夹层和槽口的裱后配合图。须查插拔力和磨耗 |
| RCH 铰链扣件手提箱 | 10 个 Ø3 安装孔，五金孔距 120 | [Brothersbox](https://www.brothersbox.com/creative-design-suitcase-gift-box-with-handle) 成品 275 × 120 × 205，灰板可选 1–3 | 按实际铰链、提手和搭扣的图号核孔，补铆接与承重试验 |
| ROC 八边形套盖盒 | 220 × 150 × 65，切角 35，18 块板 | [Zhibang 八边盒](https://zhibanggiftboxes.com/product/octagonal-rigid-perfume-gift-box-with-custom-eva-insert/) 示例约 230 × 190 × 60 | 补八段墙拼角、接缝、翻包修角与盖底全周套合 |
| 扇开见月半圆双瓣盒 | Ø320，每半托深 44，106 个分件 | [MTT 半月盒](https://mttpackaging.com/insights/half-moon-gift-box-lid-curved-wall-fit) 提到每墙 1.5–2 的板厚及包层。单半月盒不涉及双瓣布桥 | 补弧墙围条、两瓣与布桥连续展开、分仓胶位、实物行程与疲劳验证 |

### 肩颈和折叠款的独立纸件量测

在 [QinPrinting 模板页](https://qinprinting.co.uk/box-templates/)选择内尺寸、毫米，按表输入并另存原件。下列尺寸均是厂家 PDF 的页面外框，包含厂家选用的版面边界。红色出血和蓝色折位分开核对。脚本不把页面或矩形分区当作开料轮廓。输入简写 L、W、LH、BH、SH、t 对应长、宽、盖高、底高、露肩和板厚。折叠款使用 L、W、H、t。

| 文件 | 输入 | 自第 3 页起的纸件页面 |
| --- | --- | --- |
| qin-rsn-150.pdf | 150、100、30、50、12、2.5 | 566 × 168.5，566 × 179，546 × 98.5 |
| qin-rsn-150-2.pdf | 150、100、30、50、12、2 | 558 × 166，558 × 176，542 × 98 |
| qin-rsn-200.pdf | 200、150、35、80、8、2 | 758 × 221，758 × 260，742 × 128 |
| qin-rcb-220.pdf | 220、160、70、2 | 275 × 604，231 × 544，344 × 192 两张 |
| qin-rcb-220-3.pdf | 220、160、70、3 | 275 × 621，231 × 553，348 × 195 两张 |
| qin-rcb-300.pdf | 300、210、85、2 | 355 × 749，311 × 689，424 × 222 两张 |

合计 21 页，84 条出血线段和 408 条折位线段，包含 12 条侧翼斜线。第一份肩颈样例的内颈折位距上边 23 与 75.5，差为 52.5。旧稿只有露肩参数，盖高也按墙高比例推算，不能直接用 52.5 替换 12。第一份折叠盒的左右斜折区与中间面各隔 5。仅凭这些定位无法核定修角、刀路、板件贴位和厚度补偿。

## 生产放行

17 款均缺同一工法、尺寸与材料组合下的工厂证据。需逐款取得带版本的板纸刀模、实测纸胶厚度、工艺单、材料和允差，完成工程师白样、印前分版与 ICC 核对、印厂和客户彩样签署。记录签署人、日期、实测结果、覆盖范围、文件摘要。详见[交付与放行清单](delivery.md)。

---

OpenBox3D core 1.0.0-rc.33 · Measurement notes adapted from the RDR and RBM review at revision `6c657c725393843e426f9aaf9289b881250351ec`, source SHA-256 `8427cf53abdc9b1eaf4f813c4ae6d9ae7d78cd934a9655e8275f74375719bd36`. Supplier files are linked or identified for independent measurement and are excluded from the distribution.

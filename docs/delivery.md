# Review files and finish plates

**For design review only.** Download the editable `.boxproj` separately. Keep it with your batch ZIP. Send a customer the RGB review PDF for comments. Ask a printer to check tooling, tolerances, registration, ink, stock, color and a physical sample before production. These drafts have no approved proof, ICC profile or PDF/X claim.

## Which file to open

| File key | Content | What to check |
| --- | --- | --- |
| `structure` | 1∶1 vector dieline. CutContour and Crease spot paths with overprint | Size, glue allowance, cut and crease positions. Manual node movements do not remap printable faces. |
| `rgb` | Lossless RGB artwork at 8 px/mm, red cuts and green creases | Readable text, orientation, image placement, bleed and approximate colors. Lighting and reflections are absent. |
| `foil`, `silver`, `holo`, `uv`, `gloss` | Separate 300 dpi DeviceGray coverage masks for each finish in use | Black represents full coverage. White is empty. Gray is partial coverage. There are no legends or reference lines on a mask. |
| `emboss-up`, `emboss-down` | Separate raised and recessed masks | The higher layer controls overlapping relief. Check registration against the same revision's other plates. |
| `OpenBox3D-diagnostics.json` | Project ID, revision, warnings, requested files, sizes, SHA-256 digests and failures | Match the revision before sharing. Check warnings even when all files were generated. |

Two optional Classic draft modes use a simple numeric conversion to 300 dpi DeviceCMYK, a white background and overprinting spot lines. `cmyk` includes simulations of finishes. The historical API key `professional` means **ordinary ink artwork only**. An ordinary source layer remains under its linked finish. A standalone finish adds no underprint. The key has no bearing on print approval. These files contain rasterized text and artwork. Use the independent plates to identify finishes.

All eight nets share these draft formats. Straight and reverse tuck, mailer, lid and base, drawer, open sleeve, cylinder and hexagon differ in panel layout. The cylinder uses 24 facets. Two-piece designs share a sheet. Check both parts. Raster exports and finish masks are limited to 36 million pixels and 16,384 pixels per axis. Reduce dimensions or use a vector dieline if a job exceeds a limit. A device may run out of memory earlier.

## What can go wrong

- **Bleed.** MediaBox, CropBox and BleedBox cover the sheet and margins. TrimBox encloses the net. The actual cuts are irregular. Extend your background past the cut by the requested bleed. The exporter keeps real pixels in that band. A white margin stays white when the artwork stops at the cut. Panel-bound art cannot overwrite a neighbouring panel. Unbound artwork can intentionally cross folds.
- **Cut samples.** The report samples at roughly 1 mm intervals. It separates paper-colored interiors, visible extension, short coverage, nearby parts and ambiguous edges. It checks for visible ink near the cut and near the requested margin. Matching colors, transparent art, thin lines and small gaps can defeat sampling. Inspect the file at high zoom.
- **Low resolution.** The lower of the two cropped-image resolutions in placed millimetres drives the warning below 300 dpi. Replace the original or reduce its placed size. Raising PDF resolution cannot restore missing image detail.
- **Cut edges.** Straight, axis-aligned paper and face clips share the nearest raster grid edge, within half a pixel. Vector cuts stay in millimetres. Overlapping segments, touching points and folding clearance need manual review. Interior line crossings trigger a warning with line numbers.
- **Face binding.** Changing the face clips the existing position. Use horizontal and vertical centering to move it. A plate lists input layer IDs. A clipped layer may supply no ink. Off-face checks use image and shape bounds. Review text and partial clipping visually.
- **Missing art.** Reconnect an original image or replace it. The affected PDF fails. Independent outputs stay available. Zero-area layers are skipped with a warning. A mask without any ink fails instead of producing an apparently usable blank plate.
- **Finish count.** One plate combines all visible contributors of the same type. Hidden layers and zero opacity contribute nothing. A preview switch leaves the files unchanged. Remove an actual linked finish to remove its contribution. Numeric and string IDs are distinct. For a linked image finish the source alpha controls coverage. Unlinking or copying that plate preserves its alpha mask. An opaque black shape receives full coverage, and a transparent hole stays open. The same alpha controls selection of ordinary images in 3D. A Classic standalone mask multiplies luminance by alpha, so opaque black in the input mask contributes nothing. Check the exported plate with the black-means-coverage convention above.
- **History.** The batch carries the revision captured when export began. Later edits can leave an earlier batch downloadable. Compare both the project ID and revision. Without a revision, treat the batch as unverified. `complete` covers requested files only. `partial` retains successful files and errors. `failed` leaves diagnostics.

## Offline checks for contributors

Run the unit tests at the repository root. The second command creates a new directory of synthetic inputs and refuses an existing location.

```sh
node --test app/tests/delivery.test.mjs
node app/tests/fixtures.mjs ./review-inputs
```

Import a copy of `edge.boxproj` and export a complete batch. Save the downloaded ZIP as `edge.zip`. With Poppler's `pdfinfo`, `pdfimages` and `pdftoppm` on PATH, run the following optional check. Use only the ZIP you generated. It prints JSON and removes its own temporary PDF and raster files.

```sh
node app/tests/delivery-readback.mjs ./edge.zip edge
node app/tests/delivery-readback.mjs ./edge.zip edge ./edge-details
```

The optional new directory receives 1016 dpi inspection windows rendered directly from the PDFs, including visible overlays. Compare the right cut, front and linked masks at the same scale. Use just the ZIP argument for other workbench batches. The command checks digests, file status, page boxes, raster dimensions, grayscale and nonempty plate coverage. The named fixture adds expected samples in flat sheet coordinates at 254 dpi. An unusually large unlabelled page may be inspected at a lower resolution to limit memory use. Use the unedited matching fixture for each named test.

| Input | Expected result |
| --- | --- |
| `edge` | Right cut at x = 242.25 mm. The review at (244.25, 58) is green #11745c and at (244.25, 70) white. The foil at (244.25, 85) is half strength. The rotated image, cross-fold band and two separate finish plates must match. |
| `short` | The same color ends at the cut. The outer sample is white and the diagnostics flag insufficient bleed. |
| `neighbor` | In the drawer, the outside band at (13, 27.7) stays red and the neighbouring tab at (13, 26) stays white. |
| `faults` | Missing art, 4 dpi image, zero-area mask and no bleed. RGB fails, structure and foil remain. Replacing the missing image with the generated PNG permits a new review. |
| `sparse` | An older file with omitted defaults preserves a cross-fold shape. |
| `layout-v2` | Refused at import. Preserve the original for a compatible editor. No batch check. |

## 中文交付说明

**全部为未签样草案。** 分别保存可编辑的 `.boxproj` 和批次 ZIP。请客户用 RGB 评审稿核对图文，用同一修订的独立版核对工艺。生产前须由印厂确认刀模、余量、套准、材料、墨色与实物样品。本工具不提供 ICC 校样、PDF/X 认证或生产放行。

- 结构稿按毫米 1∶1 输出矢量切线和压痕，使用 CutContour、Crease 专色叠印。手动移动刀线不会重新分配印面。RGB 稿用每毫米 8 像素无损图像，红切绿压。纸色和箔色为示意，不含影棚反射。
- 金箔、银箔、镭射、UV、亮面、击凸、击凹按实际图层独立输出 300 dpi 灰度版。黑色代表完整覆盖，白色为空，灰色代表部分覆盖。凹凸交叠以上层方向为准。隐藏和透明度为零的图层不入版，预览开关不删版。同类工艺合并为一版。关联图片工艺按原图透明度取版，解除关联或单独复制会保留透明度取版，不透明的黑色图形完整覆盖，透明孔洞留空。普通图片的三维点选也按透明度判断。Classic 独立遮罩按亮度乘以透明度计算，输入黑色表示无覆盖。输出的灰度版仍以黑色表示完整覆盖。
- 导出器保留 Classic 的两种 CMYK 草案。两者均用白底、简单数值转换、300 dpi 栅格图文和专色刀线叠印。`cmyk` 含工艺示意，历史接口名 `professional` 仅指**四色净稿**。关联工艺下的普通原稿保留，独立工艺不会自动补底墨。名称不代表生产认证或签样。八款结构共用上述草案格式，圆筒为 24 棱近似，双件设计在同张纸上核对。图像画幅和工艺遮罩上限为 3,600 万像素，每边不超过 16,384 像素。设备内存可能更早不足，仍可优先提取矢量结构。
- 横平竖直的面板和纸张裁片共用最近的像素边界，偏差不超过半个像素。矢量刀线保持毫米坐标。线段内部交叉会给出编号，重合、接触与折叠间隙仍需人工检查。
- 改绑面板只改变裁切范围，位置不随动。需要移到新面时按水平和垂直居中。工艺清单列的是输入图层，完全裁掉的部分不会着墨。面外提示按图片与形状的包围盒计算，文字和局部裁切请目视复核。
- MediaBox、CropBox 与 BleedBox 包含出血，TrimBox 包围整个刀版。实际纸边以切线为准。原稿要延伸到裁线外，白边不会自动补色。面板内的图稿可向废料区出血，不能污染邻面。整版图层可以主动跨压线。约每毫米的采样分开统计纸白、延伸、缺口、邻件和不明确的裁边，不能替代放大目检。
- 低于 300 dpi 的告警按实际裁片和放置尺寸取两个方向中较低值。可缩小图层或换高清原图。缺图会使关联文件失败。零面积层跳过并提示，完全空白的工艺版不生成。
- 核对诊断 JSON 的工程 ID、修订、警示、文件清单和 SHA-256。旧批次仍可能提供下载，修订未知时请重新导出。`complete` 表示请求文件均已生成，`partial` 表示部分成功并保留错误，`failed` 表示仅剩诊断。

开发者可按上方命令运行单测与样本生成。导入未修改的 edge、short、neighbor、faults 或 sparse 副本，下载整批 ZIP。另装 Poppler 后，在 ZIP 参数后加对应基名，对照页框和实像素。还可以再加新目录名，直接从 PDF 输出 1016 dpi 的裁边、图稿与工艺版局部放大图，同尺度比对。普通工作台批次只传 ZIP 路径即可，超大页面会降低检查分辨率。layout-v2 专用于验证拒绝未支持的容器，不生成检查批次。

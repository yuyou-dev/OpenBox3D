# Six editable designs · 六份可编辑设计

[English home](../README.md) · [中文首页](../docs/zh-CN/README.md) · [29 s demo](../docs/assets/demo.mp4?raw=1) · [Captions](../docs/assets/demo.vtt)

Open a **.boxproj** with **Import project**. Each portable design includes its images. To recreate the same layers, pass its **recipe** to `box3d_prepare` with a verified home page binding. Inspect the plan, warnings and preview before applying that exact plan and digest. Every creation adds a project. Live links open the published static workbench. [Preview this version locally](../README.md#preview-live).

选择**导入工程**，打开已经内嵌图片的 **.boxproj**。要复现相同图层，可让助手绑定正确的首页会话，将对应的设计输入交给 `box3d_prepare`，查看方案、提示与预览，按核对过的计划和摘要建稿。每次建稿都会新增工程。在线链接打开已发布的静态工作台，也可[本机预览](../docs/zh-CN/README.md#预览本版-live)。

## Black stock · 黑卡系列

### UMBRA · 日蚀

88 × 48 × 144 mm · Raised title and debossed gold sides · 正面烫金击凸，两侧满版金箔压凹

[Live](https://yuyou-dev.github.io/OpenBox3D/?example=umbra&view=three) · [umbra.boxproj](umbra.boxproj?raw=1) · [Recipe / 设计输入](recipes/umbra.json)

![UMBRA · 日蚀](../docs/assets/umbra.webp)

### FLUX · 引力

166 × 98 × 38 mm · Silver sleeve with raised waves · 银箔外套与波纹击凸

[Live](https://yuyou-dev.github.io/OpenBox3D/?example=flux&view=three) · [flux.boxproj](flux.boxproj?raw=1) · [Recipe / 设计输入](recipes/flux.json)

![FLUX · 引力](../docs/assets/flux.webp)

### NOVA · 棱光

136 × 126 × 48 mm · Holographic lid and silver base lettering · 镭射盒盖与底盒银字

[Live](https://yuyou-dev.github.io/OpenBox3D/?example=nova&view=three) · [nova.boxproj](nova.boxproj?raw=1) · [Recipe / 设计输入](recipes/nova.json)

![NOVA · 棱光](../docs/assets/nova.webp)

The covers use real workbench renders. Flux is shown 17% open. Rotate the boxes to inspect foil reflections. Check all edge and die clearance warnings with your printer.

封面取自工作台实景，银箔抽屉拉开 17%。旋转盒子观察工艺反光。整面烫箔及盒盖插片需由印厂复核套准、刀距和边缘开裂风险。以下视频演示春涧茶盒。

## Walkthrough

1. **0–6 s**　Copy the brief and create a draft using the installed MCP tools. 复制首句，通过已安装的工具建稿。
2. **6–9 s**　In **Artwork**, select the front title. 查看正面题字、工艺和可编辑图层。
3. **9–16 s**　In **材质与预览**, play the fold and drag to rotate. 检查接缝、背面字向和侧光。
4. **16–23 s**　Revise one title, check the receipt and undo. 确认改动范围，手动撤销，下载便携工程。
5. **23–29 s**　In **交付**, create and inspect the review set. Return to **项目** and import your saved project. 下载整批校对文件，回到首页重新导入工程。

The demo was recorded in the rc.8 editor and edited for length and speed. The brief illustrates intent. Creation and edits used real MCP requests with prepared inputs. Actual host discovery and natural-language results depend on the client.

这段视频在 rc.8 工作台录制，经过剪辑和变速。首句用来说明设计意图，建稿、改稿通过真实 MCP 请求和预先准备的输入完成。新宿主能否发现工具以及如何理解首句，需单独验证。

## Spring tea · 春涧

[Live](https://yuyou-dev.github.io/OpenBox3D/?example=tea&view=three) · [tea.boxproj](tea.boxproj?raw=1) · [Recipe / 设计输入](recipes/tea.json) · [Foil / 侧光](../docs/assets/tea-gold.webp)

**80 × 40 × 120 mm**　`ste` · `sbs350` · 25 layers · 4 embedded images · 3 mm bleed

> Make a straight-tuck tea carton called 春涧. Carry the green waves across both folds and emboss the gold title.<br>
> 做一只春涧绿茶直插盒，让水纹绕过两条折线，正面题字烫金并击凸。

| Front · 正面 | Side · 侧面 | Back · 背面 |
| --- | --- | --- |
| ![Tea carton with gold lettering](../docs/assets/tea.webp) | ![Waves crossing the left fold](../docs/assets/tea-side.webp) | ![Brewing directions on the back](../docs/assets/tea-back.webp) |

[![Unfolded artwork with two continuous wave layers](../docs/assets/tea-artwork.webp)](../docs/assets/tea-artwork.webp)

> Change only the front title to 春山, then remove the emboss while keeping the foil.<br>
> 只把正面题字改成“春山”，先保留双工艺，再单独移除击凸。

Check layers **1 and 25**, leaving the other 23 untouched. The two wave images span 161.35 mm across three faces. Keep their intentional cross-panel warnings visible. Removing emboss should leave a single foil plate. Confirm the flagged 0.50 mm minimum cut gap with the die maker.

核对原稿 **1** 与关联版 **25**，其余 23 层不动。两张水纹图横跨三面，宽 161.35 mm。请保留并复核跨面警示。单独去凸后只应保留烫金工艺版。最小裁切线间距 0.50 mm，需由刀模厂确认。

## Mist garden · 雾庭

[Live](https://yuyou-dev.github.io/OpenBox3D/?example=mist&view=three) · [mist.boxproj](mist.boxproj?raw=1) · [Recipe / 设计输入](recipes/mist.json) · [Spot UV / 光油](../docs/assets/mist-varnish.webp)

**162 × 96 × 37 mm**　`drawer` · `sbs400` · 25 layers · 5 embedded images · 3 mm bleed

> Design a muted violet fragrance drawer. Set MIST in spot gloss and reveal AFTER RAIN as the tray opens.<br>
> 做一只低彩度紫色的雾庭香氛抽屉盒，给 MIST 上局部光油，拉开内盒后露出 AFTER RAIN。

| Cover · 外套 | Revised subtitle · 副标题改稿 | Back · 背面 |
| --- | --- | --- |
| ![Half-open fragrance carton](../docs/assets/mist.webp) | ![BLOOM on the sleeve front, GARDEN on the side · 侧标保留 GARDEN](../docs/assets/mist-side.webp) | ![Fragrance notes on the back](../docs/assets/mist-back.webp) |

![Closed, half-open and extended drawer positions](../docs/assets/mist-openings.webp)

[![Separate sleeve and tray nets](../docs/assets/mist-artwork.webp)](../docs/assets/mist-artwork.webp)

> Change G A R D E N to B L O O M. Leave the MIST gloss plate and the inner tray alone.<br>
> 把外套副标题 G A R D E N 改为 B L O O M，保留 MIST 光油版和内盒图稿。

Edit only **3**, keeping letter spacing, **2 and 25** and all five inside faces. Check the 0.60 mm cut gap with the die maker.<br>
只改 **3**，核对字距、**2 与 25** 的字标与光油关联，以及内盒五面。0.60 mm 裁切线间距需由刀模厂确认。

## Fold cacao · 折线

[Live](https://yuyou-dev.github.io/OpenBox3D/?example=cocoa&view=three) · [cocoa.boxproj](cocoa.boxproj?raw=1) · [Recipe / 设计输入](recipes/cocoa.json) · [Blue variant / 改色](../docs/assets/cocoa-color.webp)

**146 × 76 × 20 mm**　`open-sleeve` · `sbs350` · 19 layers · 2 embedded images · 3 mm bleed

> Design an open sleeve for 72% cacao. Use amber, bold type and a rust-red band across three faces.<br>
> 为 72% 黑巧做一只两端开口的套筒，用琥珀色底、大字和一条跨三面的橘红色带。

| Front · 正面 | Side · 侧面 | Back · 背面 |
| --- | --- | --- |
| ![Fold cacao sleeve](../docs/assets/cocoa.webp) | ![Side opening and fold](../docs/assets/cocoa-side.webp) | ![Rear typography and band](../docs/assets/cocoa-back.webp) |

[![Flat cocoa sleeve with an uninterrupted band](../docs/assets/cocoa-artwork.webp)](../docs/assets/cocoa-artwork.webp)

> Change the band from #bd361e to #1f6680. Keep its width, the type and all other layers.<br>
> 只把色带从 #bd361e 换成 #1f6680，保持宽度、字距和其余图层不变。

Change **1** only. Check the 118.25 mm span and both folds. This example uses no separate finish plate.<br>
只改 **1**。核对 118.25 mm 跨面范围及两处拼接。本例没有独立工艺版。

## Sources and review · 来源与校对

Original example artwork, generated patterns and geometry were assembled in OpenBox3D. The images above come from real project renders and dielines. Fonts are Noto Serif SC, Noto Sans SC, IBM Plex Mono and JetBrains Mono. See [notices](../app/public/THIRD-PARTY-NOTICES.txt) and [rights](../docs/rights.md). Names, copy and quantities are illustrative.

本组虚构样例以原创图形、程序纹样和可编辑文字在工作台组装。图片来自对应工程的真实成盒渲染和展开图。文案和规格仅作示例。字库与场景来源见[第三方声明](../app/public/THIRD-PARTY-NOTICES.txt)。

Save a revision, download the batch in **交付** and check the included diagnostics. [Review the output](../docs/delivery.md) with the printer before production. 保存修订后，按实际支持范围在**交付**中整批下载。逐件核对评审稿、刀模、适用的工艺版和诊断，交由制作方确认并打样。

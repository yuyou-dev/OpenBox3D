# 三只打开就能改的盒子

[English](../examples.md) · [工作台安装](README.md) · [交付文件说明](../delivery.md)

下载 `.boxproj` 后点 **导入工程**，也可以在首页直接选一款。用本机候选体验时，把各节给出的问号及后续文字接到工作台网址后面。下列 Pages 链接预留给新版，正式切换前公网可能仍显示 Classic。

示例保留原稿，第一次编辑会创建个人副本。网页版出现 **浏览器已保存** 后，请再下载工程。若希望 Agent 操作，先接好[本机插件](../agent/zh-CN.md)，在助手对话里说明从哪个案例起稿。首句描述设计目标，配图均来自实际工程。

## 春涧 · 溪山初醒

[打开茶盒](https://yuyou-dev.github.io/OpenBox3D/?example=tea) · [下载工程](../../examples/tea.boxproj) · [查看图层与刀版](../assets/tea-artwork.webp) · `?example=tea`

![直插茶盒的题字烫金，山水纹样延伸到侧面](../../app/public/gallery/tea.webp)

**首句**　从春涧案例做一只 80 × 40 × 120 mm 的直插绿茶盒。米白纸、深绿字，细线水波绕过两侧，正面题字“春涧”烫金并击凸。

**改稿**　只把正面题字改为“春山”，保留水波、烫金、击凸、顶面和背标。对照后只撤掉击凸版。

![第二字由涧改成山，朱印和山水不动](../assets/tea-edit.webp)

在 **图稿** 里选正面“春涧”烫金原稿，修改 **文字内容**，关联的凸版会同步。回到原稿，选择 **移除 击凸**。在 **交付** 页分别为移除前后批量生成一次。第一批应有烫金与击凸，第二批只剩烫金。撤销可恢复凸版。只关预览里的复选框不会删版。

![正面、侧面、背面与展开全貌](../assets/tea-views.webp)

21 层里有山、雾与水波三张程序绘制的图，按整版坐标跨面。可以直接调整位置和缩放。要改线条规律，可在单独的工作副本修改[绘图参数](../../app/scripts/examples.mjs)再生成。

## 雾庭 · 晨雾香氛

[打开香氛盒](https://yuyou-dev.github.io/OpenBox3D/?example=mist) · [下载工程](../../examples/mist.boxproj) · [查看图层与刀版](../assets/mist-artwork.webp) · `?example=mist`

![半开的晨雾香氛盒，内托露出灰紫底色和第二层文案](../../app/public/gallery/mist.webp)

**首句**　打开雾庭 132 × 82 × 32 mm 的抽屉盒。珠光纸外套保留局部光油字标，让我看看内托里的第二层构图。

**改稿**　只把外套副题 EAU DE PARFUM 改为 BRUME / IRIS，保留内托、MIST 和字标光油版。

![同一机位的闭合、半开与全开](../assets/drawer.webp)

在 **3D** 勾选 **固定抽拉机位**，依次点 **闭合、半开、全开**。内托出现 AFTER RAIN。进入 **图稿**，在 `sleeve-top` 找到 EAU DE PARFUM，改字后用 **顶面** 放大检查左下角副题。12 层包含条纹渐变拱门、内托和关联 UV 版。两批 UV 应保持一致。

![左下角副题改动前后对照](../assets/mist-edit.webp)

![前侧、开口、后侧与两件展开图](../assets/mist-views.webp)

## 折线 · 72% 可可

[打开可可套筒](https://yuyou-dev.github.io/OpenBox3D/?example=cocoa) · [下载工程](../../examples/cocoa.boxproj) · [查看图层与刀版](../assets/cocoa-artwork.webp) · `?example=cocoa`

![暖黄色套筒，红色带上有三块几何图形](../../app/public/gallery/cocoa.webp)

**首句**　从折线案例做一个 142 × 76 × 19 mm 的可可套筒。暖红色带绕过折边，两端保持开口。

**改稿**　只把 Flavor · Band 换成 #146A65，保留字距、三块可可图形和尺寸。

![色带从红色变成青色，字和图形保持原样](../assets/cocoa-edit.webp)

在图层里选 **Flavor · Band**，在 **颜色代码** 输入 `#146a65`，按回车或移出焦点。对照展开与成型后的转角。9 层中，整版色带和上方透明图是分开的。这份稿没有局部工艺，批次只含结构刀版、RGB 评审和诊断单。

![前侧、开口、后侧与色带展开图](../assets/cocoa-views.webp)

## 来源与边界

三个虚构设计均为本候选原创练习，封面取自工作台，图片嵌入工程。三者使用 sbs350 基材与 3 mm 出血。结构纸厚、表面材质和观察环境各自独立。纸张代号、净重、口味文案和屏幕颜色仅用于演示。实际制作前另行核对尺寸、标签合规性、字体、图稿与工艺。详见[来源和拟定条款](../rights.md)。

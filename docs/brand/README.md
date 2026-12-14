# OpenBox3D · Fold
![Pine lettering on paper](wordmark.svg)

![White lettering on pine](wordmark-dark.svg)

An interrupted outline folds into a lower-case b. The open upper edge should stay clear. Use [the mark](../../app/public/mark.svg) at 16 px or larger, with one quarter of its width as clear space. Use [monochrome](mono.svg) for single-ink reproduction, white on dark fields. Keep Made by SUVA as a separate credit. The lettering is live system text. The symbol is drawn from straight paths. The [plugin icon](../../plugins/openbox3d/assets/icon.png) inverts the mark on rounded pine.

|Role|Color|
|---|---|
|Pine / primary|#135746|
|Paper|#FDF8E8|
|Ink|#182822|
|Lime / highlight|#D6F689|

Do not imply endorsement. 名称可用于如实说明兼容性，禁止冒充官方。保留开口，四周净空至少为标宽的四分之一。深底用白标。

## Artwork and captures

[Social preview, 1280 × 640](share.png) · [README image](../assets/hero.webp) · [Editable compositions](../../app/scripts/media.mjs) · [Packaging sources](../../app/scripts/examples.mjs)

Use the original fictional projects, with their bundled fonts and self-contained graphics. For captures, use the Chinese interface and a light theme at 1280 × 720 CSS pixels, device pixel ratio 2. Start from a clean sample at the default framing. Wait for all fonts, environment and canvas updates. Capture the 1496 × 1272 WebGL buffer directly as PNG. For each of tea, mist and cocoa, name this file after the example. Capture each named view with the suffix `-front`, `-side`, `-back`, `-top` and `-flat` for the unfolded net. After the edits in [the walkthrough](../examples.md), capture the same default frame for tea as `tea-rev.png` and the other two from above with `-change`. For the fragrance subtitle, use two spaces either side of the slash.

Capture the **Artwork** viewport at 2560 × 1440 with the first editable title active using `-sheet`. For the fragrance case, capture the half-open view as `mist-half.png`. Lock the framing and save the closed, half and open views as `drawer-0.png` through `drawer-2.png`. Avoid identifiable projects or installation data.

From the source root after installing dependencies, use a fresh output directory.

```sh
node app/scripts/media.mjs ./captures ./media-output
```

The script composes these real images with the original vector mark. It uses system type, with Helvetica Neue and Menlo as the first choices. Platform fonts and graphics drivers can change the exact pixels. For a repository update, copy the three single-name WebPs into `app/public/gallery`, the selected artwork and hero into `docs/assets`, and the share PNG here. Keep alternative drafts out of the distribution. Verify a 320 px crop and both README themes. The share image is designed for 2∶1 and centered 16∶9 crops. For a square avatar, use the standalone symbol. A square crop of the share image would cut off the credit. See the [font and artwork credits](../THIRD-PARTY-NOTICES.txt).

## 中文制作说明

[案例原稿](../zh-CN/examples.md)的可编辑图层来自自制设计，封面与多角度图使用工作台实际三维画面。使用浅色中文界面，在 1280 × 720、DPR 2 下按上表保存无控件画布和完整图稿视口，再用同一命令排版。字标、分享图和首图的排版源码在 [media.mjs](../../app/scripts/media.mjs)，字体采用本机系统字形，不随图分发系统字体文件。替换后检查 16 和 32 像素标志、深浅主题、分享图安全裁切、320 像素小图和每个图层的权属。

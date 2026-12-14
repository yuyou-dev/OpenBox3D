# Three boxes to open and change

[简体中文](zh-CN/examples.md) · [Workbench setup](../README.md) · [Reading exports](delivery.md)

Start with **Open file** and a downloaded `.boxproj`, or pick a sample on the home screen. In the local candidate, append the query shown below to the running app’s address. The linked Pages destinations are for the new version after publication. Until then, the public site can still show Classic.

A sample stays intact. The first edit creates a copy. On the web, wait for **Saved in browser**, then download the project. For an agent session, first connect [the local plugin](agent/README.md) and ask the agent to use the specified example. These briefs describe the target. The workbench captures show actual projects.

On a small screen, tap **Inspect** at bottom right for **Flat** and **Play**, then **Done**. Tap a title on the box and its name ↗ below to edit. **Artwork** has **Layers** and **Edit** in the bottom bar. Use **↓** to download. The box icon takes you home to **Open file**.

In **Artwork → Layers**, try `front gold foil` or `正面 烫金` to find the tea carton title. Search for `#1` to find a numeric ID, or `#"1"` for a text ID in an older project.

## Spring Creek

[Open tea](https://yuyou-dev.github.io/OpenBox3D/?example=tea) · [tea.boxproj](../examples/tea.boxproj) · [Artwork screenshot](assets/tea-artwork.webp) · `?example=tea`

![Straight-tuck green tea carton with a foil title and continuous contour lines](../app/public/gallery/tea.webp)

**Brief** — Start with the tea example. Make an 80 × 40 × 120 mm straight-tuck green tea carton. Use ivory stock, dark green type, fine waves around the sides and a raised gold 春涧 title.

**Revision** — Change only the front title to 春山. Keep the waves, foil, relief, top and back. Then remove just the relief plate.

![The second character changes on the front while the seal and landscape stay put](assets/tea-edit.webp)

In **Artwork**, select the foil source named 春涧 on the front. Edit **Text content**. Its linked emboss mask follows. Select the source again and remove emboss. In **Export**, generate a batch before and after removal. The original includes foil and raised masks. The second has only foil. Undo brings the raised plate back. Turning off a preview checkbox leaves the export untouched.

![Front, side, back and unfolded tea artwork](assets/tea-views.webp)

The 21 layers include three generated image layers for hills, mist and waves. They cross the folds in sheet space. Adjust their position or scale in the editor. To change the actual line pattern, edit [the drawing parameters](../app/scripts/examples.mjs) and regenerate in a separate working copy.

## Mist Garden

[Open fragrance](https://yuyou-dev.github.io/OpenBox3D/?example=mist) · [mist.boxproj](../examples/mist.boxproj) · [Artwork screenshot](assets/mist-artwork.webp) · `?example=mist`

![Half-open perfume drawer with pale lettering on a violet tray](../app/public/gallery/mist.webp)

**Brief** — Open the 132 × 82 × 32 mm Mist Garden drawer. Keep the spot UV wordmark on the pearlescent sleeve. Show the second composition inside.

**Revision** — On the outer sleeve only, replace EAU DE PARFUM with `BRUME  /  IRIS` (two spaces on each side of the slash). Leave the tray, MIST and its varnish unchanged.

![Closed, halfway and open with the camera held fixed](assets/drawer.webp)

In **3D**, turn on **Lock drawer framing**, then choose **Close**, **Half** and **Open**. The tray reveals AFTER RAIN. In **Artwork**, find EAU DE PARFUM on `sleeve-top`. Edit the text and use **Top** to check the small subtitle. The 12 layers contain a drawn arch with a striped wash, the tray and a linked UV mask. The UV plate should match the unedited one.

![Before and after the small subtitle edit at lower left](assets/mist-edit.webp)

![Front, closed short side, rear edge and two unfolded components](assets/mist-views.webp)

## Fold 72%

[Open cocoa](https://yuyou-dev.github.io/OpenBox3D/?example=cocoa) · [cocoa.boxproj](../examples/cocoa.boxproj) · [Artwork screenshot](assets/cocoa-artwork.webp) · `?example=cocoa`

![Cocoa sleeve with a red band and three geometric shapes](../app/public/gallery/cocoa.webp)

**Brief** — Use the 142 × 76 × 19 mm Fold cocoa sleeve. Wrap a warm red band across the adjoining panels. Keep both ends open.

**Revision** — Change only Flavor · Band to #146A65. Keep the lettering, the three cocoa shapes and the dimensions intact.

![Red and teal versions keep the same type, shapes and spacing](assets/cocoa-edit.webp)

Select **Flavor · Band**, enter `#146a65` in **Hex color**, then press Enter or move focus out of the field. Inspect the folded edge and the flat design. The nine layers include an ink band beneath an independent transparent graphic. The original has no finish plate. Expect a structure PDF, RGB review and diagnostics in the batch.

![Front, open end, back and unfolded cocoa band](assets/cocoa-views.webp)

## Source and limits

These are fictional design studies made for this candidate. The cover images come from the workbench. Each project embeds its graphics. The three designs use sbs350 and 3 mm bleed. Board thickness, surface settings and studio lighting have different purposes. Stock codes, weights, flavor copy and preview colors are illustrative. Confirm dimensions, legal labeling, fonts, artwork and finishes before any production. See [sources and terms](rights.md).

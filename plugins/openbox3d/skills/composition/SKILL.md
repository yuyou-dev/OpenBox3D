---
name: composition
description: "Use for a complete carton concept, box template choice, typography, panel placement, editable mathematical linework, folded visual review or adapting a featured OpenBox3D sample. 适用于整盒排版、选款、水波纹和真实成型检查。"
---

# Compose on the folded object

Follow the workspace skill for identity and writes. Translate the brief into hierarchy, location, stock, ink, reading direction and an editable layer list. Start with the intended viewing distance. Leave reserve space near cuts and folds. Keep copy, image masks and each finish independently editable.

Read `box3d_catalog` with scope featured, then the exact tpl and box. The returned coordinates are millimetres. A stock's thickness affects geometry. A paper or film choice changes surface appearance. Pick a relevant example if it fits, otherwise design from the actual blank.

For the spring tea brief, the following is a complete first draft based on the installed artwork. Check the result before applying. Use the requested name, dimensions and language.

```json
{"action":"create","example":"tea","name":"春涧 · 溪山初醒"}
```

For a new design with original text and linework, use an explicit placement per layer.

```json
{
  "action":"create","tpl":"ste","name":"溪上",
  "box":{"L":80,"W":40,"H":120,"matId":"sbs350","bleed":3},
  "materials":{"paper3d":"ivory-uncoated","paperTint3d":"#f4eedc"},
  "layers":[
    {"id":1,"kind":"text","content":"溪上","font":"Noto Serif SC","size":17,"weight":700,"color":"#163e32","finish":"foil","placement":{"panelId":"front","v":0.3}},
    {"id":2,"kind":"text","content":"SPRING   /   FIRST PICK","size":3,"color":"#163e32","placement":{"panelId":"front","v":0.48}},
    {"id":3,"kind":"image","name":"水波","w":120.9,"h":34,"pattern":{"type":"waves","lines":27,"amplitudeMm":3,"wavelengthMm":58,"color":"#163e32"},"placement":{"panelId":"front","across":["side-right"],"v":0.77}},
    {"id":4,"kind":"text","content":"绿茶   ·   置于阴凉干燥处","size":3.6,"color":"#163e32","placement":{"panelId":"back","v":0.35}}
  ],
  "links":[{"id":5,"sourceId":1,"finish":"emboss","embDir":"up"}]
}
```

- Use placement.u and v for the center in reading coordinates from 0 to 1, then dxMm and dyMm for offsets. Rotation follows panel.up. Avoid combining placement with sheet coordinates. Absolute x and y mean center and baseline for text, upper-left corner for other layers.
- For continuous artwork check neighboring panels in sheet order. Across accepts consecutive rectangular panels sharing a complete vertical crease from left to right. Unbound continuous artwork can extend into cut areas. Inspect every seam and the actual bleed outside a cut. A declared bleed margin alone does not create ink.
- For a new line field, set w and h in mm and keep its recipe with the image. `box3d_pattern` checks the expected dimensions and digest locally. Adjust phase in degrees, line count, amplitude, wavelength and stroke in mm. No external image generator is required.
- Inspect at shelf size and close up. Check the title hierarchy, legibility, line spacing, material contrast, folded direction, joins and unprinted margins. For a slide box inspect closed, half-open and open. Keep inner artwork untouched during a sleeve-only edit.
- Report which angles and files you actually checked. Do not imply a print or physical assembly test.

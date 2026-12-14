[![OpenBox3D. A real editable dieline beside the folded Spring Creek tea carton. Open the project in Live.](docs/assets/hero.webp)](https://yuyou-dev.github.io/OpenBox3D/?example=tea)

# OpenBox3D · [简体中文](docs/zh-CN/README.md)

Describe a box. Get an editable packaging design. Fold it in 3D and take the project with you.

**[Try Live](https://yuyou-dev.github.io/OpenBox3D/?example=tea)** · **[Agent install](#install-with-your-agent)** · **[Run locally](#run-locally)**

**1.0.0-rc.1** · Local candidate · Made by SUVA. The public site and default branch may still show Classic. Use the verified candidate folder to try this version. [Use and licensing](docs/rights.md)

## Install with your agent

Open the verified folder in your coding assistant. Paste this in **the agent chat**. The workbench is where you see the result.

```text
Follow docs/agent/README.md
in this verified OpenBox3D
1.0.0-rc.1 copy. Install
locally, preserve other
plugins and projects, verify
the connection, and open an
editable tea carton.
```

[Full prompt and manual setup](docs/agent/README.md) · [Update or uninstall](docs/agent/README.md#reopen-update-and-remove) · [Other MCP clients](docs/agent/clients.md)

Keep the local workbench open. In a new task with the OpenBox3D plugin selected, try this brief.

> Use the tea example. Create an editable 80 × 40 × 120 mm straight-tuck carton with dark green text, fine waves, ivory paper and a raised gold title “春涧”. Show me the front and back.

Then ask **“Change only the front title from 春涧 to 春山. Keep both finishes, the waves and the back label.”**

[![The front title changes by one character. The red seal, river and lower caption stay in place.](docs/assets/tea-edit.webp)](docs/examples.md#spring-creek)

Look for the correct project, a saved revision and two linked title layers. Choose **Undo** to get 春涧 back. The pictures show real projects. We tested local MCP calls and browser receipts. A new host choosing tools from these prompts still needs verification.

## Try it by hand

[Open the Live workbench](https://yuyou-dev.github.io/OpenBox3D/) and choose **Spring Creek**. No account, plugin or local server is needed on Live.

On a small screen, tap **Inspect** at bottom right for **Flat** and **Play**, then **Done**. Tap a title on the box and its name ↗ below to edit. **Artwork** has **Layers** and **Edit** in the bottom bar. Use **↓** to download. The box icon takes you home to **Open file**.

1. In **3D**, choose **Flat** and press **Play**. Rotate it and pick the front title. In **Artwork**, select the gold foil source to edit its text. The linked emboss follows.
2. Check the front and back. The first edit saves a personal copy. Choose the original sample again for a fresh start.
3. Wait for **Saved in browser**, then **Download project**. Use **Open file** to reopen the `.boxproj` or move to the local app. Clearing site data can remove browser copies.
4. In **Export**, choose **Generate batch** and **Download ZIP**. Check the RGB review, structural dieline, finish plates and diagnostics. Keep the editable project separately.

<details>
<summary>Watch the fold and title change · short animated preview</summary>

![The flat sheet folds into a tea carton, rotates, then changes its front title.](docs/assets/fold.webp)

</details>

[Static cover and demo transcript](docs/demo.md) · [What the PDFs contain](docs/delivery.md)

## Run locally

Use a fresh copy of the trusted candidate and npm with Node.js 20.19+ on the 20 line or 22.12+. In the project root run

```sh
npm ci
npm run build
npm start
```

Open the printed `127.0.0.1` address. Choose **New box** or import a copy. The local library defaults to `data/`. Stop with Ctrl+C and run `npm start` to reopen it. Back up your projects before moving the folder. [Storage, backups and Classic files](docs/migration.md)

You can design by hand without AI, Blender or a print compiler. Installation downloads dependencies. 3D needs WebGL 2. A failed 3D view leaves 2D editing and backups available. The plugin uses this local service. Live and the development preview use separate browser storage.

## Three projects to make your own

| [Spring Creek](https://yuyou-dev.github.io/OpenBox3D/?example=tea) | [Mist Garden](https://yuyou-dev.github.io/OpenBox3D/?example=mist) | [Fold 72%](https://yuyou-dev.github.io/OpenBox3D/?example=cocoa) |
| --- | --- | --- |
| [![Green tea carton](app/public/gallery/tea.webp)](docs/examples.md#spring-creek) | [![Fragrance drawer and tray](app/public/gallery/mist.webp)](docs/examples.md#mist-garden) | [![Geometric cocoa sleeve](app/public/gallery/cocoa.webp)](docs/examples.md#fold-72) |
| Edit the gold title. | Edit the sleeve subtitle. | Recolor the band. |
| [Tea file](examples/tea.boxproj) | [Mist file](examples/mist.boxproj) | [Cocoa file](examples/cocoa.boxproj) |

[Open the walkthroughs](docs/examples.md) for the prompts, unfolded artwork, camera views, sources and expected edits. Use **Download raw file** on GitHub to save each `.boxproj`.

## From structure to review

Choose among [eight box types](docs/templates.md). Set dimensions and stock, place text, images or shapes on a panel, then lock or hide layers. Check paper, film, foil, relief and spot UV under different lighting. Compare the actual plates at the same revision. Visual settings and approximate CMYK drafts cannot approve production. Ask your printer to verify tolerances, materials, color and a physical sample.

## Develop and contribute

- [Plugin and marketplace](docs/agent/README.md) · [14 MCP tools](docs/agent/tools.md) · [Privacy and support](docs/agent/privacy.md)
- [Run the checks and preview Pages](docs/testing.md) · [Add a box type](.github/CONTRIBUTING.md) · [Brand and media sources](docs/brand/README.md)
- [Bring a Classic project forward](docs/migration.md) · [Classic at its original commit](https://github.com/yuyou-dev/OpenBox3D/tree/d4c6ff6ee6f06cd53671facc42d49d941c8e6934)

## Community

[Issues](https://github.com/yuyou-dev/OpenBox3D/issues) · [Pull requests](https://github.com/yuyou-dev/OpenBox3D/pulls) · [Security reports](.github/SECURITY.md). Share an anonymized example and the version you used. Keep confidential artwork private.

**WeCom technical group** · QR code pending. Joining is optional. [Community guide](docs/community.md)

## Use and credits

**Source Available policy under review.** The proposed terms allow individual design work, paid commissions and ordinary workstation design by employees at no charge. Shared deployment, integration, hosting, resale and white-label use require separate authorization. The owner has yet to issue terms for the new work. Hold distribution of this candidate. Classic retains its MIT notice.

[Current notice](LICENSE) · [Policy and commercial use](docs/rights.md) · [Classic MIT](docs/Classic-MIT.txt) · [Third-party credits](docs/THIRD-PARTY-NOTICES.txt)

Made by SUVA

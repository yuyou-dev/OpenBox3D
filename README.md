**OpenBox3D** · Describe a box. Edit the design. [简体中文](docs/zh-CN/README.md)<br>
**[Try Live](https://yuyou-dev.github.io/OpenBox3D/?lang=en)** · **[Install via agent](#install-with-your-agent)** · **[Run locally](#run-locally)** · [MIT](LICENSE) · [Enterprise support](#community)

# [![OpenBox3D · SUVA · Spring tea carton in the workbench, with a raised gold title beside its unfolded artwork](docs/assets/hero.webp)](https://yuyou-dev.github.io/OpenBox3D/?example=tea&view=three&lang=en)

**Release candidate.** The live site may run a different version. [Preview this build](#preview-live) or [open the tea project](examples/tea.boxproj?raw=1). Switch between English and 中文 for the first steps. Advanced controls, some diagnostics and artwork remain in Chinese.

> Make an 80 × 40 × 120 mm tea carton called 春涧. Wrap fine green waves around the sides. Raise the gold title so it catches the light.

Send that brief to a connected coding agent, or choose **Spring tea** on the home page. In **Artwork**, select the front title and change it to **春山**. The relief follows the text. Check that the back still reads **春涧**, then choose **Undo** in Artwork. On a phone, open **Layers** to select a title, then **Properties** to edit it.

![Close views of the original title, the revised title with emboss, and the revised title with foil alone](docs/assets/revision.webp)

[Watch the 29-second demo](docs/assets/demo.mp4?raw=1) · [Captions](docs/assets/demo.vtt) · [Still frame](docs/assets/poster.webp) · [Follow the steps](examples/README.md#walkthrough)

## Install with your agent

Open your verified copy in a coding agent. Copy the entire code block into the conversation. Use the matching application and plugin from the same checkout.

```text
Verify OpenBox3D 1.0.0-rc.17,
use docs/agent/README.md to
install and test this copy
and its plugin in isolation,
keep my files and setup intact,
make an editable 春涧 tea box,
change its title, show undo and
reopen, and keep my files local.
```

If the pasted text differs, use **View and copy manually** below the install button or copy the block above. The [full prompt and guide](docs/agent/README.md) cover source checks, updates, removal and recovery. A fresh task may be needed for tool discovery. Check the local URL, plugin version and active project before approving edits. The demo shows real MCP calls using a prepared design. A new host may interpret the brief differently.

## Run locally

For manual editing, use Node.js 20.19+ on the 20 line or 22.12+, and npm. In the verified application folder run

```sh
npm run check:upstream
npm ci
npm run build
npm start
```

Open the `127.0.0.1` address in the terminal. Select **EN** if needed. Choose **Choose a box** to start from a structure or **Import project** to open a copy. Return with **Home**. Press Ctrl+C in the terminal to stop. The default library lives in `~/.openbox3d/library-v2`. Keep a portable backup outside it. Manual editing needs no plugin, image service or Blender.

## Preview Live

Open [the Live workbench](https://yuyou-dev.github.io/OpenBox3D/?lang=en) in a WebGL 2 browser. To preview this exact version, use the verified local folder after `npm ci`.

```sh
npm run build:pages
npm run preview
```

Follow the printed URL ending in `/OpenBox3D/`. Live uses the same editor and stores changes in this browser. The site address, port and browser profile identify the library. Download a **.boxproj** via **Project file** before clearing site data or moving to another browser. Import it into the local app for agent tools and access to your local library.

## Three designs to take apart

| Tea · 春涧 | Fragrance · 雾庭 | Cacao · 折线 |
| --- | --- | --- |
| [![Gold title on a folded green tea carton](docs/assets/tea.webp)](https://yuyou-dev.github.io/OpenBox3D/?example=tea&view=three&lang=en) | [![A lavender drawer with the inner message showing](docs/assets/mist.webp)](https://yuyou-dev.github.io/OpenBox3D/?example=mist&view=three&lang=en) | [![Amber sleeve with a continuous rust-red band](docs/assets/cocoa.webp)](https://yuyou-dev.github.io/OpenBox3D/?example=cocoa&view=three&lang=en) |
| Keep the foil. Remove just the relief. | Slide the tray out. Change only the subtitle. | Recolor one band across three faces. |
| [Open](https://yuyou-dev.github.io/OpenBox3D/?example=tea&view=three&lang=en) · [Project](examples/tea.boxproj?raw=1) | [Open](https://yuyou-dev.github.io/OpenBox3D/?example=mist&view=three&lang=en) · [Project](examples/mist.boxproj?raw=1) | [Open](https://yuyou-dev.github.io/OpenBox3D/?example=cocoa&view=three&lang=en) · [Project](examples/cocoa.boxproj?raw=1) |

[View the backs, dielines, prompts and reproducible design inputs](examples/README.md). On GitHub, use **Download raw file** if the file viewer opens.

## From artwork to a review set

![Artwork view with the foil title selected, 25 editable layers and its linked emboss control](docs/assets/workbench.webp)

Choose a structure, dimensions and stock. Edit text, artwork and linked finishes on the dieline. In **3D & finish**, fold the carton and inspect the paper, glare and seams. In **Review**, compare the faces. Save a revision before opening **Export**.

[![The real workbench folds and turns the carton under side light](docs/assets/fold.webp)](docs/assets/demo.mp4?raw=1)

The tea project exports a review PDF, a DXF dieline, separate foil and emboss PDFs and a diagnostic report. Other structures and finishes have different output options. [Check units, bleed, coverage and warnings](docs/delivery.md). The printer must verify the structure and physical proof before production.

## Development and previous projects

- [Native MCP tools](docs/agent/tools.md) · [Codex setup](docs/agent/README.md) · [Claude Code, Cursor and stdio](docs/agent/clients.md) · [Privacy](docs/agent/privacy.md)
- [Run checks and contribute a structure](.github/CONTRIBUTING.md) · [Shared source inventory](docs/upstream.json) · [Submission checklist](.github/PULL_REQUEST_TEMPLATE.md)
- **Earlier work.** Keep your original library and open files with the matching application. Import a copy of a supported project, then check dimensions, artwork and plates. Classic projects may need to be rebuilt. [Previous version](https://github.com/yuyou-dev/OpenBox3D/tree/d4c6ff6) · [Classic MIT notice](docs/Classic-MIT.txt)

<!-- openbox3d:community -->
## Community

**Enterprise support** · For help with deployment, integration or training, scan the code with WeChat or WeCom to join the official OpenBox3D group. Commercial use requires neither membership nor a support purchase.

<img src="docs/community/wecom-group.png" width="180" alt="OpenBox3D group invitation">

Updated 2026-12-15

[Report a bug or suggest a feature](https://github.com/yuyou-dev/OpenBox3D/issues/new/choose) without personal or client data. For sensitive issues, follow the [security guide](.github/SECURITY.md) and keep details private.
<!-- /openbox3d:community -->

## Use and attribution

OpenBox3D and its companion plugin are open source under the [MIT License](LICENSE). Commercial use, self-hosting, integration, modification and resale are welcome. Keep the copyright and license notices with copies or substantial portions. [License scope](docs/rights.md) · [Third-party notices](app/public/THIRD-PARTY-NOTICES.txt)

Made by **SUVA**.

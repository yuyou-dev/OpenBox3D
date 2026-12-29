**OpenBox3D** · Describe a box. Edit the design. [简体中文](docs/zh-CN/README.md)<br>
**[Try Live](https://yuyou-dev.github.io/OpenBox3D/?lang=en)** · **[Install via agent](#install-with-your-agent)** · **[Run locally](#run-locally)** · [MIT](LICENSE) · [Enterprise support](#community)

# [![OpenBox3D · Umbra with full gold sides, Flux with rippling silver foil and Nova with a holographic lid](docs/assets/hero.webp)](https://yuyou-dev.github.io/OpenBox3D/?example=umbra&view=three&lang=en)

Turn [Umbra](https://yuyou-dev.github.io/OpenBox3D/?example=umbra&view=three&lang=en) to catch the recessed lines on its full gold sides. Slide open [Flux](https://yuyou-dev.github.io/OpenBox3D/?example=flux&view=three&lang=en) to see the ripples in silver foil. Tilt [Nova](https://yuyou-dev.github.io/OpenBox3D/?example=nova&view=three&lang=en) to shift the holographic lid from ice blue to violet.

**Make it yours.** [Download Umbra](examples/umbra.boxproj?raw=1). In Artwork change UMBRA to SOLAR. Watch the raised lettering follow, then try Undo. The Live site is rebuilt from main after every check passes. [Preview this checkout](#preview-live).

**[What changed in v1.0.0-rc.22](CHANGELOG.md)** · [Rigid drawer and magnetic book box](docs/rigid-case-review.md) now support continuous paper proofs. No rigid box is approved for production.

## Install with your agent

Paste this into Codex, Claude Code or another assistant that can run commands on your computer. No fork, download or version number needed in advance. The assistant clones the repository, starts the workbench, opens it in its built-in browser when it has one and connects itself.

```text
Please install and open OpenBox3D from https://github.com/yuyou-dev/OpenBox3D.
Follow INSTALL.md to connect this assistant,
check that it works and keep my projects and settings intact.
If INSTALL.md is missing, stop and tell me.
```

The [installation guide](INSTALL.md) tells the agent how to find the version, start the workbench and check the connection. Your host may ask for permission. Start a new conversation afterwards so it loads the tools. Tested on macOS and Linux; on Windows use WSL. [Updates and removal](docs/agent/README.md) · [Other clients](docs/agent/clients.md)

## Check a folding carton from flat dieline to folded proof

The Umbra carton starts from a parametric dieline. Change the inside size or the board and OpenBox3D redraws the cuts, creases, glue flap and tuck flaps with board allowances. Umbra is 88 × 48 × 144 mm inside on 0.45 mm board, so its panels are 48.45, 88.45, 48.45 and 88.90 mm wide.

[![Umbra exported from the workbench: a 1:1 review proof with bleed, the DXF dieline with cut and crease layers, and separate foil, emboss and deboss plates](docs/assets/dieline.webp)](docs/delivery.md)

Use **Export** to review the Umbra carton with your printer and die maker before tooling. Rigid proofs have separate paper sheets and a board reference DXF. The following files describe the carton example.

- **Dieline DXF** at 1:1 in millimetres with separate `CUT` and `CREASE` layers
- **Review proof PDF** with artwork, 3 mm bleed and the cut and crease lines
- **Finish plates** as separate PDFs for foil, emboss and deboss, on the same sheet as the dieline
- **Preflight report** with bleed, cut spacing, registration and image resolution warnings

Choose from 95 structures in 17 families, including tuck-end cartons, folding drawers, mailers and trays. For rigid proofs, search for [RLB](docs/rlb-review.md) (lid and base), [RDR or RBM](docs/rigid-case-review.md) (drawer or magnetic book box). The other 14 rigid designs remain unavailable. Existing files can still be opened for review. The image shows real exports from the Umbra example with dimension labels added for illustration. Exports are drafts. Confirm the structure, board and a physical sample with your printer before production. [Delivery checklist](docs/delivery.md)

## Run locally

For manual editing, use Git, Node.js 20.19+ on the 20 line or 22.12+, and npm. Then run

```sh
git clone --depth 1 https://github.com/yuyou-dev/OpenBox3D.git
cd OpenBox3D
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

## Black stock collection

| UMBRA · 日蚀 | FLUX · 引力 | NOVA · 棱光 |
| --- | --- | --- |
| [![UMBRA · 日蚀](docs/assets/umbra.webp)](https://yuyou-dev.github.io/OpenBox3D/?example=umbra&view=three&lang=en) | [![FLUX · 引力](docs/assets/flux.webp)](https://yuyou-dev.github.io/OpenBox3D/?example=flux&view=three&lang=en) | [![NOVA · 棱光](docs/assets/nova.webp)](https://yuyou-dev.github.io/OpenBox3D/?example=nova&view=three&lang=en) |
| Carton · Gold foil and relief | Drawer · Full silver side | Lid and base · Holographic foil |
| [Open](https://yuyou-dev.github.io/OpenBox3D/?example=umbra&view=three&lang=en) · [Project](examples/umbra.boxproj?raw=1) | [Open](https://yuyou-dev.github.io/OpenBox3D/?example=flux&view=three&lang=en) · [Project](examples/flux.boxproj?raw=1) | [Open](https://yuyou-dev.github.io/OpenBox3D/?example=nova&view=three&lang=en) · [Project](examples/nova.boxproj?raw=1) |

[Explore all six examples and their editable recipes](examples/README.md). Full-panel foil reaches folds and cut edges. Check registration, cracking and die clearance with the printer before production. These previews are unapproved drafts.

## Classic examples and walkthrough

[Spring tea](https://yuyou-dev.github.io/OpenBox3D/?example=tea&view=three&lang=en) ([file](examples/tea.boxproj?raw=1)) · [Mist Garden](https://yuyou-dev.github.io/OpenBox3D/?example=mist&view=three&lang=en) ([file](examples/mist.boxproj?raw=1)) · [Fold cocoa](https://yuyou-dev.github.io/OpenBox3D/?example=cocoa&view=three&lang=en) ([file](examples/cocoa.boxproj?raw=1))

See the tea carton [before and after editing](docs/assets/revision.webp), [its layers](docs/assets/workbench.webp) and [the fold](docs/assets/fold.webp). [Watch the 29-second tea demo](docs/assets/demo.mp4?raw=1) · [Captions](docs/assets/demo.vtt) · [Still frame](docs/assets/poster.webp) · [Follow the steps](examples/README.md#walkthrough)

The tea project exports a review PDF, a DXF dieline, foil and emboss plates and a diagnostic report. Other structures and finishes have different [delivery options](docs/delivery.md).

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

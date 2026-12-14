# OpenBox3D

Design packaging in layers, fold it in 3D and take an editable file with you. · [中文安装](docs/agent/zh-CN.md)

[Design with an agent](docs/agent/README.md) · [Run locally](#run-locally) · [Review drafts](docs/delivery.md)

[![Spring Creek. A folded tea carton with a raised foil title and a continuous river landscape.](app/public/gallery/tea.webp)](examples/tea.boxproj)

**Local candidate 1.0.0-rc.1** · Made by SUVA. The public site and default branch may still serve Classic.

## Run locally

Use a trusted candidate checkout and Node 20.19+ on the 20 line or 22.12+ with npm.

```sh
npm ci
npm run build
npm start
```

Open the loopback URL printed by the terminal. Choose Spring Creek, open Artwork, change the front title from 春涧 to 春山, then download the .boxproj. Reopen it as a new copy. **Export** creates review PDFs and a diagnostics report. Confirm dimensions, materials and tolerances before production.

执行上方命令，打开终端显示的本机地址。选择春涧，在图稿内将正面题字改为春山，下载工程再导入。交付页可生成评审稿与诊断单。工艺和结构仍需打样。

[Contribution guide](.github/CONTRIBUTING.md) · [Security](.github/SECURITY.md) · [Use and rights](docs/rights.md)

Source Available policy under review. Individual work, including commissions, and ordinary employee design on a workstation are intended to be free. Shared deployment, integration, hosting, white-label use and resale require separate authorization. New terms remain unissued. Classic retains its [MIT notice](docs/Classic-MIT.txt).

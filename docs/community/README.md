# Maintaining the official group invitation

[中文维护说明](#维护官方交流群入口)

The workbench and both READMEs share `wecom-group.png` and `group.json` in this directory. The optional enterprise support invitation is generated with the image. Run `npm run check:community` to check both languages. Use [GitHub](https://github.com/yuyou-dev/OpenBox3D/issues/new/choose) for ordinary feedback and follow the [security guide](../../.github/SECURITY.md) for sensitive issues.

1. Confirm the intended group and approval to share its code. Replace only `docs/community/wecom-group.png` with the reviewed PNG. Keep personal details out of the image.
2. From the repository root, run `node app/scripts/community.mjs check`. It never writes. A new image should trigger a digest mismatch. Compare the printed PNG SHA-256 with the approved file before changing `sha256` in `group.json`. You can also calculate it independently with `shasum -a 256 docs/community/wecom-group.png`.
3. Set `enabled` to `true`, set `updated` to the first active day (`YYYY-MM-DD`) and use `validBefore: null` for no scheduled cutoff. For a temporary code use the **first invalid day**. For example, `"2026-12-22"` turns it off at midnight on December 22 in Taipei (UTC+8).
4. Run the following from the repository root, review both README changes and rebuild the local and static versions. Check the image and links on each surface. The tool verifies dates, the PNG signature and the digest. It does not scan a code or verify admission.

```sh
node app/scripts/community.mjs sync
node app/scripts/community.mjs check
```

`sync` updates only the marked sections of [English](../../README.md) and [Chinese](../zh-CN/README.md). Keep one ordered pair of `<!-- openbox3d:community -->` and `<!-- /openbox3d:community -->` in each. Keep all references to the PNG inside the markers. If an enabled image is unavailable, sync removes it from both sections and keeps the feedback links. Check fails until the invitation is valid or deliberately disabled and the sections match.

**Before every release**, run the check again. Static Markdown cannot expire automatically. Schedule removal before a temporary code expires. To withdraw it, set `enabled` to `false`, run both commands above and rebuild. The updated documents and builds must reach readers before the cutoff. Removing an image does not revoke a code or erase earlier copies.

## 维护官方交流群入口

工作台和中英文首页共用本目录的 `wecom-group.png` 与 `group.json`。可选的企业支持说明和群码一起生成、一起撤下。`npm run check:community` 可核对两种语言。一般问题请到 [GitHub 反馈](https://github.com/yuyou-dev/OpenBox3D/issues/new/choose)，敏感问题请按[安全说明](../../.github/SECURITY.md)私下报告。

1. 确认群归属和展示授权，检查图片不含个人信息。只替换经核对的 `docs/community/wecom-group.png`。
2. 在仓库根目录运行只读命令 `node app/scripts/community.mjs check`。换图后摘要通常会不一致。核对新文件来源和显示的 PNG SHA-256，再填写 `group.json` 的 `sha256`。也可用 `shasum -a 256 docs/community/wecom-group.png` 独立计算。
3. 将 `enabled` 设为 `true`，`updated` 填生效首日，格式为 `YYYY-MM-DD`。长期码的 `validBefore` 填 `null`。临时码填**失效首日**，例如 `"2026-12-22"` 表示台北时间 12 月 22 日零时起停用。
4. 依次执行下列命令，核对中英文首页差异，重新构建本机版和静态版，逐处查看图片与链接。工具只校验日期、PNG 文件标识和摘要，不扫码，也不确认实际入群。

```sh
node app/scripts/community.mjs sync
node app/scripts/community.mjs check
```

`sync` 仅更新[英文首页](../../README.md)和[中文首页](../zh-CN/README.md)中的指定区块。每份文件都须保留上文所示的一对标记，只在标记内引用图片。失效、未生效、配置错误或缺图时，同步会撤图并保留反馈入口。只有图片有效或明确停用，且两份正文都已同步时，检查才会通过。

**每次发布前**重跑检查。静态 Markdown 不会自动撤图，请在临时码到期前安排下线。停用时将 `enabled` 设为 `false`，执行上述两条命令并重新构建。应在到期前完成文档和应用更新。撤图不会注销群码，也无法删除历史副本。

# Community links and WeCom

The optional WeCom group is closed in this candidate. Keep [Issues](https://github.com/yuyou-dev/OpenBox3D/issues) available with or without the group. Follow the [security guide](../.github/SECURITY.md) for sensitive reports.

## Update or remove the image

1. Use only an owner-approved PNG without personal details, location metadata or an external tracking address. Store the one image at `app/public/community.png`. Check its expiry and record the approval separately.
2. Set `enabled` in [community.js](../app/src/community.js) to true and set `updated` to the approval date in YYYY-MM-DD form. The home and editor help dialogs use the same component and asset for both local and Live builds.
3. The two READMEs are static Markdown. Replace the pending text and add an image with meaningful alt text and the same date. The root path is `app/public/community.png`. The Chinese page uses `../../app/public/community.png`. Keep the issue link and optional wording.
4. Run `npm run check`. Inspect both builds under their actual base paths and on a phone-sized viewport. Test a missing image in a disposable build. Check that work can continue without joining. Review any cached site files before a separately approved release.
5. To withdraw the code, turn the switch off, clear the date, remove the asset from the candidate and restore both pending notices. Rebuild **both** bundles. Turning off a component alone still leaves an image in the public folder. A published code could remain in earlier downloads and history. Ask the owner to invalidate it.

## 社区入口与企业微信

本候选不开放扫码。[问题反馈](https://github.com/yuyou-dev/OpenBox3D/issues)始终可用，敏感问题按[安全说明](../.github/SECURITY.md)处理。

经权利人确认后，仅将批准的 PNG 放到 `app/public/community.png`，检查有效期并去掉个人信息、定位和追踪地址。把[同一配置](../app/src/community.js)的 `enabled` 设为 true，`updated` 填写实际确认日期。首页与编辑器帮助共用该配置。两份 README 用静态 Markdown，分别引用 `app/public/community.png` 与 `../../app/public/community.png`，附替代文字、日期、自愿加入说明和备用反馈链接。

运行 `npm run check`，分别检查本机和子路径静态站、窄屏、文件缺失和跳过入群的操作。撤下时关闭开关、清空日期、移除该文件、恢复两份文字提示，重新构建两个版本。只关闭开关仍会把公开目录中的图片打入站点。已经分发的下载和历史可能保留旧图，需要请群主令旧码失效。

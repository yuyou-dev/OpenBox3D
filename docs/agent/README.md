# Design a box with your agent

[简体中文](zh-CN.md) · [Client settings](clients.md) · [Tool reference](tools.md) · [Privacy and support](privacy.md)

**Local candidate 1.0.0-rc.1** · Use the matching, trusted source package. The [repository](https://github.com/yuyou-dev/OpenBox3D) may still serve Classic. Do not install this candidate from the default branch. The repository marketplace is independent of the public plugin directory.

## Paste into your coding agent

Open the verified local folder in your agent. Paste this in the **agent conversation**. Keep the workbench available for visual checks and hand edits.

> Install OpenBox3D 1.0.0-rc.1 from this verified local candidate in a separate folder following docs/agent/README.md. Check the version, Node, npm, existing installation and intended paths first. Preserve my projects and other plugins. Run the local workbench on loopback and use the matching local plugin or stdio settings. Ask before using accounts, sending assets or accepting terms. Verify the real service, plugin and selected page. Make an editable spring tea carton with built-in waves, foil and raised lettering. Open it, change only the title, confirm the revision and show me how to undo. Give me the available review drafts and missing checks, then show me how to reopen, update and uninstall.

If the host already has this folder open, the shorter prompt works too.

> Follow docs/agent/README.md in this verified OpenBox3D 1.0.0-rc.1 copy. Install locally, preserve other plugins and projects, verify the connection, and open an editable tea carton.

The host may request permission to run local commands. A host without a browser can give you the workbench link. A fresh task may be needed for new tools to appear.

## Install by hand

Use Node.js 20.19+ on the 20 line, or 22.12+ and npm. Start in the source root. Leave the first terminal running.

```sh
npm run plugin:preflight
npm ci
npm run build
npm start
```

Before rebuilding in this same folder, save open projects and stop the server with Ctrl+C. Run `npm start` again after the build, then use the new URL.

Open the printed loopback URL. The default library is `data/` within this installation. To keep the library separate, choose an empty folder before first launch with `OPENBOX3D_DATA_DIR`. Keep using it in **both** terminals. The initial npm installation downloads locked dependencies. If the host CLI is unavailable, use the [standard client instructions](clients.md).

In another terminal in the same folder, with the same environment, check that the Codex CLI has the plugin commands. Install the repository marketplace package and test its actual cache.

```sh
codex plugin --help
npm run plugin:install
npm run plugin:check
```

The installer pins the repository's [catalog](../../.agents/plugins/marketplace.json) and [companion](../../plugins/openbox3d/plugin.json) in a local, digest-named snapshot. This lets Codex keep finding the package if you move the application. It registers **openbox3d@openbox3d-local** via the Codex CLI, verifies cached bytes and starts a real stdio check. It uses the current Codex home and a connection record under `~/.openbox3d/`. Use absolute paths for custom `OPENBOX3D_PROFILE` and `CODEX_HOME` settings. Pass the same settings to the host. After switching the selected library or removing the connection, start a new task. Old processes check the selection before each request. No other plugin is selected for changes.

Look for `stdio: true` in the JSON, matching versions and the expected URL. Check the listed tabs. A working check process does not prove a new conversation loaded its tools. To create a separate example through this installed cache, run `npm run agent:smoke -- --create` and follow the returned openUrl. Without `--create`, the check reads only.

## Send your first brief

Try the tea brief in a new local Codex task with OpenBox3D selected.

> Use the tea example. Create an editable 80 × 40 × 120 mm straight-tuck carton with dark green text, fine waves, ivory paper and a raised gold title “春涧”. Show me the front and back.

Open the returned link. Check the front title, back label and two independent finish layers before requesting a revision.

> Change only the front title from 春涧 to 春山. Keep the gold foil, raised lettering, wave pattern, size and back label.

The selected tab, project ID and saved revision must match. The title source and its linked relief should change together. The agent checks the foreground receipt and reopens the saved data. Inspect the actual drawing as well. Try undo and redo in the workbench. To see a proposal first, include “show me the plan before applying it”.

> Remove the raised plate from this title. Keep the foil. Export client review drafts and the remaining finish plate, then list any issues.

Keep the bound tab visible. The workbench generates the ZIP. Match the request, archive revision, PDF checksums and warnings. Save a portable `.boxproj` for editing. Drafts have no print approval. See [delivery](../delivery.md).

## Reopen, update and remove

| Situation | Action |
| --- | --- |
| Reopen | Run `npm start` in the selected checkout, open its current URL, then open your saved project. Start a fresh task if the service restarted. |
| Same installation | Repeat `npm run plugin:install`. Matching registrations are checked in place. |
| Move or upgrade | Keep a portable backup, the old checkout and its data. Prepare the trusted new checkout with `npm ci` and `npm run build`. Stop the old server with Ctrl+C. Use the same external library or a **copy** of the stopped data folder. Start the new server, check `npm run plugin:preflight`, then run `npm run plugin:install -- --replace` and `npm run plugin:check`. Reopen the host task. |
| Roll back | Stop the new service. Run `npm run plugin:restore` to select the previous managed companion and connection. Start the retained matching checkout and verify it there. Restore your backed-up projects separately if needed. |
| Remove | Stop the workbench and close the task. Run `npm run plugin:uninstall` from the installation in its original environment. The app source and project library remain. If you used a separate client configuration, remove just its openbox3d entry. |

## If something fails

- **Different instance, version or cache.** Compare the printed workspace, profile and data directory. Use the same Node and matching source version. Keep other registrations intact. Inspect an unmanaged collision before changing it.
- **Locked or occupied folder.** Check for another active workbench. After a crash, keep the old lock and back up the library before investigating. Continue testing with a fresh, separate empty folder.
- **No page or missing tools.** Run `npm start`, open its current address, verify the cache, then select OpenBox3D in a fresh local task. The static site and the development preview do not accept MCP edits.
- **Two tabs, old revision or disconnect.** Identify the intended project and complete session ID. Reopen that project, release an obsolete binding from the workbench and bind again. Do not assume that the last focused tab is correct.
- **Pending, conflict or uncertain write.** Protect local changes in a backup or copy. Re-read the project, version and acknowledgement. Retry only the exact plan and digest on the same live connection. If that plan expired, inspect the saved result before staging another one.
- **No printer profile or print service.** Use the review PDF and diagnostics. This build does not include a specialist press compiler.

For a direct repository install, other hosts and reproducible local tests, see [client settings](clients.md). See [proposed terms](../rights.md) before redistribution.

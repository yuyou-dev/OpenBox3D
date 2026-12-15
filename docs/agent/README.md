# Make a carton with your agent

[简体中文](zh-CN.md) · [Claude Code and Cursor](clients.md) · [Native tools](tools.md) · [Privacy and support](privacy.md)

**Local candidate 1.0.0-rc.11** needs the corresponding application and plugin. Use the reviewed local copy for this candidate. The repository's default branch may contain a different version. This candidate has no public release or directory listing.

## Paste this into your coding agent

> Verify the source, version and checksum of OpenBox3D 1.0.0-rc.11, use my verified copy or download only from a confirmed release with an independently supplied checksum, follow docs/agent/README.md in a separate folder, preserve my projects and other plugins, start the local workbench, connect and check the matching plugin or stdio client, then make an editable tea carton titled 春涧 with waves, foil and raised type, show both sides, change just the front title to 春山, verify the page receipt and show me how to undo, export, reopen and uninstall without sharing my artwork, accepting terms or approving print on my behalf.

Open the verified folder in your agent first. When source verification is missing, obtain the trusted package or commit and its verification information before running project commands. Avoid installing an unverified default branch or a similarly named package. Your host may request permission for local commands. A new conversation may be needed to load the tools. A host without browser access can give you the workbench link.

## Verify the source

For a Git checkout, compare the origin with the [project repository](https://github.com/yuyou-dev/OpenBox3D), the complete commit ID with a trusted release record and the working tree with the reviewed files. For an archive, compare its SHA-256 with an independently received value before unpacking. Check the name and version in [package.json](../../package.json). The later plugin digest checks package consistency. It cannot authenticate a download on its own.

## Install by hand

Use separate absolute paths for the project library (`OPENBOX3D_DATA_DIR`), connection profile (`OPENBOX3D_PROFILE`) and host (`CODEX_HOME`). Keep them outside one another. The defaults already do this. To use a direct client with another workbench, choose a separate connection profile. A managed install will preserve your direct selection and its backup.

Use Node.js 20.19+ on the 20 line, or 22.12+ and npm. Start with a clean application folder. If a similarly named plugin already exists, inspect its source and use a separate host profile for this trial.

**Terminal one** starts in the folder containing `package.json`. Check the environment and selected locations before continuing. Keep the last command running.

```sh
npm run plugin:preflight
npm run check:upstream
npm ci
npm run build
npm start
```

The initial dependency installation normally connects to the package registry. Open the current `127.0.0.1` address printed by the local service. It selects a port automatically. The default project library is `~/.openbox3d/library-v2` and the connection profile is `~/.openbox3d/agent-v2`. To use other locations, set `OPENBOX3D_DATA_DIR` and `OPENBOX3D_PROFILE` to separate absolute paths before startup. Keep the environment consistent in both terminals. The client must use the same connection profile. Keep older application libraries separate.

**Terminal two** starts in the same application folder. For a Codex CLI with plugin support, run the commands below. Other hosts can use [standard MCP settings](clients.md).

```sh
codex plugin --help
npm run plugin:install
npm run plugin:check
```

The installer takes a digest-named snapshot of the [repository marketplace](../../.agents/plugins/marketplace.json) and [companion](../../plugins/openbox3d/plugin.json). It registers `openbox3d@openbox3d` through the Codex CLI, checks the installed bytes and tests the cached launcher against your local service. Keep the matching application and installed dependencies available. The companion loads the application's own MCP adapter.

Check `stdio: true`, versions, `entry`, `url`, the project library and `pages`. If the list is empty, open the workbench and run the check again. A successful check verifies that process. Start a fresh host task with OpenBox3D enabled to verify conversational tool discovery.

## Make and revise your first draft

> Design an editable 80 × 40 × 120 mm straight-tuck tea carton. Add a gold title 春涧 with raised lettering, fine green waves and an independent back label. Show me the folded front and back.

For a reproducible first run, `npm run agent:smoke` reads the available tools and structure. To save a separate local draft, run `npm run agent:smoke -- --create`. **Each run with `--create` adds a new draft.** Open the returned `openUrl`. Check the title, pattern, linked relief and back text in the artwork and folded views.

For a standard MCP setup without Codex, run `npm run plugin:check -- ./plugins/openbox3d` and `npm run agent:smoke -- --source`. Use `npm run agent:smoke -- --source --create` to save a new draft. The source check alone cannot verify discovery inside your chosen host.

> Change only the front title from 春涧 to 春山. Preserve the foil, relief, pattern and back label.

Match the complete session ID in the page's connection details, project ID and saved revision. The relief follows the source text. Verify the exact plan's page receipt, then inspect the text, finish and back panel. Try undo and redo in the workbench. Wait for saving to finish before the next change. To review a proposal first, ask the agent to preview it before applying.

> Inspect the artwork and finish plates. Export the available portable project and review drafts from the workbench. Tell me which checks failed or still need review.

Available exports depend on the structure and project state. Check the files themselves and their revision. Keep a portable project copy. Screens, software checks and drafts do not establish physical fit, colour approval or printer acceptance.

## Reopen, update or remove

| Situation | Action |
| --- | --- |
| Reopen | Run `npm start` in the selected checkout and open the printed URL and saved project. After a restart, use a new task and bind again. |
| Retry | Run `npm run plugin:install` in the same environment. A matching selection and intact cache are checked in place. |
| Upgrade, move or repair | Back up portable projects. Stop the old service and keep the original checkout and full library backup. Preflight, install dependencies and build in the trusted new folder. Prefer a **copy of the stopped library**. Start the new service. In the original connection profile and `CODEX_HOME`, verify paths and run `npm run plugin:install -- --replace`, then `npm run plugin:check`. |
| Roll back | Stop the new service. From the currently selected checkout with the matching library, run `npm run plugin:restore` to select the previous managed plugin and connection. Start the retained matching application with its original data settings and verify it there. Restore backed-up project data separately if needed. |
| Remove | Save your work, close the task and stop the service. Run `npm run plugin:uninstall` in the matching environment. Application source and projects stay in place. To remove just one of several clients sharing the profile, remove only that client's entry. |

## Troubleshooting

- **Version, location or cache mismatch.** Compare the selected source and paths. Preserve unknown registrations. Reserve `--replace` for an intentional update or repair of your own managed installation.
- **Occupied library.** Check for another active service. Preserve the existing folder and any lock. Troubleshoot with a fresh empty location.
- **No tools.** Use the local service URL, verify the plugin is enabled and confirm the host received any custom `OPENBOX3D_PROFILE`. The static demo has no local MCP connection.
- **Disconnected page, switched projects or unsaved work.** Preserve current edits. Check the complete session ID, release any obsolete binding from the workbench and connect again.
- **Uncertain result.** Read the project and acknowledgement first. Retry only the original plan and digest. If the source changed, review the differences and prepare again.
- **No Blender or external image tools.** Continue with local artwork, mathematical patterns and WebGL review. Obtain permission before any external image transfer or paid operation.

See [tool usage](tools.md), [client settings and isolated tests](clients.md), [privacy boundaries](privacy.md) and the [license status](../../LICENSE).

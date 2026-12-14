---
name: finishes
description: "Use for OpenBox3D paper, film, foil, spot UV, raised or recessed artwork, individual finish plates, DPI checks and unsigned review delivery. 适用于纸张、覆膜、局部工艺、工艺分版和交付诊断。"
---

# Check every plate

Follow the workspace skill before writes. Read `box3d_materials`, then the saved project and its actual revision.

- The structural board belongs to box.matId. Changing it can move the artwork. Change paper3d, paperTint3d, film3d or a supported finish parameter in materials to adjust appearance without changing stock. A preview light, camera or display switch is not a press setting.
- A drawing may be its own foil layer. To add relief on top of it, add `links:[{sourceId:1,finish:"emboss",embDir:"up"}]` after checking that 1 identifies the desired original. Use down for a recess. Do not add a duplicate plate when one already exists. Linked artwork follows the source. Use unlinkFinishLayerIds only for an intentional independent mask.
- To retain gold while removing relief, read both exact IDs and remove only the relief layer with `remove:[2]` in the bundled tea example. Protect the foil source and every other layer. Check the prepare summary and the plate list. Turning off relief in the preview cannot remove a real plate. Check the saved revision and actual browser view after apply and any user undo.
- Read `box3d_inspect` on the saved revision for effective image DPI, empty or missing artwork, stock and plate candidates. A missing image can block part of a batch. Keep successful files, list failed ones and identify the affected layers. Resolve stale revisions before exporting.
- Request `box3d_export` with the exact bound id, revision and bindingId while the workbench is visible, clean and ready. Keep the tab open. Inspect `box3d_context` for exportRequest and match the requestId in `box3d_exports`. Read the matching archive key and report. Verify the revision, PDF hashes, warnings, process list and failed items before sharing the loopback download. For timeout or a detached session, check existing archives before requesting a new export.
- The browser can also export manually. Ask for actual file readback when the customer needs independent verification. Do not claim visual inspection based on a hash. RGB and plate drafts are unsigned. Color management, tooling, stock, registration and physical proofs need the printer and a human sign-off.

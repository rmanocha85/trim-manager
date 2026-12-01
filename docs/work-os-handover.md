# Work OS — development handover

Updated Tuesday, December 1, 2026. Start with `$work-os`, [AGENTS.md](../AGENTS.md), [development workflow](work-os-development-workflow.md), [shared controls](work-os-shared-controls.md), [UI plan](work-os-ui-plan.md), and [pending work](planned-improvements.md). No patient data belongs here.

## Current change batch

**Implemented, tested and deployed:** [PR #8](https://github.com/rmanocha85/trim-manager/pull/8), merged as `2a2b584`, removes the touchscreen opacity override so a laptop's secondary touchscreen no longer defeats mouse/trackpad hover. Copies reveal on field hover or keyboard focus; larger touch targets and touch-only visibility remain. CSS version `20261201-copy-hover1`. [Pages deployment succeeded](https://github.com/rmanocha85/trim-manager/actions/runs/46679341565); both changed public assets match committed bytes. Synthetic copy checks pass locally and against hosted assets across all ten app views, including hybrid cascade, clipboard failure and zero record writes; syntax passes for 248 modules. The actual laptop Chrome also passed hover, focus and reload checks using the published CSS and a synthetic field (fine primary pointer, secondary coarse pointer, 10 touch points). No patient data, persistence code or browser storage changed.

**Separate unreleased work preserved:** `codex/roster-last-billing-hover` at `6b1be16` remains in the permanent checkout. Its Roster last-billing-date hints are implemented/tested locally, not included in this copy-control release. Billing redesign is outside this batch.

## Previous released batch

**Implemented, tested and deployed:** [PR #7](https://github.com/rmanocha85/trim-manager/pull/7) merged as `955f09f` after Rahul authorized publication. Assets `20261130-roster-edit1`; permanent checkout returned to `main`. [Pages deployment succeeded](https://github.com/rmanocha85/trim-manager/actions/runs/46533334352). All 11 changed public assets match committed bytes. Live hosted checks passed for Roster startup/search focus, menu colours/Edit placement, patient form, phone panel and Ava cancellation using synthetic intercepted data with zero data writes.

- Opening Work OS defaults to Roster and focuses Search patients after loading. Explicit links to other apps and recovered patient forms/dialogs retain their own destination/focus. Billing-oriented browser checks now select Billing explicitly.
- TRIM My/Other Patients have coloured menu actions and Edit patient in the bottom-right cell. The editor has aligned demographic fields, visible psychiatric/palliative checkboxes, separate Ava/Family contacts cards and a final Save/Cancel row.
- The shared contact panel has written Edit/Make primary buttons and clear Primary badges. The same patient's contact or Ava save preserves unfinished general details; blocked contacts remain viewable with an explanation. Scoped persistence, identity/concurrency guards, failure retry, cancellation and Billing/Notes preservation remain intact.
- The maintained TRIM intake helper/workflow was corrected separately to retain verified boolean primary/secondary flags and preserve contact metadata. The specifically requested contact correction was verified in the local roster; no patient information or live roster copies are included in this repository.
- Validation: 381 unit tests and syntax for 248 modules pass. New startup/editor checks and the affected shared-control, phone, names, local/cloud startup, Other Patients and billing workflows pass using synthetic records. Six older browser failures were reproduced on the unchanged baseline and recorded in the pending list; this is not a claim that the complete browser suite is green. Detailed evidence belongs in the batch commit/PR.
- **Computer-only product:** Rahul confirmed exclusive desktop/laptop use. Future work prioritizes mouse, keyboard, clear hover/focus behaviour, efficient entry and desktop/laptop window sizes. Mobile-specific design/touch checks are not routine deliverables; existing responsive safeguards remain. AGENTS and the shared plans record this.

## Current verified production release

- Deployed application: `2a2b584`, copy CSS `20261201-copy-hover1`, [PR #8](https://github.com/rmanocha85/trim-manager/pull/8). Other assets retain their prior release versions; the roster editor release `955f09f` (PR #7) is included. Production: https://rmanocha85.github.io/trim-manager/public/ . Previous names release `a2f9c51` (`20261130-names3`, PRs #5 and #6) is included.
- Shared names display/copy Last, First (Preferred), omit middle names only where boundaries are known, and keep full source identities and all recorded names searchable. Shared copy, compact phone controls, guarded Ava editing and prior menu fixes are included. Prior release evidence: [PR #4](https://github.com/rmanocha85/trim-manager/pull/4) (`24b4069`, copy1), [PR #3](https://github.com/rmanocha85/trim-manager/pull/3) (`e8404d6`), [PR #2](https://github.com/rmanocha85/trim-manager/pull/2) (`ed5b996`, patient-edit1).
- Notes retains unit rounds, focus problems, background-job safeguards, approval/handoff, protected pending reset, PDF forms, session renewal and deferred import results. Development does not authorize clinical writes beyond a specifically requested, verified correction.

## Project, ownership and preserved work

- Repository: `rmanocha85/trim-manager`, origin `https://github.com/rmanocha85/trim-manager.git`. Permanent checkout: `C:/Users/rmano/Documents/Codex/work-os`; Work OS project `8a21e16f-7751-42b1-a496-30f9368833fe`. One owner per batch and short-lived feature branches. The installed launcher/desktop shortcuts use this permanent checkout; service remains on demand.
- Keep **TRIM Notes Dev** open. Do not edit/overwrite protected legacy `C:/Users/rmano/Documents/Codex/trim-app`; snapshot, manifest and Git bundle remain in sibling `work-os-preserved-notes-20261129`. This batch changed only a shared-module version reference in the current Notes UI and did not touch the legacy checkout.
- The prior integration worktree is `C:/Users/rmano/.codex/worktrees/work-os-pending-fixes/trim-app`. New sequential work uses the permanent checkout. Keep pending tasks only in the pending list and durable UI decisions in the shared plans; verify hosted assets before calling the next release live.

# Work OS — development handover

Updated Tuesday, December 1, 2026. Start with `$work-os`, [AGENTS.md](../AGENTS.md), [development workflow](work-os-development-workflow.md), [shared controls](work-os-shared-controls.md), [UI plan](work-os-ui-plan.md), and [pending work](planned-improvements.md). No patient data belongs here.

## Current change batch

**Implemented and tested locally; not deployed:** branch `codex/roster-last-billing-hover` now contains the approved Billing redesign, the Roster last-billing hover change (`6b1be16`) and all five requested 114 presets (stroke was added in `4a14841`). Assets use `20261201-billing-focus1`. This is working code, not just the earlier mockup; production remains the release below.

- Billing left cards retain identity/chart links and add family calling, the same full Roster menu and icon-only patient history. Edit patient opens the existing Roster form; returning preserves unfinished billing. Prior billing stays bottom-left, next 114 due bottom-right, and a separate checked calendar shows complete saved/imported codes for the selected date. Unsaved input has no billed badge.
- The right panel is billing-only: no Documents, Billing history or hospital management. Hospital/114 restrictions remain. TRIM Notes moved to the footer beside Work OS, preserving its local launch/deep links and clinical drafts.
- 114 presets now total 15: original ten plus Acute stroke 436, Electrolyte abnormalities 276.1, Aspiration/pneumonia 485 + 507, Peripheral edema 782.3 and Acute UTI 599. No clinical data or historical billing was edited by this build.
- Validation: 386 unit tests and syntax for 251 modules pass. Synthetic browser checks cover the new desktop/laptop layout, all presets, saved-only indicators, both roster owners, history navigation, shared contact/Ava saves/cancellation/failure/concurrency, hospital restrictions/return, footer Notes/navigation/recovery, intake, names across apps and hosted renewal. Older affected selectors were updated for the approved placement changes. The six previously established unrelated browser failures remain in the pending list; this is not a claim that the entire browser suite passed.
- Durable design/ownership decisions are in the shared controls/UI plan. Rahul authorized deployment on December 1. PR #9 is prepared; the published laptop copy-hover fix from PR #8 is included. Deployment verification is pending.

## Current verified production release

- Deployed application: `2a2b584`, copy CSS `20261201-copy-hover1`, [PR #8](https://github.com/rmanocha85/trim-manager/pull/8). Other assets retain their prior release versions; the roster editor release `955f09f` (PR #7) is included. Production: https://rmanocha85.github.io/trim-manager/public/ . Previous names release `a2f9c51` (`20261130-names3`, PRs #5 and #6) is included.
- Shared names display/copy Last, First (Preferred), omit middle names only where boundaries are known, and keep full source identities and all recorded names searchable. Shared copy, compact phone controls, guarded Ava editing and prior menu fixes are included. Prior release evidence: [PR #4](https://github.com/rmanocha85/trim-manager/pull/4) (`24b4069`, copy1), [PR #3](https://github.com/rmanocha85/trim-manager/pull/3) (`e8404d6`), [PR #2](https://github.com/rmanocha85/trim-manager/pull/2) (`ed5b996`, patient-edit1).
- Notes retains unit rounds, focus problems, background-job safeguards, approval/handoff, protected pending reset, PDF forms, session renewal and deferred import results. Development does not authorize clinical writes beyond a specifically requested, verified correction.

## Project, ownership and preserved work

- Repository: `rmanocha85/trim-manager`, origin `https://github.com/rmanocha85/trim-manager.git`. Permanent checkout: `C:/Users/rmano/Documents/Codex/work-os`; Work OS project `8a21e16f-7751-42b1-a496-30f9368833fe`. One owner per batch and short-lived feature branches. The installed launcher/desktop shortcuts use this permanent checkout; service remains on demand.
- Keep **TRIM Notes Dev** open. Do not edit/overwrite protected legacy `C:/Users/rmano/Documents/Codex/trim-app`; snapshot, manifest and Git bundle remain in sibling `work-os-preserved-notes-20261129`. This batch changed only a shared-module version reference in the current Notes UI and did not touch the legacy checkout.
- The prior integration worktree is `C:/Users/rmano/.codex/worktrees/work-os-pending-fixes/trim-app`. New sequential work uses the permanent checkout. Keep pending tasks only in the pending list and durable UI decisions in the shared plans; verify hosted assets before calling the next release live.

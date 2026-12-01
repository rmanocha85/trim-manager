# Work OS — development handover

Updated Tuesday, December 1, 2026. Start with `$work-os`, [AGENTS.md](../AGENTS.md), [development workflow](work-os-development-workflow.md), [shared controls](work-os-shared-controls.md), [UI plan](work-os-ui-plan.md), and [pending work](planned-improvements.md). No patient data belongs here.

## Current change batch

**Implemented, tested and deployed:** [PR #9](https://github.com/rmanocha85/trim-manager/pull/9), merged as `2f33c92`, contains the approved Billing redesign, Roster last-billing hover and all five requested 114 presets. Assets use `20261201-billing-focus1`; the published laptop copy-hover fix (`20261201-copy-hover1`, PR #8) is preserved. [Pages deployment succeeded](https://github.com/rmanocha85/trim-manager/actions/runs/46729697881); all eight changed public assets match committed bytes. The permanent checkout is back on `main`.

- Billing left cards retain identity/chart links and add family calling, the same full Roster menu and icon-only patient history. Edit patient opens the existing Roster form; returning preserves unfinished billing. Prior billing stays bottom-left, next 114 due bottom-right, and a separate checked calendar shows complete saved/imported codes for the selected date. Unsaved input has no billed badge.
- The right panel is billing-only: no Documents, Billing history or hospital management. Hospital/114 restrictions remain. TRIM Notes moved to the footer beside Work OS, preserving its local launch/deep links and clinical drafts.
- 114 presets now total 15: original ten plus Acute stroke 436, Electrolyte abnormalities 276.1, Aspiration/pneumonia 485 + 507, Peripheral edema 782.3 and Acute UTI 599. No clinical data or historical billing was edited by this build.
- Validation: 386 unit tests and syntax for 251 modules pass. Synthetic browser checks cover the new desktop/laptop layout, all presets, saved-only indicators, both roster owners, history navigation, shared contact/Ava saves/cancellation/failure/concurrency, hospital restrictions/return, footer Notes/navigation/recovery, intake, names across apps and hosted renewal. Older affected selectors were updated for the approved placement changes. The six previously established unrelated browser failures remain in the pending list; this is not a claim that the entire browser suite passed.
- Live hosted verification passed with intercepted synthetic Google data and zero data writes: billing-only panel, left-card phone/history/full editor, all 15 presets, prior/next/billed indicators, footer Notes and desktop/laptop layout. Billing and all-app copy-hover checks were repeated after incorporating PR #8. Durable decisions remain in the shared controls/UI plan.

## Current verified production release

- Deployed application: `2f33c92`, Billing assets `20261201-billing-focus1`, [PR #9](https://github.com/rmanocha85/trim-manager/pull/9). Production: https://rmanocha85.github.io/trim-manager/public/ . Includes laptop copy-hover release `2a2b584` (PR #8), roster editor `955f09f` (PR #7) and prior shared-name releases.
- Shared names display/copy Last, First (Preferred), omit middle names only where boundaries are known, and keep full source identities and all recorded names searchable. Shared copy, compact phone controls, guarded Ava editing and prior menu fixes are included. Prior release evidence: [PR #4](https://github.com/rmanocha85/trim-manager/pull/4) (`24b4069`, copy1), [PR #3](https://github.com/rmanocha85/trim-manager/pull/3) (`e8404d6`), [PR #2](https://github.com/rmanocha85/trim-manager/pull/2) (`ed5b996`, patient-edit1).
- Notes retains unit rounds, focus problems, background-job safeguards, approval/handoff, protected pending reset, PDF forms, session renewal and deferred import results. Development does not authorize clinical writes beyond a specifically requested, verified correction.

## Project, ownership and preserved work

- Repository: `rmanocha85/trim-manager`, origin `https://github.com/rmanocha85/trim-manager.git`. Permanent checkout: `C:/Users/rmano/Documents/Codex/work-os`; Work OS project `8a21e16f-7751-42b1-a496-30f9368833fe`. One owner per batch and short-lived feature branches. The installed launcher/desktop shortcuts use this permanent checkout; service remains on demand.
- Keep **TRIM Notes Dev** open. Do not edit/overwrite protected legacy `C:/Users/rmano/Documents/Codex/trim-app`; snapshot, manifest and Git bundle remain in sibling `work-os-preserved-notes-20261129`. This Billing release changes the shared shell Notes navigation placement only; Notes source and the legacy checkout were not edited.
- The prior integration worktree is `C:/Users/rmano/.codex/worktrees/work-os-pending-fixes/trim-app`. New sequential work uses the permanent checkout. Keep pending tasks only in the pending list and durable UI decisions in the shared plans; verify hosted assets before calling the next release live.

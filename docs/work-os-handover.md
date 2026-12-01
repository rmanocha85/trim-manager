# Work OS — development handover

Updated Tuesday, December 1, 2026. Start with `$work-os`, [AGENTS.md](../AGENTS.md), [development workflow](work-os-development-workflow.md), [shared controls](work-os-shared-controls.md), [UI plan](work-os-ui-plan.md), and [pending work](planned-improvements.md). No patient data belongs here.

## Current change batch

**Implemented, tested and deployed:** MAID numbering fix, [PR #11](https://github.com/rmanocha85/trim-manager/pull/11), merged as `3206753`; asset version `20261201-maid-numbering1`. Active and History each start at 1; All keeps combined numbering and search retains selected-list positions. [Pages deployment succeeded](https://github.com/rmanocha85/trim-manager/actions/runs/46758577640), and all four changed public assets match committed bytes. Live hosted-module checks with synthetic in-memory records passed at desktop/laptop widths for Active/History/All, search and move/reactivate; no production patient data was used or changed. Existing MAID loading and six lifecycle/roster tests passed. Pending local Billing card separation/tint changes were excluded.

## Current verified production release

- Deployed application: `3206753`, MAID assets `20261201-maid-numbering1`, [PR #11](https://github.com/rmanocha85/trim-manager/pull/11). Billing remains from `7d7810c`, assets `20261201-compact-cards1`, [PR #10](https://github.com/rmanocha85/trim-manager/pull/10). Includes the Billing redesign and 114 presets from [PR #9](https://github.com/rmanocha85/trim-manager/pull/9) (`2f33c92`). Production: https://rmanocha85.github.io/trim-manager/public/ . Includes laptop copy-hover release `2a2b584` (PR #8), roster editor `955f09f` (PR #7) and prior shared-name releases.
- Shared names display/copy Last, First (Preferred), omit middle names only where boundaries are known, and keep full source identities and all recorded names searchable. Shared copy, compact phone controls, guarded Ava editing and prior menu fixes are included. Prior release evidence: [PR #4](https://github.com/rmanocha85/trim-manager/pull/4) (`24b4069`, copy1), [PR #3](https://github.com/rmanocha85/trim-manager/pull/3) (`e8404d6`), [PR #2](https://github.com/rmanocha85/trim-manager/pull/2) (`ed5b996`, patient-edit1).
- Notes retains unit rounds, focus problems, background-job safeguards, approval/handoff, protected pending reset, PDF forms, session renewal and deferred import results. Development does not authorize clinical writes beyond a specifically requested, verified correction.

## Project, ownership and preserved work

- Repository: `rmanocha85/trim-manager`, origin `https://github.com/rmanocha85/trim-manager.git`. Permanent checkout: `C:/Users/rmano/Documents/Codex/work-os`; Work OS project `8a21e16f-7751-42b1-a496-30f9368833fe`. One owner per batch and short-lived feature branches. The installed launcher/desktop shortcuts use this permanent checkout; service remains on demand.
- Keep **TRIM Notes Dev** open. Do not edit/overwrite protected legacy `C:/Users/rmano/Documents/Codex/trim-app`; snapshot, manifest and Git bundle remain in sibling `work-os-preserved-notes-20261129`. PR #9 placed TRIM Notes in the footer; this compact-card release leaves Notes unchanged. Notes source and the legacy checkout were not edited.
- The prior integration worktree is `C:/Users/rmano/.codex/worktrees/work-os-pending-fixes/trim-app`. New sequential work uses the permanent checkout. Keep pending tasks only in the pending list and durable UI decisions in the shared plans; verify hosted assets before calling the next release live.

# Work OS — development handover

Updated Tuesday, December 1, 2026. Start with `$work-os`, [AGENTS.md](../AGENTS.md), [development workflow](work-os-development-workflow.md), [shared controls](work-os-shared-controls.md), [UI plan](work-os-ui-plan.md), and [pending work](planned-improvements.md). No patient data belongs here.

## Current change batch

**Implemented and tested locally; not deployed:** clearer Billing card separation and removal of the redundant heading/help row, release branch `codex/billing-separation-release`, integrating MAID release `3206753` (PR #11). Billing CSS/shell asset version `20261201-card-separation2`; deployment is authorized and pending.

- Billing unit groups no longer form a continuous light panel. Individual cards have stronger outlines, a subtle shadow and visible gaps. The date area uses the same background as the rest of the card, per the latest correction. The selected card has a stronger green treatment and room badge. Compact geometry, shared patient controls and stable sidebar behaviour remain.
- Removed the repeated Concern/Routine Billing title and help row above search; the selected sidebar item identifies the mode, and the Billing section retains its accessible mode label. Search and the editor start at the top. Notes is unchanged.
- Validation: Billing module syntax plus the existing `billing-redesign` and `billing-cards` synthetic browser checks pass, including all section positions, desktop/laptop layout, long names, missing/ambiguous contacts, copy/history/menu actions, billing draft retention and save-failure/cancel handling. Synthetic screenshots inspected. The previously recorded unrelated browser failures remain in the pending list.

MAID integration: [PR #11](https://github.com/rmanocha85/trim-manager/pull/11) (`3206753`) is deployed and verified, including all four changed assets and synthetic hosted numbering checks. [Pages run](https://github.com/rmanocha85/trim-manager/actions/runs/46758577640) succeeded. This Billing release preserves its per-list numbering, MAID/OAT assets and cache versions unchanged.

## Current verified production release

- Deployed application: `3206753`, MAID assets `20261201-maid-numbering1`, [PR #11](https://github.com/rmanocha85/trim-manager/pull/11). Billing remains from `7d7810c`, assets `20261201-compact-cards1`, [PR #10](https://github.com/rmanocha85/trim-manager/pull/10). Includes the Billing redesign and 114 presets from [PR #9](https://github.com/rmanocha85/trim-manager/pull/9) (`2f33c92`). Production: https://rmanocha85.github.io/trim-manager/public/ . Includes laptop copy-hover release `2a2b584` (PR #8), roster editor `955f09f` (PR #7) and prior shared-name releases.
- Shared names display/copy Last, First (Preferred), omit middle names only where boundaries are known, and keep full source identities and all recorded names searchable. Shared copy, compact phone controls, guarded Ava editing and prior menu fixes are included. Prior release evidence: [PR #4](https://github.com/rmanocha85/trim-manager/pull/4) (`24b4069`, copy1), [PR #3](https://github.com/rmanocha85/trim-manager/pull/3) (`e8404d6`), [PR #2](https://github.com/rmanocha85/trim-manager/pull/2) (`ed5b996`, patient-edit1).
- Notes retains unit rounds, focus problems, background-job safeguards, approval/handoff, protected pending reset, PDF forms, session renewal and deferred import results. Development does not authorize clinical writes beyond a specifically requested, verified correction.

## Project, ownership and preserved work

- Repository: `rmanocha85/trim-manager`, origin `https://github.com/rmanocha85/trim-manager.git`. Permanent checkout: `C:/Users/rmano/Documents/Codex/work-os`; Work OS project `8a21e16f-7751-42b1-a496-30f9368833fe`. One owner per batch and short-lived feature branches. The installed launcher/desktop shortcuts use this permanent checkout; service remains on demand.
- Keep **TRIM Notes Dev** open. Do not edit/overwrite protected legacy `C:/Users/rmano/Documents/Codex/trim-app`; snapshot, manifest and Git bundle remain in sibling `work-os-preserved-notes-20261129`. PR #9 placed TRIM Notes in the footer; this compact-card release leaves Notes unchanged. Notes source and the legacy checkout were not edited.
- The prior integration worktree is `C:/Users/rmano/.codex/worktrees/work-os-pending-fixes/trim-app`. New sequential work uses the permanent checkout. Keep pending tasks only in the pending list and durable UI decisions in the shared plans; verify hosted assets before calling the next release live.

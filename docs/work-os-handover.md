# Work OS — development handover

Updated Tuesday, December 1, 2026. Start with `$work-os`, [AGENTS.md](../AGENTS.md), [development workflow](work-os-development-workflow.md), [shared controls](work-os-shared-controls.md), [UI plan](work-os-ui-plan.md), and [pending work](planned-improvements.md). No patient data belongs here.

## Current change batch

**Implemented and tested locally; not deployed:** Billing phone placement (`codex/billing-phone-placement`). The primary-family phone sits directly below Billing History, with Copy immediately to its right on hover/focus. History and the three-dot menu share the top row. Shared phone/copy handlers and other app layouts are unchanged; guardian/trustee labels remain visible. CSS/shell/Billing module cache version: `20261201-phone-placement1`.

- Synthetic desktop/laptop checks verify exact icon alignment, stationary hover-copy, keyboard order, copied value without patient selection, missing/ambiguous contacts, full menu/history actions, stable sidebar and draft preservation through failed contact saves/cancellation. Existing Billing card browser checks and module syntax pass; synthetic screenshots inspected. Known unrelated checks remain in the pending list.
- The prior card separation, untinted dates and heading removal remain deployed through PR #12. MAID numbering from PR #11 is preserved. This batch changes Billing layout only; Notes and the separate MAID checkout are untouched.

- Preserves the deployed Roster ownership separation from [PR #13](https://github.com/rmanocha85/trim-manager/pull/13), `3ad3267`, including its module/cache versions.
- **Local service fix retained separately:** `codex/intake-display-refresh` (`5e02f80`) in the permanent checkout refreshes the private intake display before on-demand shutdown. It passed 24 focused intake/MOST/lifecycle tests, the lifecycle browser check and a completed local processing run with verified cloud display read-back. It was excluded from this website-only release; no patient details belong here.

## Current verified production release

- Deployed application: `3ad3267`, Roster assets `20261201-roster-ownership1`, [PR #13](https://github.com/rmanocha85/trim-manager/pull/13). Retains Billing CSS/shell assets `20261201-card-separation2`, [PR #12](https://github.com/rmanocha85/trim-manager/pull/12). Preserves MAID assets `20261201-maid-numbering1` from [PR #11](https://github.com/rmanocha85/trim-manager/pull/11) (`3206753`) and the compact-card/sidebar release [PR #10](https://github.com/rmanocha85/trim-manager/pull/10) (`7d7810c`). Includes the Billing redesign and 114 presets from [PR #9](https://github.com/rmanocha85/trim-manager/pull/9) (`2f33c92`). Production: https://rmanocha85.github.io/trim-manager/public/ . Includes laptop copy-hover release `2a2b584` (PR #8), roster editor `955f09f` (PR #7) and prior shared-name releases.
- Shared names display/copy Last, First (Preferred), omit middle names only where boundaries are known, and keep full source identities and all recorded names searchable. Shared copy, compact phone controls, guarded Ava editing and prior menu fixes are included. Prior release evidence: [PR #4](https://github.com/rmanocha85/trim-manager/pull/4) (`24b4069`, copy1), [PR #3](https://github.com/rmanocha85/trim-manager/pull/3) (`e8404d6`), [PR #2](https://github.com/rmanocha85/trim-manager/pull/2) (`ed5b996`, patient-edit1).
- Notes retains unit rounds, focus problems, background-job safeguards, approval/handoff, protected pending reset, PDF forms, session renewal and deferred import results. Development does not authorize clinical writes beyond a specifically requested, verified correction.

## Project, ownership and preserved work

- The Billing release used an isolated checkout to avoid the concurrent MAID work; the permanent checkout was not switched or overwritten.
- Repository: `rmanocha85/trim-manager`, origin `https://github.com/rmanocha85/trim-manager.git`. Permanent checkout: `C:/Users/rmano/Documents/Codex/work-os`; Work OS project `8a21e16f-7751-42b1-a496-30f9368833fe`. One owner per batch and short-lived feature branches. The installed launcher/desktop shortcuts use this permanent checkout; service remains on demand.
- Keep **TRIM Notes Dev** open. Do not edit/overwrite protected legacy `C:/Users/rmano/Documents/Codex/trim-app`; snapshot, manifest and Git bundle remain in sibling `work-os-preserved-notes-20261129`. PR #9 placed TRIM Notes in the footer; this compact-card release leaves Notes unchanged. Notes source and the legacy checkout were not edited.
- The prior integration worktree is `C:/Users/rmano/.codex/worktrees/work-os-pending-fixes/trim-app`. New sequential work uses the permanent checkout. Keep pending tasks only in the pending list and durable UI decisions in the shared plans; verify hosted assets before calling the next release live.

# Work OS — development handover

Updated Tuesday, December 1, 2026. Start with `$work-os`, [AGENTS.md](../AGENTS.md), [development workflow](work-os-development-workflow.md), [shared controls](work-os-shared-controls.md), [UI plan](work-os-ui-plan.md), and [pending work](planned-improvements.md). No patient data belongs here.

## Current change batch

**Implemented, tested and deployed:** compact Billing cards and stable Billing sidebar, [PR #10](https://github.com/rmanocha85/trim-manager/pull/10), merged as `7d7810c`. Asset version `20261201-compact-cards1`. [Pages deployment succeeded](https://github.com/rmanocha85/trim-manager/actions/runs/46756042762); all five changed public assets match committed bytes. The permanent checkout is back on `main`.

- Cards group room/name with the existing phone/history/full Roster menu; PHN, age, MOST and saved billed codes sit together underneath. Prior/next dates remain in the bottom strip. Desktop cards are about 120px high; narrow columns wrap tools below names. Shared copy/chart/phone/menu behaviour and billing persistence are preserved.
- Billing navigation precedes the optional calendar in visual and keyboard order. All five sections reserve the same scrollbar space; History no longer moves the menu. The service date and History date filter remain independent. Notes launch/navigation and source were not changed.
- Validation: 386 unit tests and syntax for 251 modules pass. Synthetic browser checks pass for compact cards, long names/empty demographics/ambiguous contacts, all five sidebar positions at 1440/1024px, dates, billing modes, long History scrolling, hospital restrictions and shared contact/Ava saves, cancellation, failure and concurrency. Desktop/laptop screenshots inspected. The shared-control focus assertion now waits for the dialog close event instead of racing it.
- Live hosted verification passed at 1440/1024px with intercepted synthetic Google data and zero real data writes: compact cards, stable navigation across all five Billing sections, unchanged service dates, phone/history/full editor, saved indicators and retained billing drafts. Desktop/laptop screenshots inspected.
- One broader `roster-billing` save-status assertion fails identically on unchanged `8e0d775`; tracked in the pending list alongside the six established unrelated browser failures. No claim that the full browser suite passed. No production patient data was used or modified. Durable layout decisions are in the UI plan.

## Current verified production release

- Deployed application: `7d7810c`, Billing assets `20261201-compact-cards1`, [PR #10](https://github.com/rmanocha85/trim-manager/pull/10). Includes the Billing redesign and 114 presets from [PR #9](https://github.com/rmanocha85/trim-manager/pull/9) (`2f33c92`). Production: https://rmanocha85.github.io/trim-manager/public/ . Includes laptop copy-hover release `2a2b584` (PR #8), roster editor `955f09f` (PR #7) and prior shared-name releases.
- Shared names display/copy Last, First (Preferred), omit middle names only where boundaries are known, and keep full source identities and all recorded names searchable. Shared copy, compact phone controls, guarded Ava editing and prior menu fixes are included. Prior release evidence: [PR #4](https://github.com/rmanocha85/trim-manager/pull/4) (`24b4069`, copy1), [PR #3](https://github.com/rmanocha85/trim-manager/pull/3) (`e8404d6`), [PR #2](https://github.com/rmanocha85/trim-manager/pull/2) (`ed5b996`, patient-edit1).
- Notes retains unit rounds, focus problems, background-job safeguards, approval/handoff, protected pending reset, PDF forms, session renewal and deferred import results. Development does not authorize clinical writes beyond a specifically requested, verified correction.

## Project, ownership and preserved work

- Repository: `rmanocha85/trim-manager`, origin `https://github.com/rmanocha85/trim-manager.git`. Permanent checkout: `C:/Users/rmano/Documents/Codex/work-os`; Work OS project `8a21e16f-7751-42b1-a496-30f9368833fe`. One owner per batch and short-lived feature branches. The installed launcher/desktop shortcuts use this permanent checkout; service remains on demand.
- Keep **TRIM Notes Dev** open. Do not edit/overwrite protected legacy `C:/Users/rmano/Documents/Codex/trim-app`; snapshot, manifest and Git bundle remain in sibling `work-os-preserved-notes-20261129`. PR #9 placed TRIM Notes in the footer; this compact-card release leaves Notes unchanged. Notes source and the legacy checkout were not edited.
- The prior integration worktree is `C:/Users/rmano/.codex/worktrees/work-os-pending-fixes/trim-app`. New sequential work uses the permanent checkout. Keep pending tasks only in the pending list and durable UI decisions in the shared plans; verify hosted assets before calling the next release live.

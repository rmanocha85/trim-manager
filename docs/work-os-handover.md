# Work OS — development handover

Updated Monday, December 28, 2026. Start with `$work-os`, [AGENTS.md](../AGENTS.md), [development workflow](work-os-development-workflow.md), [shared controls](work-os-shared-controls.md), [UI plan](work-os-ui-plan.md), and [pending work](planned-improvements.md). No patient data belongs here.

## Current change batch

**December 28 · Patient search.** Deployed and verified on the hosted site. Roster, Billing, Notes and both OAT day searches now ask the browser to suppress saved entries, matching the other patient searches. Live filtering and keyboard controls remain available. Existing browser history stays intact.

**December 26 · Name and PHN copying.** Deployed and verified on the hosted site. Hover over a name or use Tab to reveal two identical icons. Each shows one short hint, “Copy name” or “Copy PHN”. Screen readers retain patient context. The second icon requires a valid PHN. Lists and Billing cards omit PHN digits. Search, editing and chart links are unchanged.

**December 25 TRIM Roster.** Deployed and verified on the hosted site. RCP list sits before Copy visit list in the pinned search row. Click or press Enter to open the private Excel workbook in a new tab and keep the current search and scroll position. The link comes from the connected private roster.

**December 24 TRIM Roster search row.** Deployed and verified. Search and the shortcuts sit in a full-width white row below the green app bar. A divider and a 14 px gap separate the row from the column headings. Both stay pinned. In Other Patients, search narrows to fit the doctor filter and shortcuts on laptops.

**December 24 TRIM Roster.** Deployed and verified. Search and the three shortcuts share one pinned row. More options opens Removed Patients and the optional My Patients and Other Patients views. The rounded sections use Palliative, Active and New. The eye beside Active toggles all descriptions. Units and Past Lists are gone from navigation. Floor groups, patient locations and automatic daily roster copies remain intact.

**December 23 TRIM Roster and Billing History.** Deployed and verified. Roster has one pinned header with six icon labels and slim coloured section bars. Billing History names open Ava when linked. Copy appears on hover or focus. The clock filters the current history by patient. The dollar sign opens that patient's Concern Billing at the current service date.

**December 20 TRIM Roster and Billing.** Deployed and verified on the hosted site. Edit patient accepts a searchable preferred name. The checkmark saves quick notes locally, the trash can offers Undo and Save to Drive writes the pending roster. The Roster legend is gone. TMG sits beside Pleasantview. The laptop Notes checkout remains separate.

**December 17 Billing History, Roster and navigation.** Deployed and verified. **Show all history** clears both patient and date filters. TMG is the last app tab. ADP rows are lavender. Very urgent rows are rose without an outline. Rose wins when both apply and both icons remain visible.

**December 17 TMG and Find patient.** Published and verified. TMG loads the private panel after connection. Use **Connect TMG roster** for a first-time Google file grant when prompted. The footer button or Ctrl+K searches all loaded rosters. Verified overlaps display together, unresolved identities stay separate and Review shows the reason. The local assistant lookup is installed on this computer. See [directory intake and lookup](tmg-directory.md). The separate laptop Notes checkout remains untouched.

**December 17 TRIM Roster and Billing.** Deployed and verified. Click the heart to cycle through palliative (outline), ADP (filled) and off. ADP patients come first in Palliative patients. The individual nurse message reflects the selected status. Billing shows feedback only for entries that need attention. Use Save to Drive for roster changes.

## Current verified production release

- [PR #34](https://github.com/rmanocha85/trim-manager/pull/34) deployed as `a9cdde8` with assets `20261228-search1`. [GitHub Pages](https://github.com/rmanocha85/trim-manager/actions/runs/52375889671) succeeded. The live page and six changed public files matched the merge. Four Chrome suites passed with hosted assets and synthetic records. Tests verified the rendered fields and search behaviour. The isolated profile did not reproduce the original browser popup.

- [PR #33](https://github.com/rmanocha85/trim-manager/pull/33) deployed as `40c6604` with assets `20261226-copytip1`. [GitHub Pages](https://github.com/rmanocha85/trim-manager/actions/runs/51972678410) succeeded. The live page and 16 changed public files matched the merge. Chrome verified a single tooltip per copy action with synthetic records.

- [PR #32](https://github.com/rmanocha85/trim-manager/pull/32) deployed as `4e9791f` with assets `20261226-copy2`. [GitHub Pages](https://github.com/rmanocha85/trim-manager/actions/runs/51968002029) succeeded. The landing page and all 20 changed public files matched the merge. All 410 unit tests, 40 local browser suites and eight hosted browser suites passed using synthetic records.

- [PR #31](https://github.com/rmanocha85/trim-manager/pull/31) deployed as `4590365` with assets `20261225-rcp1`. [GitHub Pages](https://github.com/rmanocha85/trim-manager/actions/runs/51873241447) succeeded. The landing page and all five changed public files matched the merge. Five synthetic browser checks passed with hosted assets. The new-tab test intercepted the workbook request.

- [PR #30](https://github.com/rmanocha85/trim-manager/pull/30) deployed as `0b5054a` with app version `20261224-searchrow1`. The [Pages build](https://github.com/rmanocha85/trim-manager/actions/runs/51629931092) succeeded. The live page and all five changed public files matched the merge. Five browser checks passed with hosted assets and synthetic records.

- [PR #29](https://github.com/rmanocha85/trim-manager/pull/29) deployed as `c799224` with app version `20261224-rounded1`. [GitHub Pages](https://github.com/rmanocha85/trim-manager/actions/runs/51626662710) succeeded. The landing page and all five changed public files matched the merge. All 409 unit tests, 24 local browser scenarios and nine hosted browser scenarios passed using synthetic data.

- [PR #28](https://github.com/rmanocha85/trim-manager/pull/28) deployed as `2da4232` with app version `20261223-slim1`. [GitHub Pages](https://github.com/rmanocha85/trim-manager/actions/runs/51388767766) succeeded. The homepage and all eight changed public files matched the merge. All 408 unit tests passed. Seven browser suites passed with hosted assets and synthetic patients, including Ava links, billing navigation and pinned roster headings.

- [PR #27](https://github.com/rmanocha85/trim-manager/pull/27) deployed as `55b1a04` with assets `20261220-roster1`. [GitHub Pages](https://github.com/rmanocha85/trim-manager/actions/runs/50693884107) succeeded. The homepage and all 12 changed public files matched the merge. All 408 unit tests, 16 local browser suites and six browser suites with hosted assets passed using synthetic records.

- [PR #26](https://github.com/rmanocha85/trim-manager/pull/26) deployed as `88891bc` with assets `20261219-quick-note1`. [GitHub Pages](https://github.com/rmanocha85/trim-manager/actions/runs/50496519572) succeeded. The homepage and all 11 changed public files matched the merge. Seven browser suites passed with hosted assets and synthetic records, including Roster and both Billing modes. Release checkout `C:/Users/rmano/.codex/worktrees/trim-quick-notes/work-os`.

- [PR #25](https://github.com/rmanocha85/trim-manager/pull/25) deployed as `e321b43` with assets `20261217-quick1`. [GitHub Pages](https://github.com/rmanocha85/trim-manager/actions/runs/50230868672) succeeded. The homepage and all eight changed public files matched the merge. Six hosted synthetic suites passed for quick filters, history scrolling, Billing layout, priority colours, roster ownership and TMG. Release checkout `C:/Users/rmano/.codex/worktrees/history-quick-filters/work-os`.

- [PR #24](https://github.com/rmanocha85/trim-manager/pull/24) deployed as `82ee4e3` with assets `20261217-directory1`. [GitHub Pages](https://github.com/rmanocha85/trim-manager/actions/runs/50132142338) succeeded. The homepage and eight changed public files matched the merge. Hosted synthetic tests passed for TMG, file linking and account changes, TRIM ownership, issue priority and OAT chart links. Release checkout `C:/Users/rmano/.codex/worktrees/tmg-search/work-os`.

- [PR #23](https://github.com/rmanocha85/trim-manager/pull/23) deployed as `b3c04d9` with app version `20261217-adp2`. [GitHub Pages deployment](https://github.com/rmanocha85/trim-manager/actions/runs/50125191764) succeeded. The homepage and all 16 changed public files matched the merge byte for byte. Five browser suites passed with hosted assets and synthetic records.
- [Earlier release history](https://github.com/rmanocha85/trim-manager/commits/main/) includes the name, Roster, Billing, OAT, MAID and facility improvements. [Production](https://rmanocha85.github.io/trim-manager/public/).
- Notes retains unit rounds, focus problems, background-job safeguards, approval/handoff, protected pending reset, PDF forms, session renewal and deferred import results. Development does not authorize clinical writes beyond a specifically requested, verified correction.

## Project, ownership and preserved work

- The Billing release used an isolated checkout to avoid the concurrent MAID work; the permanent checkout was not switched or overwritten.
- Repository: `rmanocha85/trim-manager`, origin `https://github.com/rmanocha85/trim-manager.git`. Permanent checkout: `C:/Users/rmano/Documents/Codex/work-os`; Work OS project `8a21e16f-7751-42b1-a496-30f9368833fe`. One owner per batch and short-lived feature branches. The installed launcher/desktop shortcuts use this permanent checkout; service remains on demand.
- Keep **TRIM Notes Dev** open. Do not edit/overwrite protected legacy `C:/Users/rmano/Documents/Codex/trim-app`; snapshot, manifest and Git bundle remain in sibling `work-os-preserved-notes-20261129`. PR #9 placed TRIM Notes in the footer; this compact-card release leaves Notes unchanged. Notes source and the legacy checkout were not edited.
- The prior integration worktree is `C:/Users/rmano/.codex/worktrees/work-os-pending-fixes/trim-app`. New sequential work uses the permanent checkout. Keep pending tasks only in the pending list and durable UI decisions in the shared plans; verify hosted assets before calling the next release live.

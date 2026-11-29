# Work OS — development handover

Updated Sunday, November 29, 2026. Use `$work-os`, AGENTS.md, [development workflow](work-os-development-workflow.md), [shared controls](work-os-shared-controls.md), [UI plan](work-os-ui-plan.md), and [pending work](planned-improvements.md). No patient data belongs here.

## Project and source

- Repository: `rmanocha85/trim-manager`, origin `https://github.com/rmanocha85/trim-manager.git`.
- Permanent checkout and dedicated **Work OS** project: `C:/Users/rmano/Documents/Codex/work-os`; project ID `8a21e16f-7751-42b1-a496-30f9368833fe`, under Projects. The Work OS and TRIM Notes Dev chat shortcuts remain under Active Dev Projects; Rahul confirmed moving both chats into Work OS.
- Integration checkout: `C:/Users/rmano/.codex/worktrees/work-os-pending-fixes/trim-app`, branch `codex/work-os-pending-fixes`, based on `d491b71`; prior fixes `4c17370` and `5e51d85` are included.
- **Protect** the old `C:/Users/rmano/Documents/Codex/trim-app`. Its 232 source-file fingerprints remain unchanged. A durable snapshot, manifest and Git bundle are in sibling `work-os-preserved-notes-20261129`. Notes work was reconciled, not copied wholesale over the current app.
- Keep **TRIM Notes Dev** open. OAT FH APP and MAID App remain archived references. New development chats belong in Work OS.

## Verified release

- Primary/sole family number dials directly. Shared TRIM/Billing/Notes controls; other apps retain their distinct record owners and guarded saves. The approved compact phone revision is described below.
- Palliative individual nurse copy uses only the recorded protocol flag, including My/Other Patients with active issues. Confirmed floor/unit, patient header, signature, one-click clipboard behavior and non-palliative/family messages are preserved.
- Notes includes unit rounds, focus problems, background jobs with stale-result protection, approval/handoff, safe pending reset, PDF form rendering, local-session renewal and deferred import results. New shared controls, normalized search and mobile/tablet layouts remain integrated.
- **Deployed application: `f7a7e01`, release `20261129-workos1`.** [Pages build succeeded](https://github.com/rmanocha85/trim-manager/actions/runs/46287342290); all 35 changed public assets matched Git bytes. Hosted nurse-message and shared-control browser checks passed with synthetic records. Production: https://rmanocha85.github.io/trim-manager/public/ .
- Validation: 376 unit tests, syntax checks for 244 modules, and all 61 browser scenarios passed, including corrected legacy UI/timing checks. Real Poppler rendered a synthetic PDF.
- The permanent checkout has frozen-lockfile dependencies installed. The website protocol handler and TRIM/Stop TRIM desktop shortcuts now point there. Local service was not running during installation and remains on demand; no clinical worker or live record write was invoked for release verification. Launcher rollback files are with the protected source backup.

Current batch: approved compact phone revision implemented and tested on `codex/compact-phone-controls`, release tag `20261129-phone2`; deployment pending. Green row dial + copy icons, written hover/focus labels, compact dots menu with one phone entry, separate all-number panel for dial/copy/edit/add/primary. Verified saves and cancellation return to the panel; guarded owners and OAT patient-phone workflow preserved. Validation: 376 unit tests, syntax for 245 modules, six focused browser scenarios (phone-controls, workos-fixes, shared-patient-controls, roster-billing, oat-actions, patient-layout), with synthetic desktop/mobile screenshots. Clinical demographic review remains separate. Use the permanent checkout with one owner per batch.

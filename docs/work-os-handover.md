# Work OS — development handover

Updated Sunday, November 29, 2026. Use `$work-os`, AGENTS.md, [development workflow](work-os-development-workflow.md), [shared controls](work-os-shared-controls.md), [UI plan](work-os-ui-plan.md), and [pending work](planned-improvements.md). No patient data belongs here.

## Project and source

- Repository: `rmanocha85/trim-manager`, origin `https://github.com/rmanocha85/trim-manager.git`.
- Permanent checkout and dedicated **Work OS** project: `C:/Users/rmano/Documents/Codex/work-os`; project ID `8a21e16f-7751-42b1-a496-30f9368833fe`, in Active Dev Projects.
- Integration checkout: `C:/Users/rmano/.codex/worktrees/work-os-pending-fixes/trim-app`, branch `codex/work-os-pending-fixes`, based on `d491b71`; prior fixes `4c17370` and `5e51d85` are included.
- **Protect** the old `C:/Users/rmano/Documents/Codex/trim-app`. Its 232 source-file fingerprints remain unchanged. A durable snapshot, manifest and Git bundle are in sibling `work-os-preserved-notes-20261129`. Notes work was reconciled, not copied wholesale over the current app.
- Keep **TRIM Notes Dev** open. OAT FH APP and MAID App remain archived references. Old-chat moves require Rahul's sidebar action because Codex returned a source-folder consent requirement; new chats belong in Work OS.

## Current release candidate

- Primary/sole family number dials directly. Three dots contains all saved numbers with dial links, Add/Edit and Choose primary. Shared TRIM/Billing/Notes controls; other apps retain their distinct record owners and guarded saves.
- Palliative individual nurse copy uses only the recorded protocol flag, including My/Other Patients with active issues. Confirmed floor/unit, patient header, signature, one-click clipboard behavior and non-palliative/family messages are preserved.
- Notes includes unit rounds, focus problems, background jobs with stale-result protection, approval/handoff, safe pending reset, PDF form rendering, local-session renewal and deferred import results. New shared controls, normalized search and mobile/tablet layouts remain integrated.
- Release candidate `20261129-workos1`: 376 unit tests and syntax checks for 244 modules passed. All 61 synthetic browser scenarios passed, including targeted reruns after updating legacy UI assertions and timing waits. They cover Notes, all field owners, save/recovery, clipboard, tablet/mobile and hosted adapters. Publication verification is the remaining release step. Prior verified release: `56061cb`; production: https://rmanocha85.github.io/trim-manager/public/ .

After release, replace this status with the verified commit/assets and test results. Keep detailed evidence in the commit; remove completed backlog items. Clinical demographic review is separate from software development.

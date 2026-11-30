# Work OS — development handover

Updated Monday, November 30, 2026. Use `$work-os`, AGENTS.md, [development workflow](work-os-development-workflow.md), [shared controls](work-os-shared-controls.md), [UI plan](work-os-ui-plan.md), and [pending work](planned-improvements.md). No patient data belongs here.

## Project and source

- Repository: `rmanocha85/trim-manager`, origin `https://github.com/rmanocha85/trim-manager.git`.
- Permanent checkout and dedicated **Work OS** project: `C:/Users/rmano/Documents/Codex/work-os`; project ID `8a21e16f-7751-42b1-a496-30f9368833fe`, under Projects. The Work OS and TRIM Notes Dev chat shortcuts remain under Active Dev Projects; Rahul confirmed moving both chats into Work OS.
- Integration checkout: `C:/Users/rmano/.codex/worktrees/work-os-pending-fixes/trim-app`, branch `codex/work-os-pending-fixes`, based on `d491b71`; prior fixes `4c17370` and `5e51d85` are included.
- **Protect** the old `C:/Users/rmano/Documents/Codex/trim-app`. Its 232 source-file fingerprints remain unchanged. A durable snapshot, manifest and Git bundle are in sibling `work-os-preserved-notes-20261129`. Notes work was reconciled, not copied wholesale over the current app.
- Keep **TRIM Notes Dev** open. OAT FH APP and MAID App remain archived references. New development chats belong in Work OS.

## Current local copy-unification batch

- `codex/unify-field-copy`: shared name/PHN/phone clipboard control, consistent feedback/manual fallback and touch targets; missing MAID/OAT name copies added across lists and schedules. Source identifiers, chart links, record ownership and message/photo workflows remain unchanged. Validation passed: 376 unit tests, 247-module syntax check, field-copy matrix across every app, patient-names, workos-fixes, shared-patient-controls, OAT actions, Billing cards, facility roster and phone/menu checks. Covers desktop/tablet/mobile, touch targets, missing fields, manual fallback, save failures/concurrent changes and unchanged records. **Not deployed yet**.

## Current deployed UI batch

- November 30: released `codex/align-remove-patient` through [PR #3](https://github.com/rmanocha85/trim-manager/pull/3). TRIM removal fills the fourth slot on row two; field copies sit to the right and appear on hover/focus (visible on touch); three-dot menus close on a second click using native toggles, including MAID/OAT's shared menu. Included in `main`.
- **Deployed application: `e8404d6`, release `20261129-menu-align1`.** [Pages deployment succeeded](https://github.com/rmanocha85/trim-manager/actions/runs/46443040730); all seven changed public assets match Git bytes. Hosted menu/copy/contact and OAT scenarios passed with isolated synthetic local records. Production: https://rmanocha85.github.io/trim-manager/public/ .
- Release checks passed: 376 unit tests, syntax for 245 modules, patient-removal, workos-fixes, oat-actions and menu/copy browser checks. Covered My/Other Patients at 1440/820/390px, mouse/keyboard toggles, hover/focus/touch copies, removal/cancellation, phone saves/failures/conflicts, Notes draft preservation and MAID/facility controls. Inspected synthetic screenshots; no production records used or separate Notes files changed.

## Included prior releases

- November 29: combined TRIM My/Other Patients menu into one **Edit patient** action with an **Ava EMR number** section. The shared guarded editor saves only Ava and preserves unfinished general fields, including cancellation, failed writes and concurrent conflicts. Other apps without duplicate general-edit actions retain direct Ava menu access.
- Previous application release: `ed5b996`, `20261129-patient-edit1`, via [PR #2](https://github.com/rmanocha85/trim-manager/pull/2). Hosted assets and the synthetic shared-patient-controls scenario were verified at release; this behavior remains included.
- Validation: 376 unit tests; syntax for 245 modules; six focused browser scenarios (shared-patient-controls, other-location, nurse-messages, workos-fixes, roster-billing, patient-layout); inspected desktop/mobile screenshots. Covered empty/invalid/duplicate Ava, cancel, failed save/retry, concurrent contacts/Ava, retained form drafts, identity guard and focus. Billing/Notes drafts remain intact. Separate Notes checkout untouched.

- Approved compact phone revision: green row dial + copy icons, written hover/focus labels, compact dots menu with one phone entry, and a separate all-number panel for dial/copy/edit/add/primary. Verified saves and cancellation return to the panel for repeated additions. Shared TRIM/Billing/Notes and MAID/facility controls retain distinct owners and guarded saves; OAT's patient-phone workflow remains unchanged.
- Palliative individual nurse copy uses only the recorded protocol flag, including My/Other Patients with active issues. Confirmed floor/unit, patient header, signature, one-click clipboard behavior and non-palliative/family messages are preserved.
- Notes includes unit rounds, focus problems, background jobs with stale-result protection, approval/handoff, safe pending reset, PDF form rendering, local-session renewal and deferred import results. New shared controls, normalized search and mobile/tablet layouts remain integrated.
- The permanent checkout has frozen-lockfile dependencies installed. The website protocol handler and TRIM/Stop TRIM desktop shortcuts now point there. Local service was not running during installation and remains on demand; no clinical worker or live record write was invoked for release verification. Launcher rollback files are with the protected source backup.

The compact phone, combined patient-editor and menu/copy UI batches are deployed and integrated into `main`. Only the separate clinical demographic review remains pending. Development does not authorize patient-record changes. Use the permanent checkout with one owner per batch and read the shared plans for durable interaction decisions.

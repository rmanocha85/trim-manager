# Work OS — development handover

Updated Monday, November 30, 2026. Use `$work-os`, AGENTS.md, [development workflow](work-os-development-workflow.md), [shared controls](work-os-shared-controls.md), [UI plan](work-os-ui-plan.md), and [pending work](planned-improvements.md). No patient data belongs here.

## Project and source

- Repository: `rmanocha85/trim-manager`, origin `https://github.com/rmanocha85/trim-manager.git`.
- Permanent checkout and dedicated **Work OS** project: `C:/Users/rmano/Documents/Codex/work-os`; project ID `8a21e16f-7751-42b1-a496-30f9368833fe`, under Projects. The Work OS and TRIM Notes Dev chat shortcuts remain under Active Dev Projects; Rahul confirmed moving both chats into Work OS.
- Integration checkout: `C:/Users/rmano/.codex/worktrees/work-os-pending-fixes/trim-app`, branch `codex/work-os-pending-fixes`, based on `d491b71`; prior fixes `4c17370` and `5e51d85` are included.
- **Protect** the old `C:/Users/rmano/Documents/Codex/trim-app`. Its 232 source-file fingerprints remain unchanged. A durable snapshot, manifest and Git bundle are in sibling `work-os-preserved-notes-20261129`. Notes work was reconciled, not copied wholesale over the current app.
- Keep **TRIM Notes Dev** open. OAT FH APP and MAID App remain archived references. New development chats belong in Work OS.

## Current development batch

- `codex/preferred-patient-names`: shared **Last, First (Preferred)** display/copy and full/preferred-name search across TRIM, Billing, Notes, MAID, OAT rosters/schedules/history and facilities. Full stored identities and patient keys remain intact; explicit compound first names and ambiguous unstructured names are preserved. Implemented and tested: 381 unit tests, syntax for 247 modules, all-app name/search/copy and desktop/touch matrix, guarded saves/cancellation/failure/concurrency, and Notes/billing preservation passed with synthetic records. Main name release deployed as `6d94e25` via PR #5; Pages run `46450303068` succeeded and all 39 public assets match Git. A final Notes Routine focus header alignment is tested and awaiting deployment. Separate Notes checkout untouched.

## Current verified release

- **Deployed application: `24b4069`, release `20261130-copy1`.** [PR #4](https://github.com/rmanocha85/trim-manager/pull/4) merged; [Pages deployment succeeded](https://github.com/rmanocha85/trim-manager/actions/runs/46446426167). All 16 changed public assets match Git bytes; hosted field-copy checks passed across every app using isolated synthetic local records, including touch, schedules/history/completed/unmatched OAT slots, clipboard denial, focus restoration and zero record-write requests.
- Shared name/PHN/phone copy controls now cover TRIM My/Other Patients, Billing, Notes, MAID, both OAT apps and all facilities. Missing MAID/OAT name copies are included. Copies follow their field, appear on hover/focus and remain visible with 44px touch targets. One handler supplies consistent feedback and a selected-text fallback. Source identifiers, chart links, contact ownership and message/photo workflows remain unchanged.
- Validation: 376 unit tests; syntax for 247 modules; field-copy matrix, patient-names, workos-fixes, shared-patient-controls, OAT-actions, billing-cards, facility-roster and phone/menu checks. Covered save cancellation/failure/concurrency, Notes/billing preservation and synthetic desktop/mobile screenshots. Separate Notes checkout untouched. Permanent checkout is on `main`.
- Prior menu/copy batch (`e8404d6`, [PR #3](https://github.com/rmanocha85/trim-manager/pull/3)) remains included: aligned Remove patient and repeat-click three-dot dismissal. Production: https://rmanocha85.github.io/trim-manager/public/ .

## Included prior releases

- November 29: combined TRIM My/Other Patients menu into one **Edit patient** action with an **Ava EMR number** section. The shared guarded editor saves only Ava and preserves unfinished general fields, including cancellation, failed writes and concurrent conflicts. Other apps without duplicate general-edit actions retain direct Ava menu access.
- Previous application release: `ed5b996`, `20261129-patient-edit1`, via [PR #2](https://github.com/rmanocha85/trim-manager/pull/2). Hosted assets and the synthetic shared-patient-controls scenario were verified at release; this behavior remains included.
- Validation: 376 unit tests; syntax for 245 modules; six focused browser scenarios (shared-patient-controls, other-location, nurse-messages, workos-fixes, roster-billing, patient-layout); inspected desktop/mobile screenshots. Covered empty/invalid/duplicate Ava, cancel, failed save/retry, concurrent contacts/Ava, retained form drafts, identity guard and focus. Billing/Notes drafts remain intact. Separate Notes checkout untouched.

- Approved compact phone revision: green row dial + copy icons, written hover/focus labels, compact dots menu with one phone entry, and a separate all-number panel for dial/copy/edit/add/primary. Verified saves and cancellation return to the panel for repeated additions. Shared TRIM/Billing/Notes and MAID/facility controls retain distinct owners and guarded saves; OAT's patient-phone workflow remains unchanged.
- Palliative individual nurse copy uses only the recorded protocol flag, including My/Other Patients with active issues. Confirmed floor/unit, patient header, signature, one-click clipboard behavior and non-palliative/family messages are preserved.
- Notes includes unit rounds, focus problems, background jobs with stale-result protection, approval/handoff, safe pending reset, PDF form rendering, local-session renewal and deferred import results. New shared controls, normalized search and mobile/tablet layouts remain integrated.
- The permanent checkout has frozen-lockfile dependencies installed. The website protocol handler and TRIM/Stop TRIM desktop shortcuts now point there. Local service was not running during installation and remains on demand; no clinical worker or live record write was invoked for release verification. Launcher rollback files are with the protected source backup.

The shared copy, compact phone, combined patient-editor and menu UI batches are deployed and integrated into `main`. Only the separate clinical demographic review remains pending. Development does not authorize patient-record changes. Use the permanent checkout with one owner per batch and read the shared plans for durable interaction decisions.

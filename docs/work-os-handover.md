# Work OS — development handover

Updated Sunday, November 29, 2026. Current state only; no patient data. Use `$work-os` and read AGENTS.md, [shared controls](work-os-shared-controls.md), [UI plan](work-os-ui-plan.md), and [pending work](planned-improvements.md).

## Checkout and release

- Repository: `rmanocha85/trim-manager`; origin `https://github.com/rmanocha85/trim-manager.git`.
- Active checkout: `C:/Users/rmano/.codex/worktrees/work-os-pending-fixes/trim-app`, branch `codex/work-os-pending-fixes`, based on `d491b71`. Palliative change recovered as `4c17370` from `5f1a2f9`.
- The former maintained worktree is unavailable on this computer. **Protect** `C:/Users/rmano/Documents/Codex/trim-app`: it has separate uncommitted Notes work on a diverged branch. It was not overwritten. Keep **TRIM Notes Dev** open; OAT FH APP and MAID App are archived references.
- This batch is implemented locally and **not deployed**. Last previously verified application release remains `56061cb`; production has not been re-verified during this task. Production: https://rmanocha85.github.io/trim-manager/public/ .

## Current local changes

- Primary/sole family phone dials directly from the roster row. Three dots contains all numbers with direct dial links, Add number, Edit number and Choose primary. No arbitrary selection when primary is ambiguous. Shared TRIM/Billing/Notes controls; MAID/facilities keep patient, family and care contacts distinct. OAT retains its established single patient-phone workflow.
- MAID and all four facilities have guarded contact/Ava owner actions with stale-value/identity checks, conditional saves, readback and metadata preservation. Notes identity editing delegates to the matched TRIM roster owner while preserving unfinished clinical text.
- Shared normalized search, menu positioning/keyboard behavior, hover/focus labels, field-save feedback and visual tokens. Notes fits 820px and mobile; Rounds stacks below 900px.
- Palliative individual nurse copy uses only the recorded protocol flag, including active-issue patients in My/Other Patients. Header includes confirmed floor where known and retains Dr Rahul Manocha signature. Non-palliative, family and batch message behavior remains separate and unchanged.
- Existing name formatting, hospital/return indicators, direct message copying, durable onboarding reminders and Billing History scroll remain in place. No live patient records were changed or calls/messages made.

## Validation and continuation

360 unit tests and syntax checks for 234 modules passed; frozen-lockfile installation passed. Synthetic feature/browser checks cover all owners, primary and secondary dial links, metadata/billing preservation, pending Notes input, save conflicts/failures, clipboard behavior and 390/820/1440px layouts. Full browser sweep: 53/57 passed. Four failures (intake-cloud, hospital, patient-layout, unified) also reproduce on pristine d491b71; they assert outdated name/navigation/selectors. All changed-feature checks passed, including the final contact-role safeguard recheck. Keep those four failures visible until repaired; detailed evidence is in the implementation commit.

Read [the development workflow](work-os-development-workflow.md) for the recommended dedicated Work OS project, one integration branch, focused chats and short-lived worktrees. Project/sidebar restructuring was reviewed but not performed. Reconcile protected Notes work before integrating it; deployment is a separate requested action. Keep clinical demographic review separate from development.

After each task, replace stale handover status, remove completed backlog items and put durable decisions in shared plans. Store detailed validation in commit/PR records. Verify hosted assets before saying a change is live.

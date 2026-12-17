# Work OS feature consistency

Work OS contains separate apps: TRIM Roster, TRIM Billing, Notes, TMG, OAT Fraser Health, OAT Purple, MAID, and facility rosters. When changing a shared interaction, inspect the existing implementation and review applicability across these apps before creating another version.

- Start with `docs/work-os-handover.md`. Update its concise current status after each development task; use the shared plans for durable decisions and the pending list for unfinished work. Preserve the separate TRIM Notes Dev work and check for concurrent edits before changing its files.

- See `docs/work-os-development-workflow.md` for the recommended project/chat/worktree arrangement. Keep one owner per change batch and prefer short-lived feature branches; never overwrite the separate laptop Notes checkout.

- Reuse shared components. Phone and Ava field controls/editors live in `public/patient-field-controls.mjs`; TRIM scoped persistence lives in `public/roster-field-save.mjs`. Keep app-specific persistence and clinical workflows in their owning adapters.
- Follow `docs/work-os-shared-controls.md` and the broader UI plan in `docs/work-os-ui-plan.md`. Record deliberate exceptions rather than silently changing the meaning of the same icon or Save button.
- TMG and Find patient use the shared read-only directory in `public/patient-directory.mjs`. See [TMG intake and lookup](docs/tmg-directory.md). Keep source identities independent and use only synthetic records in development.
- Keep patient phones, family contacts, and care-team contacts distinct. Do not infer shared identity or copy data between clinic rosters from matching names.
- TRIM Billing references the TRIM roster for current contact/identity changes. Its left cards expose the same full Roster menu and existing editor; its right panel contains billing controls only. Unification shares interaction meaning, not every app capability on every screen. Preserve billing history and unrelated pending work when saving a patient field.
- Symbol-only actions need hover labels, accessible names, keyboard access, and appropriate touch targets. Primary navigation retains text labels.
- In TRIM My/Other Patients, the three-dot menu has one Edit patient action; its Ava EMR number section opens the shared guarded editor for both missing and existing numbers. Other apps without a general patient editor retain their direct Ava action in the three-dot menu. Keep patient-name chart links separate.
- Patient names use the shared `public/patient-names.mjs` formatter: Last, First with consistent capitalization, preserving accents, punctuation and established mixed case. Never guess surname boundaries or change identity keys when formatting display text.
- Work OS is used exclusively on computers. Prioritize desktop/laptop widths, mouse interaction, keyboard access and efficient data entry. Do not spend routine development time on mobile-specific design or touch testing unless requested; retain existing responsive safeguards.
- Review a new shared behaviour with synthetic records across applicable apps, including empty values, cancellation, save failure, concurrent edits, and desktop/laptop layout. Never use production patient records for tests or screenshots.
- `docs/planned-improvements.md` is pending work only. Remove completed, cancelled, and superseded items; keep durable decisions in the shared plans and release evidence in commit/PR records.
- A design plan or mockup is not evidence that a feature is implemented or deployed. State these statuses separately.

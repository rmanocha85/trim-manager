# Work OS shared controls

Status: November 29, 2026 changes are implemented locally; release and validation status live in [the handover](work-os-handover.md). This document defines the current interaction contract, not production deployment evidence.

## One product, several apps

Treat TRIM Roster, TRIM Billing, Notes, OAT Fraser Health, OAT Purple and MAID as apps within Work OS. Shared actions use one maintained component and behaviour contract. Each app supplies its record adapter and applicable capabilities. A feature requested in one app must trigger a review of the other applicable apps; it must not trigger unrequested clinical or financial actions.

The goal is consistent placement, symbols, hover labels, keyboard behaviour, validation, save meaning and feedback. Similar controls must not perform different actions without a clear distinction.

The default Work OS entry opens TRIM Roster (All patients). After connection and recovery finish, focus Search patients without scrolling. Preserve explicit links to Billing, Notes, MAID, OAT and facilities; never redirect them to Roster. Recovered patient forms and open dialogs take priority over search focus. Other apps keep their own search and navigation behaviour.

In the combined TRIM Roster, render **My Patients** first and **Other Patients** in a separate section below the entire panel. Within each ownership group, Palliative patients comes first, followed by Active issues, outstanding hospital-return tasks, outstanding admission tasks and unit sections; search preserves these boundaries. Use ICD codes for the panel and Doctor for other patients. The owning roster collection determines membership, never the name, unit, prior billing or presence of a clinical profile. My/Other tabs remain scoped. Concern Billing intentionally remains a coverage search; Routine Billing and routine Notes retain their existing panel scope. Other clinic rosters are independent and do not inherit TRIM ownership.

Palliative patients remain first even with pending admission or hospital-return tasks; their task icons stay in the palliative row. Patients with both palliative and active-issue flags retain their existing appearance in both sections, with independent row editors and unchanged task ownership. Search and My/Other tabs preserve this order. Expanded active-issue descriptions align with the patient name now that copy controls follow the name.

## TRIM hospital-return medication reconciliation

Roster admission and hospital-return medication reconciliation share the pill icon from `roster-task-icons.mjs`; the admission note/PMHx task uses its document icon. The person-plus New patient symbol replaces the text badge in Roster only, retaining its existing 14-day window. The TRIM Roster has an unlabeled column between Name and PHN. Its five fixed positions run left to right in this order. New patient, Admission note, Medication reconciliation, Palliative, Psychiatric consult. Empty positions reserve the same width in My Patients, Other Patients, the combined view, and their priority groups. Task glyphs are 14px inside 24px controls; New patient is a 16px glyph in a 24px circle. Long names wrap in the Name column and the icon positions stay aligned. Age and MOST remain in their own column. Other apps retain their existing demographic badges. Compact native checkbox controls retain keyboard operation and accessible names, with task context, completion status and return/due dates available through the existing hover/focus hints. Admission is a one-time checklist: completed tasks are never reset by a hospital return. Roster shows one medication pill per row, using the oldest pending hospital-return task when present, otherwise the admission task. Completing a return clears only that stay; any further outstanding return appears through the same pill, without a picker or bulk completion. Legacy unfinished admission data are preserved. Once both admission tasks are complete, their controls disappear; a return never revives them. A checkmark identifies completed admission tasks while the other admission task remains pending; overdue returns have an exclamation mark as well as red styling. The document icon retains the existing manual PMHx/verified history-import completion rule. These task controls belong to Roster; Billing, Notes, OAT, MAID and facility apps retain their own workflows.

Recording a new hospital return creates a separate medication reconciliation task on that hospital stay (`returnReconciliation.completedDate`, initially `null`). The due date is the recorded return date plus 14 calendar days. TRIM Roster alone shows the reminder and completion checkbox in My Patients, Other Patients and their combined view. Pending returns appear in **Hospital return tasks outstanding** unless the patient already appears under Palliative patients or Active issues. The reminder remains visible in either case; overdue tasks never expire automatically.

Marking **Med reconciliation done** records the completion date and removes that stay's reminder. It does not complete admission medication reconciliation/PMHx tasks, resolve another active issue, or create billing or clinical notes. Each later hospital stay gets its own task. Existing historical returns are not backfilled merely by loading the app. Changing a return date starts a fresh reminder; clearing the return date removes that stay's task. Undoing an unsaved return restores its exact previous state and is refused once reconciliation or hospital dates have changed.

Hospital dates remain owned by the TRIM roster, including when opened through Billing's existing roster menu. This task is deliberately absent from Billing/Notes screens and independent OAT, MAID and facility rosters. Return and completion use the existing staged roster save/Save to Drive contract, recovery, conditional writes and hospital-history conflict detection. Contact and MOST controls are unchanged.

## Patient names

Patient-name presentation across all rosters, Billing, Notes, MAID and OAT schedules/history uses `public/patient-names.mjs`: **Last, First (Preferred)**. Upper/lowercase words receive normal capitalization; established mixed case, accents, hyphens, apostrophes and the complete surname remain intact. For comma-delimited unstructured names, show the first given-name token and omit subsequent middle names. Explicit `lastName`/`firstName` fields take precedence, preserving a verified compound first name. Do not split ambiguous names without a known surname boundary.

Use the first recorded nonempty `preferredName`, `shortName` or `nickname`, then a name already supplied in round/square brackets. Show it in round brackets; suppress a duplicate of the first name. Do not invent nicknames or treat arbitrary OAT aliases as preferred names. Search includes display, full source name, structured first/last names, all recorded short-name fields and existing name aliases; accents/case use the shared search behavior. Names remain local to each roster and are never joined by matching text.

Name copy actions receive the patient object and copy the exact displayed value. TRIM normalization and new Notes identity snapshots retain name metadata; historical records are not rewritten. General editors and intake use full stored names (`fullPatientName`/`rosterName`), never display-shortened text. An unrelated field save must retain the full name. No automatic patient-data migration is part of this display/search feature. Conversational messages retain their approved given-name-first order with the same first/preferred-name treatment.

## TRIM billing history hover

The final billing/history icon in TRIM My/Other Patients shows the latest recorded billing date on hover and keyboard focus, with the same information as its accessible description. Use Billing's existing history identity groups and last-billing calculation; distinguish no billing recorded from unavailable history. Clicking retains the existing Billing history navigation. Other apps retain their own billing controls.

## TRIM individual nurse messages

My Patients and Other Patients use the same direct clipboard path. Only `palliativeFlag === true` selects “Patient is currently palliative. Could you please give me an update on how they’re doing?” as the body, including when an active issue also exists. Keep the patient/unit header, Thanks! and Dr Rahul Manocha signature. For this palliative header, add the floor from the confirmed `NURSING_FLOORS` mapping; omit it for unknown or conflicting unit mappings and ignore legacy roster floor metadata. Do not infer the protocol from MOST or psychiatric flags. Non-palliative messages retain their existing active-issue wording and header. Family messages and batch nurse preparation retain their separate behavior. Copying opens no editor and changes no records or save state. Other apps do not acquire TRIM-specific message behavior.

## Field copy controls

Name, PHN and phone copy buttons sit to the right of their value (or phone icon). On devices with a fine pointer and hover, reveal them when their field is hovered or focused, and always when the button receives keyboard focus. Reserve their space to avoid layout movement. Keep copies visible when the primary input cannot hover precisely. A secondary touchscreen must not override hover/focus visibility on a laptop with a fine primary pointer and hover; retain the larger targets when any coarse pointer is present. This applies through the shared stylesheet across TRIM, Billing, Notes, OAT FH/Purple, MAID and facilities; message-copy actions retain their existing presentation.

`field-copy.mjs` owns the copy icon, clipboard handler, success feedback and selectable manual-copy fallback. `patient-identity.mjs` supplies shared name/PHN markup; `roster-phone.mjs` supplies phone values including extensions. MAID and both OAT apps use these same controls in active/history lists and OAT schedules, including completed appointments. Unmatched schedule names are copyable without inventing a chart link; breaks have no identity-copy action. Empty values have no copy button; PHNs must contain ten digits to offer copying. Name/PHN copies sit immediately after their value; phone copies follow the dial or existing OAT edit icon. Shared wrappers reserve space and limit hover activation to that field, with 44px copy targets on touch devices. Copying never saves, selects a different patient, edits an identifier, or opens Ava. Message-copy and photo-paste workflows remain separate.

## Phone controls

- TRIM Roster/Billing/Notes show a green phone icon for the primary family number and an adjacent Copy icon, without visible number text in the row. Hover/focus on Call shows the contact name/role and number; Copy has its own written label and copies the number with any extension. A sole callable number is used when there is no recorded primary. With multiple numbers and no unique valid primary, show “Choose primary in ⋯”; never choose arbitrarily. Dialing does not open an editor or chooser.
- The compact patient three-dot menu contains one phone icon labelled Phone numbers on hover/focus. It opens a separate panel listing names, roles, numbers, extensions and Primary badges, with Call, Copy, Edit and Make primary symbols. Every symbol has a written hover/focus label and accessible name. Add number remains a visible text button; empty lists offer the same action. The panel stays open after editor cancellation or verified save, allowing repeated additions. Make primary opens the common editor with Primary number selected; Save contact explicitly commits it. Failed/conflicting saves retain input and do not update the list. Closing the panel returns focus to the originating action.
- Edit and Make primary also have visible text in the shared contact panel. A primary designation is the boolean `primary: true`; relationship text and contact order do not establish it. Intake helpers must retain supplied true/false flags and reject contradictory primary designations. Keep source relationship/provenance metadata intact.
- TRIM Edit patient includes Family contacts with the current primary name and a Phone numbers action. The same guarded contact editor can save a contact while retaining unfinished details for that patient, just as Ava does. Finish identity changes (name/PHN) before a separate contact/Ava save. Another patient's numbers remain readable during an unfinished roster form; editing is disabled with an explanation until the blocking operation is resolved. Read-only access never bypasses write guards.
- Secondary numbers and contact editing stay out of the main row. MAID/facility patient and family numbers use distinct columns; care-team and other numbers remain available in the menu. Primary designation is separate for each contact type. Explicit contact types resolve otherwise ambiguous categories; existing self, witness and clinical-role safeguards remain authoritative. Retain source role and verification metadata.
- Patient/family/team identities remain separate. No cross-roster copying by name. Guardian/trustee labels remain visible. Keep extensions visible for manual entry; the existing safe phone parser does not append them to the external dial number.
- OAT's single **patient phone** is a deliberate exception: its existing phone-pencil/phone-plus editor, separate Copy control and explicit Call link remain unchanged. This batch changes the family/multiple-contact interaction, not OAT's established patient-phone workflow.
- Reuse `roster-contacts.mjs`, `contact-fields.mjs`, `patient-field-controls.mjs` and the shared phone parser. Keyboard focus, accessible names and touch targets apply to call and edit actions.

## Ava EMR number controls

- TRIM My/Other Patients have one Edit patient action in the three-dot menu. Its Ava EMR number section shows the current number or Not recorded and opens the shared Add/Edit Ava EMR number editor. There is no separate Ava menu action. Other Patients retains its existing unit/room fields alongside this section. Billing reuses the full Roster menu on its left cards and opens the existing Roster Edit patient form; Ava editing lives in that form. Matched Notes identities, MAID, facilities and OAT FH/Purple retain their direct Ava menu action. Do not place Ava editing beside the patient name.
- The patient name opens the chart when an Ava number is present. The menu action changes the identifier; chart navigation must not unexpectedly edit it. New-patient intake can collect the number in its form; editing existing identifiers uses the menu flow and the scoped editor.
- The editor displays the selected patient's identity, validates the existing 6–10 digit format, checks duplicate assignment, and verifies the previous identifier before saving. Preserve identifier history where supported.
- Label the field Ava EMR number. It is not the PHN. Do not create a second editable Ava field in Billing when the TRIM roster already owns it.

## Billing screen scope

Shared controls do not require all apps to expose all features. Billing's left patient cards contain identity/chart links, family calling, the full current Roster menu and an icon-only patient history shortcut. General management opens the existing Roster workflow; returning to Billing retains unfinished billing. Contact/Ava writes retain the shared scoped-save contract. Ambiguous or missing roster owners have no editing actions.

The right panel contains patient heading, service date, billing codes, reason/ICD/time entry and billing warnings. It has no Documents, Billing history, phone/Ava or hospital-management actions. Hospital admission-day/114 restrictions remain visible as billing guidance.

A left-arrow calendar shows prior recorded billing before the selected date. A right-arrow calendar remains at the right edge and shows the next 114 due date under the existing interval rules. A separate checked calendar shows only complete saved or imported billed codes for the selected date, labelled Billed today when it is today; it never substitutes for the due date or labels unsaved input as billed. Unknown history stays unknown. Compact visible dates have full dates in hover/focus labels. The final Roster history symbol also reports its last billing date on hover/focus without changing its click destination.

TRIM Notes is a labelled footer control beside Work OS. Preserve its local process/deep-link behaviour and clinical draft recovery.

## Shared save contract

Recommended default for these compact editors: follow the existing OAT meaning of Save phone / Save Ava number — commit that specific field and verify the saved result. Show success only after readback; show failures in the same editor and retain entered text for retry. Distinguish a verified Drive save from a laptop-folder save whose cloud sync is unverified.

The TRIM adapter must not save unrelated pending roster edits or billing as a side effect. It must check the saved field's expected value, apply only the requested change, update its saved baseline, and preserve unrelated local pending work. A conflict on the same field stops for review. The Ava and Family contacts sections within Edit patient save only their own fields while preserving the open general form, including on cancel, failure and conflict. Their help text distinguishes immediate field saves from the staged general Save. Unfinished name/PHN corrections must be finished and saved first. Keyboard focus returns to the originating section after closing the editor. Other unfinished forms still block targeted saves.

The scoped TRIM adapter is implemented in `public/roster-field-save.mjs` and connected through `patients-ui.mjs`. The global Save to Drive control remains responsible for other staged session changes. Existing unsaved edits to the same field must be saved or discarded before using the compact editor. Do not silently change the global save contract while adding field controls. The general patient form groups uniform-height demographic fields, visible psychiatric/palliative checkboxes, separate Ava/contact cards and a final Save/Cancel row; each section explains its save scope.

## Record ownership and app coverage

| App | Phone source | Ava source | Integration |
| --- | --- | --- | --- |
| TRIM Roster, My/Other Patients | `familyContacts` on selected record | Roster record | Primary direct dial; all numbers/contact editing in dots; Ava section inside Edit patient; scoped roster save |
| TRIM Billing | Matched current TRIM roster | Matched current TRIM roster | Left-card full Roster menu and existing Roster editor; preserve unsaved billing and historical identity |
| Notes | Exactly matched current TRIM roster key | Same TRIM owner | Shared actions delegate to roster editor; preserve typed note input; no demographic master in Notes JSON |
| OAT Fraser Health / Purple | Respective clinic patient phone | Respective clinic Ava/history | Existing patient-phone workflow and shared Ava editor; clinic-owned guarded writes |
| MAID | Typed `contacts` | MAID Ava/history | Shared primary/menu controls; guarded MAID repository actions, identity/field/etag checks and readback |
| Carrington, Cedarbrooke, The Cedars, Pleasantview | Facility record `contacts` | Existing `ava` or legacy `emrNumber` | Shared primary/menu controls; conditional facility save, group and identity guards; preserve unrelated sites/groups |

Shared controls do not mean automatically copying numbers between every roster. Different clinical records can have different contacts and scope. Cross-app data linking requires an explicit identity/ownership policy; match by verified identifiers, never name alone.

## Shared presentation and validation

`workos-ui.mjs` holds the owner capability map, normalized name/identifier search, accessible search enhancement, menu positioning/keyboard handling and compact field-save feedback. `roster-phone.mjs` supplies common hover/focus hints. `roster-phone.css` supplies field/menu/search tokens and touch targets. Menus fit the viewport, scroll when needed and support arrow/Home/End/Escape navigation. Three-dot buttons use native popover toggling: clicking the same opener again closes its menu; another opener switches to that patient. Enter/Space toggle, and Escape/outside clicks dismiss.

Contact/Ava saves check the identity shown when the editor opened and the expected previous field. A same-field conflict stays in the editor for review. Preserve role/source metadata, notes, other sites and billing. MAID/facility adapters verify the saved document and retain identifier history. Local success explicitly says cloud sync is unverified.

Regression checks use synthetic records: primary ambiguity, add/edit/primary selection, roles/provenance, duplicate/stale identifiers, failed readback, all owner adapters, unchanged billing, pending Notes text, clipboard success/failure, and desktop/laptop window sizes. Work OS is computer-only; existing narrow-screen safeguards remain, but mobile-specific design and touch matrices are not routine work unless requested. Deployment requires a separate hosted verification.

## Rule for future features

Before adding an app-specific control, check whether Work OS already has an equivalent. Reuse or extend the shared component first. Every feature change identifies applicable apps, record ownership, save behaviour and validation coverage. Keep one canonical contract here and one pending list; do not maintain competing app-specific specifications for the same action.

## Notes integration contract

Notes has unit rounds, a separate detail view, and outputs awaiting physician approval. The primary family phone and three-dot contact/Ava actions use the same roster owner in all three views. Field edits preserve pending clinical input. Rounds search uses the shared normalized name/PHN/Ava matching.

Unit lists are captured for the day; later additions are explicit. Not seen excludes a patient from generation and approval. Background jobs persist on this device, keep their model/input snapshot, and cannot replace a newer physician edit. Approval accepts the visible outputs and their proposed summaries; Save to Drive writes the dated handoff. Neither action creates billing automatically. Pending reset keeps approved history and uses tombstones to prevent old browser recovery from restoring cleared drafts.

Process Incoming reports its requested batch in the footer and opens the result once only when the clinician is not typing or using another dialog. Local session renewal retries only a server-rejected authentication request, never an ambiguous network failure. Local billing-writer protection remains enforced; a verified matching Google connection can retain a pending billing plan without changing its charges.

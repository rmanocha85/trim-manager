# Work OS shared controls

Status: November 29, 2026 changes are implemented locally; release and validation status live in [the handover](work-os-handover.md). This document defines the current interaction contract, not production deployment evidence.

## One product, several apps

Treat TRIM Roster, TRIM Billing, Notes, TMG, OAT Fraser Health, OAT Purple and MAID as apps within Work OS. Shared actions use one maintained component and behaviour contract. Each app supplies its record adapter and applicable capabilities. A feature requested in one app must trigger a review of the other applicable apps; it must not trigger unrequested clinical or financial actions.

The goal is consistent placement, symbols, hover labels, keyboard behaviour, validation, save meaning and feedback. Similar controls must not perform different actions without a clear distinction.

The default Work OS entry opens TRIM Roster (All patients). After connection and recovery finish, focus Search patients without scrolling. Preserve explicit links to Billing, Notes, MAID, OAT and facilities; never redirect them to Roster. Recovered patient forms and open dialogs take priority over search focus. Other apps keep their own search and navigation behaviour.

Set `autocomplete="off"` on every patient search input when it renders, including in the Roster shadow root and when Notes rebuilds its toolbar. This asks the browser to suppress past entries while preserving each app’s own live results and keyboard controls.

In the combined TRIM Roster, render **My Patients** first and **Other Patients** in a separate section below the entire panel. Within each ownership group, Palliative patients comes first, followed by Active issues, outstanding hospital-return tasks, outstanding admission tasks and unit sections; search preserves these boundaries. Use ICD codes for the panel and Doctor for other patients. The owning roster collection determines membership, never the name, unit, prior billing or presence of a clinical profile. Open My Patients or Other Patients from the roster's More options menu to filter by ownership. The All button returns to the combined list. Keep the doctor filter and add destination for each view. Concern Billing intentionally remains a coverage search; Routine Billing and routine Notes retain their existing panel scope. Other clinic rosters are independent and do not inherit TRIM ownership.

Palliative patients remain first even with pending admission or hospital-return tasks; their task icons stay in the palliative row. Patients with both palliative and active-issue flags retain both icons in both sections, with independent row editors and unchanged task ownership. Search and the two optional views preserve this order. Expanded active-issue descriptions align with the patient name now that copy controls follow the name.

## TRIM roster navigation

Search sits under the app bar alongside RCP list, Copy visit list, nurse updates, Add patient and More options. The RCP list link opens the Excel workbook in a new tab and retains the current Roster view. Its address comes from `links.rcpList` in the connected private TRIM roster. Hide it if the setting is missing or invalid. Keep the workbook address out of public assets and examples. Removed Patients opens from More options and returns to the previous search, ownership scope and scroll position. Keep existing doctor assignments, the unit and room editors and floor groupings. Display floor numbers only for units with a confirmed nursing assignment and no conflicting unit identity.

Units and Past Lists have no navigation or editor in Roster. The first changed save each day still backs up the prior roster before replacing it. Preserve those copies independently of billing and of removed-patient retention. No historical copy is loaded into the editable roster.

## TRIM palliative priority

The filled purple heart indicates **ADP**. A patient is on actively dying protocol only when both `palliativeFlag` and `onADP` are true. A unit named ADP, an active issue or a MOST status cannot set it. Existing palliative records start with an outline heart. Clicking it selects ADP. Clicking the filled heart clears both flags. The patient editor can also clear both by unchecking Palliative protocol. Reactivation does not restore ADP.

Use the normal roster draft and Save to Drive workflow. Review a simultaneous palliative removal and ADP change as a single choice. Merge unrelated edits independently. Billing and Notes display the same heart variation. The unrelated visit list unit filter and other clinics keep their current behaviour.

## TRIM active issue priority

**Really urgent** is a checkbox in the existing Active issue editor. It belongs to the issue (`activeIssue.reallyUrgent`), independent of the palliative heart and psychiatric flag. Only an active issue with an explicit true value gets priority. Older records open unchecked. Editing the wording preserves priority, and unchecking the box keeps the issue open. Resolving preserves priority in the history, undo restores it and a new issue starts unchecked. Never infer priority from the text or from other flags.

Only TRIM Roster applies full-row tints. Use the same ADP and really urgent predicates as the icons. Apply rose for an explicitly urgent active issue, otherwise lavender for ADP. The same patient keeps the same tint across sections. Ordinary palliative and active-issue rows retain the standard background. Tints and the colour key are display only.

Use the existing draft recovery, Update issue, change review and Save to Drive steps. A priority-only edit appears in pending changes. Concurrent edits to the same issue require a choice between the complete issue versions. Unrelated field edits still merge. The Billing menu opens the same Roster editor. This setting leaves billing, messages, Notes, visit lists and independent clinic reminders unchanged.

## TRIM quick notes

Each active TRIM roster patient may have one optional plain-text `quickNote`. Roster rows and left-hand Billing cards use the same editor in `patient-field-controls.mjs`. Billing requires a unique matching current roster owner. Keep the text out of the billing ledger, clinical Notes, messages, printouts and independent clinics. Other flags and priority remain independent of the note.

The checkmark or Ctrl+Enter stages the note through the existing encrypted local roster recovery. The trash can clears an existing note in one click and offers Undo for 12 seconds. The × or Escape cancels. Keep local failures in the editor for retry. Refresh the affected pads in both views without disturbing the active bill, service date or filters. Only **Save to Drive** writes the staged changes to roster JSON. Merge unrelated changes and require review of concurrent edits to a note, identity or ownership.

## TRIM preferred names

In My Patients and Other Patients, **Edit patient** includes an optional **Preferred name** field. The Billing menu opens this same form. Keep the full name, identity keys and historical records intact. Save stages the edit with the rest of the form. Save to Drive writes it to the TRIM roster. A blank preferred name restores the normal fallback for existing nicknames. Use the shared name display and search logic across the roster and Billing. Other clinics keep their own data and editor permissions.

## TRIM hospital-return medication reconciliation

Roster admission and hospital-return medication reconciliation share the pill icon from `roster-task-icons.mjs`; the admission note/PMHx task uses its document icon. The person-plus New patient symbol replaces the text badge in Roster only, retaining its existing 14-day window. The fixed Roster header labels each icon position between Name and Family contacts with its matching symbol and a hover and focus hint. Its six fixed positions run left to right in this order. New patient, Admission note, Medication reconciliation, Quick note, Palliative, Psychiatric consult. Empty positions reserve the same width in My Patients, Other Patients, the combined view, and their priority groups. Task glyphs are 14px inside 24px controls; New patient is a 16px glyph in a 24px circle. Long names wrap in the Name column and the icon positions stay aligned. Age and MOST remain in their own column. Other apps retain their existing demographic badges. Compact native checkbox controls retain keyboard operation and accessible names, with task context, completion status and return/due dates available through the existing hover/focus hints. Admission is a one-time checklist: completed tasks are never reset by a hospital return. Roster shows one medication pill per row, using the oldest pending hospital-return task when present, otherwise the admission task. Completing a return clears only that stay; any further outstanding return appears through the same pill, without a picker or bulk completion. Legacy unfinished admission data are preserved. Once both admission tasks are complete, their controls disappear; a return never revives them. A checkmark identifies completed admission tasks while the other admission task remains pending; overdue returns have an exclamation mark as well as red styling. The document icon retains the existing manual PMHx/verified history-import completion rule. These task controls belong to Roster; Billing, Notes, OAT, MAID and facility apps retain their own workflows.

Recording a new hospital return creates a separate medication reconciliation task on that hospital stay (`returnReconciliation.completedDate`, initially `null`). The due date is the recorded return date plus 14 calendar days. TRIM Roster alone shows the reminder and completion checkbox in My Patients, Other Patients and their combined view. Pending returns appear in **Hospital return tasks outstanding** unless the patient already appears under Palliative or Active. The reminder remains visible in either case; overdue tasks never expire automatically.

Marking **Med reconciliation done** records the completion date and removes that stay's reminder. It does not complete admission medication reconciliation/PMHx tasks, resolve another active issue, or create billing or clinical notes. Each later hospital stay gets its own task. Existing historical returns are not backfilled merely by loading the app. Changing a return date starts a fresh reminder; clearing the return date removes that stay's task. Undoing an unsaved return restores its exact previous state and is refused once reconciliation or hospital dates have changed.

Hospital dates remain owned by the TRIM roster, including when opened through Billing's existing roster menu. This task is deliberately absent from Billing/Notes screens and independent OAT, MAID and facility rosters. Return and completion use the existing staged roster save/Save to Drive contract, recovery, conditional writes and hospital-history conflict detection. Contact and MOST controls are unchanged.

## TMG and Find patient

TMG is the final app button in the shared header. The TMG tab owns a separate panel, searchable history, review list and guarded Add patient form. The workspace footer's Find patient button and Ctrl+K open a temporary search across available rosters. Direct links use the shared name renderer, stored Ava number and authenticated chart route. Search, navigation and copying never save. An identity conflict suppresses the directory link. Missing data or access must remain visible. See [TMG intake and lookup](tmg-directory.md) for matching, release installation and refresh rules.

## Patient names

Patient-name presentation across all rosters, Billing, Notes, MAID and OAT schedules/history uses `public/patient-names.mjs`: **Last, First (Preferred)**. Upper/lowercase words receive normal capitalization; established mixed case, accents, hyphens, apostrophes and the complete surname remain intact. For comma-delimited unstructured names, show the first given-name token and omit subsequent middle names. Explicit `lastName`/`firstName` fields take precedence, preserving a verified compound first name. Do not split ambiguous names without a known surname boundary.

Use the first recorded nonempty `preferredName`, `shortName` or `nickname`, then a name already supplied in round/square brackets. Show it in round brackets; suppress a duplicate of the first name. Do not invent nicknames or treat arbitrary OAT aliases as preferred names. Search includes display, full source name, structured first/last names, all recorded short-name fields and existing name aliases; accents/case use the shared search behavior. Names remain local to each roster and are never joined by matching text.

Name copy actions receive the patient object and copy the exact displayed value. TRIM normalization and new Notes identity snapshots retain name metadata; historical records are not rewritten. General editors and intake use full stored names (`fullPatientName`/`rosterName`), never display-shortened text. An unrelated field save must retain the full name. No automatic patient-data migration is part of this display/search feature. Conversational messages retain their approved given-name-first order with the same first/preferred-name treatment.

## TRIM billing history hover

The final billing/history icon in TRIM My/Other Patients shows the latest recorded billing date on hover and keyboard focus, with the same information as its accessible description. Use Billing's existing history identity groups and last-billing calculation; distinguish no billing recorded from unavailable history. Clicking retains the existing Billing history navigation. Other apps retain their own billing controls.

## TRIM individual nurse messages

My Patients and Other Patients use the same direct clipboard path. For palliative patients the individual nurse message begins “Patient is currently palliative.” With On ADP selected, it begins “Patient is on actively dying protocol.” Both continue with “Could you please give me an update on how they’re doing?” even if an active issue also exists. Keep the patient/unit header, Thanks! and Dr Rahul Manocha signature. For this palliative header, add the floor from the confirmed `NURSING_FLOORS` mapping; omit it for unknown or conflicting unit mappings and ignore legacy roster floor metadata. Do not infer the protocol from MOST or psychiatric flags. Non-palliative messages retain their existing active-issue wording and header. Family messages and batch nurse preparation retain their separate behavior. Copying opens no editor and changes no records or save state. Other apps do not acquire TRIM-specific message behavior.

## Field copy controls

Place two identical copy icons together immediately after the displayed name across TRIM Roster, Billing, Notes, MAID, both OAT clinics, facility rosters, TMG and Find patient. The first copies the displayed name and the second copies the PHN. The name still opens the linked Ava chart. Show a single Work OS tooltip on hover or keyboard focus, “Copy name” or “Copy PHN”. Keep patient context in the accessible name and give each action its own confirmation. Omit the native title on shared copy buttons to prevent a second browser tooltip. Omit PHN digits and the dedicated PHN column from the list or card. Preserve search by PHN, identifier entry and verification, printing, billing and record keys.

`patient-identity.mjs` builds the pair using `field-copy.mjs` for the shared icon, clipboard handler, success feedback and manual fallback. Show both on name or button hover and keyboard focus. Reserve space to prevent movement. Keep buttons visible on devices without precise hover and preserve 44px targets on touch and hybrid devices. A secondary touchscreen alone must never disable laptop hover.

Only offer the second button with a ten-digit PHN. Use the same rule in history, OAT schedules and completed appointments. Preserve the appointment source PHN when supplied. Never infer an identity or chart link from a name. Breaks have no copy actions. Phone copy stays beside the dial icon and includes extensions. Copying never saves, selects a patient, edits an identifier or opens Ava. Message and photo workflows remain separate.

## Phone controls

- TRIM Roster/Billing/Notes show a green phone icon for the primary family number and an adjacent Copy icon, without visible number text in the row. Hover/focus on Call shows the contact name/role and number; Copy has its own written label and copies the number with any extension. A sole callable number is used when there is no recorded primary. With multiple numbers and no unique valid primary, show “Choose primary in ⋯”; never choose arbitrarily. Dialing does not open an editor or chooser.
- The compact patient three-dot menu contains one phone icon labelled Phone numbers on hover/focus. It opens a separate panel listing names, roles, numbers, extensions and Primary badges, with Call, Copy, Edit and Make primary symbols. Every symbol has a written hover/focus label and accessible name. Add number remains a visible text button; empty lists offer the same action. The panel stays open after editor cancellation or verified save, allowing repeated additions. Make primary opens the common editor with Primary number selected; Save contact explicitly commits it. Failed/conflicting saves retain input and do not update the list. Closing the panel returns focus to the originating action.
- Edit and Make primary also have visible text in the shared contact panel. A primary designation is the boolean `primary: true`; relationship text and contact order do not establish it. Intake helpers must retain supplied true/false flags and reject contradictory primary designations. Keep source relationship/provenance metadata intact.
- TRIM Edit patient includes Family contacts with the primary name, Add contact and Manage contacts. Add contact opens the shared blank contact editor directly. Manage contacts opens the same Phone numbers panel as the Roster menu. The same guarded contact editor can save a contact while retaining unfinished details for that patient, just as Ava does. Finish identity changes (name/PHN) before a separate contact/Ava save. Another patient's numbers remain readable during an unfinished roster form; editing is disabled with an explanation until the blocking operation is resolved. Read-only access never bypasses write guards.
- Secondary numbers and contact editing stay out of the main row. MAID/facility patient and family numbers use distinct columns; care-team and other numbers remain available in the menu. Primary designation is separate for each contact type. Explicit contact types resolve otherwise ambiguous categories; existing self, witness and clinical-role safeguards remain authoritative. Retain source role and verification metadata.
- Patient/family/team identities remain separate. No cross-roster copying by name. Guardian/trustee labels remain visible. Keep extensions visible for manual entry; the existing safe phone parser does not append them to the external dial number.
- In both OAT clinics the patient phone icon dials a valid number directly. Copy is separate. Add or edit the phone through the three-dot menu. Edit patient uses the shared guarded Ava editor with full name, preferred name and DOB. PHN is shown for identity checking. The clinic saves these details together and preserves prior names as searchable aliases.
- TRIM Roster reveals only the inactive flag directly under the pointer or receiving keyboard focus. Switching between mouse and keyboard shows a single preview. Hovering elsewhere in the row reveals none. The preview uses a lighter shade in the active icon's position. Activation uses the normal colour. Active issue and Hospital open the existing editors, and cancelling restores the previous state. A hospital preview starts a new stay and preserves older admissions. Current and recently returned stays retain their dates and return controls.
- Click the light heart to add the palliative flag, the outline heart to select ADP and the filled heart to clear both. Enter and Space do the same. The heart in the Roster and Billing patient menus follows this cycle. Clearing the heart clears ADP, removes the patient from the Palliative section and preserves active issues, psychiatric consults and outstanding tasks. The Ψ preview adds a psychiatric consult. Clear it through the menu or patient editor. Both flags retain the existing menu and editor actions, staged Save to Drive and conflict checks.
- In either OAT clinic the reminder shortcut stays left of the name on hover or focus, following the Copy control's hybrid-laptop rules. It opens Save flag and Clear flag. Active OAT flags stay visible and expose the reminder on hover or focus. The clinic verifies each save and rejects stale edits.

## Ava EMR number controls

- TRIM My/Other Patients have one Edit patient action in the three-dot menu. Its Ava EMR number section shows the current number or Not recorded and opens the shared Add/Edit Ava EMR number editor. There is no separate Ava menu action. Other Patients retains its existing unit/room fields alongside this section. Billing reuses the full Roster menu on its left cards and opens the existing Roster Edit patient form; Ava editing lives in that form. OAT FH and Purple also use Edit patient for Ava changes. Matched Notes identities, MAID and facilities retain their direct Ava menu action. Do not place Ava editing beside the patient name.
- The patient name opens the chart when an Ava number is present. The menu action changes the identifier; chart navigation must not unexpectedly edit it. New-patient intake can collect the number in its form; editing existing identifiers uses the menu flow and the scoped editor.
- The editor displays the selected patient's identity, validates the existing 6–10 digit format, checks duplicate assignment, and verifies the previous identifier before saving. Preserve identifier history where supported.
- Label the field Ava EMR number. It is not the PHN. Do not create a second editable Ava field in Billing when the TRIM roster already owns it.

## Billing screen scope

Shared controls do not require all apps to expose all features. Billing's left patient cards contain identity/chart links, family calling, the full current Roster menu and an icon-only patient history shortcut. General management opens the existing Roster workflow; returning to Billing retains unfinished billing. Contact/Ava writes retain the shared scoped-save contract. Ambiguous or missing roster owners have no editing actions.

The right panel starts with the selected room, patient name and service date aligned with patient search. It contains billing codes, reason/ICD/time entry and billing warnings. Documents, Billing history, phone/Ava and hospital-management actions stay on the left. Hospital admission-day/114 restrictions remain visible as billing guidance.

History quick filters belong to TRIM Billing. Keep the service date, pending work, identity grouping and current, imported, held and handed-over billing rules independent of view changes. Count distinct patients using existing confirmed identity groups. Exclude held imports and batch receipts from record counts. Other history views and the workspace-wide Find patient shortcut keep their own behaviour.

Billing History uses the shared patient name and copy controls. Resolve each chart by the existing billing patient key, with current roster data taking precedence over retained details. Missing or invalid Ava numbers leave a plain, copyable name. Never match a chart by name. The dollar sign uses the Roster billing action and opens the billing editor for the exact patient key or its confirmed correction. The [history shortcuts](work-os-ui-plan.md#shared-interaction-rules) and patient picker control filtering separately from chart navigation.

A left-arrow calendar shows prior recorded billing before the selected date. A right-arrow calendar remains at the right edge and shows the next 114 due date under the existing interval rules. A separate checked calendar shows only complete saved or imported billed codes for the selected date, labelled Billed today when it is today; it never substitutes for the due date or labels unsaved input as billed. Unknown history stays unknown. Compact visible dates have full dates in hover/focus labels. The final Roster history symbol also reports its last billing date on hover/focus without changing its click destination.

TRIM Notes is a labelled footer control beside Work OS. Preserve its local process/deep-link behaviour and clinical draft recovery.

## Shared save contract

Recommended default for these compact editors: follow the existing OAT meaning of Save phone / Save patient — commit that specific field and verify the saved result. Show success only after readback; show failures in the same editor and retain entered text for retry. Distinguish a verified Drive save from a laptop-folder save whose cloud sync is unverified.

The TRIM adapter must not save unrelated pending roster edits or billing as a side effect. It must check the saved field's expected value, apply only the requested change, update its saved baseline, and preserve unrelated local pending work. A conflict on the same field stops for review. The Ava and Family contacts sections within Edit patient save only their own fields while preserving the open general form, including on cancel, failure and conflict. Their help text distinguishes immediate field saves from the staged general Save. Unfinished name/PHN corrections must be finished and saved first. Keyboard focus returns to the originating section after closing the editor. Other unfinished forms still block targeted saves.

The scoped TRIM adapter is implemented in `public/roster-field-save.mjs` and connected through `patients-ui.mjs`. The global Save to Drive control remains responsible for other staged session changes. Existing unsaved edits to the same field must be saved or discarded before using the compact editor. Do not silently change the global save contract while adding field controls. The general patient form groups uniform-height demographic fields, visible psychiatric/palliative checkboxes, separate Ava/contact cards and a final Save/Cancel row; each section explains its save scope.

## Record ownership and app coverage

| App | Phone source | Ava source | Integration |
| --- | --- | --- | --- |
| TRIM Roster, My/Other Patients | `familyContacts` on selected record | Roster record | Primary direct dial; all numbers/contact editing in dots; Ava section inside Edit patient; scoped roster save |
| TRIM Billing | Matched current TRIM roster | Matched current TRIM roster | Left-card full Roster menu and existing Roster editor; preserve unsaved billing and historical identity |
| Notes | Exactly matched current TRIM roster key | Same TRIM owner | Shared actions delegate to roster editor; preserve typed note input; no demographic master in Notes JSON |
| OAT Fraser Health / Purple | Respective clinic patient phone | Respective clinic Ava/history | Direct dial, menu phone editor, patient details and reminder with clinic-owned guarded writes |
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

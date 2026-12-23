# Work OS UI unification

Reviewed December 1, 2026. This is the maintained cross-app design and exception map. Implementation is local until the release status in [the handover](work-os-handover.md) says otherwise. See [shared controls](work-os-shared-controls.md) for field ownership and save semantics.

## Direction

One Work OS shell, one interaction library, several purpose-specific apps. Reuse the existing green, warm-neutral palette and compact patient rows. Unification means consistent action meanings, placement, accessibility, and feedback; it does not mean making clinical schedules, billing, and notes use the same screen or merging their records.

Rahul confirmed on November 30 that Work OS is used exclusively on computers. Future design and acceptance checks prioritize desktop/laptop windows (including smaller or split-screen windows), mouse/keyboard operation, clear hover labels, focus order and fast data entry. Mobile-specific layouts and touch matrices are not routine deliverables unless requested. Keep existing responsive safeguards; historical mobile checks below describe past validation, not a continuing requirement.

## App coverage and deliberate exceptions

| App | Implemented locally | Preserved workflow |
| --- | --- | --- |
| TRIM Roster, My/Other Patients | Primary family dial; contact panel in dots; one Edit patient action containing the Ava section; normalized search and shared menus | General patient/location editing remains staged for global Save; nurse/family copying remains direct |
| TRIM Billing | Left cards: roster-owned family call, full Roster menu/edit, icon-only history, prior/next calendar arrows and separate saved-billed symbol. Right panel: billing only. | Existing patient editor, scoped saves, billing warnings/history and unfinished ledger edits remain independent |
| OAT FH / Purple | Shared search/menu/hints and existing common field editors | Direct dial and copy, icon menu for phone, patient details and flags, applicable status and care-confirmation actions |
| MAID | Guarded contact/Ava owner actions; role-specific primary dial and all-number menu | Lifecycle/planning forms and source/provenance fields |
| Notes | Matched current roster owner actions; normalized search; responsive Rounds/Output layout | Unfinished clinical text and reviewed-note lifecycle; identity is not owned by Notes |
| All four facility rosters | Guarded contact/Ava editing, primary/menu contacts, search/hints | Facility/group placement, legacy Pleasantview identifier field and conditional saves |

MAID row numbers belong to the selected list: Active and History each start at 1, while All numbers the combined list. Moving a patient between lists renumbers each list. Search preserves the patient's number within that selected list; these display numbers never change stored identifiers. OAT numbers Active and History separately after putting flagged patients first. Appointments stay in time order, with a visible flag and row highlight. Each clinic stores its own reminder on the patient. Schedule entries without a matched patient have no flag action.

Fraser Health opens on All with Pending and Done filters. Completed bookings stay in the full list. Green Done and amber Pending rows include written status. Breaks appear only in All and do not count as bookings. The Finished checkbox saves immediately to the dated appointment in the clinic JSON. Reload the clinic on another screen after a verified Drive save or local file synchronization. Purple keeps its Show Completed section.

TRIM Roster omits count badges from collapsible priority and unit headers. In All, My Patients and Other Patients, hovering over or focusing an inactive flag reveals only that flag in a lighter shade. The heart and Ψ occupy the Palliative and Psychiatric consult slots between Name and PHN. The red flag sits in Active issue and the hospital icon sits in Hospital status. Active icons remain visible at full colour. In editable Roster rows and the shared patient menu, the heart cycles from off to palliative, then ADP, then off. The same status appears in Active issues for a patient in both sections. The name keeps its chart link and copy action. Billing and Notes retain their existing indicators and OAT keeps its name-side reminder.

Within each ownership group's **Palliative patients**, place patients on ADP first. Use the existing outline heart for palliative care and a muted purple heart for ADP. The approved Soft palette uses `#f7f5fb` for ADP rows and `#856a9e` for the filled heart. Keep all six icon positions aligned. See [palliative priority](work-os-shared-controls.md#trim-palliative-priority).

Within **Active issues**, place **Really urgent** rows first. Use a soft rose row (`#fdf4f5`) without an outline. Keep the filled exclamation flag (`#b35f70`) and its priority label when descriptions are hidden. Rose takes priority over lavender in both sections when both statuses apply. Keep both icons visible. Each section sorts by its own priority, then by room and name. See [active issue priority](work-os-shared-controls.md#trim-active-issue-priority).

In Edit patient, Add contact and Manage contacts use the Roster contact editor and list. TRIM Billing includes Nausea and vomiting (787.0) among the 114 in-person presets.

## Shared interaction rules

Roster reserves an unlabeled icon column between Name and PHN. The fixed order is New patient, Admission note, Medication reconciliation, Quick note, Palliative, Psychiatric consult. Every row keeps space for all six positions, including when no flags or tasks apply. The footer Notes launcher uses the shared tooltip above the footer on hover and keyboard focus. Age/MOST contains only demographics. Admission is one-time; later hospital-return tasks reuse the same pill. One medication pill is shown at a time while each task retains its own completion and hover/focus details. Dates and explanatory text live in the hints instead of a permanent text block. See the shared-controls contract for completion and overdue markers.

Patient names share `public/patient-names.mjs` across TRIM Roster/Billing, Notes, MAID, OAT FH/Purple, and facilities. Display and copy use Last, First (Preferred) with consistent capitalization; source identities and clinical narrative text remain intact. Preserve mixed-case spelling, accents and punctuation; do not infer surname boundaries.

TRIM new-patient reminders remain in **New patient tasks outstanding** until both medication reconciliation and history upload are complete. History completion includes a manual PMHx check or a verified imported history document. Palliative patients appear first, including patients with unfinished tasks; their task controls remain visible there. Otherwise an active issue keeps the patient in Active issues. Pending tasks remain editable beyond the 14-day New patient badge; completing one task alone never removes the outstanding-task priority. This applies to My Patients and Other Patients. Profile refresh updates grouping while preserving open forms. Other apps do not acquire TRIM onboarding tasks implicitly.

TRIM hospital returns have a separate **Hospital return tasks outstanding** group and a dated medication reconciliation reminder beside the demographic/checklist controls. Palliative patients and Active issues retain priority and show the same return reminder. The due date is return + 14 calendar days; an overdue reminder remains until **Med reconciliation done** is checked. Completion clears only that hospital stay's task and saves through Save to Drive. This deliberate Roster-only feature does not add reminders to Billing, Notes or independent clinic apps. The shared-controls plan defines repeat returns, corrections and preservation rules.

Billing History has independent **Patient** and **Billing date** controls. **All patients** retains the selected day. **All dates** retains the selected patient. **Show all history** clears both and returns to **Showing all history**. Patient names in the summary and records open the Ava chart in a new tab when a valid chart number is available. In **All patients**, the separate history icon beside a name filters the list to that patient and retains the day. Roster and Billing card shortcuts open a specific patient across all dates. Keep the current selection and counts visible above the records. Find patient searches this billing history only. Pick date opens its own calendar with record indicators.

Billing History uses the same viewport-sized Work OS scroll container as roster views, so long history remains reachable when the surrounding host page does not scroll. Keep bottom content clear of the fixed utility bar.

All Billing sections share that scroll container and reserved scrollbar width. Billing navigation sits above the optional service-date calendar in both visual and keyboard order, so History can hide that calendar without moving the navigation. History keeps its independent date filter; switching sections does not change the service date. Notes retains its existing calendar/navigation arrangement.

| Area | Current shared contract / deliberate exception |
| --- | --- |
| Navigation | Labelled app bar; TRIM Notes lives in the footer beside Work OS and retains the local launch flow. App selection and clinical drafts persist. |
| Identity and row actions | Names open charts; TRIM Ava editing sits inside Edit patient from dots. Other apps without a general patient editor retain direct Ava menu access. Family row uses dial + copy icons with written hover/focus labels. Compact dots menu has one phone icon opening a separate contacts panel for all numbers, dial/copy/edit/primary and repeated additions. TRIM Edit patient occupies the bottom-right cell of the four-column action grid, separated by a subtle divider; removal precedes it and retains its confirmation dialog. Other apps retain their existing removal layouts. |
| Search | Shared normalized name/PHN/Ava matching where available, accessible magnifying-glass fields and preserved typing/caret. OAT retains alias matching; unavailable records remain distinct from no matches. |
| Menus and hints | Shared viewport positioning, scroll containment, keyboard navigation and hover/focus hints. Existing status/removal actions keep their meaning. |
| Editors | Common phone/contact/Ava spacing, identity, inline errors, explicit Save/Cancel and write guards. The TRIM Edit patient form contains an Ava section that opens the shared guarded editor; saving the number preserves unfinished general fields. Existing intake, clinical planning, billing and staged general-edit forms retain their own semantics. |
| Save feedback | Compact owner saves verify readback, preserve unrelated work and distinguish folder save/cloud sync unverified. Global Save continues to represent other staged work. |
| Responsive layout | Phone menu and Notes checked at 390/820/1440px. Rounds becomes one column below 900px; toolbar status wraps; tables may scroll inside their region. |
| Visual tokens | Shared field/menu/search colours, spacing, focus rings, radii and touch targets in roster-phone.css. Clinical screens keep appropriate density and structure. |

Field copying uses one shared icon, placement, hover/focus/touch behavior, feedback and manual fallback across all apps. MAID/OAT names and PHNs use the shared identity renderer, including OAT schedules and history; patient-name links remain separate from copy buttons. See the shared controls contract for missing fields and unmatched schedule names.

Work OS opens on Roster with Search patients focused after loading, except explicit app links or restored forms/dialogs. The TRIM action grid gives every action a coloured icon/tint: phone green, active issue red, palliative purple, psychiatric blue, hospital amber, documents teal, removal red and edit green. **Edit patient is bottom-right in its own final column**, with a subtle divider; removal precedes it. Keyboard order follows visual order. The patient editor uses aligned fields and visible flag checkboxes, separate Ava/Family contacts cards and a final Save/Cancel row. Contact editing preserves the same patient's unfinished general form. The shared contact panel adds written Edit/Make primary buttons across TRIM, Billing, Notes, MAID and facilities; OAT keeps its single-patient-phone workflow.

## TMG and workspace search

TMG follows Pleasantview directly in visual and keyboard order, with the same spacing as the other tabs. Leave room for the service date and save controls. Show active count, export date, reload, Add patient, Active, History and Review. Focus search on entry and leave the initial list empty until typing or Browse all. Render 25 matches per page. Find patient lives in the footer and opens above the current app. Preserve pending work, selection and focus when dismissed. Search all connected sources in memory and distinguish partial results from an empty match. Arrow keys select, Enter opens the selected linked name, Escape returns to the prior workspace. Multiple matches require a choice. Roster badges show confirmed overlaps and explicitly label history. Show exceptions inline and in TMG Review. [Directory contract](tmg-directory.md).

## TRIM quick notes

In All, My Patients, Other Patients and the left-hand Concern and Routine Billing cards, place the pencil and pad immediately left of the palliative heart. An empty pad appears on its own hover or keyboard focus. A saved note keeps the pad visible and shows a short preview on hover or focus. A click opens one small free-text editor with the patient name, unit and room. Use the [shared quick note save rules](work-os-shared-controls.md#trim-quick-notes). The header shows the note icon, patient name, location and a close button. Put the red trash can for existing notes immediately left of the green checkmark at the bottom right. Keep note, ADP and urgent indicators on the patient rows without a separate legend beside Search patients.

## Billing-focused design

The code editor lists missing or invalid information only while an entry needs attention. When the issues clear, remove the message and its space. Keep the existing validation, code guidance, eligibility warnings and review workflow.

The physician-approved split is deliberate: share controls and persistence, not every capability on every page. Billing's full Roster menu lives only on the left; opening Edit patient uses the existing Roster form and retains the bill when returning. The right panel has no Documents, Billing history or More management controls. Admission/114 eligibility warnings remain. Keep prior billing (left-arrow calendar), next 114 due (right-arrow calendar at the right edge) and saved billed codes (checked calendar) separate; no charges-pending indicator. See the shared-controls contract for date semantics and missing history.

Billing uses compact cards: room/name, Billing History and the three-dot menu share the first line. The primary-family phone sits directly below History, with its existing hover/focus Copy control immediately to the right; keyboard order follows History, menu, Call, Copy. PHN/age/MOST and the saved-billed indicator are grouped below the name, and prior/next billing dates stay in the bottom strip. Cards are separated by the page background, clear outlines and a subtle shadow rather than enclosed in a continuous unit panel. The date area shares the card background without a separate tint; selection strengthens the green edge/background and room badge. The repeated mode title/help row above search is omitted: sidebar navigation and an accessible section label identify Concern/Routine Billing. Narrow card columns wrap tools below the name to retain readable long names. Reuse the shared identity/copy/phone/menu renderers; this Billing-only layout does not replace the table, schedule or note layouts in the other apps.

On desktop and laptop Billing, search and the white editor share a top edge. The search field lines up with the room badge, patient name and service date, and its bottom edge meets the header divider. The patient list uses 36% of the available width on wide screens. In Concern Billing the patient counts and unit heading take up the same height as the Billing codes heading, so the first card and common codes start together. The list and editor scroll independently. Routine filters, long names, expanded controls and billing warnings take the space they need. The stacked layout remains available at narrow widths.

Keep Other billing codes beside the Billing codes heading. Show selected codes in green and separate multiple claims with thin dividers inside a single editor. Keep the eligibility reminder visible and preserve the distinct draft, hospital and read-only warnings.

TRIM Roster column order is Room, Name, unlabeled patient icons, PHN, Family contacts, Active issue, Hospital status, ICD codes/Doctor, Age/MOST, Actions. Names wrap within their own column. The PHN and Family contacts order is presentation only: shared copy/phone controls, typography, persistence and patient data remain unchanged across the My/Other/combined tables and their priority groups.

114 reason presets retain the original ten and add physician-specified Acute stroke (436), Electrolyte abnormalities (276.1), Aspiration/pneumonia (485 and 507 in one preset), Peripheral edema (782.3), and Acute UTI (599). Presets fill editable reason/diagnosis fields; they never create charges automatically or change historical billing.

## TRIM direct messages and location fields

Every current patient row in My Patients and Other Patients has nurse and family symbols before billing/history, including ordinary, active-issue and palliative groups. Hover labels identify the action. A click copies and gives brief feedback; right-click does not open an editor. Historical roster snapshots remain read-only. Copying never changes patient records or billing.

Option 1 is the selected icon pair: medical-cross speech bubble for nurse messages, two people for family messages. Family messages use the single primary family contact, otherwise the only eligible family contact. Multiple ambiguous contacts use a neutral greeting instead of choosing a recipient. Care-team, witness and guardian/trustee entries are excluded. Always name the patient in the message; relationship wording is deferred until confirmed sex and relationship data are available. Never infer sex from names. The family text is "This is Dr Manocha from TRIM. I’d like to speak with you urgently about [patient name]. Could you please let me know when you’re available for a call?" followed by "Dr Rahul Manocha". Nurse messages retain "Could you please let me know how the patient is doing?"

Unit and Room use equal-width, equal-height fields with shared borders, spacing and focus styling in both patient editors. The compact location editor aligns Save/Cancel on desktop and wraps them below the paired fields on mobile. Its existing staged-save semantics remain unchanged.

Individual nurse copy uses the selected palliative or ADP wording and confirmed floor for palliative patients, including those with active issues. The generic nurse wording above applies to non-palliative patients. See [shared message rules](work-os-shared-controls.md#trim-individual-nurse-messages) for location, flag and persistence behavior.

## Definition of done for future features

TRIM combined Roster ownership: My Patients precedes a separately labelled Other Patients section at the bottom. Priority groups stay within their ownership section. See the shared-controls contract for tab/search behavior and the deliberate Billing/Notes scope differences; implementation and deployment status are recorded in the handover.

Identify the owning record, applicable apps, existing shared component, save meaning, concurrency guard and empty/error states before implementation. Test the common component and each changed adapter. Verify no unrelated data or billing history changes, label local/cloud save status accurately, inspect synthetic desktop/laptop screenshots, and separately verify production deployment before calling a feature live. Remove completed tasks from the pending list.


### Shared patient-name display and search — November 30

All patient views use **Last, First (Preferred)** through `patient-names.mjs`, including matched/unmatched OAT schedule names, completed appointments and roster history. Drop middle names only where given/surname boundaries are known; preserve verified compound first names and ambiguous unstructured names. Search the full original name, displayed name and recorded preferred/short names or aliases. Copy matches the displayed name. This does not change stored full names, patient keys, PHNs, Ava links or billing history. General name editors retain full source text. Preferred names come from recorded fields or existing bracketed names, not guessed aliases. See the shared-controls contract for field precedence and exceptions.

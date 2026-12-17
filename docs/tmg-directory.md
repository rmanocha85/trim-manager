# TMG intake and lookup

The TMG panel has one private Drive file under `01. Active List/TMG AI/Panel/tmg-roster.json`. It stays outside Git, public assets, browser storage, summaries and test fixtures. The hosted app uses the existing signed-in connection and the pinned file ID. If Google requires a per-file grant, choose **Connect TMG roster** and select that exact file. The authenticated laptop service resolves the same relative path. Work OS loads it in the background. Refresh from Drive and Reload roster reread the JSON. Only an updated Ava export renews the panel date.

## Directory

`public/patient-directory.mjs` supplies the session index to TMG, Find patient and the local assistant lookup. It uses current TRIM My and Other records, TMG, MAID, both OAT clinics and the four facility rosters. Available historical clinic entries are labelled. Appointments, billing history, removed facility records, clinical notes and contact names are excluded. There is no separate patient master.

Search uses recorded names, preferred names, aliases, PHN and Ava ID. It ranks exact and word-prefix matches before substrings. Group for display only with the same Ava ID, PHN, DOB and compatible names. No linking on names alone. Review conflicts, missing identifiers and TMG provider exceptions separately. An unavailable source means incomplete results. Retain independent memberships, history, billing and all clinic fields.

## Refresh

For an authorized fresh panel every three to six months, use the Ava Patient Lists report procedure. Check the intended panel, count and export date. Keep the dated original in the private Panel/Sources folder. Preserve names, DOB, Ava ID and PHN as exported. CSV `Ava ID` is the chart number and `ID` is the healthcare number. Rostered Employee supplies the provider check. Review missing or different assignments without removing records or changing any physician assignment. Never infer missing digits. The roster omits unrelated columns.

Run `node scripts/tmg-panel.mjs --source <file> --date <YYYY-MM-DD> --count <verified-total>` on the synced computer. Preview counts and resolve discrepancies before applying. Initial creation alone uses `--initialize`. To apply a reviewed refresh, repeat the preview command with `--apply --expected <preview-hash>` after verifying local and private Drive versions agree. Confirm readback, unchanged Drive file ID and cloud checksum. Prior names stay searchable. Only a complete refresh can move a missing former panel member to History. A manually added patient remains active pending a future matching export. No chart changes are part of intake.

## Assistant lookup

Run `scripts/Install-PatientLookup.ps1` when releasing a changed lookup or dependency on this computer. It installs code only. Pass a single authorized patient query through standard input to `%LOCALAPPDATA%/WorkOS/Directory/scripts/patient-lookup.mjs` using Node. It reads the current synced files in place. No service or open Work OS window is required. Never put patient data in arguments, fixtures, logs or reusable documentation.

The shared Ava workflow owns identity verification and any subsequent authorized chart work. A directory result alone never authorizes chart activity. Resolve ambiguity, incomplete coverage and review flags before using a chart. Verify the selected account, clinic, full name and PHN in Ava. No clinical action is part of the lookup.

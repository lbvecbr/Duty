# Proposal

## Why

The duty schedule for the 3rd department currently depends on a legacy AppSheet app whose data is split between numeric IDs and pre-rendered text, so it cannot be prepared ahead in a readable spreadsheet, reused for past dates, or maintained without AppSheet. Moving to an installable client-side PWA backed by Google Sheets keeps the same daily workflow (schedule → two Word orders → two WhatsApp texts) while giving a single editable, human-readable source of truth and removing the need for a central server.

## What Changes

- Replace the AppSheet app with a client-side PWA (TypeScript, no server, no Python) published on GitHub Pages and usable from phones and PCs.
- Make a Google Spreadsheet the single source of truth:
  - reference tabs `ООС`, `Бодікамери`, `Авто`, `Телефони для наказів` (converted from `Data/OS_Avto_Body.xlsx`);
  - a new human-readable `Чергування` tab for the daily schedule, plus helper tabs `Списки` and `Налаштування`;
  - the copied AppSheet tab stays untouched as an archive;
  - an in-app "Підготувати таблицю" action creates the new tabs, headers, `FILTER` lists, data validation and conditional formatting.
- Let the operator select any date (past or future) and edit the duty row: the form is prefilled from `Чергування` if a row exists (including rows entered directly in Google Sheets ahead of time), and saving upserts the row with readable values (full names, car, camera number) instead of IDs.
- Enforce role candidate lists from the reference tabs (role flags for `Черговий_ГК`, `Оберіг`, `Черговий_водій`, `Ресепшн`; all non-`Службовець` staff for general roles including `ЗКП` and the optional `Блок пост` section) and show non-blocking red warnings for same-day duplicates, yesterday's camera, yesterday's `Черговий_водій`, and an `Оберіг` operator on a 4th consecutive day — both in the app and in Google Sheets.
- Generate the two Word orders from `duty_3_depart.docx` and `daily_order.docx` stored on Google Drive (read on demand so edits take effect immediately), including the day-of-year order number, Ukrainian date spelling, the `Блок пост` paragraph, and the established name/position formatting.
- Generate the two WhatsApp texts (`Мобіл` and `Наше`) from the current row with the established formatting and the trailing `Ресепшн: …` line, and deliver everything semi-automatically: Web Share API for `.docx` files, `wa.me` links with prefilled text/recipient, copy/download fallbacks.
- Out of scope: `instruct.docx`, fully automatic background sending to WhatsApp groups, and conversion of the archived AppSheet rows.

## Capabilities

### New Capabilities

- `google-sheets-data`: Google sign-in with `drive.file` + Google Picker, reading the reference tabs and the schedule tab, initializing the spreadsheet structure (tabs, headers, validation lists, conditional formatting), and upserting readable schedule rows.
- `duty-schedule`: date-based duty form that loads/saves rows against the `Чергування` tab, filters role candidates from the reference data, applies the one-person-one-role-per-day and recurrence warnings, and remembers the last selected recipients.
- `order-documents`: filling the Google Drive `.docx` templates for the Наказ (`duty_3_depart`) and Добовий (`daily_order`) orders with date, day-of-year number, personnel formatting and the optional `Блок пост` block.
- `messaging-and-sharing`: rendering the `Мобіл` and `Наше` WhatsApp texts with the `Ресепшн` suffix and delivering texts and generated `.docx` files via Web Share, `wa.me` links, copy and download.
- `pwa-shell`: installable offline-capable PWA hosted on GitHub Pages with a setup/settings flow for picking the spreadsheet and templates.

### Modified Capabilities

<!-- None: the project has no existing specs. -->

## Impact

- New application code in the repository (client-side TypeScript PWA, static build for GitHub Pages), bundled test fixtures, and no backend service.
- Google Cloud project configuration owned by the operator: OAuth client (production, `drive.file` scope) for the GitHub Pages origin; Google Sheet and `.docx` templates shared with the people who use the app.
- Reference data migrated from `Data/OS_Avto_Body.xlsx` into Google Sheets; `Data/Duty.xlsx` remains the archive source only.
- Templates `Templates/duty_3_depart.docx` and `Templates/daily_order.docx` (and example outputs) are the formatting baseline and are uploaded to Google Drive.
- Existing workflow steps (daily selection, document sending, WhatsApp posting) change UI but keep the same outputs and recipients.

# Tasks

## 1. Project scaffold and PWA shell

- [x] 1.1 Scaffold a Vite + React + TypeScript app in the repository root (keep `Data/`, `Templates/`, `openspec/` intact), add `dev`, `build`, `test`, `typecheck` scripts, and verify `npm run build` and `npm run test` succeed.
- [x] 1.2 Configure `vite-plugin-pwa` with manifest (name, icons, theme, standalone display, start URL) and Workbox service worker, and verify the build output contains `manifest.webmanifest` and the generated service worker.
- [x] 1.3 Add a GitHub Actions workflow that runs typecheck, tests and build and deploys `dist/` to GitHub Pages on main; verify the workflow YAML builds locally with `npm run build` and documents required repository variables (`VITE_GOOGLE_CLIENT_ID`, `VITE_GOOGLE_API_KEY`).
- [x] 1.4 Implement the app shell with Schedule and Settings screens, Ukrainian navigation labels and responsive layout; verify with a render test that both screens mount and phone-width layout keeps controls reachable.

## 2. Domain model, reference data and rules

- [x] 2.1 Define TypeScript types for staff, reference data (staff, cameras, vehicles, recipient lists), schedule rows, form state and warnings; add parsers for Google Sheets value ranges (header matching with trimmed/case-insensitive names) and verify with unit tests covering the real `ООС`, `Бодікамери`, `Авто` and `Телефони для наказів` headers.
- [x] 2.2 Implement date utilities: parse `DD.MM.YYYY`, ISO and serial dates, format `DD.MM.YYYY`, Ukrainian genitive month names and day-of-year/order number; verify tests for 28.12.2026 → day 362/`362-НР`/`28 грудня 2026` and 01.01.2027 → day 1/`1-НР`.
- [x] 2.3 Implement name formatters: short name (`КИРИЛЕНКО В.О.`, `КРАВЧУК Д.О.`), message full name (`звання ПІБ`), Добовий order person (`старший солдат Микола ЛИТВИНЕНКО`), Наказ position line (`водій відділу старший солдат КУЗЬМЕНКО Юрій Миколайович`) derived from `ООС`; verify with unit tests using the operator's examples, including apostrophe names.
- [x] 2.4 Implement candidate-list derivation: `ГК`, `Оберіг`, `Черговий_водій` and `Ресепшн` role flags; general list excluding `Звання = Службовець`; vehicle and camera lists; verify tests that `ЗКП` and block-post roles exclude civilian staff and flagged roles include flagged civilians.
- [x] 2.5 Implement warning evaluation as pure functions for duplicates within one day, yesterday's camera, yesterday's `Черговий_водій` and `Оберіг` on the 4th consecutive day, returning field keys for highlighting; verify tests for each rule, missing previous-day rows and non-blocking behaviour.
- [x] 2.6 Implement phone normalization and `wa.me` link building (`0500000014` → `380500000014`, `+380 50 000 0017` → `380500000017`) and verify with unit tests.

## 3. WhatsApp messages

- [x] 3.1 Implement the `Мобіл` message builder (header, `Черговий ГК` and `Оберіг` with phones, `Група оповіщення` block with senior phone and unlabeled assistants, optional `Блок пост`, optional equipment lines, `Ресепшн` suffix); verify with unit tests based on the 06.12.2026 sample plus variants with second assistant, block post and missing phone/Ресепшн.
- [x] 3.2 Implement the `Наше` message builder (header, `Черговий ГК` without phone, `Оберіг` with phone, `Група оповіщення Дніпро`, `БОДІКАМЕРА`, short-name line, optional `Блок пост` short names, `Черговий ЗКП` short name, `Ресепшн` suffix); verify with unit tests for the sample and block-post variants.
- [x] 3.3 Implement clipboard copy (with fallback) and WhatsApp share-link builders for both messages; verify with unit tests for link encoding and markup preservation and a manual paste check described in `README.md`.

## 4. DOCX generation

- [x] 4.1 Copy `Templates/duty_3_depart.docx` and `Templates/daily_order.docx` (and the two 28.12.2026 samples) into test fixtures and implement the `.docx` placeholder renderer (JSZip + DOMParser) that replaces `<<[Key]>>` even when split across runs while preserving other package parts; verify with unit tests including a deliberately run-split placeholder fixture.
- [x] 4.2 Implement the Наказ renderer filling `Дата`, `Н_Нак`, `День`, `Місяць`, `Рік`, `Черговий_ЗКП`, `Черговий_Оберіг`, `Черговий_водій`; verify by extracting text from the generated 28.12.2026 document and comparing against `Templates/3 відділ Чергування 28.12.2026.docx`.
- [x] 4.3 Implement the Добовий renderer filling date fields, `Старший_Добовий`, `Водій_Добовий`, `Помічник_Добовий`, optional `Помічник2_Добовий`, `Бодікамера`, `Авто`, plus `Блок пост` paragraph insertion after the main-group paragraph only when block-post fields are filled; verify with text-comparison tests against the 28.12.2026 sample and variants for second assistant and block post.
- [x] 4.4 Implement generated file naming (`3 відділ Чергування DD.MM.YYYY.docx`, `ДОБОВИЙ на DD.MM.YYYY.docx`) and blob creation for any date; verify with unit tests for file names and that generated output is a readable `.docx` zip.

## 5. Google integration, spreadsheet preparation and cache

- [x] 5.1 Implement the Google Identity Services token client wrapper (`drive.file` scope) and Google Picker wrapper for selecting the workbook and both templates, persisting file IDs in `localStorage`; verify with mocked `google` globals unit tests for first pick, remembered picks and cancelled picker.
- [x] 5.2 Implement the Sheets client: load and map reference tabs and `Чергування` rows, with readable names and date parsing; verify with unit tests using realistic Sheets API value fixtures and a missing-tab error test.
- [x] 5.3 Implement the "Підготувати таблицю" request builder and executor: create missing `Чергування`, `Списки`, `Налаштування`; write headers/date formatting; add `FILTER` lists; data validation (warn for people, reject for vehicles/cameras); conditional formatting for the four warning rules; idempotent via `Налаштування` schema marker; verify with unit tests asserting the `batchUpdate` payloads and a documented manual check against a test Google Sheet.
- [x] 5.4 Implement schedule upsert by date (read column A, update `A{r}:Q{r}` or append) and settings read/write (`Налаштування` keys for remembered recipients, vehicle and template hints); verify with unit tests using a fake Sheets API for new date, existing date, manual-created row and no-duplicate assertions.
- [x] 5.5 Implement the Drive template downloader (`files.get?alt=media`, and `files.export` for native Google Docs) with error mapping for deleted/inaccessible templates; verify with mocked fetch tests and an error-message test.
- [x] 5.6 Implement the IndexedDB snapshot cache (reference, schedule rows, template bytes, savedAt) with network-first load and offline fallback, plus readable error mapping for expired token, missing tab, offline and API failures; verify with unit tests using `fake-indexeddb`.

## 6. Application UI and flows

- [x] 6.1 Implement the first-run setup and settings screen: Google sign-in, workbook pick, template picks, "Підготувати таблицю" button, connection status, and recipient/vehicle defaults editing; verify with component tests using mocked Google services and a visible status test.
- [x] 6.2 Implement the schedule page: date input with previous/next/today controls, prefill from the selected row, empty form for missing dates, candidate-filtered searchable dropdowns, optional assistant and block-post fields, recipient dropdowns with remembered defaults and vehicle default for new dates; verify with component tests for load, empty date, past date and each dropdown source.
- [x] 6.3 Render live warnings in the schedule form as red field highlight plus small text line above the field (no modal), recomputed on every selection change and non-blocking; verify with component tests for all four warning rules and save still enabled.
- [x] 6.4 Implement saving from the form with success confirmation, keeping values and showing readable failure notice while offline; verify with component tests for successful save, offline failure preserving state and retry.
- [x] 6.5 Implement the results area for the selected date: generate both orders on demand, show/copy both message texts, and provide separate send buttons for orders using Web Share with files when supported or download + `wa.me/<normalized>` fallback, with recipient selectors; verify with component tests mocking `navigator.share`, `navigator.clipboard` and download, plus a manual phone check documented in `README.md`.

## 7. Offline behaviour, documentation and integration

- [x] 7.1 Verify offline behaviour: app shell loads from the service worker, cached data is used for opening dates and generating documents/messages, and save shows the offline notice; add an automated test for the offline state banner and an offline checklist in `README.md`.
- [x] 7.2 Write `README.md` covering Google Cloud setup (OAuth client, API key restrictions, Picker/Sheets/Drive APIs), Drive preparation (convert `OS_Avto_Body.xlsx` to a Google Sheet, upload templates, sharing for substitutes), GitHub Pages deployment/variables and operator usage; verify every documented command and link target exists.
- [x] 7.3 Add an integration smoke test (Vitest with mocked Google services or Playwright with intercepted requests) covering setup → select date → fill form → save → generate Наказ/Добовий → check both messages; verify `npm run test` and `npm run typecheck` pass.
- [x] 7.4 Run the full verification pass (`npm run typecheck`, `npm run test`, `npm run build`) and record the produced Pages artifact; verify no tracked files under `Data/`, `Templates/` or `openspec/changes/archive/` were modified.

## Workflow follow-up

- Archive the change after implementation and the operator's review of a real generated Наказ/Добовий are complete.
- Verify the archived specs and update any formatting assumptions (officer position wording, block-post wording) if the operator requests adjustments.

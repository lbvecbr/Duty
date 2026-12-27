# Design

## Context

See `proposal.md` for motivation. The repository currently contains only source data (`Data/OS_Avto_Body.xlsx`, archived `Data/Duty.xlsx`), Word templates and samples (`Templates/`), and OpenSpec files; there is no application code yet. Everything the old AppSheet app did must now run in the browser, talking directly to Google APIs, because the operator does not want a server (and Python is out of scope).

Constraints that shape the design:

- Private data (staff names, phones) must not be public; access is controlled by Google Drive sharing and OAuth `drive.file` (non-sensitive scope, no verification, no 7-day refresh-token expiry).
- Data and templates stay editable by the operator in Google Sheets/Drive; the app must always read current values, not embedded copies.
- Data is small (≈40 staff, ≈200 schedule rows/year), so client-side processing is cheap.
- Hosting is GitHub Pages (static, HTTPS); phones and PCs use the same URL.

## Goals / Non-Goals

**Goals:**

- One client-side TypeScript PWA with clean separation between domain logic (formatting, warnings, date math) and Google/Drive/browser adapters.
- Deterministic, testable rendering of both `.docx` orders and both WhatsApp messages from the schedule row and reference tabs.
- Two-way schedule editing: the app and manual Google Sheets edits both work on the same rows; the app never stores IDs or phone numbers in `Чергування`.
- Offline-capable shell and data cache, with all operations still performed locally.

**Non-Goals:**

- No backend, serverless functions, Python/WASM runtime, or background jobs.
- No automatic WhatsApp group sending or scheduled delivery.
- No conversion of archived AppSheet rows, no `instruct.docx`, no multi-department support beyond the 3rd department templates.

## Decisions

### 1. Stack and tooling

- **Vite + TypeScript + React** single-page app. React gives a familiar, testable form/dropdown model; pure domain modules stay framework-agnostic.
- **Vitest** for unit tests (formatters, date math, warnings, message/docx rendering) and optionally **Playwright** for a mocked end-to-end flow.
- **vite-plugin-pwa** (Workbox) generates the manifest and service worker; app shell is precached, runtime caching is explicit for Google/template requests (mostly network-first, fallback to IndexedDB cache).
- **idb** wrapper for IndexedDB (cached snapshot, template bytes, last file IDs).
- **JSZip + DOMParser/XMLSerializer** for `.docx` processing (no template-engine dependency, licence-clean, full control over run-split placeholders).
- State kept in a small store (React context + reducer); no heavy state library needed.

Alternatives considered: Svelte (smaller, less familiar ecosystem), vanilla TS (more boilerplate for the form), docxtemplater (powerful but extra dependency/licensing and less control over the `Блок пост` insertion).

### 2. Hosting, configuration and auth

- Deploy `dist/` to **GitHub Pages** from a GitHub Actions workflow (build + test + deploy). `base` is configured for the Pages path.
- Google Cloud project owned by the operator: OAuth client ID (Web, authorized JS origin = GitHub Pages origin) and a Google API key restricted by HTTP referrer to the Pages origin and to Picker/Sheets APIs. Both values are public identifiers and are injected at build time via `VITE_GOOGLE_CLIENT_ID` / `VITE_GOOGLE_API_KEY` (and GitHub Actions variables).
- **Google Identity Services token model** with `https://www.googleapis.com/auth/drive.file`; token is held in memory only. Session is restored silently where possible, otherwise a "Увійти через Google" action is shown. OAuth app stays in production/unverified mode; each user sees the standard warning once.
- **Google Picker** selects the workbook and the two templates; `drive.file` grants per-user, per-file access only after that user picks the files. File IDs are remembered per device in `localStorage`; `Налаштування` also stores template IDs/names as hints, but a new user (substitute) still picks the files once to grant access.

### 3. Spreadsheet model and Google Sheets access

Workbook tabs: reference tabs (`ООС`, `Бодікамери`, `Авто`, `Телефони для наказів`) are read-only for the app; `Чергування` is read/written; `Списки` and `Налаштування` are service tabs. The old AppSheet tab is never referenced.

**`Чергування` columns (A–Q, row 1 headers):** `Дата`, `Черговий_ГК`, `Оберіг`, `Старший_групи`, `Водій`, `Помічник`, `Помічник_2`, `ЗКП`, `Черговий_водій`, `Ресепшн`, `Автомобіль`, `Бодікамера`, `Старший_БП`, `БП_1`, `БП_2`, `БП_3`, `БП_4`.

- Values are readable strings: ПІБ for people, vehicle text, camera number. `Дата` is stored as a real date value formatted `dd.mm.yyyy`. The app writes dates with `values.update`/`append` using `USER_ENTERED` and an unambiguous ISO date (`YYYY-MM-DD`), and sets the column number format during preparation; reads accept formatted `DD.MM.YYYY`, ISO strings and serial numbers.
- **Upsert:** read column A (formatted/unformatted) to find the row whose date equals the form date; update `A{r}:Q{r}` if found, otherwise append one row. The sheet is re-read before write; last write wins. Duplicate dates typed manually are not merged automatically — the first match is updated.
- **Preparation ("Підготувати таблицю"):** `spreadsheets.batchUpdate` creates missing tabs/headers/freeze/column formats, writes `Списки` formulas (row 2: `ГК =FILTER(ООС!D2:D,ООС!H2:H=1)`, `Оберіг =FILTER(ООС!D2:D,ООС!I2:I=1)`, `Черговий_водій =FILTER(ООС!D2:D,ООС!F2:F=1)`, `Ресепшн =FILTER(ООС!D2:D,ООС!G2:G=1)`, `Загальні =FILTER(ООС!D2:D,ООС!C2:C<>"Службовець",ООС!D2:D<>"")`), then sets data validation:
  - people columns → `ONE_OF_RANGE` referencing the matching `Списки` column (or `ООС!D2:D`), `strict: false` (warn only);
  - `Автомобіль` → `Авто!A2:A`, `Бодікамера` → `Бодікамери!A2:A`, `strict: true`.
- **Conditional formatting** (red background via `addConditionalFormatRule`, ranges start at row 2 so relative refs work):
  - duplicates in people columns `B2:Q1000`: `=AND($A2<>"",B2<>"",COUNTIF($B2:$Q2,B2)>1)`;
  - camera `L2:L1000`: `=AND($A2<>"",L2<>"",COUNTIFS($A:$A,$A2-1,$L:$L,L2)>0)`;
  - duty driver `I2:I1000`: `=AND($A2<>"",I2<>"",COUNTIFS($A:$A,$A2-1,$I:$I,I2)>0)`;
  - Оберіг `C2:C1000`: `=AND($A2<>"",C2<>"",COUNTIFS($A:$A,$A2-1,$C:$C,C2)>0,COUNTIFS($A:$A,$A2-2,$C:$C,C2)>0,COUNTIFS($A:$A,$A2-3,$C:$C,C2)>0)`.
  - Rules rely on dates being real date values and on no other duplicate rows for the same date. Manual formula tweaks survive because preparation is idempotent: a schema version marker in `Налаштування` skips re-applying when unchanged; re-applying deletes only the rules/ranges owned by the app.
- **`Налаштування`**: key/value rows — schema version, last chosen recipient per list, last used vehicle, template file IDs/names (hints). The app updates the remembered values after saving/sending; localStorage mirrors them for offline and first paint.
- **Reference parsing:** `ООС` header names are matched case-insensitively with trimmed whitespace (`Черговий водій` may contain double spaces). Staff are keyed by normalized ПІБ (collapsed spaces, `’`→`'`, case-insensitive) for lookups and warnings; raw strings stay untouched.

### 4. Schedule form and warnings

- Main screen: date control (`<input type="date">` plus previous/next-day buttons and a "сьогодні" shortcut), status of the selected row (exists / new), form fields, save button, then results (orders and messages) for that date.
- On date change: read cached snapshot, show row; if the snapshot is stale/absent for that date, refresh the `Чергування` tab (and reference tabs when older than a short TTL or on manual refresh).
- Candidate lists are computed from reference data: role-flagged columns for `Черговий_ГК` (`ГК`), `Оберіг`, `Черговий_водій`, `Ресепшн`; everyone with `Звання` ≠ `Службовець` for general roles; `Авто`/`Бодікамери` lists for equipment. Dropdowns are searchable (`<input list>` or a small combobox component).
- Warnings are derived live from the current form + rows for date−1, date−2, date−3 (from the snapshot): duplicate people across staff fields; camera/driver equal to date−1; `Оберіг` equal on date, date−1, date−2 and date−3. Each affected field gets a red border/background and a small `<p role="status">` line above the field; nothing blocks save.
- Recipient dropdowns live on the results section (not saved to `Чергування`), populated from `Телефони для наказів` columns; defaults come from `Налаштування`/localStorage; changing a dropdown updates the remembered value. For a new date, `Автомобіль` defaults to the remembered vehicle.

### 5. Domain formatting rules

- **Months genitive:** січня, лютого, березня, квітня, травня, червня, липня, серпня, вересня, жовтня, листопада, грудня.
- **Day of year:** computed from the date in local calendar terms (`Date.UTC(y, m, d) - Date.UTC(y, 0, 0)) / 86400000`); `Н_Нак = dayOfYear`, order number `№<Н_Нак>-НР`.
- **Short name:** `SURNAME + ' ' + firstLetter(FirstName) + '.' + firstLetter(Patronymic) + '.'` (e.g., `КИРИЛЕНКО В.О.`, `КРАВЧУК Д.О.`). Handles apostrophes (`Дар'я` → `Д.`).
- **Message full name:** `<rank lowercased> <ПІБ>` plus ` <phone>` where the message spec requires phones (ГК, Оберіг, Старший групи, Старший БП).
- **Добовий order personnel:** `<rank lowercased> <FirstName> <SURNAME>` (e.g., `старший солдат Микола ЛИТВИНЕНКО`, `солдат Олег ДЕМЧЕНКО`).
- **Наказ position:** take `Посада`, remove suffix ` третього відділу Тестового РТЦК та СП`; lowercase first letter; if the remainder equals `Водій` → `водій відділу`; then append ` <rank lowercased> <ПІБ>`. Officer/general role wording is isolated in one pure function so later corrections are one-line changes.
- Unknown/unresolved names (not in `ООС`): show a warning in the form; in documents keep the raw typed text; in messages use the raw text without rank/phone.

### 6. Templates and `.docx` generation

- Templates are downloaded at generation time via Drive API `files.get?alt=media` (or `files.export` to docx if the operator picked a native Google Doc); no-cache requests; bytes cached in IndexedDB for offline generation.
- **Renderer:** load the `.docx` zip with JSZip; parse `word/document.xml` with `DOMParser`; for each paragraph concatenate `<w:t>` texts, find `<<[Key]>>` tokens even when split across runs, write the replacement into the first affected run and remove the consumed text from following runs (preserving run formatting of the template). Missing keys are replaced with an empty string. Other package parts are copied unchanged.
- **Наказ (`duty_3_depart.docx`):** keys `Дата`, `Н_Нак`, `День`, `Місяць`, `Рік`, `Черговий_ЗКП`, `Черговий_Оберіг`, `Черговий_водій`.
- **Добовий (`daily_order.docx`):** keys `Дата`, `День`, `Місяць`, `Рік`, `Старший_Добовий`, `Бодікамера`, `Водій_Добовий`, `Помічник_Добовий`, `Помічник2_Добовий`, `Авто`.
- **Блок пост in Добовий:** when any of `Старший_БП`/`БП_1..4` is set, insert a new paragraph immediately after the paragraph containing `<<[Авто]>>` (the main 3rd-department group), cloning that paragraph's properties/run properties and wording by analogy: `Блок пост: старший – <person>; склад: <assistant 1>, <assistant 2>…` (only filled roles, no dangling punctuation). Empty block → nothing inserted.
- Output is a `Blob` with filenames `3 відділ Чергування DD.MM.YYYY.docx` and `ДОБОВИЙ на DD.MM.YYYY.docx`.
- Samples in `Templates/` (`3 відділ Чергування 28.12.2026.docx`, `ДОБОВИЙ на 28.12.2026.docx`) become golden test fixtures for text expectations.

### 7. Messages, copying and sharing

- Message builders are pure functions returning exact strings (Ukrainian text, `*`/`_` WhatsApp markup, blank-line layout from the 06.12.2026 sample). `Мобіл` follows the sample with the group, optional `Блок пост` (same style as the group) and optional equipment lines (`Автомобіль - …`, `Бодікамера - № …`); `Наше` follows the sample with short names; both end with `Ресепшн: <short name>` when set.
- Copy via `navigator.clipboard.writeText` with a fallback textarea selection; share links built as `https://wa.me/?text=<encodeURIComponent(text)>` (with `whatsapp://send?text=` fallback on mobile if needed).
- Files: `navigator.canShare?.({files})` → `navigator.share({files})`; fallback downloads the blob and opens `https://wa.me/<normalized digits>` in a new tab. Normalization: strip non-digits, leading `0` → `380`. Recipient dropdowns live beside the send buttons.

### 8. Offline, errors, testing

- After each successful load/save/template fetch, write a snapshot `{reference, scheduleRows, templates?, savedAt}` to IndexedDB. On startup use network when available, fall back to snapshot, and badge the data as cached/offline. Writes while offline fail with a readable inline notice and keep the form state.
- A small notice banner/component reports missing tabs, expired tokens, Picker cancellation, and API errors without modal dialogs; "Повторити" buttons retry the failed action.
- Unit tests cover: date/day-of-year, month genitive, name formatting, recipient/vehicle defaults, candidate filtering, all warning rules, both message builders, phone normalization, docx placeholder replacement including run-split placeholders and `Блок пост` insertion, and `Налаштування` upsert decisions (pure functions with fake data). E2E smoke (optional) mocks Google APIs via route interception and exercises the main flow.

## Risks / Trade-offs

- **Google Cloud setup friction** (OAuth client, Picker API key, consent screen) → document a one-time checklist; `drive.file` avoids verification and weekly re-login; API key is referrer-restricted.
- **`drive.file` is per-user** → each substitute must pick the workbook and templates once; the app shows a guided pick when access is missing.
- **Google Docs may alter `.docx` XML** when the operator edits templates (split runs, different markup) → renderer works on concatenated paragraph text and is tested with templates round-tripped through Google Docs.
- **Conditional formatting formulas depend on real date cells and one row per date** → preparation sets date formatting; upsert keeps one row per date; duplicate manual dates are a known limitation (app updates first match).
- **Last-write-wins conflicts** between manual sheet edits and app saves → re-read before write, short TTL, refresh control; acceptable for a single operator and occasional substitutes.
- **No background sending** → WhatsApp and file delivery remain manual/semi-automatic by design; UI must not imply otherwise.
- **iOS PWA storage/eviction** → cached data is a convenience; the Google Sheet remains the source of truth and is re-read online.
- **Public API key / OAuth client ID** → public by design; restrict API key to HTTP referrer and required APIs; no secrets in the repo.

## Migration Plan

1. Operator creates a Google Cloud project, enables Google Sheets API, Google Drive API and Google Picker API, creates an OAuth Web client for the GitHub Pages origin and a referrer-restricted API key.
2. Upload `Data/OS_Avto_Body.xlsx` to Google Drive and convert it to a native Google Spreadsheet, keeping tabs `ООС`, `Бодікамери`, `Авто`, `Телефони для наказів`; upload `Templates/duty_3_depart.docx` and `Templates/daily_order.docx` to Drive; share the spreadsheet and templates with the people who may use the app.
3. Push code to GitHub, configure Actions variables for the client ID/API key, enable GitHub Pages; first run signs in, picks workbook + templates and runs "Підготувати таблицю".
4. Rollback: redeploy the previous Pages build; data stays in Google Sheets and the archive tab is never mutated, so no data rollback is needed.

## Open Questions

- Exact wording of officer positions in the Наказ when `ЗКП` is an officer (e.g., `офіцер` vs `офіцер відділу`); implemented as one isolated formatter, to be adjusted after the first real Наказ.
- Final wording of the `Блок пост` paragraph in the Добовий order (initially formatted by analogy with the group paragraph; the operator will adjust after seeing a real output).

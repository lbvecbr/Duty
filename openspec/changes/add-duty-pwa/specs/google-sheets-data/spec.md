# Spec Delta

## Purpose

Connects the app to a private Google Spreadsheet that holds staff, camera, vehicle and recipient reference data together with the human-readable duty schedule, and keeps that workbook prepared for both app editing and manual editing.

## ADDED Requirements

### Requirement: Google sign-in and file access
The app SHALL authenticate the operator with Google using the non-sensitive `drive.file` scope and SHALL let them pick the source spreadsheet and the two `.docx` templates through Google Picker. Picked file references MUST persist on the device so later launches reuse them without re-picking.

#### Scenario: First-time connection
- **WHEN** the operator signs in with Google and picks the workbook and templates in Google Picker
- **THEN** the app stores the selected file references on the device and loads the reference tabs

#### Scenario: Returning launch
- **WHEN** the operator reopens the app on the same device after access was granted
- **THEN** the app reuses the remembered workbook and templates without asking to pick them again

#### Scenario: No access to the workbook
- **WHEN** the signed-in Google account cannot open the selected workbook
- **THEN** the app shows a clear access error and does not overwrite anything

### Requirement: Reference tabs schema
The app SHALL read reference data from tabs `ООС` (columns `№`, `Посада`, `Звання`, `ПІБ`, `Телефон`, `Черговий водій`, `Ресепшн`, `ГК`, `Оберіг`), `Бодікамери` (numbers in column A), `Авто` (vehicle strings in column A) and `Телефони для наказів` (columns `Наказ на чергування` and `Добовий наказ`).

#### Scenario: Reference data loaded
- **WHEN** the workbook contains all reference tabs
- **THEN** the app exposes staff with position, rank, full name, phone and role flags, camera numbers, vehicle names and both recipient phone lists

#### Scenario: Missing reference tab
- **WHEN** a required reference tab is absent or renamed
- **THEN** the app reports which tab is missing and disables schedule saving and generation until it is restored

### Requirement: Prepare spreadsheet structure
The app SHALL provide a "Підготувати таблицю" action that creates the missing `Чергування`, `Списки` and `Налаштування` tabs with headers, helper lists, data validation and conditional formatting. It MUST NOT modify reference tabs, existing `Чергування` rows or the archived AppSheet tab, and running it repeatedly MUST be safe.

#### Scenario: Fresh workbook prepared
- **WHEN** the operator runs "Підготувати таблицю" on a workbook that has only reference tabs and the archive
- **THEN** the app creates `Чергування`, `Списки` and `Налаштування` with the agreed headers and rules while leaving the other tabs unchanged

#### Scenario: Repeated preparation preserves data
- **WHEN** the operator runs "Підготувати таблицю" again after schedule rows were entered
- **THEN** the action completes without duplicating tabs or headers and keeps every existing `Чергування` row

#### Scenario: Archive untouched
- **WHEN** preparation runs on a workbook that still contains the copied AppSheet tab
- **THEN** that tab and its rows remain unchanged

### Requirement: Schedule tab columns and readable values
The `Чергування` tab SHALL have columns in this order: `Дата`, `Черговий_ГК`, `Оберіг`, `Старший_групи`, `Водій`, `Помічник`, `Помічник_2`, `ЗКП`, `Черговий_водій`, `Ресепшн`, `Автомобіль`, `Бодікамера`, `Старший_БП`, `БП_1`, `БП_2`, `БП_3`, `БП_4`. Staff cells MUST hold human-readable ПІБ rather than numeric IDs, vehicle and camera cells MUST hold values from `Авто` and `Бодікамери`, and the tab MUST NOT store phone numbers.

#### Scenario: Row written by the app
- **WHEN** the app saves a day with `Оберіг` = САВЧУК Дмитро Миколайович, `Автомобіль` = Fiat Qubo — AE 4043 KH and `Бодікамера` = 996462
- **THEN** the corresponding cells contain exactly those readable strings and no phone column exists for the row

#### Scenario: Legacy ID encountered
- **WHEN** a schedule row contains a numeric staff ID instead of a ПІБ
- **THEN** the app treats that value as unresolved, shows a warning naming the cell, and preserves the raw value unless the operator replaces it

### Requirement: Data validation and helper lists
The app SHALL create `Списки` helper lists from `ООС` with `FILTER` formulas: `ГК` (flag `ГК` = 1), `Оберіг` (flag `Оберіг` = 1), `Черговий_водій` (flag `Черговий водій` = 1), `Ресепшн` (flag `Ресепшн` = 1) and `Загальні` (everyone whose `Звання` is not `Службовець`). Column validation MUST use those lists and the `Авто`/`Бодікамери` ranges.

#### Scenario: Role-flagged lists for restricted roles
- **WHEN** the helper lists are built
- **THEN** `Черговий_ГК` offers only staff flagged `ГК`, `Оберіг` only staff flagged `Оберіг`, `Черговий_водій` only staff flagged `Черговий водій`, and `Ресепшн` only staff flagged `Ресепшн`

#### Scenario: General roles exclude civilian staff
- **WHEN** the general list is built
- **THEN** it contains every staff member except rows whose `Звання` is `Службовець`, and the same list feeds `Старший_групи`, `Водій`, `Помічник`, `Помічник_2`, `ЗКП`, `Старший_БП` and `БП_1..БП_4`

#### Scenario: Reference edit refreshes choices
- **WHEN** the operator clears a role flag or removes a camera from the reference tab
- **THEN** the corresponding dropdown stops offering that value after recalculation

#### Scenario: Strict vehicle and camera input
- **WHEN** the operator types a vehicle or camera value in `Чергування` that is not in `Авто` or `Бодікамери`
- **THEN** Google Sheets rejects the input, while an unknown person name in a people column is accepted with a warning

### Requirement: Upsert schedule rows by date
Saving a day MUST result in exactly one row for that date in `Чергування`: the app updates the matching date row when one exists and appends a new row otherwise. Manual edits made directly in the sheet MUST be reflected the next time the date is loaded.

#### Scenario: New date saved
- **WHEN** the operator saves a date that has no row in `Чергування`
- **THEN** the app appends one row with that date and the selected readable values

#### Scenario: Existing date updated in place
- **WHEN** the operator changes a role for a date that already has a row and saves
- **THEN** the app updates that same row and leaves all other rows untouched

#### Scenario: Manual sheet edit appears in the app
- **WHEN** someone fills or edits a row directly in Google Sheets and the operator opens that date or refreshes
- **THEN** the form shows the edited values

#### Scenario: Saving after a manual edit does not duplicate the date
- **WHEN** a row for the date was created manually in Google Sheets and the operator then saves the form for that date
- **THEN** the existing row is updated rather than a second row appended

### Requirement: Spreadsheet warnings formatting
The app SHALL create conditional formatting on `Чергування` that colours cells red for four warning rules: a person appearing more than once in the same row across staff columns; `Бодікамера` equal to the camera on the previous calendar day; `Черговий_водій` equal to the previous calendar day's; and `Оберіг` held by the same person for the current and three preceding consecutive days. Missing previous-day rows MUST produce no highlight.

#### Scenario: Duplicate person in one row
- **WHEN** the same ПІБ appears in two staff columns of the same date row
- **THEN** both cells are highlighted red in the sheet

#### Scenario: Repeated camera or duty driver
- **WHEN** the camera or `Черговий_водій` selected for a date equals the value on the date minus one day
- **THEN** that cell is highlighted red

#### Scenario: Operator Oberih fourth consecutive day
- **WHEN** the same person is selected as `Оберіг` on a date and on each of the three preceding dates
- **THEN** the `Оберіг` cell of that date is highlighted red

#### Scenario: No previous day row
- **WHEN** there is no row for the previous calendar day
- **THEN** the camera and duty-driver cells are not highlighted for that rule

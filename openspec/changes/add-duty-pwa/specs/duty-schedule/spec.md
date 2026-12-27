# Spec Delta

## Purpose

Provides a date-based duty editing form over the `Чергування` tab so an operator can review or prefill any day's assignments, choose eligible staff and recipients, and see non-blocking red warnings before saving.

## ADDED Requirements

### Requirement: Date selection and prefill
The form SHALL let the operator choose any date, past or future, and load that date's row from `Чергування` into the fields. If no row exists the form MUST start empty, and every date in the schedule MUST be reachable regardless of today's date.

#### Scenario: Existing schedule row loaded
- **WHEN** the operator selects a date that has a row in `Чергування`
- **THEN** every filled column of that row appears in its matching field

#### Scenario: Empty date opened
- **WHEN** the operator selects a date with no row
- **THEN** the form opens empty without borrowing values from other dates

#### Scenario: Past date opened
- **WHEN** the operator selects a date earlier than today that has a row
- **THEN** the form loads that past day's data and allows regenerating its orders and messages

### Requirement: Role candidate filtering in the form
The form SHALL present each staff role as a searchable single-select list limited to eligible staff from the current reference data: `Черговий_ГК` (`ГК`), `Оберіг` (`Оберіг`), `Черговий_водій` (`Черговий водій`), `Ресепшн` (`Ресепшн`), and `Старший_групи`, `Водій`, `Помічник`, `Помічник_2`, `ЗКП`, `Старший_БП`, `БП_1..БП_4` (all staff except `Звання` = `Службовець`). `Автомобіль` and `Бодікамера` MUST be dropdowns from `Авто` and `Бодікамери`.

#### Scenario: Restricted role lists
- **WHEN** the operator opens `Черговий_ГК`, `Оберіг`, `Черговий_водій` or `Ресепшн`
- **THEN** only staff carrying the matching role flag are offered

#### Scenario: General role lists
- **WHEN** the operator opens `ЗКП`, `Старший_групи`, `Водій`, `Помічник`, `Помічник_2`, `Старший_БП` or any `БП_n`
- **THEN** all staff except those with rank `Службовець` are offered, and typing filters the list by name

#### Scenario: Equipment lists
- **WHEN** the operator opens `Автомобіль` or `Бодікамера`
- **THEN** the offered values exactly match the `Авто` or `Бодікамери` tab

### Requirement: Optional assistant and block-post fields
`Помічник_2` and the `Блок пост` fields (`Старший_БП`, `БП_1`–`БП_4`) SHALL be optional and independently fillable; an empty optional field MUST NOT prevent saving, generating or sharing. `Ресепшн` accepts exactly one person.

#### Scenario: Second assistant omitted
- **WHEN** the operator fills only one assistant and leaves `Помічник_2` empty
- **THEN** the form saves and generated outputs omit the empty slot without stray separators

#### Scenario: Partial block post
- **WHEN** the operator fills `Старший_БП` and one `БП_n` field and leaves the rest empty
- **THEN** the form accepts the selection and only those filled roles are used in outputs

#### Scenario: Empty block post
- **WHEN** every block-post field is empty
- **THEN** the block post is treated as not used

### Requirement: Non-blocking warning highlights
The form SHALL show four warnings as a red highlight on the affected field and a small text line above that field, never a modal window: a person chosen in more than one role on the date; `Бодікамера` equal to the previous calendar day's value; `Черговий_водій` equal to the previous calendar day's; and `Оберіг` held by the same person on the current date and the three preceding dates. Warnings MUST NOT block saving, generating or sharing.

#### Scenario: Duplicate person in the form
- **WHEN** the operator selects the same person in two role fields of one date
- **THEN** both fields turn red and each shows a short warning line above it

#### Scenario: Yesterday's camera or duty driver selected
- **WHEN** the selected `Бодікамера` or `Черговий_водій` equals the value in the row for the previous calendar day
- **THEN** that field turns red with a short warning line above it

#### Scenario: Oberih fourth consecutive day
- **WHEN** the selected `Оберіг` equals the person in each of the three preceding calendar-day rows
- **THEN** the `Оберіг` field turns red with a short warning line above it

#### Scenario: Missing previous day row
- **WHEN** no row exists for the previous calendar day
- **THEN** the camera and duty-driver comparisons produce no warning

#### Scenario: Saving despite warnings
- **WHEN** warnings are visible and the operator presses save
- **THEN** the schedule row is written normally without a blocking dialog

### Requirement: Save schedule day
Saving SHALL write the current selections for the chosen date to its `Чергування` row as readable values, show a confirmation, and keep the form on the same date with the saved values. When the save fails because the device is offline or the Google API rejects it, the row MUST remain unchanged and the app MUST explain the failure while keeping the entered values.

#### Scenario: Successful save
- **WHEN** the operator saves a fully or partially filled form
- **THEN** the matching date row in `Чергування` receives the readable values and the form confirms success

#### Scenario: Save fails while offline
- **WHEN** the operator saves while the device has no network connection
- **THEN** the app shows a readable failure notice, keeps the entered values in the form, and leaves the sheet unchanged

### Requirement: Recipient selection and remembered defaults
The form SHALL offer two recipient dropdowns populated from `Телефони для наказів`: `Наказ на чергування` for the Наказ file and `Добовий наказ` for the Добовий file. Each MUST default to its previously used selection and allow choosing another number. For a date without a row, `Автомобіль` SHALL default to the last used vehicle. Recipient choices MUST NOT be written to `Чергування`.

#### Scenario: Previous recipient preselected
- **WHEN** the operator opens a date after previously sending files
- **THEN** both recipient dropdowns show the last used numbers as defaults and remain changeable

#### Scenario: Different recipient chosen
- **WHEN** the operator selects another number from a recipient list
- **THEN** subsequent sending and the next default use that number

#### Scenario: New date vehicle default
- **WHEN** the operator opens a date that has no schedule row
- **THEN** `Автомобіль` is preselected with the last used vehicle and can be changed

#### Scenario: Recipients not stored in schedule
- **WHEN** the operator saves a schedule row
- **THEN** no recipient phone numbers are written into `Чергування`

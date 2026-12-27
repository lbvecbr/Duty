# Spec Delta

## Purpose

Generates the Наказ and Добовий Word orders for a chosen date from editable `.docx` templates kept on Google Drive, preserving the official layout and filling all placeholders from the schedule row and reference data.

## ADDED Requirements

### Requirement: Templates loaded from Google Drive
The app SHALL read the two Word templates from the Google Drive files picked by the operator each time a document is generated: `duty_3_depart.docx` for the Наказ (стройова частина) and `daily_order.docx` for the Добовий (адміністративно-господарська діяльність). Editing a template on Drive MUST affect the next generated document without rebuilding the app.

#### Scenario: Edited template used immediately
- **WHEN** the operator changes wording in `daily_order.docx` on Google Drive and regenerates a day's orders
- **THEN** the new Добовий file contains the edited wording while the template file itself stays unmodified

#### Scenario: Template unavailable
- **WHEN** one of the picked templates was deleted, renamed or is no longer accessible
- **THEN** the app shows a readable error naming that template and produces no partial file

### Requirement: Наказ order content
For the chosen date the Наказ MUST fill `Дата` as `DD.MM.YYYY`, `Н_Нак` with the day-of-year number of that date followed by `-НР` (for example 28.12.2026 → `362-НР`), `День`, `Місяць` in Ukrainian genitive and `Рік`, plus `Черговий_ЗКП`, `Черговий_Оберіг` and `Черговий_водій` formatted as position in lower case, rank in lower case and ПІБ.

#### Scenario: Date and order number for 28.12.2026
- **WHEN** the operator generates the Наказ for 28.12.2026
- **THEN** the document shows `28.12.2026`, `№362-НР` and `Добовий наряд на «28» грудня 2026 року`

#### Scenario: Duty roles formatted
- **WHEN** `ЗКП` is НОСЕНКО Олександр Костянтинович, `Оберіг` is САВЧУК Дмитро Миколайович and `Черговий_водій` is КУЗЬМЕНКО Юрій Миколайович
- **THEN** the three lines read `Черговий по ЗКП – водій групи забезпечення заходів цивільно-військового співробітництва солдат НОСЕНКО Олександр Костянтинович;`, `Оператор АІТС «Оберіг» – оператор відділення обліку мобілізаційної роботи солдат САВЧУК Дмитро Миколайович;` and `Черговий водій – водій відділу старший солдат КУЗЬМЕНКО Юрій Миколайович;`

#### Scenario: Day of year starts a new year
- **WHEN** the operator generates the Наказ for 01.01.2027
- **THEN** `Н_Нак` is `1` and the order number reads `№1-НР`

### Requirement: Добовий order content
The Добовий MUST fill the date and spelled-out date in the order text, `Старший_Добовий`, `Водій_Добовий`, `Помічник_Добовий`, optional `Помічник2_Добовий`, `Бодікамера` and `Авто` from the schedule row. Personnel in these slots MUST use rank in lower case, first name and SURNAME (for example `старший солдат Микола ЛИТВИНЕНКО`, `солдат Олег ДЕМЧЕНКО`); empty optional slots MUST render without leftover punctuation.

#### Scenario: Main group rendered
- **WHEN** the schedule row has `Старший_групи` = ЛИТВИНЕНКО Микола Юрійович, `Водій` = ДЕМЧЕНКО Олег Павлович, `Помічник` = МОРОЗЕНКО Олег Іваненкоич and `Бодікамера` = 996940, `Автомобіль` = Renault Duster — № 7747 Б4
- **THEN** the 3rd-department paragraph contains `старший групи – старший солдат Микола ЛИТВИНЕНКО із бодікамерою №996940;` and `склад групи: солдат Олег ДЕМЧЕНКО, солдат Олег МОРОЗЕНКО;Автомобіль: Renault Duster — № 7747 Б4`

#### Scenario: Second assistant added
- **WHEN** `Помічник_2` is filled
- **THEN** that person appears in the group composition right after the first assistant

#### Scenario: Second assistant empty
- **WHEN** `Помічник_2` is empty
- **THEN** the group composition shows no extra comma, placeholder or repeated space where the second assistant would be

### Requirement: Block post paragraph in Добовий
When at least one `Блок пост` field is filled, the Добовий MUST add a `Блок пост` paragraph immediately after the main 3rd-department group paragraph, formatted by analogy with the group: the senior is shown as `старший` and the assistants as `склад`, listing only filled roles. When all block-post fields are empty, no block-post text MUST appear.

#### Scenario: Block post with senior and assistants
- **WHEN** `Старший_БП` and at least one `БП_n` are filled
- **THEN** a block-post paragraph appears directly after the main group paragraph with the senior and the filled assistants in the same style as the group

#### Scenario: Block post with only a senior
- **WHEN** only `Старший_БП` is filled
- **THEN** the paragraph shows the senior and omits the empty composition list

#### Scenario: Block post empty
- **WHEN** all block-post fields are empty
- **THEN** the generated Добовий contains no block-post paragraph

### Requirement: Generated order files
The app SHALL produce downloadable `.docx` files that keep the template formatting and use date-based names, for example `3 відділ Чергування 28.12.2026.docx` for the Наказ and `ДОБОВИЙ на 28.12.2026.docx` for the Добовий, for any date including past dates. A generation failure MUST surface a readable error and MUST NOT offer a broken file.

#### Scenario: Both files generated for a past date
- **WHEN** the operator opens a past date with a schedule row and requests generation
- **THEN** the app produces both `.docx` files with that date in their names and valid document content

#### Scenario: Generation error
- **WHEN** an error occurs while filling a template
- **THEN** the app reports the failure and does not present a corrupted download

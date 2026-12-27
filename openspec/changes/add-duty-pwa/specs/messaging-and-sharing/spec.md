# Spec Delta

## Purpose

Renders the two daily WhatsApp messages from the schedule and reference data and lets the operator deliver messages and generated Word orders through WhatsApp or system sharing with minimal manual steps.

## ADDED Requirements

### Requirement: Мобіл message core
The app SHALL render the `Мобіл` message with the header `_*3 відділ на DD.MM.YYYY*_` followed by labeled lines `*Черговий ГК*` and `*Оберіг*`, each showing rank, ПІБ and phone from `ООС` like the operator's example. When a person has no phone the number MUST be omitted without leaving trailing spaces.

#### Scenario: Duty officers rendered
- **WHEN** `Черговий_ГК` is ІВАНЕНКО Максим Ігорович (0500000001) and `Оберіг` is СИДОРЕНКО Дмитро Володимирович (0500000011) for 06.12.2026
- **THEN** the message starts with `_*3 відділ на 06.12.2026*_`, `*Черговий ГК* головний сержант ІВАНЕНКО Максим Ігорович 0500000001` and `*Оберіг* солдат СИДОРЕНКО Дмитро Володимирович 0500000011`

#### Scenario: Person without phone
- **WHEN** a listed person has an empty `Телефон` in `ООС`
- **THEN** that line ends after the ПІБ with no trailing space

### Requirement: Мобіл group, block-post and equipment blocks
The `Мобіл` message SHALL include a `*Група оповіщення*` block: `*Старший групи*` with rank, ПІБ and phone; `Водій` with rank and ПІБ; assistant lines with rank and ПІБ and no label or phone. A filled `Блок пост` MUST follow, formatted by analogy as `*Блок пост*`, `*Старший БП*` with phone and assistant lines. Filled vehicle and camera lines MUST appear after these blocks.

#### Scenario: Group block matches the example
- **WHEN** the group has a senior with phone, one driver and one assistant
- **THEN** the block reads `*Група оповіщення*`, `*Старший групи* <rank> <ПІБ> <phone>`, `Водій <rank> <ПІБ>`, `<rank> <ПІБ>` in that order

#### Scenario: Second assistant included
- **WHEN** `Помічник_2` is filled
- **THEN** its `<rank> <ПІБ>` line follows the first assistant line with no label and no phone

#### Scenario: Block post present
- **WHEN** at least one block-post field is filled
- **THEN** a `*Блок пост*` block follows the group block with `*Старший БП*` (rank, ПІБ, phone) and the filled assistants, matching the group's style

#### Scenario: Block post absent
- **WHEN** all block-post fields are empty
- **THEN** no block-post lines appear in the message

#### Scenario: Equipment lines appended
- **WHEN** `Автомобіль` and `Бодікамера` are filled
- **THEN** lines `Автомобіль - <vehicle>` and `Бодікамера - № <number>` follow the group blocks

### Requirement: Наше message layout
The `Наше` message SHALL contain the header `_*Добовий наряд* _*DD.MM.YYYY*_`; `*Черговий ГК*` with rank and ПІБ and no phone; `*Оберіг*` with rank, ПІБ and phone; `*Група оповіщення Дніпро*`; `*БОДІКАМЕРА* <number>`; one line of short names (ПРІЗВИЩЕ І.П.) for the senior, driver and assistants; optional `*Блок пост*` short names; and `*Черговий ЗКП*` with the short name of the `ЗКП` person.

#### Scenario: Second message matches the example
- **WHEN** the row has a full main group and a `ЗКП` person for 06.12.2026
- **THEN** the text follows the operator's `Добовий наряд` sample with the short names on one line under `*БОДІКАМЕРА*` and the `ЗКП` short name under `*Черговий ЗКП*`

#### Scenario: Second assistant in short line
- **WHEN** `Помічник_2` is filled
- **THEN** its short name is appended to the line of short names after the first assistant

#### Scenario: Block post short names
- **WHEN** block-post fields are filled
- **THEN** a `*Блок пост*` heading is followed by the short names of the senior and assistants

#### Scenario: No block post
- **WHEN** all block-post fields are empty
- **THEN** the `Наше` message contains no `*Блок пост*` heading

### Requirement: Ресепшн suffix
Both messages MUST end with the line `Ресепшн: <ПРІЗВИЩЕ І.П.>` built from the selected `Ресепшн` person, where initials are the first letters of the first name and patronymic (for example `Ресепшн: КРАВЧУК Д.О.`). When no `Ресепшн` is selected the line MUST be omitted.

#### Scenario: Resepshn selected
- **WHEN** `Ресепшн` is КРАВЧУК Дар'я Олександрівна
- **THEN** both messages end with `Ресепшн: КРАВЧУК Д.О.`

#### Scenario: Resepshn not selected
- **WHEN** the `Ресепшн` field is empty
- **THEN** neither message contains a `Ресепшн:` line

### Requirement: Copy prepared message
Each generated message SHALL have a copy action that places its exact text, including `*`/`_` markup and line breaks, on the clipboard so it can be pasted into a WhatsApp chat unchanged.

#### Scenario: Copy keeps WhatsApp markup
- **WHEN** the operator copies the `Мобіл` message and pastes it elsewhere
- **THEN** the pasted text is identical to the generated text with all line breaks and markers preserved

### Requirement: Open WhatsApp with prefilled message
Each message SHALL have a share action that opens WhatsApp with the text prefilled through a `wa.me/?text=` or `whatsapp://send?text=` link, leaving only group selection and sending to the operator. The app SHALL NOT claim or attempt to send group messages automatically.

#### Scenario: Share on phone
- **WHEN** the operator taps share on a message on a phone
- **THEN** WhatsApp opens with the message text already inserted and no group preselected

#### Scenario: Share on desktop
- **WHEN** the operator taps share on a message on a computer
- **THEN** WhatsApp Web or the desktop app opens with the message text already inserted

### Requirement: Phone number normalization
When building `wa.me` links the app SHALL normalize a Ukrainian phone number to international digits: strip every non-digit character, replace a leading `0` with `380`, and leave a number already starting with `380` unchanged.

#### Scenario: Local format normalized
- **WHEN** the stored number is `0500000014`
- **THEN** the generated link uses `380500000014`

#### Scenario: Already international with spaces
- **WHEN** the stored number is `+380 50 000 0017`
- **THEN** the generated link uses `380500000017`

### Requirement: Send generated files to recipients
The app SHALL offer separate send actions for Наказ and Добовий using the matching recipient from `Телефони для наказів`. Where the device supports sharing files, the action MUST open the system share sheet with the generated `.docx`; otherwise it MUST download the file and open `wa.me/<normalized recipient>`.

#### Scenario: File sharing supported
- **WHEN** the operator taps "Надіслати Наказ" on a phone that supports Web Share files
- **THEN** the system share sheet opens with the Наказ `.docx` attached

#### Scenario: File sharing unsupported
- **WHEN** the browser cannot share files
- **THEN** the app downloads the `.docx` and opens the WhatsApp chat with the normalized recipient number for the selected recipient

#### Scenario: Another recipient selected
- **WHEN** the operator chooses a different number from the recipient dropdown and taps send
- **THEN** the share or chat uses that number

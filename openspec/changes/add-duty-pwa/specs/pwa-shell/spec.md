# Spec Delta

## Purpose

Delivers the app as an installable, offline-capable web app hosted on GitHub Pages that runs entirely in the browser and needs no project-operated server.

## ADDED Requirements

### Requirement: Installable PWA on GitHub Pages
The app MUST be a static progressive web app served over HTTPS from GitHub Pages with a web app manifest, icons, standalone display and a service worker. It MUST be installable on Android, iOS and desktop browsers and load updates on a normal refresh.

#### Scenario: Install on phone
- **WHEN** the operator opens the GitHub Pages URL on a phone and chooses to install the app
- **THEN** the app installs to the home screen with its icon and opens in standalone mode

#### Scenario: Update published
- **WHEN** a new version is deployed to GitHub Pages and the operator reloads the installed app while online
- **THEN** the new version is served on the next load

### Requirement: No project-operated backend
All application logic, including Google API calls, schedule editing, document generation and message rendering, MUST run in the browser. The app MUST NOT depend on a server operated by the project; the only network destinations are GitHub Pages static assets, Google OAuth, Picker, Sheets and Drive APIs, and WhatsApp links.

#### Scenario: Normal flow uses no project server
- **WHEN** the operator loads, edits and generates documents
- **THEN** the app contacts only Google APIs, GitHub Pages and WhatsApp links

### Requirement: Offline shell and cached data
The service worker SHALL cache the app shell and static assets, and the app SHALL cache the last loaded reference and schedule data so it can open offline and still generate documents and messages from cached data. Saving while offline MUST fail with a readable notice and keep the entered values in the form.

#### Scenario: Open offline with cached data
- **WHEN** the operator opens the installed app without network after a previous successful load
- **THEN** the app shell loads, cached schedule and reference data are shown, and generating orders and messages still works

#### Scenario: Save offline
- **WHEN** the operator tries to save a schedule change while offline
- **THEN** the app shows a readable offline notice, keeps the values in the form, and updates the sheet after connectivity returns and the operator retries

#### Scenario: First launch without network
- **WHEN** the app is opened without network before any data was cached
- **THEN** the app shows a readable notice that Google data is unavailable instead of failing silently

### Requirement: First-run setup and settings
The app SHALL provide a setup flow where the operator signs in with Google, picks the workbook and both templates and can run "Підготувати таблицю". A settings screen MUST allow changing those picks, show the connection status, and let the operator review or change the remembered recipients and vehicle defaults.

#### Scenario: First run
- **WHEN** the operator opens the app for the first time on a device
- **THEN** the setup flow asks for Google sign-in, workbook pick, template picks and offers "Підготувати таблицю"

#### Scenario: Changing the workbook later
- **WHEN** the operator picks a different workbook or template in settings
- **THEN** subsequent loads, saves and generations use the new selection

#### Scenario: Connection status
- **WHEN** the operator opens settings
- **THEN** the screen shows whether Google access and the selected workbook are currently usable

### Requirement: Ukrainian responsive interface
All user-facing text, dates, warnings and error messages MUST be presented in Ukrainian, and every screen MUST be usable on phone and desktop viewports, including the schedule form, generated messages and action buttons.

#### Scenario: Phone viewport
- **WHEN** the app is opened on a phone-sized screen
- **THEN** all fields, dropdowns and action buttons remain visible and operable without horizontal scrolling

#### Scenario: Desktop viewport
- **WHEN** the app is opened on a desktop browser
- **THEN** the same workflow is available with pointer and keyboard input

### Requirement: Readable error handling
The app MUST show non-modal readable notices for expired Google sessions, missing permissions, missing tabs or templates, and failed network calls, and MUST allow retrying without losing the form values already entered.

#### Scenario: Google session expired
- **WHEN** a Google API call fails because the access token expired
- **THEN** the app explains that sign-in is needed again, offers to reconnect, and keeps the current form values

#### Scenario: Required tab missing
- **WHEN** a required tab is missing from the picked workbook
- **THEN** the app names the missing tab and keeps the rest of the UI usable

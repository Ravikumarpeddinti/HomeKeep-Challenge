# HomeKeep challenge evidence

HomeKeep is a solo, local household inventory, warranty and recurring maintenance project. [Read the findings](reports/homekeep/report.md) or [run the app](README.md). This record covers the project brief and the challenge guidance supplied in the conversation. No current submission portal or external eligibility rules were checked.

## Stages and artifacts

| Stage | Work and evidence |
| --- | --- |
| Understand | The user delegated problem selection to Codex. Codex chose the problem of forgotten household maintenance and warranty dates. `AGENTS.md` records the local, synthetic-data and accessibility constraints. |
| Plan | Use browser storage, a small loopback server, a pure date and validation module, and Node's built-in test runner. See `package.json`, `server.js` and `src/core.js`. |
| Build | `index.html`, `styles.css` and `src/app.js` implement inventory and reminder editing, warranty dates, search, due counts, completion, deletion and JSON backup/restore. |
| Test | `test/core.test.js` covers dates and schema checks. `test/app.test.js` exercises app handlers using simulated browser objects. [The Chrome check](checks/browser.mjs) uses the actual page and the invalid files in `test/fixtures/`. |
| Review | Corrected the no-reminders state, accidental submission on dismissal, recurring day drift, validation of optional fields, custom month intervals and stale storage handling. Added visible import errors, focus restoration, responsive form layout and undo for the most recent deletion. |
| Document | `README.md` explains startup, reconnecting, data limits, recovery, and manual checks. `reports/homekeep/report.md` describes three defects and the available evidence. |
| Ship | Codex pushed only `master` to the [public HomeKeep repository](https://github.com/Ravikumarpeddinti/HomeKeep-Challenge) and verified that remote and local `master` matched at [`5137470`](https://github.com/Ravikumarpeddinti/HomeKeep-Challenge/commit/5137470af52472397fa4c40765e06d9bf836bf32). |
| Automate | The [Node tests workflow](.github/workflows/test.yml) runs `npm test` on Node 20 for pushes and pull requests with read-only repository access. An AI assistant acting on the participant's behalf saw the GitHub Actions run succeed. |

## Local verification by Codex on 2026-12-30

- `npm test` on Node v26.15.1 passed **19 tests**, with 0 failures, 0 skipped and 0 cancelled. The earlier 9-test run predates these changes.
- `node --check` exited successfully for `server.js`, `src/app.js`, `src/core.js`, `test/app.test.js`, `test/core.test.js`, `checks/chrome.mjs` and `checks/browser.mjs`. Node's `vm.Script` parsed the inline preview script.
- Reconnected to the running HomeKeep server at `http://127.0.0.1:4173/`. The index, stylesheet, both app scripts and `/test/viewport.html` returned 200 and matched the project files. Requests for `/nope` and `/EVIDENCE.md` returned 404.
- The tests exercised the actual import listener with malformed JSON and an unsupported version. The error text included “Your inventory was not replaced.” Neither case prompted for replacement or wrote to storage. The previous stored bytes, item markup and care-list markup remained identical. Valid imports were tested with confirmation accepted and declined.
- The tests checked that each form has a single submit button. Both Cancel and × closed the simulated item and reminder dialogs with zero storage writes. Other checks covered item and reminder saves, editing a seven-month interval, deletion, undo, preservation of a second item and refusal to overwrite a newer inventory.
- Repeating a monthly task due January 31, 2027 produced February 28 and then March 31 across JSON serialization and parsing. Tests also exercised leap years, missed cycles, invalid dates, duplicate IDs and date overflow.
- The Node handler tests use simulated DOM elements, confirmations, files and storage. They cannot establish native file selection, rendered visibility, keyboard navigation or layout.

### Rendered browser checks by Codex

`node checks/browser.mjs --capture` and a separate run of `node checks/browser.mjs` passed in headless Chrome 159.0.8154.113. The [launcher](checks/chrome.mjs) starts a separate browser with a fresh project-local profile for each run. These results supersede the earlier headless startup timeouts. No new app defect was reproduced, so this pass left the runtime files unchanged.

| Check | Observed result |
| --- | --- |
| Keyboard and focus | Tab reached the skip link. Enter moved focus to the main content, then Tab reached Add an item. Tab, Shift+Tab, Enter and Space navigated and activated controls. Checked focus targets were on screen with a solid outline of at least 3 CSS pixels. The check inserted synthetic text through Chrome's input API. |
| Dialogs | Saved “Demo kettle” and “Clean filter” using the keyboard. Focus moved to Add reminder and then Edit reminder. In each form, ×, Cancel and Escape discarded drafts and restored focus to the opener. The stored data and rendered lists stayed unchanged after dismissal. The one-item, no-reminder view offered reminder guidance. |
| Completion and backup | Activating Mark done with Space advanced the 12-month task from December 30, 2026 to December 30, 2027. The downloaded JSON parsed to the same inventory held in storage. Chrome saved this export inside the disposable profile. |
| Rejected imports | Enter activated Import backup. Chrome automation supplied the actual fixture files to the file input in place of interacting with the Windows picker. The malformed file showed “Import failed: Backup file is not valid JSON. Your inventory was not replaced.” The other file reported an unsupported version. Both alerts were in view. Neither triggered a replacement prompt. Stored bytes, item cards and the care list matched before and after each rejection and after reload. |
| Mobile layout | At 375 × 667 CSS pixels, the empty, one-item and populated views, both dialogs, both import errors and 100-character unbroken names all measured **0 px** horizontal page overflow. No checked card, row, summary, form or dialog overflowed horizontally. Buttons, inputs and textareas stayed within the horizontal bounds. Keyboard navigation reached the save actions. |

Codex visually inspected three screenshots from that run. The [reminder dialog](reports/homekeep/reminder-375.png) shows the interval focus ring, the [inventory](reports/homekeep/inventory-375.png) shows the task and matching search result, and the [failed import](reports/homekeep/import-375.png) shows the full error and focused import button. These are emulated viewport checks. The Windows file picker, physical touch, screen readers and other browsers were not tested in this pass.

## Earlier Chrome observations by Codex

These observations apply to the builds and browser profiles tested at the time.

- Created a synthetic air purifier with purchase and warranty dates, renamed it and saw one active warranty. Added a three-month reminder, saw one task due soon, marked it done and observed the date move from December 30, 2026 to March 30, 2027. The due-soon count fell to zero.
- Changed the reminder title and cadence to six months. Reloading while the server was running preserved the edited item and reminder. Chrome showed a completed 502-byte export and the app displayed “Backup exported.” The browser saved that synthetic file to its default download location outside the project. Its contents were not independently checked.
- After the empty-state correction, the zero-item view offered “Add your first item.” With one “Synthetic toaster” and no reminders, the view showed “No upkeep reminders yet” with an item-card instruction. The Chrome window measured 1280 × 672. Keyboard input was used for segmented dates and cadence selection.

## User-reported Chrome observations

The user saw Escape close the edit-reminder dialog. Confirmed removal displayed “Reminder removed” and zero reminders. Confirmed item deletion displayed “Item deleted” and zero items. The user also identified the misleading first-item action after removing the last reminder. Their later reload attempt showed a connection refusal after the server had stopped.

## Original browser and cleanup

After the user restored the original Chrome window, Codex verified the local HomeKeep page at `http://127.0.0.1:4173/#main`. It contained one item, “Synthetic toaster”, with no warranty or reminders. The confirmation named that item. After deletion the page showed “Item deleted.”, “Undo deletion”, “Your items 0” and “Add your first item”. No other item was removed. The separate automated Chrome checks left no temporary profiles.

## Git review and local release

Earlier staging and ownership errors blocked Git access. With the participant's approval, an AI assistant acting on their behalf changed the owner of the repository's `.git` folder. Normal Git commands then succeeded with ownership checks enabled and the existing identity configured. Initial status showed no commits and only untracked files. Both ordinary and cached diffs were empty before staging. Codex reviewed the project files and staged each approved group separately. The unrelated report outside HomeKeep was excluded. No Git configuration or permissions were changed by Codex.

The three initial commits on the publication branch use a GitHub no-reply email for authorship and committer metadata. Their file trees are unchanged. The application commit is `05731f5`, the test and automation commit is `a438451`, and the original documentation commit is `bc6f214`. The subsequent Pages preparation change updates this record.

1. **Build the local HomeKeep tracker** — `index.html`, `styles.css`, `src/app.js`, `src/core.js`, `server.js`, `package.json`.
2. **Test maintenance, backup and keyboard flows** — `test/`, `checks/` and `.github/workflows/test.yml`.
3. **Document setup and challenge verification** — `AGENTS.md`, `README.md`, `EVIDENCE.md`, the HomeKeep report and the three synthetic screenshots in `reports/homekeep/`.

## Codex capabilities and limits

Codex used local source inspection, patches, Node's test runner, loopback HTTP checks, automated Chrome input and screenshot review. Earlier model identifiers and reasoning-effort settings are unverified. No work duration or one-month participation period is inferred.

## Offline repository path check

After the three local commits, Codex changed the stylesheet, both script URLs and the layout preview iframe to use relative paths. All 19 tests passed again with npm in offline mode. Node's URL parser resolved all three assets under both `/` and `/HomeKeep/`, including explicit `index.html` URLs. The files existed locally, the preview iframe resolved to the corresponding app directory and its inline script parsed successfully. The Chrome results above predate this change. This check did not render a hosted page or verify HTTP responses.

## Publication status

The repository is public. The local browser checks, Node suite and syntax checks passed, and Codex verified cleanup in the original Chrome profile.

**GitHub Pages** — An AI assistant acting on the participant's behalf verified that the Pages deploy job succeeded. The assistant opened [the live HomeKeep site](https://ravikumarpeddinti.github.io/HomeKeep-Challenge/), saw the styled page, selected **Add an item** and cancelled the dialog without saving.

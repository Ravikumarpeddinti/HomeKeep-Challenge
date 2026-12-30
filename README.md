# HomeKeep

HomeKeep is a local-first household inventory and maintenance reminder app. Keep item details, warranty end dates, and recurring upkeep together, then export a JSON backup whenever you want.

## Run it

Requirements: Node.js 18 or newer. No packages to install.

```sh
npm start
```

Open <http://127.0.0.1:4173>. Keep the terminal open while using or reloading the app. If Chrome reports “connection refused”, restart `npm start` in this folder and reload that same URL. The server binds to loopback only. Press `Ctrl+C` in the terminal to stop it.

Run the automated checks with:

```sh
npm test
```

### Optional Chrome verification

With the server running, open a second terminal in this folder. The browser check uses Node 22.4 or newer with built-in WebSocket support and an existing installation of Chrome. It defaults to the standard Windows installation. Set `CHROME_PATH` to the Chrome executable if it is elsewhere.

```sh
node checks/browser.mjs
```

This opens headless Chrome with a fresh profile inside the project. It checks keyboard navigation, focus and dismissal, the 375 × 667 layout, recurrence, export, rejected imports and persistence after reload. It supplies synthetic fixtures directly to the file input. It removes its own test profile and export on exit. Pass `--capture` to refresh the three synthetic screenshots in `reports/homekeep/`. Chrome verification runs separately from `npm test` and the GitHub Actions workflow.

## Use HomeKeep

- Add household items with an optional category, location, purchase date, warranty end date, and notes.
- Choose **Add reminder** on an item. Set a due date and a whole number of months from 1 to 120.
- Choose **Save** to keep an edit. Cancel, × and Escape discard it. Deleting an item removes its reminders too. Undo is available for the most recent deletion until the next successful change or reload.
- Search by name, category or location. Tasks due soon include today through 30 days ahead. The care list shows overdue tasks first and also includes later work.
- **Mark done** advances by at least one interval and skips occurrences through today. A monthly task due January 31 moves to February 28 or 29, then back to March 31. Editing the due date starts a new schedule. Older backups without a saved recurring day start from the day in their next due date.
- Export a JSON backup or import a version 1 backup. Import checks the file before asking to replace your inventory. It accepts up to 500 items, 1,000 reminders total and a file size of 10 MiB. Browser storage limits still apply. If another tab saved changes, reload before trying again.

## Data and privacy

Data is stored in this browser's `localStorage`; it does not sync between browsers or devices. HomeKeep has no account, telemetry, personal-data collection, or remote storage. The sample labels in tests are synthetic. Export a backup before clearing browser data. Importing replaces the current inventory, so export first if you may want to restore it.

### Using a hosted copy

Browser storage is scoped to the origin (scheme, host and port). A GitHub Pages copy would have separate storage from the local app. To move inventory between them, export a backup from one and import it into the other. Other sites served from the same origin can access the same storage, even under different repository paths.

The app uses relative URLs so its assets can load under a repository path. GitHub Pages serves static files without running `server.js`. Its responses do not inherit the local server's Content-Security-Policy, X-Content-Type-Options or Cache-Control headers.

## Accessibility and support

The app uses native dialogs, a skip link, visible focus styles, labeled fields and live messages. For a manual check, use Tab and Shift+Tab to navigate, Enter or Space on buttons, and Escape in a dialog. The [375-pixel layout preview](http://127.0.0.1:4173/test/viewport.html) displays overflow measurements and the focused control. It shares storage with the app. Use a separate browser profile with synthetic data for testing.

To check import rejection, add a synthetic item, choose **Import backup**, and select `test/fixtures/malformed.json` or `test/fixtures/unsupported.json`. The first file deliberately contains incomplete JSON. Check the error and reload to verify that the item remains.

See [AGENTS.md](AGENTS.md) for project constraints, [the HomeKeep report](reports/homekeep/report.md) for findings and [EVIDENCE.md](EVIDENCE.md) for verification details and limits.

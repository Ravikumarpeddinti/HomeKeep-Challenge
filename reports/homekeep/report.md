# HomeKeep | Household maintenance and warranty tracker

HomeKeep helps people remember when to maintain household items and when warranties expire. It runs on localhost, saves inventory in the browser and supports JSON backups. Three defects affected everyday use.

## The care list asked for a duplicate item

After removing the last reminder from an existing item, the user saw “Add your first item.” The inventory still contained one item. The care list should direct the user to that item's reminder control. It now displays “No upkeep reminders yet” and explains where to add one. Codex confirmed the revised message in Chrome with a synthetic toaster.

## Dismissing an edit could save it

Open an item or reminder, change its name and choose Cancel or ×. Both controls previously submitted the form. Valid changes could be saved, while an invalid required field could prevent dismissal. Code review identified the cause. Both controls now close the dialog without submitting. Node tests exercised all four controls and recorded zero storage writes.

## Monthly reminders could drift after February

A monthly reminder due January 31 should return to March 31 after February. Previously, the shortened February date became the new starting day. HomeKeep now stores the original day. An automated test confirmed January 31, February 28 and March 31 across a JSON backup and restore.

See [the verification record](../../EVIDENCE.md) for test coverage, browser observations and remaining limits.

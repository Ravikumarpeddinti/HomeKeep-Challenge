const test = require('node:test');
const assert = require('node:assert/strict');
const { addMonthsSafe, calculateNextDue, completeTask, getCareListEmptyState, parseImportJson, validateData } = require('../src/core.js');

test('month addition clamps end-of-month dates and handles leap years', () => {
  assert.equal(addMonthsSafe('2024-01-31', 1), '2024-02-29');
  assert.equal(addMonthsSafe('2023-01-31', 1), '2023-02-28');
  assert.equal(addMonthsSafe('2024-11-30', 3), '2025-02-28');
});
test('month addition rejects invalid dates and intervals', () => {
  assert.throws(() => addMonthsSafe('2024-02-30', 1), /valid calendar date/);
  assert.throws(() => addMonthsSafe('2024-01-01', 0), /whole number/);
  assert.throws(() => addMonthsSafe('2024-01-01', 121), /whole number/);
});
test('next due skips missed cycles from the original anchor date', () => {
  assert.equal(calculateNextDue('2024-01-31', 1, '2024-03-01'), '2024-03-31');
  assert.equal(calculateNextDue('2024-01-15', 12, '2024-01-15'), '2025-01-15');
  assert.equal(calculateNextDue('2025-07-01', 6, '2025-06-30'), '2026-01-01');
  assert.equal(calculateNextDue('2010-01-31', 120, '2025-06-01'), '2030-01-31');
});
test('next due requires valid input dates and a supported interval', () => {
  assert.throws(() => calculateNextDue('bad', 1, '2024-01-01'), /YYYY-MM-DD/);
  assert.throws(() => calculateNextDue('2024-01-01', 1.2, '2024-01-01'), /whole number/);
});
test('care-list empty state offers first-item action only when inventory is empty', () => {
  assert.deepEqual(getCareListEmptyState(0), {
    title: 'Nothing on the care list yet',
    description: 'Add an item, then set a reminder for the little jobs that keep it in good shape.',
    actionLabel: 'Add your first item'
  });
  assert.deepEqual(getCareListEmptyState(1), {
    title: 'No upkeep reminders yet',
    description: 'Add an upkeep reminder from an item card below.',
    actionLabel: ''
  });
});
test('JSON import reports malformed JSON clearly and validates the backup schema', () => {
  assert.throws(() => parseImportJson('{broken'), /Backup file is not valid JSON\./);
  assert.throws(() => parseImportJson('{"version":99,"items":[]}'), /Unsupported HomeKeep backup/);
  assert.deepEqual(parseImportJson(JSON.stringify(sample)), sample);
});
const sample = { version: 1, items: [{ id: 'fridge_1', name: 'Fridge', category: 'Appliance', location: '', purchasedOn: '2024-02-29', warrantyUntil: '', notes: '', tasks: [{ id: 'filter1', title: 'Replace filter', intervalMonths: 6, nextDue: '2025-08-31' }] }] };
test('valid backup validates and returns a normalized copy', () => {
  const result = validateData(sample);
  assert.deepEqual(result, sample);
  assert.notEqual(result, sample);
});
test('backup validation rejects wrong versions and invalid shape', () => {
  assert.throws(() => validateData([]), /JSON object/);
  assert.throws(() => validateData({ version: 2, items: [] }), /Unsupported/);
  assert.throws(() => validateData({ version: 1, items: {} }), /items list/);
});
test('backup validation rejects duplicate ids, invalid dates, and unsafe text', () => {
  assert.throws(() => validateData({ version: 1, items: [sample.items[0], sample.items[0]] }), /duplicate id/);
  const badDate = structuredClone(sample); badDate.items[0].warrantyUntil = '2025-02-30';
  assert.throws(() => validateData(badDate), /valid calendar date/);
  const badTask = structuredClone(sample); badTask.items[0].tasks[0].intervalMonths = 0;
  assert.throws(() => validateData(badTask), /interval/);
  const blank = structuredClone(sample); blank.items[0].name = '   ';
  assert.throws(() => validateData(blank), /non-empty/);
});

test('a completed monthly task returns to the 31st after February and a JSON round trip', () => {
  const data = structuredClone(sample);
  const jan = { ...data.items[0].tasks[0], nextDue: '2027-01-31', intervalMonths: 1 };
  const feb = completeTask(jan, '2027-01-31');
  assert.equal(feb.nextDue, '2027-02-28');
  assert.equal(jan.nextDue, '2027-01-31');
  data.items[0].tasks = [feb];
  const saved = parseImportJson(JSON.stringify(data));
  assert.equal(completeTask(saved.items[0].tasks[0], '2027-02-28').nextDue, '2027-03-31');
});

test('annual leap day schedules recover, long gaps skip directly to a future occurrence', () => {
  const task = { nextDue: '2024-02-29', intervalMonths: 12 };
  const feb = completeTask(task, '2024-02-29');
  assert.equal(feb.nextDue, '2025-02-28');
  assert.equal(completeTask(feb, '2027-03-01').nextDue, '2028-02-29');
  assert.equal(calculateNextDue('1899-12-31', 1, '2026-12-30'), '2026-12-31');
  assert.throws(() => completeTask({ nextDue: '9999-12-30', intervalMonths: 1 }, '9999-12-30'), /9999/);
});

test('backup rejects falsey non-text fields, impossible anchor days and year zero', () => {
  const copy = structuredClone(sample);
  copy.items[0].location = false;
  assert.throws(() => validateData(copy), /location/);
  copy.items[0].location = '';
  copy.items[0].tasks[0].anchorDay = 12;
  assert.throws(() => validateData(copy), /recurring day/);
  copy.items[0].tasks[0].anchorDay = 31;
  copy.items[0].purchasedOn = '0000-01-01';
  assert.throws(() => validateData(copy), /calendar date/);
});

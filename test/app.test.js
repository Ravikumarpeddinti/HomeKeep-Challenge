const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const core = require('../src/core.js');

const source = fs.readFileSync(path.join(__dirname, '../src/app.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const sample = { version: 1, items: [
  { id: 't1', name: 'Demo toaster', tasks: [
    { id: 'c1', title: 'Empty tray', intervalMonths: 1, nextDue: '2001-01-31' }
  ] },
  { id: 'k1', name: 'Demo kettle', tasks: [] }
] };

// Exercise the app's actual listeners in Node. These doubles do not implement browser layout or Tab navigation.
function setup() {
  let stored = JSON.stringify(sample);
  const writes = [];
  const prompts = [];
  const elements = new Map();
  function element(selector) {
    if (!elements.has(selector)) {
      const listeners = {};
      const target = {
        value: '', textContent: '', hidden: true, disabled: false, open: false,
        classList: { add() {}, remove() {} }, scrollIntoView() {}, focus() {},
        addEventListener(event, fn) { listeners[event] = fn; },
        fire(event, source = target) {
          return listeners[event]({ target: source, currentTarget: target, preventDefault() {} });
        },
        close() { this.open = false; },
        showModal() { this.open = true; },
        reset() {}, querySelector(key) { return element(selector + ' ' + key); }
      };
      elements.set(selector, target);
    }
    return elements.get(selector);
  }
  const dismiss = [];
  for (const type of ['item', 'task']) {
    const form = element('#' + type + '-form');
    form.elements = Object.fromEntries(['id', 'name', 'location', 'category', 'notes', 'purchasedOn',
      'warrantyUntil', 'itemId', 'taskId', 'title', 'intervalMonths', 'nextDue'].map(key => [key, { value: '' }]));
    const dialog = element('#' + type + '-dialog');
    for (const control of ['close', 'cancel']) {
      const button = element(type + '-' + control);
      button.closest = () => dialog;
      dismiss.push(button);
    }
  }
  const document = element('document');
  document.querySelector = element;
  document.querySelectorAll = selector => selector === '[data-dismiss]' ? dismiss : [];
  const localStorage = {
    getItem() { return stored; },
    setItem(key, text) { writes.push(key); stored = text; }
  };
  vm.runInNewContext(source, {
    window: { HomeKeepCore: core }, document, localStorage,
    crypto: { randomUUID: () => 'demo-new-1234' },
    FormData: class { constructor(form) { return Object.entries(form.values); } },
    confirm(message) { prompts.push(message); return api.confirm; },
    clearTimeout() {}, setTimeout() {}
  });
  const api = {
    element, writes, prompts, confirm: true,
    read: () => stored,
    externalChange(text) { stored = text; },
    click(dataset) {
      const button = { dataset, matches: () => false };
      return document.fire('click', { closest: () => button });
    },
    async importText(text) {
      const file = element('#import-file');
      file.files = [{ text: async () => text, size: text.length }];
      file.value = 'backup.json';
      await file.fire('change');
    }
  };
  return api;
}

test('both forms have one save action and two non-submitting dismiss controls', () => {
  const app = setup();
  for (const type of ['item', 'task']) {
    const markup = html.split('<form id="' + type + '-form"')[1].split('</form>')[0];
    const buttons = markup.match(/<button[^>]*>/g);
    assert.equal(buttons.length, 3);
    assert.equal(buttons.filter(button => button.includes('type="button"') && button.includes('data-dismiss')).length, 2);
    assert.equal(buttons.filter(button => button.includes('type="submit"')).length, 1);
    for (const control of ['close', 'cancel']) {
      app.click(type === 'item' ? { editItem: 't1' } : { item: 't1', editTask: 'c1' });
      const dialog = app.element('#' + type + '-dialog');
      assert.equal(dialog.open, true);
      app.element(type + '-' + control).fire('click');
      assert.equal(dialog.open, false);
    }
  }
  assert.deepEqual(app.writes, []);
});

for (const [name, error] of [['malformed', /not valid JSON/], ['unsupported', /Unsupported HomeKeep backup/]]) {
  test(name + ' import leaves the displayed inventory and stored bytes intact', async () => {
    const app = setup();
    const before = app.read();
    const cards = app.element('#items-grid').innerHTML;
    const tasks = app.element('#task-list').innerHTML;
    await app.importText(fs.readFileSync(path.join(__dirname, 'fixtures', name + '.json'), 'utf8'));
    const message = app.element('#import-error').textContent;
    assert.match(message, error);
    assert.match(message, /inventory was not replaced/);
    assert.equal(app.element('#import-file').value, '');
    assert.equal(app.read(), before);
    assert.equal(app.element('#items-grid').innerHTML, cards);
    assert.equal(app.element('#task-list').innerHTML, tasks);
    assert.deepEqual(app.writes, []);
    assert.deepEqual(app.prompts, []);
  });
}

test('valid backup replacement requires confirmation and resets a stale search', async () => {
  const app = setup();
  app.element('#search').value = 'toaster';
  const replacement = JSON.stringify({ version: 1, items: [sample.items[1]] });
  app.confirm = false;
  await app.importText(replacement);
  assert.deepEqual(app.writes, []);
  app.confirm = true;
  await app.importText(replacement);
  assert.equal(app.prompts.length, 2);
  assert.deepEqual(app.writes, ['homekeep.data.v1']);
  assert.equal(app.element('#search').value, '');
  assert.match(app.element('#items-grid').innerHTML, /Demo kettle/);
  assert.doesNotMatch(app.element('#items-grid').innerHTML, /toaster/);
});

test('a changed inventory in another tab blocks a stale import', async () => {
  const app = setup();
  const newer = JSON.stringify({ version: 1, items: [sample.items[1]] });
  app.externalChange(newer);
  await app.importText(JSON.stringify(sample));
  assert.match(app.element('#import-error').textContent, /Reload/);
  assert.equal(app.read(), newer);
  assert.deepEqual(app.writes, []);
});

test('remove the last reminder, undo, then delete just its item without losing the other item', () => {
  const app = setup();
  assert.match(app.element('#task-list').innerHTML, /Overdue/);
  app.click({ item: 't1', deleteTask: 'c1' });
  assert.match(app.element('#task-list').innerHTML, /No upkeep reminders yet/);
  assert.doesNotMatch(app.element('#task-list').innerHTML, /Add your first item/);
  app.element('#undo-delete').fire('click');
  assert.match(app.element('#task-list').innerHTML, /Empty tray/);
  app.click({ deleteItem: 't1' });
  assert.deepEqual(JSON.parse(app.read()).items.map(x => x.id), ['k1']);
  app.element('#undo-delete').fire('click');
  assert.deepEqual(JSON.parse(app.read()), core.validateData(sample));
});

test('save and edit an item, retain its custom interval and complete its reminder', () => {
  const app = setup();
  const itemForm = app.element('#item-form');
  itemForm.values = { id: '', name: 'Demo clock', warrantyUntil: '2090-01-01' };
  itemForm.fire('submit');
  const added = JSON.parse(app.read()).items.at(-1);
  assert.equal(added.name, 'Demo clock');
  const taskForm = app.element('#task-form');
  taskForm.values = { itemId: added.id, taskId: '', title: 'Change battery', intervalMonths: '7', nextDue: '2090-01-31' };
  taskForm.fire('submit');
  itemForm.values = { id: added.id, name: 'Demo wall clock', warrantyUntil: '2090-01-01' };
  itemForm.fire('submit');
  const item = JSON.parse(app.read()).items.at(-1);
  assert.equal(item.name, 'Demo wall clock');
  assert.equal(item.tasks[0].intervalMonths, 7);
  app.click({ item: item.id, editTask: item.tasks[0].id });
  assert.equal(taskForm.elements.intervalMonths.value, 7);
  taskForm.values = { ...taskForm.values, taskId: item.tasks[0].id, title: 'Inspect battery' };
  taskForm.fire('submit');
  app.click({ item: item.id, complete: item.tasks[0].id });
  const completed = JSON.parse(app.read()).items.at(-1).tasks[0];
  assert.equal(completed.title, 'Inspect battery');
  assert.equal(completed.nextDue, '2090-08-31');
  assert.equal(completed.anchorDay, 31);
});

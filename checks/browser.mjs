import assert from 'node:assert/strict';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { home, inChrome, root, until } from './chrome.mjs';

await inChrome(async (send, events, profile) => {
  const evaluate = async (fn, arg) => {
    const result = await send('Runtime.evaluate', {
      expression: '(' + fn + ')(' + JSON.stringify(arg) + ')', returnByValue: true
    });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception.description);
    return result.result.value;
  };
  const capture = async name => {
    if (!process.argv.includes('--capture')) return;
    await until(() => evaluate(() => getComputedStyle(document.querySelector('#toast')).opacity === '0'),
      'transient notification to clear');
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    await writeFile(path.join(root, 'reports/homekeep', name + '.png'), Buffer.from(data, 'base64'));
  };
  const ready = () => until(() => evaluate(() => document.readyState === 'complete' &&
    !!document.querySelector('#task-list h3')), 'the care list');
  const snapshot = () => evaluate(() => ({
    saved: localStorage.getItem('homekeep.data.v1'),
    cards: document.querySelector('#items-grid').innerHTML,
    reminders: document.querySelector('#task-list').innerHTML
  }));
  const key = async (key, shift = false) => {
    const code = { Tab: 9, Enter: 13, Escape: 27, ' ': 32 }[key];
    for (const type of ['keyDown', 'keyUp']) {
      const text = key === 'Enter' ? '\r' : key === ' ' ? ' ' : '';
      await send('Input.dispatchKeyEvent', {
        type, key, code: key === ' ' ? 'Space' : key, modifiers: shift ? 8 : 0,
        windowsVirtualKeyCode: code, nativeVirtualKeyCode: code, text: type === 'keyDown' ? text : ''
      });
    }
  };
  const type = text => send('Input.insertText', { text });
  const focus = async selector => {
    const result = await evaluate(selector => {
      const el = document.activeElement;
      const style = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      return {
        control: el.name || el.id || el.getAttribute('aria-label') || el.tagName,
        matches: el.matches(selector), visible: el.matches(':focus-visible'),
        outline: style.outlineStyle, width: parseFloat(style.outlineWidth),
        onScreen: box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth
      };
    }, selector);
    assert.ok(result.matches && result.visible && result.outline === 'solid' && result.width >= 3 &&
      result.onScreen, 'Expected visible focus on ' + selector + ' ' + JSON.stringify(result));
  };
  const tabTo = async (selector, backwards = false) => {
    for (let i = 0; i < 18; i++) {
      await key('Tab', backwards);
      if (await evaluate(s => document.activeElement.matches(s), selector)) return focus(selector);
    }
    assert.fail('Tab could not reach ' + selector);
  };
  const layout = async name => {
    const result = await evaluate(() => {
      const root = document.documentElement;
      const clipped = [...document.querySelectorAll('.summary,.task-row,.item-card,dialog[open],form')]
        .filter(el => el.clientWidth && el.scrollWidth > el.clientWidth)
        .map(el => el.className || el.id);
      const outside = [...document.querySelectorAll('button,input,textarea')]
        .filter(el => el.offsetWidth && (el.getBoundingClientRect().left < 0 ||
          el.getBoundingClientRect().right > root.clientWidth)).map(el => el.name || el.id || el.innerText);
      return { width: root.clientWidth, height: innerHeight, overflow: root.scrollWidth - root.clientWidth, clipped, outside };
    });
    console.log(name, JSON.stringify(result));
    assert.deepEqual(result, { width: 375, height: 667, overflow: 0, clipped: [], outside: [] });
  };

  await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 667, deviceScaleFactor: 1, mobile: true });
  await send('Page.navigate', { url: home });
  await ready();
  const empty = await snapshot();
  assert.equal(empty.saved, null);
  assert.match(empty.reminders, /Add your first item/);
  await layout('Empty');
  await tabTo('.skip-link');
  await key('Enter');
  assert.ok(await evaluate(() => document.activeElement.id === 'main'));
  await key('Tab');
  await focus('#add-item');
  await key('Enter');
  await focus('[name=name]');
  await layout('Item dialog');
  await type('Discard this item');
  await key('Tab', true);
  await focus('#item-form .dialog-head [data-dismiss]');
  await key('Enter');
  await focus('#add-item');
  assert.deepEqual(await snapshot(), empty);

  await key(' ');
  await focus('[name=name]');
  await type('Demo kettle');
  await tabTo('#save-item');
  await key('Enter');
  await focus('[data-add-task]');
  const item = await snapshot();
  assert.match(item.reminders, /No upkeep reminders yet/);
  assert.doesNotMatch(item.reminders, /Add your first item/);
  await layout('One item');
  await tabTo('[data-edit-item]', true);
  for (const cancel of [true, false]) {
    await key('Enter');
    await focus('[name=name]');
    await type('discard');
    if (cancel) await tabTo('#item-form .dialog-actions [data-dismiss]');
    await key(cancel ? 'Enter' : 'Escape');
    await focus('[data-edit-item]');
    assert.deepEqual(await snapshot(), item);
  }
  console.log('PASS skip link, item save, close, Cancel, Escape and restored focus');
  await tabTo('[data-add-task]');
  await key('Enter');
  await focus('[name=title]');
  await type('Clean filter');
  await key('Tab');
  await focus('[name=intervalMonths]');
  await layout('Reminder dialog');
  await capture('reminder-375');
  await tabTo('#task-form [type=submit]');
  await key('Enter');
  await focus('[data-edit-task]');
  const populated = await snapshot();
  assert.match(populated.reminders, /Clean filter/);
  for (const action of ['close', 'cancel', 'escape']) {
    await key('Enter');
    await focus('[name=title]');
    await type('discard');
    if (action === 'close') await tabTo('#task-form .dialog-head [data-dismiss]', true);
    if (action === 'cancel') await tabTo('#task-form .dialog-actions [data-dismiss]');
    await key(action === 'escape' ? 'Escape' : 'Enter');
    await focus('[data-edit-task]');
    assert.deepEqual(await snapshot(), populated);
  }
  console.log('PASS reminder save, close, Cancel, Escape and restored focus');
  await layout('Populated');
  await tabTo('[data-complete]', true);
  await key(' ');
  await focus('[data-complete]');
  const completed = await snapshot();
  const due = s => JSON.parse(s.saved).items[0].tasks[0].nextDue;
  assert.ok(due(completed) > due(populated));
  console.log('Completed', due(populated), '->', due(completed));
  await tabTo('#search');
  await type('kettle');
  assert.match((await snapshot()).cards, /Demo kettle/);
  await capture('inventory-375');
  await tabTo('#export-button', true);
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: profile });
  await key('Enter');
  const exported = await until(async () => (await readdir(profile)).find(name =>
    /^homekeep-backup-\d{4}-\d{2}-\d{2}\.json$/.test(name)), 'local export');
  const backup = await readFile(path.join(profile, exported), 'utf8');
  assert.deepEqual(JSON.parse(backup), JSON.parse(completed.saved));
  console.log('PASS export matches stored inventory');

  await key('Tab');
  await focus('#import-button');
  await send('Page.setInterceptFileChooserDialog', { enabled: true });
  for (const [fixture, reason] of [
    ['malformed', 'Backup file is not valid JSON.'],
    ['unsupported', 'Unsupported HomeKeep backup. Expected version 1 with an items list.']
  ]) {
    const start = events.length;
    await key('Enter');
    const chooser = await until(() => events.slice(start).find(e => e.method === 'Page.fileChooserOpened'), 'file input');
    await send('DOM.setFileInputFiles', {
      backendNodeId: chooser.params.backendNodeId, files: [path.join(root, 'test/fixtures', fixture + '.json')]
    });
    const error = await until(() => evaluate(() => {
      const alert = document.querySelector('#import-error[role=alert]');
      const box = alert.getBoundingClientRect();
      return box.width && box.height && box.top >= 0 && box.bottom <= innerHeight && alert.innerText;
    }), 'visible alert');
    assert.equal(error, 'Import failed: ' + reason + ' Your inventory was not replaced.');
    assert.deepEqual(events.slice(start).map(e => e.method), ['Page.fileChooserOpened']);
    assert.deepEqual(await snapshot(), completed);
    await layout(fixture);
    if (fixture === 'malformed') await capture('import-375');
    console.log('PASS', error);
  }
  await send('Page.reload');
  await until(() => evaluate(() => document.querySelector('#import-error')?.innerText === ''), 'reload');
  await ready();
  assert.deepEqual(await snapshot(), completed);
  console.log('PASS saved inventory, cards and reminder unchanged after reload');

  await tabTo('#add-item');
  await key('Enter');
  await focus('[name=name]');
  await type('K'.repeat(100));
  await key('Enter');
  await focus('[data-add-task]');
  await key('Enter');
  await focus('[name=title]');
  await type('W'.repeat(100));
  await key('Enter');
  await focus('[data-edit-task]');
  const long = await snapshot();
  assert.ok(long.cards.includes('K'.repeat(100)) && long.reminders.includes('W'.repeat(100)));
  await layout('100-character item and task names');
});

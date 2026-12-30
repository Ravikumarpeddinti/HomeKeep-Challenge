(() => {
  const { validateData, completeTask, getCareListEmptyState, parseImportJson } = window.HomeKeepCore;
  const KEY = 'homekeep.data.v1';
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const uid = () => crypto.randomUUID().replaceAll('-', '').slice(0, 20);
  let data = { version: 1, items: [] };
  let toastTimer;
  const $ = (selector) => document.querySelector(selector);
  const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const dateText = (date) => date ? new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No date set';
  const allTasks = () => data.items.flatMap((item) => item.tasks.map((task) => ({ ...task, itemId: item.id, itemName: item.name })));
  function notify(message) { const el = $('#toast'); el.textContent = message; el.classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('visible'), 3000); }
  // Refuse to overwrite changes from a different tab or an unreadable saved copy.
  let stored;
  let undo;
  function save(candidate) {
    const validated = validateData(candidate);
    const next = JSON.stringify(validated);
    try {
      if (stored === undefined || localStorage.getItem(KEY) !== stored) {
        throw new Error('conflict');
      }
      localStorage.setItem(KEY, next);
    } catch (error) {
      const message = error.message === 'conflict'
        ? 'Inventory changed or could not be read. Reload before saving.'
        : 'Could not save. Check browser storage and try again.';
      $('#storage-indicator').textContent = 'Changes not saved';
      $('#storage-status').textContent = message;
      throw new Error(message);
    }
    data = validated;
    stored = next;
    undo = null;
    $('#recovery').hidden = true;
    $('#storage-indicator').textContent = 'Saved on this device';
    $('#storage-status').textContent = 'Your data stays in this browser.';
    $('#import-error').textContent = '';
  }
  function load() {
    try {
      stored = localStorage.getItem(KEY);
      if (stored !== null) data = parseImportJson(stored);
    } catch {
      $('#storage-indicator').textContent = 'Inventory unavailable';
      $('#storage-status').textContent = 'Could not read saved items. Check storage or import a backup.';
      $('#import-error').textContent = 'Saved items could not be read. Import a valid backup to recover.';
      $('#add-item').disabled = true;
      $('#export-button').disabled = true;
    }
  }
  function render() {
    const now = today(); const tasks = allTasks();
    const due = tasks.filter((task) => task.nextDue >= now && task.nextDue <= addDays(now, 30)).length;
    const overdue = tasks.filter((task) => task.nextDue < now).length;
    const warranties = data.items.filter((item) => item.warrantyUntil && item.warrantyUntil >= now).length;
    $('#due-count').textContent = due; $('#overdue-count').textContent = overdue; $('#warranty-count').textContent = warranties;
    $('#today-label').textContent = `Today · ${dateText(now)}`; $('#item-count').textContent = data.items.length;
    const upcoming = tasks.sort((a, b) => a.nextDue.localeCompare(b.nextDue));
    const emptyState = getCareListEmptyState(data.items.length);
    $('#task-list').innerHTML = upcoming.length ? upcoming.map((task) => `<article class="task-row ${task.nextDue < now ? 'is-overdue' : ''}"><div class="task-date"><strong>${esc(dateText(task.nextDue))}</strong><span>${task.nextDue < now ? 'Overdue' : task.nextDue <= addDays(now, 30) ? 'Coming up' : 'Later'}</span></div><div class="task-copy"><h3>${esc(task.title)}</h3><p>${esc(task.itemName)} · every ${task.intervalMonths} month${task.intervalMonths === 1 ? '' : 's'}</p></div><div class="task-actions"><button class="button button-small button-soft" aria-label="Mark done: ${esc(task.title)} for ${esc(task.itemName)}" data-complete="${esc(task.id)}" data-item="${esc(task.itemId)}">Mark done</button><button class="icon-button" data-edit-task="${esc(task.id)}" data-item="${esc(task.itemId)}" aria-label="Edit ${esc(task.title)} for ${esc(task.itemName)}">Edit</button></div></article>`).join('') : `<div class="empty-state"><span class="empty-illustration" aria-hidden="true">✳</span><h3>${esc(emptyState.title)}</h3><p>${esc(emptyState.description)}</p>${!$('#add-item').disabled && emptyState.actionLabel ? `<button class="button button-primary" data-empty-add>${esc(emptyState.actionLabel)}</button>` : ''}</div>`;
    const query = $('#search').value.trim().toLowerCase(); const visible = data.items.filter((item) => [item.name, item.category, item.location].join(' ').toLowerCase().includes(query));
    $('#items-grid').innerHTML = visible.length ? visible.map((item) => `<article class="item-card"><div class="item-top"><span class="item-glyph" aria-hidden="true">${esc((item.category || item.name).slice(0, 1).toUpperCase())}</span><div class="item-meta"><h3>${esc(item.name)}</h3><p>${esc([item.category, item.location].filter(Boolean).join(' · ') || 'Household item')}</p></div><div class="menu-actions"><button class="icon-button" data-edit-item="${esc(item.id)}" aria-label="Edit ${esc(item.name)}">✎</button><button class="icon-button danger-text" data-delete-item="${esc(item.id)}" aria-label="Delete ${esc(item.name)}">×</button></div></div><div class="item-details"><span><b>Warranty</b>${item.warrantyUntil ? esc(dateText(item.warrantyUntil)) : 'Not added'}</span><span><b>Maintenance</b>${item.tasks.length} reminder${item.tasks.length === 1 ? '' : 's'}</span></div>${item.notes ? `<p class="item-notes">${esc(item.notes)}</p>` : ''}<div class="item-bottom"><button class="text-button" aria-label="Add reminder for ${esc(item.name)}" data-add-task="${esc(item.id)}">＋ Add reminder</button>${item.tasks.length ? `<div class="task-chips">${item.tasks.map((task) => `<span class="task-chip">${esc(task.title)}<button data-delete-task="${esc(task.id)}" data-item="${esc(item.id)}" aria-label="Remove ${esc(task.title)}">×</button></span>`).join('')}</div>` : ''}</div></article>`).join('') : query ? '<div class="no-results">No items match that search.</div>' : `<div class="empty-card"><span aria-hidden="true">⌂</span><p>Your inventory will show up here.</p></div>`;
  }
  function addDays(date, count) { const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + count); return d.toISOString().slice(0, 10); }
  function showItem(item) {
    const form = $('#item-form');
    form.reset();
    form.querySelector('.form-error').textContent = '';
    for (const key of ['id', 'name', 'category', 'location', 'purchasedOn', 'warrantyUntil', 'notes']) {
      form.elements[key].value = item?.[key] || '';
    }
    $('#item-dialog-title').textContent = item ? 'Edit item' : 'Add an item';
    $('#item-dialog').showModal();
    form.elements.name.focus();
  }

  function showTask(item, task) {
    const form = $('#task-form');
    form.reset();
    form.querySelector('.form-error').textContent = '';
    form.elements.itemId.value = item.id;
    form.elements.taskId.value = task?.id || '';
    form.elements.title.value = task?.title || '';
    form.elements.intervalMonths.value = task?.intervalMonths || 12;
    form.elements.nextDue.value = task?.nextDue || today();
    $('#task-dialog-title').textContent = task ? 'Edit maintenance' : 'Add maintenance';
    $('#task-dialog').showModal();
    form.elements.title.focus();
  }

  function focusAfterRender(selector) {
    ($(selector) || $('#add-item')).focus();
  }

  $('#add-item').addEventListener('click', () => showItem());
  $('#search').addEventListener('input', render);
  for (const button of document.querySelectorAll('[data-dismiss]')) {
    button.addEventListener('click', () => button.closest('dialog').close());
  }

  $('#item-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    try {
      const old = data.items.find(item => item.id === values.id);
      const item = { ...values, id: values.id || uid(), tasks: old?.tasks || [] };
      const items = old ? data.items.map(x => x === old ? item : x) : [...data.items, item];
      save({ version: 1, items });
      $('#item-dialog').close();
      if (!old) $('#search').value = '';
      render();
      focusAfterRender(old ? `[data-edit-item="${item.id}"]` : `[data-add-task="${item.id}"]`);
      notify(old ? 'Item updated.' : 'Item added.');
    } catch (error) {
      form.querySelector('.form-error').textContent = error.message;
    }
  });

  function withTasks(item, tasks) {
    return { version: 1, items: data.items.map(x => x === item ? { ...item, tasks } : x) };
  }

  $('#task-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    try {
      const item = data.items.find(x => x.id === values.itemId);
      const old = item.tasks.find(task => task.id === values.taskId);
      const task = { id: values.taskId || uid(), title: values.title,
        intervalMonths: Number(values.intervalMonths), nextDue: values.nextDue };
      if (old?.anchorDay && old.nextDue === task.nextDue) task.anchorDay = old.anchorDay;
      const tasks = old ? item.tasks.map(t => t === old ? task : t) : [...item.tasks, task];
      save(withTasks(item, tasks));
      $('#task-dialog').close();
      render();
      focusAfterRender(`[data-edit-task="${task.id}"][data-item="${item.id}"]`);
      notify(old ? 'Reminder updated.' : 'Reminder added.');
    } catch (error) {
      form.querySelector('.form-error').textContent = error.message;
    }
  });

  function remove(next, message) {
    const previous = data;
    save(next);
    undo = previous;
    $('#recovery-text').textContent = message;
    $('#recovery').hidden = false;
    render();
    $('#undo-delete').focus();
    notify(message);
  }

  $('#undo-delete').addEventListener('click', () => {
    if (!undo) return;
    try {
      save(undo);
      render();
      $('#search').focus();
      notify('Deletion undone.');
    } catch (error) { notify(error.message); }
  });

  document.addEventListener('click', (event) => {
    const target = event.target.closest('button');
    if (!target) return;
    const action = target.dataset;
    if (target.matches('[data-empty-add]')) return showItem();
    const itemId = action.item || action.editItem || action.deleteItem || action.addTask;
    if (!itemId) return;
    const item = data.items.find(x => x.id === itemId);
    if (!item) return;
    try {
      if (action.editItem) return showItem(item);
      if (action.addTask) return showTask(item);
      if (action.deleteItem && confirm(`Delete “${item.name}” and its reminders?`)) {
        return remove({ version: 1, items: data.items.filter(x => x !== item) }, 'Item deleted.');
      }
      const taskId = action.editTask || action.deleteTask || action.complete;
      const task = item.tasks.find(x => x.id === taskId);
      if (!task) return;
      if (action.editTask) return showTask(item, task);
      if (action.deleteTask && confirm(`Remove “${task.title}” from “${item.name}”?`)) {
        return remove(withTasks(item, item.tasks.filter(t => t !== task)), 'Reminder removed.');
      }
      if (action.complete) {
        const completed = completeTask(task, today());
        save(withTasks(item, item.tasks.map(t => t === task ? completed : t)));
        render();
        focusAfterRender(`[data-complete="${task.id}"][data-item="${item.id}"]`);
        notify(`Done for now. Next due ${dateText(completed.nextDue)}.`);
      }
    } catch (error) { notify(error.message); }
  });
  $('#export-button').addEventListener('click', () => { const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `homekeep-backup-${today()}.json`; link.click(); URL.revokeObjectURL(link.href); notify('Backup exported.'); });
  $('#import-button').addEventListener('click', () => $('#import-file').click());
  $('#import-file').addEventListener('change', async (event) => {
    const field = event.currentTarget;
    const file = field.files[0];
    if (!file) return;
    const message = $('#import-error');
    message.textContent = '';
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('Choose a backup of 10 MiB or less.');
      const incoming = parseImportJson(await file.text());
      if (!confirm(`Replace your current inventory with ${incoming.items.length} imported item${incoming.items.length === 1 ? '' : 's'}?`)) return;
      save(incoming);
      $('#export-button').disabled = false;
      $('#add-item').disabled = false;
      $('#search').value = '';
      render();
      notify('Backup imported.');
    } catch (error) {
      message.textContent = `Import failed: ${error.message} Your inventory was not replaced.`;
      message.scrollIntoView({ block: 'nearest' });
    } finally {
      field.value = '';
    }
  });
  load();
  render();
})();

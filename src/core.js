(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.HomeKeepCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MAX_ITEMS = 500;
  const MAX_TASKS = 1000;
  const ID = /^[a-zA-Z0-9_-]{1,80}$/;
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const text = (value, field, max, required = false) => {
    if (typeof value !== 'string' || value.length > max || (required && !value.trim())) throw new Error(`${field} must be ${required ? 'a non-empty ' : 'a '}text value of at most ${max} characters.`);
    return value.trim();
  };
  function validDate(value, field, optional = true) {
    if (value === '' && optional) return '';
    if (typeof value !== 'string' || !DATE.test(value)) throw new Error(`${field} must use YYYY-MM-DD format.`);
    const date = new Date(`${value}T00:00:00.000Z`);
    if (value.startsWith('0000-') || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new Error(`${field} is not a valid calendar date.`);
    return value;
  }
  function addMonthsSafe(isoDate, months) {
    validDate(isoDate, 'Date', false);
    if (!Number.isInteger(months) || months < 1 || months > 120) throw new Error('Interval must be a whole number from 1 to 120 months.');
    const [year, month, day] = isoDate.split('-').map(Number);
    return addMonthsFromAnchor(year, month, day, months);
  }
  function addMonthsFromAnchor(year, month, day, months) {
    const targetIndex = year * 12 + (month - 1) + months;
    const targetYear = Math.floor(targetIndex / 12);
    const targetMonth = targetIndex % 12;
    if (targetYear > 9999) throw new Error('Next due date would exceed year 9999. Edit the schedule first.');
    const end = new Date(0);
    end.setUTCFullYear(targetYear, targetMonth + 1, 0);
    const lastDay = end.getUTCDate();
    return `${String(targetYear).padStart(4, '0')}-${String(targetMonth + 1).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
  }
  function calculateNextDue(dueDate, intervalMonths, today, anchorDay) {
    validDate(dueDate, 'Due date', false);
    validDate(today, 'Today', false);
    if (!Number.isInteger(intervalMonths) || intervalMonths < 1 || intervalMonths > 120) throw new Error('Interval must be a whole number from 1 to 120 months.');
    const [year, month, day] = dueDate.split('-').map(Number);
    const preferred = anchorDay ?? day;
    if (!Number.isInteger(preferred) || preferred < 1 || preferred > 31 ||
        addMonthsFromAnchor(year, month, preferred, 0) !== dueDate) throw new Error('Invalid recurring day for due date.');
    const [thisYear, thisMonth] = today.split('-').map(Number);
    const elapsed = (thisYear - year) * 12 + thisMonth - month;
    const cycles = Math.max(1, Math.floor(elapsed / intervalMonths));
    const next = addMonthsFromAnchor(year, month, preferred, intervalMonths * cycles);
    return next > today ? next : addMonthsFromAnchor(year, month, preferred, intervalMonths * (cycles + 1));
  }
  function completeTask(task, today) {
    const anchorDay = task.anchorDay ?? Number(task.nextDue.slice(-2));
    const nextDue = calculateNextDue(task.nextDue, task.intervalMonths, today, anchorDay);
    return { ...task, anchorDay, nextDue };
  }
  function getCareListEmptyState(itemCount) {
    if (itemCount > 0) return {
      title: 'No upkeep reminders yet',
      description: 'Add an upkeep reminder from an item card below.',
      actionLabel: ''
    };
    return {
      title: 'Nothing on the care list yet',
      description: 'Add an item, then set a reminder for the little jobs that keep it in good shape.',
      actionLabel: 'Add your first item'
    };
  }
  function parseImportJson(source) {
    if (typeof source !== 'string') throw new Error('Backup file must contain JSON text.');
    let parsed;
    try { parsed = JSON.parse(source); }
    catch { throw new Error('Backup file is not valid JSON.'); }
    return validateData(parsed);
  }
  function validateData(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Import must be a JSON object.');
    if (input.version !== 1 || !Array.isArray(input.items)) throw new Error('Unsupported HomeKeep backup. Expected version 1 with an items list.');
    if (input.items.length > MAX_ITEMS) throw new Error(`A backup can contain at most ${MAX_ITEMS} items.`);
    const ids = new Set(); let taskCount = 0;
    const items = input.items.map((item, i) => {
      const label = `Item ${i + 1}`;
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`${label} must be an object.`);
      if (typeof item.id !== 'string' || !ID.test(item.id) || ids.has(item.id)) throw new Error(`${label} has an invalid or duplicate id.`);
      ids.add(item.id);
      if (!Array.isArray(item.tasks)) throw new Error(`${label} tasks must be a list.`);
      taskCount += item.tasks.length;
      if (taskCount > MAX_TASKS) throw new Error(`A backup can contain at most ${MAX_TASKS} tasks.`);
      const taskIds = new Set();
      const tasks = item.tasks.map((task, j) => {
        const taskLabel = `${label}, task ${j + 1}`;
        if (!task || typeof task !== 'object' || Array.isArray(task)) throw new Error(`${taskLabel} must be an object.`);
        if (typeof task.id !== 'string' || !ID.test(task.id) || taskIds.has(task.id)) throw new Error(`${taskLabel} has an invalid or duplicate id.`);
        taskIds.add(task.id);
        if (!Number.isInteger(task.intervalMonths) || task.intervalMonths < 1 || task.intervalMonths > 120) throw new Error(`${taskLabel} interval must be 1–120 months.`);
        const nextDue = validDate(task.nextDue, `${taskLabel} due date`, false);
        const result = { id: task.id, title: text(task.title, `${taskLabel} title`, 100, true), intervalMonths: task.intervalMonths, nextDue };
        if (task.anchorDay !== undefined) {
          const [year, month] = nextDue.split('-').map(Number);
          if (!Number.isInteger(task.anchorDay) || task.anchorDay < 1 || task.anchorDay > 31 ||
              addMonthsFromAnchor(year, month, task.anchorDay, 0) !== nextDue) throw new Error(`${taskLabel} has an invalid recurring day.`);
          result.anchorDay = task.anchorDay;
        }
        return result;
      });
      const { category = '', location = '', purchasedOn = '', warrantyUntil = '', notes = '' } = item;
      return { id: item.id, name: text(item.name, `${label} name`, 100, true), category: text(category, `${label} category`, 60), location: text(location, `${label} location`, 100), purchasedOn: validDate(purchasedOn, `${label} purchase date`), warrantyUntil: validDate(warrantyUntil, `${label} warranty date`), notes: text(notes, `${label} notes`, 1000), tasks };
    });
    return { version: 1, items };
  }
  return { addMonthsSafe, calculateNextDue, completeTask, getCareListEmptyState, parseImportJson, validateData };
});

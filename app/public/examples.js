// Все изменения примера живут в пределах документа.
(() => {
  const byId = id => document.getElementById(id);
  const card = byId('example-card');
  const stages = ['Новая', 'Подтверждена', 'В работе', 'Завершена'];
  const initial = { name:'Аренда студии', owner:'Мария Волкова', note:'Подготовить свет к началу съёмки.', stage:1 };
  let saved = initial;
  let stage;
  const fields = ['name','owner','note'];
  const field = key => byId('sample-' + key);
  const read = () => ({ ...Object.fromEntries(fields.map(key => [key,field(key).value])), stage });
  const history = text => {
    const row = document.createElement('div');
    row.textContent = text;
    field('history').prepend(row);
  };
  function renderPath(id, current, onPick) {
    byId(id).replaceChildren(...stages.map((label, index) => {
      const button = document.createElement('button');
      button.className = 'y-path__stage';
      button.textContent = label;
      if (index < current) button.dataset.state = 'done';
      if (index === current) button.setAttribute('aria-current','step');
      button.onclick = () => onPick(index);
      return button;
    }));
  }
  function dirty() {
    const draft = read();
    const count = Object.keys(saved).filter(key => saved[key] !== draft[key]).length;
    card.querySelector('footer').hidden = !count;
    field('dirty').textContent = 'Изменено ' + count;
  }
  function setStage(index) {
    stage = index;
    byId('stage-label').textContent = stages[index];
    renderPath('sample-stages', index, setStage);
    dirty();
  }
  function load() {
    for (const key of fields) field(key).value = saved[key];
    field('title').textContent = byId('preview-name').textContent = saved.name + ' №104';
    setStage(saved.stage);
    renderPath('preview-stages', saved.stage, index => { Y.open('#example-card'); setStage(index); });
    card.querySelector('[role=tab]').click();
    card.querySelector('.y-drawer__body').scrollTop = 0;
  }
  function reset() {
    saved = initial;
    field('history').replaceChildren();
    history('Создана сделка №104');
    history('Получена предоплата 4 500 ₽');
    load();
  }
  card.addEventListener('close', load);
  card.addEventListener('y-menu', e => {
    if (e.detail === 'restore-sample') { e.stopPropagation(); reset(); }
  });
  field('form').addEventListener('input', dirty);
  field('form').addEventListener('change', dirty);
  field('name').addEventListener('invalid', () => card.querySelector('[role=tab]').click());
  field('form').addEventListener('submit', event => {
    event.preventDefault();
    const next = read();
    if (next.stage !== saved.stage) history('Стадия «' + stages[next.stage] + '»');
    for (const key of fields) {
      if (next[key] !== saved[key]) history('Изменено поле «' + field(key).labels[0].textContent + '»');
    }
    saved = next;
    load();
    Y.toast('Пример сохранён до перезагрузки', {tone:'success'});
  });
  reset();

  const table = byId('table-expand-demo');
  const rows = [...table.querySelectorAll('tbody tr[data-id]')];
  const status = row => row.cells[5].textContent.trim();
  const select = field('status');
  const query = field('query');
  for (const value of new Set(rows.map(status))) select.add(new Option(value,value));
  const sorters = table.querySelectorAll('.y-sort');
  for (const button of sorters) button.addEventListener('click', () => {
    const col = button.closest('th').cellIndex;
    const desc = button.getAttribute('aria-sort') === 'ascending';
    sorters.forEach(node => node.removeAttribute('aria-sort'));
    button.setAttribute('aria-sort', desc ? 'descending' : 'ascending');
    const key = row => {
      const cell = row.cells[col];
      if (col === 2) return cell.querySelector('.y-person').lastChild.textContent;
      if (col === 4) return cell.textContent.split('.').reverse().join('');
      return cell.textContent.replace(/\D/g,'');
    };
    const pairs = rows.map(row => [row, row.nextElementSibling]);
    pairs.sort(([a],[b]) => (desc ? -1 : 1) * key(a).localeCompare(key(b),'ru',{numeric:true}));
    table.tBodies[0].append(...pairs.flat());
  });
  const all = table.querySelector('thead input');
  const check = row => row.querySelector('input');
  function filter() {
    const text = query.value.toLowerCase().trim();
    const visible = rows.filter(row => {
      row.hidden = (select.value && status(row) !== select.value) || !row.textContent.toLowerCase().includes(text);
      row.nextElementSibling.hidden = row.hidden || row.querySelector('button').ariaExpanded !== 'true';
      row.setAttribute('aria-selected', String(check(row).checked));
      return !row.hidden;
    });
    const sum = visible.reduce((n,row) => n + Number(row.cells[6].textContent.replace(/\D/g,'')),0);
    table.tFoot.rows[0].cells[2].textContent = 'Найдено ' + visible.length;
    table.tFoot.rows[0].cells[3].textContent = sum.toLocaleString('ru-RU') + ' ₽';
    field('empty').hidden = visible.length > 0;
    all.checked = visible.length > 0 && visible.every(row => check(row).checked);
    all.indeterminate = !all.checked && visible.some(row => check(row).checked);
  }
  table.addEventListener('change', event => {
    if (event.target === all) rows.filter(row => !row.hidden).forEach(row => check(row).checked = all.checked);
    filter();
  });
  query.addEventListener('input', filter);
  select.addEventListener('change', filter);
  field('reset').onclick = () => { query.value = select.value = ''; filter(); };
  filter();

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-example]');
    switch (button?.dataset.example) {
      case 'down': button.nextElementSibling.stepDown(); break;
      case 'up': button.previousElementSibling.stepUp(); break;
      case 'create': Y.toast('Бронь создана'); break;
      case 'pay': Y.toast('Оплата получена', {tone:'success'}); break;
      case 'busy': Y.toast('Помещение уже занято', {tone:'danger'}); break;
    }
  });
})();

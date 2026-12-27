// ── только для каталога ──────────────────────────────────────────────────
document.querySelectorAll('i[data-i]').forEach((i) => { i.outerHTML = `<svg class="y-icon"><use href="#i-${i.dataset.i}"/></svg>`; });
// карточки примеров: заголовок из data-*
document.querySelectorAll('.ds-ex[data-name]').forEach((ex) => {
  const head = document.createElement('div'); head.className = 'ds-ex__head';
  head.innerHTML = `<div class="ds-ex__name">${ex.dataset.name}${ex.hasAttribute('data-new') ? '<span class="ds-new">НОВОЕ</span>' : ''}</div><div class="ds-ex__cls">${ex.dataset.cls}</div><div class="ds-ex__why">${ex.dataset.why || ''}</div>`;
  const body = document.createElement('div'); body.className = 'ds-ex__body';
  while (ex.firstChild) body.appendChild(ex.firstChild);
  ex.append(head, body);
});
// оглавление
const toc = document.getElementById('toc');
document.querySelectorAll('.ds-sec').forEach((s) => { const a = document.createElement('a'); a.className = 'y-nav__item'; a.href = `#${s.id}`; a.textContent = s.dataset.title; toc.appendChild(a); });
const sections = [...document.querySelectorAll('.ds-sec')];
let currentSection;
function updateToc() {
  const edge = document.querySelector('.ds-top').offsetHeight + 64;
  const section = sections.filter(item => item.getBoundingClientRect().top <= edge).pop() || sections[0];
  if (currentSection === section) return;
  currentSection = section;
  toc.querySelectorAll('a').forEach(a => {
    if (a.hash === '#' + section.id) a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  });
}
addEventListener('scroll', updateToc, {passive:true});
addEventListener('resize', updateToc);
updateToc();
document.getElementById('ind').indeterminate = true;
// переменные
const TOK = [
  ['Поверхности (слоями)', 'c', [['--y-color-bg-canvas', 'страница'], ['--y-color-bg-surface', 'карточка'], ['--y-color-bg-raised', 'приподнятое'], ['--y-color-bg-overlay', 'всплывающее'], ['--y-color-bg-sunken', 'утопленное: подложки, шапки таблиц'], ['--y-color-bg-side', 'боковое меню'], ['--y-color-bg-hover', 'наведение'], ['--y-color-bg-pressed', 'нажатие'], ['--y-color-bg-selected', 'выбрано'], ['--y-color-bg-disabled', 'выключено'], ['--y-color-bg-inverse', 'обратный фон (подсказка, уведомление)'], ['--y-color-scrim', 'затемнение под окном']]],
  ['Текст, иконки, линии', 'c', [['--y-color-text', 'текст'], ['--y-color-text-muted', 'второстепенный'], ['--y-color-text-subtle', 'еле заметный, подсказка в поле'], ['--y-color-text-disabled', 'выключенный'], ['--y-color-text-inverse', 'на обратном фоне'], ['--y-color-text-link', 'ссылка'], ['--y-color-icon', 'иконка'], ['--y-color-border', 'линия, рамка'], ['--y-color-border-strong', 'рамка заметнее'], ['--y-color-border-input', 'рамка поля'], ['--y-color-focus', 'рамка фокуса']]],
  ['Роли: основной · -hover · -subtle (фон метки) · -text (текст на -subtle) · -on (текст на основном)', 'roles', ['accent', 'success', 'warning', 'danger', 'info', 'discovery', 'neutral']],
  ['Палитра данных (графики, теги, свои стадии)', 'c', [1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`--y-color-data-${n}`, `цвет ${n}`]).concat([['--y-color-data-grid', 'сетка графика'], ['--y-color-data-axis', 'подписи осей']])],
  ['Шрифт', 'f', [['--y-font-family', 'основной'], ['--y-font-family-mono', 'моноширинный'], ['--y-font-size-xs', 'подписи групп'], ['--y-font-size-sm', 'подписи, метки'], ['--y-font-size-md', 'вторичный'], ['--y-font-size-base', 'основной текст'], ['--y-font-size-lg', 'заголовок карточки'], ['--y-font-size-xl', 'заголовок страницы'], ['--y-font-size-2xl', 'число показателя'], ['--y-font-weight-regular', 'обычный'], ['--y-font-weight-medium', 'кнопки, выбранное'], ['--y-font-weight-semibold', 'заголовки'], ['--y-font-weight-bold', 'номера'], ['--y-line-height', 'межстрочный'], ['--y-line-height-tight', 'заголовки']]],
  ['Отступы (шаг 4)', 's', ['050', '100', '150', '200', '300', '400', '500', '600', '800', '1000'].map((n) => [`--y-space-${n}`, ''])],
  ['Скругления', 'r', ['xs', 'sm', 'md', 'lg', 'xl', 'pill', 'round'].map((n) => [`--y-radius-${n}`, { xs: 'мелочи', sm: 'малые кнопки, вкладки', md: 'кнопки, поля, чипы', lg: 'карточки, таблицы, всплывающее', xl: 'диалоги', pill: 'метки, переключатели', round: 'аватар' }[n]])],
  ['Размеры', 'z', [['--y-size-control-sm', 'кнопка/поле малые'], ['--y-size-control-md', 'кнопка/поле'], ['--y-size-control-lg', 'крупные'], ['--y-size-row', 'строка таблицы'], ['--y-size-row-head', 'шапка таблицы'], ['--y-size-icon-sm', 'иконка малая'], ['--y-size-icon-md', 'иконка'], ['--y-size-icon-lg', 'иконка крупная'], ['--y-size-avatar-sm', 'аватар малый'], ['--y-size-avatar-md', 'аватар'], ['--y-size-avatar-lg', 'аватар крупный'], ['--y-border-width', 'рамка'], ['--y-focus-width', 'рамка фокуса']]],
  ['Тени', 'sh', [['--y-shadow-sm', 'карточка канбана'], ['--y-shadow-ring', 'выбранный сегмент'], ['--y-shadow-md', 'наведение, подсказка'], ['--y-shadow-lg', 'меню, шторка, диалог']]],
  ['Слои и движение', 'z', [['--y-z-sticky', 'залипающие шапки'], ['--y-z-dropdown', 'списки, меню'], ['--y-z-drawer', 'шторка'], ['--y-z-dialog', 'диалог'], ['--y-z-toast', 'уведомления'], ['--y-z-tooltip', 'подсказки'], ['--y-motion-fast', 'наведение'], ['--y-motion-base', 'появление'], ['--y-motion-slow', 'шторка'], ['--y-motion-ease', 'кривая']]],
];
function tokens() {
  const cs = getComputedStyle(document.documentElement); const v = (n) => cs.getPropertyValue(n).trim();
  let h = ''; let count = 0;
  for (const [title, kind, list] of TOK) {
    h += `<div class="ds-h3">${title}</div><div class="ds-tok">`;
    if (kind === 'roles') {
      for (const r of list) for (const suf of ['', '-hover', '-subtle', '-text', '-on']) { const n = `--y-color-${r}${suf}`; count++; h += `<div class="ds-t"><div class="ds-t__pv"><span class="ds-sw" style="background:var(${n})"></span></div><div style="min-width:0"><div class="ds-t__n">${n}</div><div class="ds-t__v">${v(n)}</div></div></div>`; }
    } else for (const [n, d] of list) {
      count++;
      const pv = kind === 'c' ? `<span class="ds-sw" style="background:var(${n})"></span>`
        : kind === 'f' ? (n.includes('size') ? `<span style="font-size:var(${n})">Аа</span>` : n.includes('weight') ? `<span style="font-weight:var(${n})">Аа</span>` : n.includes('mono') ? '<span class="y-mono">Aa1</span>' : '<span>Аа</span>')
          : kind === 's' ? `<span style="display:block;height:10px;width:var(${n});background:var(--y-color-accent);border-radius:2px"></span>`
            : kind === 'r' ? `<span class="ds-sw" style="border-radius:var(${n});background:var(--y-color-accent-subtle);border-color:var(--y-color-accent)"></span>`
              : kind === 'sh' ? `<span class="ds-sw" style="box-shadow:var(${n});background:var(--y-color-bg-surface)"></span>` : '<span class="y-muted">·</span>';
      h += `<div class="ds-t"><div class="ds-t__pv">${pv}</div><div style="min-width:0"><div class="ds-t__n">${n}</div>${d ? `<div class="ds-t__d">${d}</div>` : ''}<div class="ds-t__v">${v(n)}</div></div></div>`;
    }
    h += '</div>';
  }
  document.getElementById('tok').innerHTML = `<p class="y-small y-muted">Смысловых переменных: ${count}. Примитивы (--y-p-*) — в tokens.css, приложениям недоступны по правилу.</p>` + h;
}
// иконки
function showIcons() { document.getElementById('iconlist').innerHTML = [...document.querySelectorAll('symbol')].map((s) => `<div><svg class="y-icon"><use href="#${s.id}"/></svg>${s.id.slice(2)}</div>`).join('');
}
const symbols = new MutationObserver(() => {
  if (document.querySelectorAll('symbol').length > 5) { showIcons(); symbols.disconnect(); }
});
symbols.observe(document.body, {subtree:true, childList:true});
showIcons();
// шахматка
(function sched() {
  const days = 14; const start = new Date(2026, 11, 3); const today = '2026-12-05';
  const res = [['Купол «Сосна»', 'до 2 · 7 500 ₽'], ['Купол «Ель»', 'до 2 · 7 500 ₽'], ['Домик у озера', 'до 4 · 12 000 ₽'], ['Шале «Лес»', 'до 6 · 18 000 ₽'], ['Баня', 'до 8 · 3 000 ₽/ч']];
  const bars = [[0, 1.6, 3.4, 'Иванова Анна', 'Оплачено', 'success'], [0, 4.6, 6.4, 'Петров Олег', 'Предоплата', 'warning'], [1, 2.6, 5.4, 'Семья Смирновых', 'Не оплачено', 'danger'], [2, 0, 2.4, 'Ким Мария', 'Оплачено', 'success'], [3, 3.6, 7.4, 'Лебедевы', 'Оплачено', 'success'], [4, 1.55, 2.0, 'Баня 18–21', 'Оплачено', 'success'], [4, 3.3, 3.75, 'Баня 12–14', 'Предоплата', 'warning']];
  const iso = (d) => d.toISOString().slice(0, 10);
  let h = `<div class="y-sched__grid"><div class="y-sched__corner">Помещение</div><div class="y-sched__days">`;
  const ds = Array.from({ length: days }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  const wd = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  ds.forEach((d) => { const s = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; h += `<div class="y-sched__day"${d.getDay() % 6 === 0 ? ' data-weekend' : ''}${s === today ? ' data-today' : ''}><b>${d.getDate()}</b>${wd[d.getDay()]}</div>`; });
  h += '</div>';
  res.forEach(([n, m], ri) => {
    h += `<div class="y-sched__res"><b>${n}</b><span>${m}</span></div><div class="y-sched__track">`;
    ds.forEach((d) => { h += `<div class="y-sched__slot"${d.getDay() % 6 === 0 ? ' data-weekend' : ''}></div>`; });
    bars.filter((b) => b[0] === ri).forEach(([, a, b, t, s, tone]) => { h += `<div class="y-sched__bar" data-tone="${tone}" tabindex="0" style="left:calc(${(a / days) * 100}% + 2px);width:calc(${((b - a) / days) * 100}% - 4px)"><b>${t}</b>${s ? `<span>${s}</span>` : ''}</div>`; });
    h += '</div>';
  });
  document.getElementById('sched').innerHTML = h + '</div>';
})();
// месяц
(function month() {
  const wd = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']; const y = 2026; const m = 11; const first = (new Date(y, m, 1).getDay() + 6) % 7;
  const ev = { 4: [['Иванова — заезд', 'success'], ['Баня 18–21', 'accent']], 5: [['Смирновы — заезд', 'danger'], ['День рождения', 'discovery']], 6: [['Лебедевы', 'success']], 7: [['Петров — заезд', 'warning']], 12: [['Корпоратив', 'info']] };
  let h = wd.map((w) => `<div class="y-month__wd">${w}</div>`).join('');
  for (let i = 0; i < 35; i++) { const d = new Date(y, m, 1 - first + i); const inM = d.getMonth() === m;
    h += `<div class="y-month__cell"${inM ? '' : ' data-out'}${inM && d.getDate() === 5 ? ' data-today' : ''}><span class="y-month__num">${d.getDate()}</span>${inM ? (ev[d.getDate()] || []).map(([t, c]) => `<div class="y-event" style="--y-ev-c:var(--y-color-${c})">${t}</div>`).join('') : ''}</div>`; }
  document.getElementById('month').innerHTML = h;
})();
function charts() {
  const L = ['Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
  Y.chart(document.getElementById('c1'), { type: 'bar', stacked: true, labels: L, series: [{ name: 'Проживание', data: [820, 940, 610, 480, 520, 900] }, { name: 'Услуги', data: [140, 180, 90, 70, 85, 160] }, { name: 'Наценки', data: [60, 80, 30, 20, 25, 110] }], format: (v) => `${v}` });
  Y.chart(document.getElementById('c2'), { type: 'line', labels: L, series: [{ name: 'Загрузка, %', data: [82, 91, 64, 48, 52, 68] }, { name: 'Год назад', data: [70, 85, 60, 45, 41, 59] }] });
  Y.chart(document.getElementById('c3'), { type: 'donut', labels: ['Сайт', 'Авито', 'Островок', 'Звонок', 'Мессенджер'], series: [{ data: [38, 22, 17, 13, 10] }], total: 'броней' });
  Y.chart(document.getElementById('c4'), { type: 'spark', series: [{ data: [5, 7, 6, 9, 8, 12, 11] }] });
}
// тема и плотность
document.getElementById('theme').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; document.documentElement.dataset.theme = b.dataset.t; requestAnimationFrame(tokens); });
document.getElementById('density').addEventListener('click', (e) => { const b = e.target.closest('[data-d]'); if (!b) return; if (b.dataset.d) document.documentElement.dataset.density = b.dataset.d; else delete document.documentElement.dataset.density; requestAnimationFrame(tokens); });
document.getElementById('board').addEventListener('y-move', (e) => Y.toast(`Карточка перенесена в «${e.target.closest('.y-board__col').querySelector('.y-board__head').firstChild.textContent.trim()}»`));
document.addEventListener('y-menu', (e) => Y.toast(`Меню: ${e.detail}`));
document.addEventListener('y-tag-remove', (e) => Y.toast(`Убран тег: ${e.detail.value}`));
document.addEventListener('y-open', (e) => { e.preventDefault(); Y.toast(`Открыть: ${e.detail.label} (${e.detail.href || e.detail.value})`); });
document.getElementById('table-expand-demo').addEventListener('y-expand', (e) => Y.toast(`${e.detail.expanded ? 'Раскрыта' : 'Свёрнута'} строка ${e.detail.id || ''}`));
document.getElementById('sortable-demo').addEventListener('y-reorder', (e) => Y.toast(`Порядок: ${e.detail.order.join(' → ')}`));
const ASYNC_CLIENTS = [
  { value: 'c1', label: 'Иванова Анна', hint: '+7 900 111-22-33' },
  { value: 'c2', label: 'Иванов Пётр', hint: '+7 911 222-33-44' },
  { value: 'c3', label: 'Петров Олег', hint: '+7 922 333-44-55' },
  { value: 'c4', label: 'Семья Смирновых', hint: 'VIP' },
  { value: 'c5', label: 'Ким Мария', hint: '+7 905 555-66-77' },
];
document.getElementById('sel-async').addEventListener('y-search', (e) => {
  const q = e.detail.query.toLowerCase();
  setTimeout(() => {
    e.detail.setOptions(ASYNC_CLIENTS.filter((x) => !q || x.label.toLowerCase().includes(q) || (x.hint || '').toLowerCase().includes(q)));
  }, 120);
});
document.getElementById('sel-trigger').addEventListener('change', (e) => {
  if (!e.target.value) return;
  Y.toast(`Выбрано из триггера: ${e.target.selectedOptions[0]?.textContent || e.target.value}`);
  e.target.value = '';
});
// плашка внизу: значение показывается, когда действию оно нужно
document.getElementById('abAct').addEventListener('change', (e) => { document.getElementById('abVal').hidden = e.target.value !== 'resp' && e.target.value !== 'stage'; });
addEventListener('DOMContentLoaded', () => { tokens(); charts(); });

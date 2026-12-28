// Кит Ядра, версия 2 — поведение элементов (проба 05.12.2026). Без зависимостей, ~ES2020.
// Подключение: тег script с src="kit.js" и defer. Само находит элементы и следит за новыми (MutationObserver).
// Что делает:
//   select.y-select            → свой список вместо системного окна (с поиском, если вариантов > 7; data-search="always" —
//                                поиск всегда; data-search-async — серверный поиск, событие y-search {query, setOptions};
//                                data-trigger / .y-select--trigger — компактный триггер выбора; multiple — чипы в поле,
//                                галочка у каждой строки и поиск всегда; data-compact — одной строкой; data-href — ссылка, событие y-open)
//   input.y-input[type=date|time|datetime-local] → свой календарь и выбор времени
//   input.y-input[list]        → поиск с подсказками из <datalist>
//   input.y-input[type=color]  → кружок с цветом: палитра кита (--y-color-data-1…8) и свой цвет #rrggbb
//   [data-y-tip="текст"]       → подсказка при наведении и фокусе
//   [data-y-menu="#id"]        → меню действий из <template id> со строками y-option (> 7 пунктов — с поиском);
//                                событие y-menu на кнопке, detail — строка value выбранного пункта
//   [data-y-popover="#id"]     → привязанное всплывающее окно .y-popover у элемента (Y.popover(pop, anchor, opts))
//   .y-table__expand           → раскрывающаяся строка таблицы (.y-tr--open + .y-tr--detail); событие y-expand
//   .y-sortable                → перетаскивание строк списка (ручка .y-sortable__handle, ↑/↓ и Space/Enter); событие y-reorder {from, to, order};
//                                data-y-manual на списке — строки не двигаются, переставляет приложение (React)
//   .y-tag__x / .y-tag--link   → удаление тега (событие y-tag-remove {value}) и клик по тегу-ссылке (событие y-open {value, href, label})
//   .y-search input            → крестик «очистить»
//   [role=tablist]             → стрелки клавиатуры
//   .y-board                   → перетаскивание карточек (и клавишами: Alt+← / Alt+→)
//   input[type=range].y-range  → заливка дорожки
//   Y.toast(текст, {tone, action}) · Y.chart(элемент, настройки) · Y.popover(el, anchor, opts) · Y.open(dialog) · Y.close(dialog)
//   иконки: подгружает icons.svg рядом с собой, если набора на странице нет
// Замены (списки, дата и время, подсказки, крестик поиска) — только когда стили элементов на месте: kit.css ставит
// --y-kit-js на :root (положение «кит шаблона», 06-ui-kit2.md, К2А). При «только тема» и «выключен» остаются
// обычные поля браузера; меню, вкладки, канбан, Y.toast и Y.chart работают всегда — у них нет системной замены.
(() => {
  const Y = (window.Y = window.Y || {});
  // адрес папки кита — для иконок (icons.svg рядом с kit.js)
  const BASE = (document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/[^/]*$/, '') : '';
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Значения в списках и полях выбора — с заглавной буквы (решение владельца 07.12.2026); подсказки поиска — как есть.
  const cap = (t) => { const x = String(t ?? ''); return x ? x[0].toLocaleUpperCase('ru') + x.slice(1) : x; };
  const fire = (t, type) => t.dispatchEvent(new Event(type, { bubbles: true }));
  // Значение — через родной сеттер: React и подобные следят за .value и иначе не увидят изменения.
  const setVal = (t, v) => { const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(t), 'value'); d && d.set ? d.set.call(t, v) : (t.value = v); };
  const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
  const MONTHS_G = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  const pad = (n) => String(n).padStart(2, '0');
  const isoD = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseD = (s) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const ruD = (d) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
  // Стили элементов на месте (К2А). Признак может появиться позже скрипта — стили подключили кодом; пропасть — нет.
  let styled = false;
  const on = () => styled || (styled = getComputedStyle(document.documentElement).getPropertyValue('--y-kit-js').trim() !== '');
  // Исходный элемент спрятан, но не display:none — браузер проверяет required (kit.css, [data-y-native]).
  // Ошибку показывает замена: aria-invalid исходного элемента или «не прошёл проверку формы» до первого верного значения.
  function native(t, btn) {
    // Замена — combobox по образцу «список только для выбора» (WAI-ARIA APG): имя — подпись поля, значение — текст кнопки.
    btn.type = 'button'; btn.setAttribute('role', 'combobox'); btn.setAttribute('aria-expanded', 'false');
    for (const a of ['aria-label', 'aria-labelledby', 'aria-describedby', 'title']) if (t.hasAttribute(a)) btn.setAttribute(a, t.getAttribute(a));
    btn._yTitle = btn.getAttribute('title');
    if (t.id) btn.id = `${t.id}__btn`;
    // Подпись: не привязываем label[for] напрямую к button — иначе клик по подписи открывает список/календарь
    // (включая попытку закрыть уже открытый попап). Связь для доступности — aria-labelledby; щелчок по подписи только
    // ставит фокус на замену (06-ui-kit2.md), список не открывает.
    for (const l of [...(t.labels || [])]) {
      if (t.id && l.htmlFor === t.id) {
        l.removeAttribute('for');
        l.addEventListener('click', (e) => { if (btn.contains(e.target)) return; e.preventDefault(); btn.focus(); });
        if (!btn.hasAttribute('aria-label') && !btn.hasAttribute('aria-labelledby')) {
          if (!l.id) {
            let lid = `${t.id}__lbl`;
            if (document.getElementById(lid)) lid = `${lid}_${Math.random().toString(36).slice(2, 6)}`;
            l.id = lid;
          }
          btn.setAttribute('aria-labelledby', l.id);
        }
        continue;
      }
      if (!btn.hasAttribute('aria-label') && !btn.hasAttribute('aria-labelledby')) {
        const text = [...l.childNodes].filter((n) => n !== t && n !== btn && !(n.contains && n.contains(t))).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim();
        if (text) btn.setAttribute('aria-label', text);
      }
      l.addEventListener('click', (e) => { if (e.target === t || btn.contains(e.target)) return; e.preventDefault(); btn.focus(); });
    }
    // aria-hidden: диктор видит только замену, иначе список и его варианты читаются дважды.
    t.dataset.yNative = ''; t.tabIndex = -1; t.setAttribute('aria-hidden', 'true'); t.after(btn); t._yBtn = btn;
    t.addEventListener('invalid', () => { t._yBad = true; t._yPaint(); });
    // Неверная форма: браузер ставит фокус на первый неверный элемент — это спрятанный исходный; переводим на замену.
    t.addEventListener('focus', () => btn.focus());
    // Сброс формы: значения вернутся после события — перерисовать следом, пометку проверки снять.
    t.form?.addEventListener('reset', () => setTimeout(() => { t._yBad = false; t._yPaint(); }));
  }
  function invalid(t, btn) {
    if (t._yBad && t.validity.valid) t._yBad = false;
    t.getAttribute('aria-invalid') === 'true' || t._yBad ? btn.setAttribute('aria-invalid', 'true') : btn.removeAttribute('aria-invalid');
    btn.setAttribute('aria-required', String(t.required));
    // Подсказку браузера у спрятанного элемента не видно — текст проверки в подсказке замены.
    const tip = t._yBad ? t.validationMessage : btn._yTitle;
    tip ? btn.setAttribute('title', tip) : btn.removeAttribute('title');
  }
  const sig = (t, v) => `${v}\u0001${t.disabled ? 1 : 0}${t.getAttribute('aria-invalid') || ''}`;

  // ── всплывающее: одно открытое за раз ────────────────────────────────────
  let open = null; // { pop, anchor, opts, close } — список, меню, календарь
  let openPopover = null; // { pop, anchor, opts, close } — привязанный y-popover (может содержать select внутри)
  function place(pop, anchor, { width, align } = {}) {
    const r = anchor.getBoundingClientRect();
    // Не шире экрана без полей по 8 px: поле во всю ширину телефона иначе выталкивает список за край.
    // У .y-popover потолок ширины задаёт CSS (--y-popover-max / data-wide, не шире 100vw - 16px).
    if (!pop.classList.contains('y-popover')) pop.style.maxWidth = `${innerWidth - 16}px`;
    if (width === 'anchor') pop.style.minWidth = `${Math.min(r.width, innerWidth - 16)}px`;
    pop.style.left = '0px'; pop.style.top = '0px';
    const pr = pop.getBoundingClientRect();
    const vw = innerWidth; const vh = innerHeight;
    let top = r.bottom + 4; if (top + pr.height > vh - 8 && r.top - pr.height - 4 > 8) top = r.top - pr.height - 4;
    let left = align === 'end' ? r.right - pr.width : r.left;
    if (left + pr.width > vw - 8) left = vw - 8 - pr.width;
    if (left < 8) left = 8;
    pop.style.top = `${Math.round(top)}px`; pop.style.left = `${Math.round(left)}px`;
  }
  function showPop(pop, anchor, onClose, opts = {}) {
    closePop();
    // Без kit.css («только тема», «выключен») меню всё равно всплывает у кнопки, а не в конце страницы.
    if (!on()) { pop.style.position = 'fixed'; pop.style.zIndex = 'var(--y-z-dropdown, 1000)'; pop.style.background = 'var(--y-color-bg-overlay, Canvas)'; }
    (anchor.closest('dialog[open]') || document.body).appendChild(pop);
    place(pop, anchor, opts);
    anchor.setAttribute('aria-expanded', 'true');
    open = { pop, anchor, opts, close: () => { pop.remove(); anchor.setAttribute('aria-expanded', 'false'); onClose && onClose(); } };
  }
  function closePop() { if (open) { const o = open; open = null; o.close(); } }
  function closeAnchored() { if (openPopover) { const o = openPopover; openPopover = null; o.close(); } }
  Y.closePopups = () => { closePop(); closeAnchored(); };
  // Привязанный y-popover: к элементу-якорю (селектор, элемент .y-popover или <template>).
  Y.popover = (target, anchor, opts = {}) => {
    const src = typeof target === 'string' ? $(target) : target;
    if (!src || !anchor) return null;
    const same = openPopover && openPopover.anchor === anchor && openPopover.src === src;
    closePop(); closeAnchored();
    if (same) return null;
    const isTpl = src.tagName === 'TEMPLATE';
    let pop; let marker = null;
    if (isTpl) {
      pop = el('div', `y-popover${src.className ? ` ${src.className}` : ''}`);
      if (src.hasAttribute('data-wide')) pop.setAttribute('data-wide', '');
      if (src.style.cssText) pop.style.cssText = src.style.cssText;
      pop.appendChild(src.content.cloneNode(true));
    } else {
      pop = src;
      if (pop.parentNode) { marker = document.createComment('y-pop'); pop.parentNode.insertBefore(marker, pop); }
      pop.hidden = false;
    }
    if (!pop.hasAttribute('role')) pop.setAttribute('role', 'dialog');
    const popOpts = { width: opts.width, align: opts.align || pop.dataset.align || anchor.dataset.yAlign || anchor.dataset.align };
    if (!on()) { pop.style.position = 'fixed'; pop.style.zIndex = 'var(--y-z-dropdown, 1000)'; pop.style.background = 'var(--y-color-bg-dialog, var(--y-color-bg-canvas, Canvas))'; }
    (anchor.closest('dialog[open]') || document.body).appendChild(pop);
    place(pop, anchor, popOpts);
    anchor.setAttribute('aria-expanded', 'true');
    if (pop.id) anchor.setAttribute('aria-controls', pop.id);
    const close = () => {
      closePop();
      if (isTpl) pop.remove();
      else { pop.hidden = true; if (marker && marker.parentNode) { marker.parentNode.insertBefore(pop, marker); marker.remove(); } }
      anchor.setAttribute('aria-expanded', 'false');
      opts.onClose && opts.onClose();
    };
    openPopover = { pop, anchor, src, opts: popOpts, close };
    return { pop, close: closeAnchored };
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-y-popover]'); if (!b) return;
    Y.popover(b.dataset.yPopover, b);
  });
  document.addEventListener('pointerdown', (e) => {
    if (open && !open.pop.contains(e.target) && (!open.anchor.contains(e.target) || (open.pop.applyOutside && e.target.tagName === 'INPUT'))) {
      if (open.pop.applyOutside) open.pop.applyOutside();
      else closePop();
    }
    if (openPopover && !openPopover.pop.contains(e.target) && !openPopover.anchor.contains(e.target) && !(open && open.pop.contains(e.target))) closeAnchored();
  }, true);
  // Высоту рамки экрана меняет хозяин (авто-высота, окно Ин-108): при той же ширине список не закрываем, а ставим заново.
  let lastW = innerWidth;
  addEventListener('resize', () => {
    if (innerWidth !== lastW) { lastW = innerWidth; closePop(); closeAnchored(); return; }
    if (open) place(open.pop, open.anchor, open.opts);
    if (openPopover) place(openPopover.pop, openPopover.anchor, openPopover.opts);
  });
  document.addEventListener('scroll', (e) => {
    if (open && !open.pop.contains(e.target)) place(open.pop, open.anchor, open.opts);
    if (openPopover && !openPopover.pop.contains(e.target)) place(openPopover.pop, openPopover.anchor, openPopover.opts);
  }, true);
  // preventDefault: Escape в списке внутри <dialog> закрывает только список, а не диалог (закрытие — действие по умолчанию).
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (e.target.closest?.('.y-datetime') && !open) return;
    if (open) { const a = open.anchor; closePop(); a.focus({ preventScroll: true }); e.preventDefault(); e.stopPropagation(); }
    else if (openPopover) { const a = openPopover.anchor; closeAnchored(); a.focus({ preventScroll: true }); e.preventDefault(); e.stopPropagation(); }
  }, true);

  // ── список вариантов с клавиатурой ───────────────────────────────────────
  function listbox({ items, selected, multiple, search, onPick, onSearch, asyncSearch = false, role = 'listbox', raw = false }) {
    const box = el('div', `y-listbox${multiple ? ' y-listbox--multi' : ''}`); box.setAttribute('role', role);
    if (multiple) box.setAttribute('aria-multiselectable', 'true');
    let curItems = items;
    let loading = false;
    let q = '';
    let act = -1;
    let input = null;
    if (search) { input = el('input', 'y-input y-input--sm y-listbox__search'); input.placeholder = 'Поиск'; input.setAttribute('aria-label', 'Поиск'); box.appendChild(input); }
    const list = el('div'); box.appendChild(list);
    const visible = () => (asyncSearch ? curItems : curItems.filter((it) => it.sep || it.group || !q || it.label.toLowerCase().includes(q)));
    function render() {
      list.innerHTML = '';
      if (loading) { list.appendChild(el('div', 'y-listbox__empty', '<span class="y-spinner y-spinner--sm" aria-hidden="true"></span><span>Поиск…</span>')); return; }
      const vis = visible();
      if (!vis.some((i) => !i.sep && !i.group)) { list.appendChild(el('div', 'y-listbox__empty', 'Ничего не найдено')); return; }
      vis.forEach((it) => {
        if (it.sep) { list.appendChild(el('div', 'y-listbox__sep')); return; }
        if (it.group) { list.appendChild(el('div', 'y-listbox__group', esc(it.group))); return; }
        const o = el('div', `y-option${it.danger ? ' y-option--danger' : ''}`, `${it.icon || ''}<span class="y-ellipsis">${esc(raw ? it.label : cap(it.label))}</span>${it.hint ? `<span class="y-option__hint">${esc(it.hint)}</span>` : ''}`);
        o.setAttribute('role', role === 'menu' ? 'menuitem' : 'option');
        if (role !== 'menu') o.setAttribute('aria-selected', String(selected.includes(it.value)));
        if (it.disabled) o.setAttribute('aria-disabled', 'true');
        o.dataset.value = it.value;
        o.addEventListener('click', () => { if (!it.disabled) onPick(it, o); });
        list.appendChild(o);
      });
      // Подсветка строки — только у выбранного (одиночный выбор) или после стрелок: иначе первая строка выглядит
      // выбранной (07.12.2026). Стрелка вниз из «ничего» — к первой строке.
      if (act >= 0) setAct(act);
      else if (!multiple) { const i = opts().findIndex((o) => o.getAttribute('aria-selected') === 'true'); if (i >= 0) setAct(i); }
    }
    const opts = () => [...list.querySelectorAll('.y-option:not([aria-disabled])')];
    function setAct(i) {
      const os = opts(); if (!os.length) return;
      act = (i + os.length) % os.length;
      os.forEach((o, k) => (k === act ? o.setAttribute('data-active', '') : o.removeAttribute('data-active')));
      os[act].scrollIntoView({ block: 'nearest' });
    }
    function key(e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setAct(act < 0 ? 0 : act + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setAct(act < 0 ? -1 : act - 1); }
      else if (e.key === 'Enter') { e.preventDefault(); opts()[act]?.click(); }
      else if (e.key === 'Home') { e.preventDefault(); setAct(0); }
      else if (e.key === 'End') { e.preventDefault(); setAct(-1); }
    }
    box.addEventListener('keydown', key);
    if (input) input.addEventListener('input', () => {
      if (onSearch) { act = -1; onSearch(input.value.trim()); }
      else { q = input.value.trim().toLowerCase(); act = 0; render(); }
    });
    const si = curItems.findIndex((it) => selected.includes(it.value));
    render();
    if (si >= 0) { const os = opts(); const k = os.findIndex((o) => o.dataset.value === curItems[si].value); if (k >= 0) setAct(k); }
    box.focusFirst = () => (input || box).focus({ preventScroll: true });
    box.tabIndex = -1;
    box.rerender = render;
    box.setSelected = (s) => { selected = s; render(); };
    box.setItems = (next) => { curItems = next; loading = false; act = -1; render(); };
    box.setLoading = (v) => { loading = !!v; render(); };
    return box;
  }

  // ── select.y-select → свой список ────────────────────────────────────────
  function upgradeSelect(sel) {
    if (sel.dataset.yUp) return; sel.dataset.yUp = '1';
    const multiple = sel.multiple;
    const isTrigger = sel.hasAttribute('data-trigger') || sel.classList.contains('y-select--trigger');
    const btn = el('button', `${sel.className}${multiple ? ' y-select--multi' : ''}${isTrigger && !sel.classList.contains('y-select--trigger') ? ' y-select--trigger' : ''}`.trim());
    btn.setAttribute('aria-haspopup', 'listbox');
    if (sel.style.cssText) btn.style.cssText = sel.style.cssText;
    native(sel, btn);
    const items = () => {
      const out = [];
      for (const n of sel.children) {
        if (n.tagName === 'OPTGROUP') { out.push({ group: n.label }); for (const o of n.children) out.push(it(o)); }
        else if (n.tagName === 'HR') out.push({ sep: true });
        else if (n.tagName === 'OPTION' && !(n.value === '' && n.hidden)) out.push(it(n));
      }
      return out;
    };
    const it = (o) => ({ value: o.value, label: o.textContent, disabled: o.disabled, hint: o.dataset.hint, href: o.dataset.href });
    const chosen = () => [...sel.selectedOptions].map((o) => o.value);
    const ensureOpt = (item) => {
      let o = [...sel.options].find((x) => x.value === item.value);
      if (!o) {
        o = document.createElement('option');
        o.value = item.value; o.textContent = item.label;
        if (item.href !== undefined) o.dataset.href = item.href;
        sel.appendChild(o);
      }
      return o;
    };
    function paint() {
      btn.disabled = sel.disabled; invalid(sel, btn);
      if (isTrigger) {
        const iconName = sel.dataset.icon || '';
        const text = sel.dataset.trigger || (!iconName ? (sel.dataset.placeholder || 'Выбрать') : '');
        if (iconName && !text) btn.setAttribute('data-icon-only', ''); else btn.removeAttribute('data-icon-only');
        btn.innerHTML = `${iconName ? `<svg class="y-icon y-icon--sm"><use href="#i-${esc(iconName)}"/></svg>` : ''}${text ? `<span class="y-select__value">${esc(text)}</span>` : ''}`;
        return;
      }
      const sv = [...sel.selectedOptions].filter((o) => o.value !== '' || o.textContent.trim());
      // Компактно (data-compact, фильтры): одна строка — значение или «Подпись: N»; иначе — теги.
      if (multiple && 'compact' in sel.dataset) {
        btn.innerHTML = sv.length ? `<span class="y-select__value">${esc(sv.length > 1 ? `${sel.dataset.placeholder || 'Выбрано'}: ${sv.length}` : cap(sv[0].textContent))}</span>` : `<span class="y-select__value" data-placeholder>${esc(sel.dataset.placeholder || 'Выберите')}</span>`;
      } else if (multiple) {
        // У каждого значения — крестик «убрать» (владелец 09.12.2026): не искать его в списке. Внутри кнопки — span, не button.
        btn.innerHTML = sv.length ? sv.map((o, i) => {
          const isLink = o.dataset.href !== undefined || sel.hasAttribute('data-link');
          const lbl = cap(o.textContent);
          return `<span class="y-tag${isLink ? ' y-tag--link' : ''}" data-c="${(i % 8) + 1}"${isLink ? ` data-v="${esc(o.value)}" data-href="${esc(o.dataset.href || '')}"` : ''}><span class="y-tag__label">${esc(lbl)}</span>${sel.disabled ? '' : `<span class="y-tag__x" role="button" aria-label="Убрать: ${esc(lbl)}" data-v="${esc(o.value)}">×</span>`}</span>`;
        }).join('') : `<span class="y-select__value" data-placeholder>${esc(sel.dataset.placeholder || 'Выберите')}</span>`;
      } else {
        const o = sv[0];
        const ph = !o || (o.value === '' && sel.dataset.placeholder);
        btn.innerHTML = `<span class="y-select__value"${ph ? ' data-placeholder' : ''}>${esc(ph ? sel.dataset.placeholder || o?.textContent || 'Выберите' : cap(o.textContent))}</span>`;
      }
    }
    sel._yPaint = paint;
    paint();
    sel._ySync = () => { const s = sig(sel, chosen().join('\u0001')); if (s !== sel._ySig) { sel._ySig = s; paint(); } };
    sel._ySync();
    sel.addEventListener('change', paint);
    new MutationObserver(paint).observe(sel, { childList: true, subtree: true, attributes: true });
    function toggle() {
      if (open && open.anchor === btn) { closePop(); return; }
      const all = items();
      const asyncSearch = sel.hasAttribute('data-search-async');
      const sm = sel.dataset.search;
      const search = asyncSearch || sm === 'always' || sm === '' || sm === 'true' || (sm !== 'false' && (multiple || all.filter((x) => !x.sep && !x.group).length > 7));
      const popOpts = { width: isTrigger ? undefined : 'anchor', align: sel.dataset.align };
      let timer = 0; let reqId = 0; let alive = true;
      const delay = Math.max(0, Number(sel.dataset.searchDelay ?? 150));
      let box = null;
      const runSearch = (query) => {
        clearTimeout(timer);
        const id = ++reqId;
        box.setLoading(true);
        const go = () => {
          if (!alive || id !== reqId) return;
          sel.dispatchEvent(new CustomEvent('y-search', {
            bubbles: true,
            detail: {
              query,
              setOptions: (list) => {
                if (!alive || id !== reqId) return;
                const norm = (Array.isArray(list) ? list : []).map((x) => (typeof x === 'string'
                  ? { value: x, label: x }
                  : { value: String(x.value ?? ''), label: String(x.label ?? x.value ?? ''), disabled: !!x.disabled, hint: x.hint, group: x.group, sep: x.sep, href: x.href }));
                box.setItems(norm);
                place(box, btn, popOpts);
              },
            },
          }));
        };
        delay ? (timer = setTimeout(go, delay)) : go();
      };
      box = listbox({
        items: all, selected: chosen(), multiple, search, asyncSearch, onSearch: asyncSearch ? runSearch : null,
        onPick: (item) => {
          const o = ensureOpt(item);
          if (multiple) { o.selected = !o.selected; fire(sel, 'input'); fire(sel, 'change'); box.setSelected(chosen()); place(box, btn, popOpts); }
          else { setVal(sel, item.value); fire(sel, 'input'); fire(sel, 'change'); closePop(); btn.focus({ preventScroll: true }); }
        },
      });
      showPop(box, btn, () => { alive = false; clearTimeout(timer); }, popOpts);
      if (asyncSearch && !all.length) runSearch('');
      box.focusFirst();
    }
    btn.addEventListener('click', (e) => {
      const x = e.target.closest?.('.y-tag__x');
      if (x && multiple) {
        e.preventDefault(); e.stopPropagation();
        const o = [...sel.options].find((y) => y.value === x.dataset.v);
        if (o) { o.selected = false; fire(sel, 'input'); fire(sel, 'change'); if (open && open.anchor === btn) closePop(); }
        return;
      }
      const lnk = e.target.closest?.('.y-tag--link');
      if (lnk && multiple) {
        e.preventDefault(); e.stopPropagation();
        const label = lnk.querySelector('.y-tag__label')?.textContent.trim() || lnk.textContent.trim();
        sel.dispatchEvent(new CustomEvent('y-open', { bubbles: true, cancelable: true, detail: { value: lnk.dataset.v ?? label, href: lnk.dataset.href || '', label } }));
        return;
      }
      toggle();
    });
    btn.addEventListener('keydown', (e) => {
      if (['ArrowDown', 'ArrowUp'].includes(e.key) && !(open && open.anchor === btn)) { e.preventDefault(); toggle(); return; }
      // Backspace/Delete — убрать последнее выбранное значение (крестик мышью не доступен с клавиатуры).
      if (multiple && !sel.disabled && (e.key === 'Backspace' || e.key === 'Delete') && !(open && open.anchor === btn)) {
        const v = [...sel.selectedOptions].pop();
        if (v) { e.preventDefault(); v.selected = false; fire(sel, 'input'); fire(sel, 'change'); }
      }
    });
  }

  // ── дата и время ─────────────────────────────────────────────────────────
  // Календарь (07.12.2026): ввод даты руками «дд.мм.гггг», переход по годам и месяцам — по заголовку
  // (дни → годы → месяцы → дни), стрелки ‹ › — месяц, в выборе года — 12 лет, в выборе месяца — год.
  const parseRu = (s) => { const m = /^\s*(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})\s*$/.exec(s || ''); if (!m) return null; const d = new Date(+m[3], +m[2] - 1, +m[1]); return d.getDate() === +m[1] && d.getMonth() === +m[2] - 1 ? d : null; };
  // Date превращает годы 00–99 в 1900–1999. Не подменяем введённый год.
  function recordDay(raw) {
    const d = parseRu(raw);
    return d && d.getFullYear() === Number(raw.trim().slice(-4)) ? d : null;
  }
  function clockValue(raw) {
    const m = /^(\d{1,2}):([0-5]\d)$/.exec(raw.trim());
    return m && +m[1] < 24 ? m[1].padStart(2, '0') + ':' + m[2] : null;
  }
  function clockKeys(input) {
    function part() {
      const match = /(\d{1,2}):(\d{2})$/.exec(input.value);
      if (!match || input.selectionStart < match.index || !clockValue(match[0])) return;
      const minutes = input.selectionStart > match.index + match[1].length;
      const start = minutes ? input.value.length - 2 : match.index;
      return [start, minutes ? input.value.length : start + match[1].length, minutes ? 60 : 24];
    }
    input.addEventListener('click', () => {
      const seg = part();
      if (seg && input.selectionStart === input.selectionEnd) input.setSelectionRange(seg[0], seg[1]);
    });
    input.addEventListener('keydown', e => {
      if (input.readOnly || !['ArrowUp','ArrowDown'].includes(e.key)) return;
      const seg = part();
      if (!seg) return;
      e.preventDefault();
      const [a,b,n] = seg;
      const next = (+input.value.slice(a,b) + (e.key === 'ArrowUp' ? 1 : -1) + n) % n;
      input.setRangeText(String(next).padStart(2,'0'), a,b,'select');
      fire(input,'input');
    });
  }
  // Сутки целиком (data-record-date="day"): значение исходного поля с меткой в миллисекундах. У введённого времени
  // секунд нет, поэтому «10.01.2031» и «10.01.2031 00:00» — разные значения, и React видит оба. Полю нужен step="any".
  const WHOLE_DAY = 'T00:00:00.001';
  function calendar({ value, min, max, onPick, withTime, time, recordError, dayOnly }) {
    const wrap = el('div', 'y-calendar');
    let view = value ? new Date(value.getFullYear(), value.getMonth(), 1) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    let mode = 'days';
    let t = time || (dayOnly ? '' : '12:00');
    let dateText = value ? ruD(value) : '';
    let changed = false;
    function apply() {
      const d = recordError ? recordDay(dateText) : parseRu(dateText);
      const clock = dayOnly && !t.trim() ? '' : clockValue(recordError && !t.trim() ? time || '12:00' : t);
      const valid = d && (!min || isoD(d) >= min) && (!max || isoD(d) <= max);
      const dateBox = wrap.querySelector('.y-calendar__type input');
      const timeBox = wrap.querySelector('.y-calendar__time');
      dateBox.setAttribute('aria-invalid', String(!valid));
      timeBox.setAttribute('aria-invalid', String(clock === null));
      if (!valid || clock === null) {
        recordError?.(!valid ? 'date' : 'time');
        (!valid ? dateBox : timeBox).focus();
        return;
      }
      onPick(d, clock);
    }
    wrap.applyOutside = () => changed ? apply() : closePop();
    let focusDay = value || new Date();
    function render() {
      const y = view.getFullYear(); const m = view.getMonth();
      const y0 = y - (y % 12);
      const title = mode === 'days' ? `${MONTHS[m]} ${y}` : mode === 'months' ? `${y}` : `${y0} — ${y0 + 11}`;
      const navLabel = mode === 'days' ? ['Предыдущий месяц', 'Следующий месяц'] : mode === 'months' ? ['Предыдущий год', 'Следующий год'] : ['Раньше', 'Позже'];
      let h = `<div class="y-calendar__type"><input class="y-input y-input--sm" type="text" inputmode="numeric" placeholder="дд.мм.гггг" aria-label="Дата: ввести руками" value="${esc(dateText)}">${withTime ? `<input class="y-input y-input--sm y-calendar__time" type="text" placeholder="чч:мм" value="${esc(t)}" aria-label="Время">` : ''}</div>
        <div class="y-calendar__head"><button type="button" class="y-btn y-btn--ghost y-btn--icon y-btn--sm" data-nav="-1" aria-label="${navLabel[0]}">‹</button>
        <button type="button" class="y-calendar__title" data-up aria-label="${mode === 'days' ? 'Выбрать год и месяц' : mode === 'years' ? 'Год' : 'Выбрать год'}">${title}</button>
        <button type="button" class="y-btn y-btn--ghost y-btn--icon y-btn--sm" data-nav="1" aria-label="${navLabel[1]}">›</button></div>`;
      if (mode === 'years') {
        h += '<div class="y-calendar__cells">';
        for (let i = 0; i < 12; i++) { const yy = y0 + i; h += `<button type="button" class="y-calendar__cell" data-y="${yy}"${value && yy === value.getFullYear() ? ' aria-selected="true"' : ''}${yy === new Date().getFullYear() ? ' data-today' : ''}>${yy}</button>`; }
        h += '</div>';
      } else if (mode === 'months') {
        h += '<div class="y-calendar__cells">';
        MONTHS.forEach((name, i) => { h += `<button type="button" class="y-calendar__cell" data-m="${i}"${value && i === value.getMonth() && y === value.getFullYear() ? ' aria-selected="true"' : ''}${i === new Date().getMonth() && y === new Date().getFullYear() ? ' data-today' : ''}>${name.slice(0, 3)}</button>`; });
        h += '</div>';
      } else {
        const first = (new Date(y, m, 1).getDay() + 6) % 7;
        const start = new Date(y, m, 1 - first);
        const today = isoD(new Date());
        h += `<div class="y-calendar__grid" role="grid">${WD.map((w) => `<div class="y-calendar__wd">${w}</div>`).join('')}`;
        for (let i = 0; i < 42; i++) {
          const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
          const s = isoD(d);
          const dis = (min && s < min) || (max && s > max);
          h += `<button type="button" class="y-calendar__day" data-d="${s}"${d.getMonth() !== m ? ' data-out' : ''}${d.getDay() % 6 === 0 ? ' data-weekend' : ''}${s === today ? ' data-today' : ''}${value && s === isoD(value) ? ' aria-selected="true"' : ''}${dis ? ' disabled' : ''} tabindex="${s === isoD(focusDay) ? 0 : -1}">${d.getDate()}</button>`;
        }
        h += '</div>';
      }
      h += `<div class="y-calendar__foot"><span class="y-spacer"></span><button type="button" class="y-btn y-btn--ghost y-btn--sm" data-today>Сегодня</button>${value ? '<button type="button" class="y-btn y-btn--ghost y-btn--sm" data-clear>Очистить</button>' : ''}${withTime ? '<button type="button" class="y-btn y-btn--primary y-btn--sm" data-apply>Применить</button>' : ''}</div>`;
      wrap.innerHTML = h;
      const ti = wrap.querySelector('.y-calendar__time');
      const typed = wrap.querySelector('.y-calendar__type input');
      if (ti) {
        clockKeys(ti);
        ti.addEventListener('input', () => { changed = true; t = ti.value; ti.removeAttribute('aria-invalid'); });
        typed.addEventListener('input', () => { changed = true; dateText = typed.value; typed.removeAttribute('aria-invalid'); });
        for (const box of [ti,typed]) box.addEventListener('keydown', e => {
          if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); apply(); }
        });
        return;
      }
      const takeTyped = () => { const d = parseRu(typed.value); if (d) { onPick(d, t); return true; } if (typed.value.trim()) typed.setAttribute('aria-invalid', 'true'); return false; };
      typed.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); takeTyped(); } });
      typed.addEventListener('input', () => { typed.removeAttribute('aria-invalid'); const d = parseRu(typed.value); if (d) { view = new Date(d.getFullYear(), d.getMonth(), 1); focusDay = d; } });
    }
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.nav) {
        const n = Number(b.dataset.nav);
        view = mode === 'days' ? new Date(view.getFullYear(), view.getMonth() + n, 1) : new Date(view.getFullYear() + n * (mode === 'years' ? 12 : 1), view.getMonth(), 1);
        render(); return;
      }
      if (b.hasAttribute('data-up')) { mode = mode === 'days' ? 'years' : mode === 'months' ? 'years' : 'years'; render(); return; }
      if (b.dataset.y) { view = new Date(Number(b.dataset.y), view.getMonth(), 1); mode = 'months'; render(); return; }
      if (b.dataset.m) { view = new Date(view.getFullYear(), Number(b.dataset.m), 1); mode = 'days'; render(); wrap.focusFirst(); return; }
      if (b.hasAttribute('data-apply')) { apply(); return; }
      if (withTime && (b.dataset.d || b.hasAttribute('data-today'))) {
        value = focusDay = b.dataset.d ? parseD(b.dataset.d) : new Date();
        dateText = ruD(value);
        changed = true;
        view = new Date(value.getFullYear(), value.getMonth(), 1);
        mode = 'days'; render(); wrap.focusFirst(); return;
      }
      if (b.hasAttribute('data-today')) { onPick(new Date(), t); return; }
      if (b.hasAttribute('data-clear')) { onPick(null); return; }
      if (b.dataset.d) onPick(parseD(b.dataset.d), t);
    });
    wrap.addEventListener('keydown', (e) => {
      const b = e.target.closest('.y-calendar__day'); if (!b) return;
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      if (!step) return;
      e.preventDefault();
      const d = parseD(b.dataset.d); focusDay = new Date(d.getFullYear(), d.getMonth(), d.getDate() + step);
      if (focusDay.getMonth() !== view.getMonth()) view = new Date(focusDay.getFullYear(), focusDay.getMonth(), 1);
      render(); wrap.querySelector(`[data-d="${isoD(focusDay)}"]`)?.focus({ preventScroll: true });
    });
    render();
    wrap.focusFirst = () => (wrap.querySelector('.y-calendar__grid [tabindex="0"]') || wrap.querySelector('.y-calendar__type input') || wrap).focus({ preventScroll: true });
    return wrap;
  }
  function timelist({ value, step, onPick }) {
    const box = el('div', 'y-timelist');
    const st = Math.max(5, Math.round((Number(step) || 1800) / 60));
    for (let m = 0; m < 24 * 60; m += st) {
      const v = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
      const b = el('button', '', v); b.type = 'button';
      if (v === value) b.setAttribute('aria-selected', 'true');
      b.addEventListener('click', () => onPick(v));
      box.appendChild(b);
    }
    box.focusFirst = () => { const s = box.querySelector('[aria-selected]') || box.querySelector(`button:nth-child(${Math.round(9 * 60 / st) + 1})`); s?.scrollIntoView({ block: 'center' }); (s || box.firstChild).focus({ preventScroll: true }); };
    return box;
  }
  function upgradeDateTime(inp) {
    const group = el('div', 'y-datetime');
    native(inp, group);
    group.setAttribute('role','group');
    group.removeAttribute('aria-expanded');
    const text = el('input', 'y-input' + (inp.classList.contains('y-input--sm') ? ' y-input--sm' : ''));
    text.placeholder = inp.placeholder || 'дд.мм.гггг чч:мм';
    text.autocomplete = 'off';
    text.setAttribute('aria-label', group.getAttribute('aria-label') || 'Дата и время');
    if (group.hasAttribute('aria-labelledby')) text.setAttribute('aria-labelledby', group.getAttribute('aria-labelledby'));
    const btn = el('button', 'y-date');
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Открыть календарь');
    btn.setAttribute('aria-haspopup','dialog');
    group.append(text,btn);
    // В карточке запись отправляет React, без нативного submit. Видимый
    // редактор хранит ошибку до исправления или явной отмены ввода.
    const record = inp.hasAttribute('data-record-date');
    // Фильтр: дата без времени — сутки целиком, время не подставляется.
    const dayOnly = inp.dataset.recordDate === 'day';
    const whole = () => dayOnly && inp.value.endsWith(WHOLE_DAY);
    const clockNow = () => (whole() ? '' : inp.value.slice(11,16));
    const hint = record ? el('span', 'err') : null;
    if (hint) {
      hint.hidden = true;
      hint.id = group.id + '__error';
      hint.setAttribute('role','alert');
      text.setAttribute('aria-describedby', hint.id);
      group.after(hint);
    }
    function error(kind) {
      if (kind) text.setAttribute('aria-invalid','true');
      else text.removeAttribute('aria-invalid');
      if (!hint) return;
      const message = kind === 'date' ? 'Введите существующую дату в формате ДД.ММ.ГГГГ'
        : kind === 'time' ? 'Введите время в формате ЧЧ:ММ от 00:00 до 23:59'
        : kind === 'range' ? 'Дата и время вне допустимого диапазона' : '';
      text.setCustomValidity(message);
      hint.textContent = message;
      hint.hidden = !message;
    }
    group.focus = opts => text.focus(opts);
    const display = () => inp.value ? (ruD(parseD(inp.value)) + ' ' + clockNow()).trim() : '';
    function paint() {
      error();
      text.value = display();
      btn.disabled = inp.disabled || inp.readOnly;
      text.disabled = inp.disabled;
      text.readOnly = inp.readOnly;
      invalid(inp,text);
      inp._ySig = sig(inp,inp.value) + inp.readOnly;
    }
    inp._yPaint = paint;
    inp._ySync = () => { if (sig(inp,inp.value) + inp.readOnly !== inp._ySig) paint(); };
    inp.addEventListener('change',paint);
    inp.addEventListener('input',paint);
    paint();
    function commit(v) {
      if (inp.disabled || inp.readOnly) return false;
      if (v) {
        const probe = inp.cloneNode(false);
        probe.value = v;
        if (!probe.value || probe.validity.rangeUnderflow || probe.validity.rangeOverflow) return false;
      }
      if (v !== (whole() ? inp.value : inp.value.slice(0,16))) {
        setVal(inp,v);
        fire(inp,'input'); fire(inp,'change');
      } else paint();
      return true;
    }
    function accept() {
      if (text.value === display()) { paint(); return; }
      const pair = text.value.trim().split(/\s+/);
      const d = record ? recordDay(pair[0]) : parseRu(pair[0]);
      const day = dayOnly && pair.length === 1;
      const t = record && pair.length === 1 ? inp.value.slice(11,16) || '12:00' : clockValue(pair[1] || '');
      if (!text.value.trim()) commit('');
      else if (!d) error('date');
      else if (day) { if (!commit(isoD(d)+WHOLE_DAY)) error('range'); }
      else if (!t || pair.length > 2) error('time');
      else if (!commit(isoD(d)+'T'+t)) error('range');
    }
    clockKeys(text);
    text.addEventListener('blur',accept);
    text.addEventListener('input', () => error());
    text.addEventListener('keydown', e => {
      if (e.key !== 'Escape' && e.key !== 'Enter') return;
      e.stopPropagation(); e.preventDefault();
      if (e.key === 'Escape') paint(); else accept();
    });
    btn.addEventListener('click', () => {
      if (open?.anchor === group) { open.pop.applyOutside(); return; }
      const pop = el('div','y-listbox');
      pop.style.padding = '0'; pop.style.maxHeight = 'none';
      const inner = calendar({
        value: parseD(inp.value), min: inp.min.slice(0,10), max: inp.max.slice(0,10),
        withTime: true, time: clockNow(), dayOnly,
        recordError: record ? error : undefined,
        onPick(d,t) {
          if (!commit(d ? isoD(d)+(t ? 'T'+t : WHOLE_DAY) : '')) {
            inner.querySelector('.y-calendar__time').setAttribute('aria-invalid','true');
            return;
          }
          closePop(); text.focus({preventScroll:true});
        }
      });
      pop.append(inner);
      pop.applyOutside = inner.applyOutside;
      btn.setAttribute('aria-expanded','true');
      showPop(pop,group, () => {
        btn.setAttribute('aria-expanded','false');
        if (record && text.value === display()) error();
      });
      inner.focusFirst();
    });
  }
  function upgradeDate(inp) {
    if (inp.dataset.yUp) return; inp.dataset.yUp = '1';
    const kind = inp.type;
    if (kind === 'datetime-local') return upgradeDateTime(inp);
    const btn = el('button', `y-input y-date${kind === 'time' ? ' y-date--time' : ''}${inp.classList.contains('y-input--sm') ? ' y-input--sm' : ''}`);
    btn.setAttribute('aria-haspopup', 'dialog');
    native(inp, btn);
    const text = () => {
      const v = inp.value;
      if (!v) return `<span class="y-select__value" data-placeholder>${esc(inp.placeholder || (kind === 'time' ? 'чч:мм' : 'дд.мм.гггг'))}</span>`;
      if (kind === 'time') return `<span class="y-select__value">${v.slice(0, 5)}</span>`;
      const d = parseD(v);
      return `<span class="y-select__value">${d ? ruD(d) : esc(v)}</span>`;
    };
    const paint = () => { btn.innerHTML = text(); btn.disabled = inp.disabled; invalid(inp, btn); };
    inp._yPaint = paint;
    paint();
    inp._ySync = () => { const s = sig(inp, inp.value); if (s !== inp._ySig) { inp._ySig = s; paint(); } };
    inp._ySync(); inp.addEventListener('change', paint); inp.addEventListener('input', paint);
    btn.addEventListener('click', () => {
      if (open && open.anchor === btn) { closePop(); return; }
      const pop = el('div', 'y-listbox'); pop.style.padding = '0'; pop.style.maxHeight = 'none';
      const set = (v) => { setVal(inp, v); fire(inp, 'input'); fire(inp, 'change'); closePop(); btn.focus({ preventScroll: true }); };
      const inner = kind === 'time'
        ? timelist({ value: inp.value.slice(0, 5), step: inp.step, onPick: set })
        : calendar({ value: parseD(inp.value), min: inp.min?.slice(0, 10), max: inp.max?.slice(0, 10), withTime: false,
          onPick: d => set(d ? isoD(d) : '') });
      pop.appendChild(inner);
      showPop(pop, btn);
      inner.focusFirst();
    });
  }

  // ── цвет: input.y-input[type=color] → кружок с цветом, палитра кита и свой цвет ─────────
  const hex6 = (c) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(c || '').trim()); if (m) return `#${m[1].toLowerCase()}`;
    const r = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(String(c || '')); return r ? `#${[r[1], r[2], r[3]].map((x) => pad16(+x)).join('')}` : null;
  };
  const pad16 = (n) => n.toString(16).padStart(2, '0');
  // Цвета палитры кита (--y-color-data-1…8) в текущей теме — как готовые #rrggbb.
  function palette() {
    const probe = el('span'); probe.style.display = 'none'; document.body.appendChild(probe);
    const out = [];
    for (let i = 1; i <= 8; i++) { probe.style.color = `var(--y-color-data-${i})`; const h = hex6(getComputedStyle(probe).color); if (h && !out.includes(h)) out.push(h); }
    probe.remove();
    return out;
  }
  function upgradeColor(inp) {
    if (inp.dataset.yUp) return; inp.dataset.yUp = '1';
    const btn = el('button', `y-input y-color${inp.classList.contains('y-input--sm') ? ' y-input--sm' : ''}`);
    btn.type = 'button'; btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-expanded', 'false');
    for (const a of ['aria-label', 'title']) if (inp.hasAttribute(a)) btn.setAttribute(a, inp.getAttribute(a));
    if (!btn.hasAttribute('aria-label')) btn.setAttribute('aria-label', 'Цвет');
    if (inp.id) {
      btn.id = `${inp.id}__btn`;
      for (const l of [...(inp.labels || [])]) {
        l.removeAttribute('for');
        if (!l.id) {
          let lid = `${inp.id}__lbl`;
          if (document.getElementById(lid)) lid = `${lid}_${Math.random().toString(36).slice(2, 6)}`;
          l.id = lid;
        }
        if (!btn.hasAttribute('aria-labelledby')) btn.setAttribute('aria-labelledby', l.id);
        l.addEventListener('click', (e) => { if (btn.contains(e.target)) return; e.preventDefault(); btn.focus(); });
      }
    }
    inp.hidden = true; inp.tabIndex = -1; inp.after(btn); inp._yBtn = btn;
    // Цвет — через CSSOM (style.background), а не атрибут style: строгая CSP страницы его не пропустит.
    const dotOf = (c) => { const i = el('i', 'y-color__dot'); i.style.background = hex6(c) || 'transparent'; return i; };
    const paint = () => { btn.replaceChildren(dotOf(inp.value)); btn.disabled = inp.disabled; };
    paint();
    inp._ySync = () => { const s = sig(inp, inp.value); if (s !== inp._ySig) { inp._ySig = s; paint(); } };
    inp._ySync(); inp.addEventListener('change', paint); inp.addEventListener('input', paint);
    btn.addEventListener('click', () => {
      if (open && open.anchor === btn) { closePop(); return; }
      const set = (v) => { const h = hex6(v); if (!h) return false; setVal(inp, h); fire(inp, 'input'); fire(inp, 'change'); return true; };
      const pop = el('div', 'y-popover y-colorpick');
      pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Выбор цвета');
      const cur = hex6(inp.value);
      const grid = el('div', 'y-colorpick__grid');
      for (const c of palette()) {
        const sw = el('button', `y-colorpick__sw${c === cur ? ' is-on' : ''}`); sw.type = 'button'; sw.dataset.c = c; sw.setAttribute('aria-label', c); sw.style.background = c; grid.appendChild(sw);
      }
      const ownRow = el('label', 'y-colorpick__own'); ownRow.appendChild(dotOf(inp.value));
      const ownIn = el('input', 'y-input y-input--sm'); ownIn.value = cur || ''; ownIn.maxLength = 7; ownIn.spellcheck = false; ownIn.placeholder = '#rrggbb'; ownIn.setAttribute('aria-label', 'Свой цвет, #rrggbb');
      ownRow.appendChild(ownIn);
      pop.append(grid, ownRow);
      const own = pop.querySelector('input'); const dot = pop.querySelector('.y-colorpick__own .y-color__dot');
      pop.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) { set(b.dataset.c); closePop(); btn.focus({ preventScroll: true }); } });
      own.addEventListener('input', () => { const h = hex6(own.value); own.setAttribute('aria-invalid', h ? 'false' : 'true'); if (h) dot.style.background = h; });
      own.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (set(own.value)) { closePop(); btn.focus({ preventScroll: true }); } } });
      own.addEventListener('change', () => { set(own.value); });
      showPop(pop, btn);
      (pop.querySelector('.is-on') || pop.querySelector('[data-c]'))?.focus({ preventScroll: true });
    });
  }

  // ── поиск с подсказками: input.y-input[list] ─────────────────────────────
  function upgradeCombo(inp) {
    if (inp.dataset.yUp) return;
    // Списка подсказок ещё нет (придёт с данными) — заменим, когда добавят <datalist> (scan).
    const dl = document.getElementById(inp.getAttribute('list')); if (!dl) return;
    inp.dataset.yUp = '1';
    inp.removeAttribute('list'); inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-autocomplete', 'list'); inp.setAttribute('aria-expanded', 'false'); inp.autocomplete = 'off';
    const all = () => [...dl.options].map((o) => ({ value: o.value, label: o.label || o.value, hint: o.dataset.hint }));
    let box = null;
    function show() {
      const q = inp.value.trim().toLowerCase();
      const items = all().filter((x) => !q || x.label.toLowerCase().includes(q)).slice(0, 50);
      const b = listbox({ items, selected: [inp.value], search: false, raw: true, onPick: (it) => { setVal(inp, it.value); fire(inp, 'input'); fire(inp, 'change'); closePop(); } });
      // Прежний список закрывается внутри showPop — его onClose не должен обнулить новый.
      showPop(b, inp, () => { if (box === b) box = null; }, { width: 'anchor' });
      box = b;
    }
    inp.addEventListener('input', show);
    inp.addEventListener('focus', show);
    inp.addEventListener('keydown', (e) => { if (box && ['ArrowDown', 'ArrowUp', 'Enter', 'Home', 'End'].includes(e.key)) box.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, bubbles: true })), e.preventDefault(); });
  }

  // ── подсказка ────────────────────────────────────────────────────────────
  let tip = null; let tipT = 0;
  function showTip(t) {
    hideTip();
    if (!on()) return;
    tip = el('div', 'y-tooltip'); tip.setAttribute('role', 'tooltip'); tip.textContent = t.dataset.yTip; document.body.appendChild(tip);
    const r = t.getBoundingClientRect(); const pr = tip.getBoundingClientRect();
    let top = r.top - pr.height - 6; if (top < 4) top = r.bottom + 6;
    tip.style.top = `${top}px`; tip.style.left = `${Math.max(4, Math.min(innerWidth - pr.width - 4, r.left + r.width / 2 - pr.width / 2))}px`;
  }
  function hideTip() { clearTimeout(tipT); tip?.remove(); tip = null; }
  document.addEventListener('pointerover', (e) => { const t = e.target.closest?.('[data-y-tip]'); if (t) { clearTimeout(tipT); tipT = setTimeout(() => showTip(t), 350); } });
  document.addEventListener('pointerout', (e) => { if (e.target.closest?.('[data-y-tip]')) hideTip(); });
  document.addEventListener('focusin', (e) => { const t = e.target.closest?.('[data-y-tip]'); if (t && t.matches(':focus-visible')) showTip(t); });
  document.addEventListener('focusout', hideTip);

  // ── меню действий ───────────────────────────────────────────────────────
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-y-menu]'); if (!b) return;
    if (open && open.anchor === b) { closePop(); return; }
    const tpl = $(b.dataset.yMenu); if (!tpl) return;
    const src = tpl.content ? tpl.content : tpl;
    const items = [...src.children].map((n) => (n.matches('.y-listbox__sep, hr') ? { sep: true } : n.matches('.y-listbox__group') ? { group: n.textContent }
      : { value: n.dataset.value || n.textContent.trim(), label: n.textContent.trim(), hint: n.dataset.hint, danger: n.classList.contains('y-option--danger'), icon: n.querySelector('svg')?.outerHTML || '', disabled: n.hasAttribute('aria-disabled') }));
    // Длинное меню — с поиском, как список выбора (> 7 пунктов, 07.12.2026).
    const box = listbox({ items, selected: [], role: 'menu', search: items.filter((it) => !it.sep && !it.group).length > 7, onPick: (it) => { closePop(); b.focus({ preventScroll: true }); b.dispatchEvent(new CustomEvent('y-menu', { bubbles: true, detail: it.value })); } });
    b.setAttribute('aria-haspopup', 'menu');
    showPop(box, b);
    box.focusFirst();
  });

  // ── вкладки и сегменты с клавиатуры ───────────────────────────────────
  document.addEventListener('keydown', (e) => {
    // Только вкладки кита (.y-tabs): чужие вкладки (свои компоненты приложения) kit.js не трогает (Ин-71).
    const tl = e.target.closest?.('.y-tabs[role="tablist"]'); if (!tl || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const tabs = [...tl.querySelectorAll('[role="tab"]:not([disabled])')]; const i = tabs.indexOf(e.target); if (i < 0) return;
    const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length]; n.focus({ preventScroll: true }); n.click();
  });
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[role="tab"]'); if (!t || t.hasAttribute('data-y-manual')) return;
    const tl = t.closest('.y-tabs[role="tablist"]'); if (!tl) return;
    tl.querySelectorAll('[role="tab"]').forEach((x) => { x.setAttribute('aria-selected', String(x === t)); x.tabIndex = x === t ? 0 : -1; });
    const panel = t.getAttribute('aria-controls');
    if (panel) tl.querySelectorAll('[role="tab"]').forEach((x) => { const p = document.getElementById(x.getAttribute('aria-controls')); if (p) p.hidden = x !== t; });
  });
  document.addEventListener('click', (e) => {
    const s = e.target.closest('.y-segmented__item'); if (!s || s.disabled) return;
    const g = s.closest('.y-segmented'); if (!g || g.hasAttribute('data-y-manual')) return;
    g.querySelectorAll('.y-segmented__item').forEach((x) => x.setAttribute('aria-pressed', String(x === s)));
  });
  document.addEventListener('click', (e) => { const c = e.target.closest('.y-chip'); if (c && c.hasAttribute('aria-pressed') && !c.hasAttribute('data-y-manual')) c.setAttribute('aria-pressed', String(c.getAttribute('aria-pressed') !== 'true')); });

  // ── поиск: крестик ─────────────────────────────────────────────────────
  function upgradeSearch(g) {
    if (g.dataset.yUp) return;
    const inp = g.querySelector('input'); if (!inp) return;
    g.dataset.yUp = '1';
    const end = el('span', 'y-input-group__end'); const x = el('button', 'y-btn y-btn--ghost y-btn--icon y-btn--sm', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Очистить');
    end.appendChild(x); g.appendChild(end);
    const sync = () => (end.hidden = !inp.value); sync();
    inp.addEventListener('input', sync);
    x.addEventListener('click', () => { setVal(inp, ''); fire(inp, 'input'); fire(inp, 'change'); inp.focus({ preventScroll: true }); });
  }

  // ── теги: самостоятельный .y-tag__x и клик по ссылке .y-tag--link ──────
  const tagText = (tag) => {
    const lbl = tag.querySelector('.y-tag__label');
    if (lbl) return lbl.textContent.trim();
    return [...tag.childNodes].filter((n) => !(n.nodeType === 1 && n.classList.contains('y-tag__x'))).map((n) => n.textContent).join('').trim();
  };
  document.addEventListener('click', (e) => {
    const x = e.target.closest?.('.y-tag__x');
    if (x) {
      if (x.closest('button.y-select')) return;
      e.preventDefault(); e.stopPropagation();
      const tag = x.closest('.y-tag'); if (!tag) return;
      const value = x.dataset.v ?? x.dataset.value ?? tag.dataset.value ?? tag.dataset.v ?? tagText(tag);
      const ev = new CustomEvent('y-tag-remove', { bubbles: true, cancelable: true, detail: { value } });
      tag.dispatchEvent(ev);
      if (!ev.defaultPrevented && !tag.hasAttribute('data-y-manual')) tag.remove();
      return;
    }
    const lnk = e.target.closest?.('.y-tag--link');
    if (lnk && !lnk.closest('button.y-select')) {
      const label = tagText(lnk);
      const value = lnk.dataset.value ?? lnk.dataset.v ?? label;
      const href = lnk.dataset.href ?? lnk.getAttribute('href') ?? '';
      const ev = new CustomEvent('y-open', { bubbles: true, cancelable: true, detail: { value, href, label } });
      lnk.dispatchEvent(ev);
      if (ev.defaultPrevented) e.preventDefault();
    }
  });

  // ── раскрывающаяся строка таблицы (.y-table__expand / .y-tr--detail) ───
  function detailRow(btn, tr) {
    const cid = btn.getAttribute('aria-controls');
    if (cid) return document.getElementById(cid);
    const next = tr?.nextElementSibling;
    return next?.classList.contains('y-tr--detail') ? next : null;
  }
  function syncExpand(btn) {
    const tr = btn.closest('tr');
    if (!btn.hasAttribute('aria-expanded')) btn.setAttribute('aria-expanded', 'false');
    const expanded = btn.getAttribute('aria-expanded') === 'true';
    if (tr) tr.classList.toggle('y-tr--open', expanded);
    const det = detailRow(btn, tr);
    if (det) det.hidden = !expanded;
  }
  document.addEventListener('click', (e) => {
    const btn = e.target.closest?.('.y-table__expand');
    if (!btn || btn.hasAttribute('data-y-manual')) return;
    const expanded = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(expanded));
    syncExpand(btn);
    const tr = btn.closest('tr');
    const det = detailRow(btn, tr);
    (tr || btn).dispatchEvent(new CustomEvent('y-expand', { bubbles: true, detail: { expanded, row: tr, detail: det, id: tr?.dataset.id ?? null } }));
  });

  // ── перетаскивание строк списка (.y-sortable) ──────────────────────────
  const sortItems = (list) => [...list.children].filter((x) => !x.classList.contains('y-sortable__drop') && !x.hidden);
  function emitReorder(list, from, to) {
    if (from === to || from < 0 || to < 0) return;
    let order = sortItems(list).map((x, i) => x.dataset.id ?? String(i));
    // data-y-manual: строки не двигались (их переставит приложение) — порядок «как будет».
    if (list.hasAttribute('data-y-manual')) { const [x] = order.splice(from, 1); order.splice(to, 0, x); }
    list.dispatchEvent(new CustomEvent('y-reorder', { bubbles: true, detail: { from, to, order } }));
  }
  document.addEventListener('pointerdown', (e) => {
    const g = e.target.closest?.('.y-sortable__handle');
    if (!g || e.button !== 0) return;
    const list = g.closest('.y-sortable'); if (!list) return;
    const item = [...list.children].find((x) => x.contains(g)); if (!item) return;
    e.preventDefault();
    const from = sortItems(list).indexOf(item);
    const y0 = e.clientY;
    const top0 = item.offsetTop;
    const ph = document.createElement(item.tagName);
    ph.className = 'y-list__item y-sortable__drop';
    ph.style.height = `${item.offsetHeight}px`;
    item.before(ph);
    item.dataset.lift = '';
    item.setAttribute('aria-grabbed', 'true');
    item.style.top = `${top0}px`;
    try { g.setPointerCapture(e.pointerId); } catch { /* синтетическое событие */ }
    const move = (ev) => {
      const raw = top0 + ev.clientY - y0;
      item.style.top = `${Math.max(0, Math.min(raw, list.offsetHeight - item.offsetHeight))}px`;
      const mid = raw + item.offsetHeight / 2;
      const rows = [...list.children].filter((x) => x !== item && x !== ph && !x.hidden);
      const before = rows.find((x) => x.offsetTop + x.offsetHeight / 2 > mid) ?? null;
      let n = ph.nextElementSibling;
      if (n === item) n = n.nextElementSibling;
      if (n !== before) list.insertBefore(ph, before);
    };
    const up = () => {
      g.removeEventListener('pointermove', move);
      g.removeEventListener('pointerup', up);
      g.removeEventListener('pointercancel', up);
      // data-y-manual (разметку ведёт React): строка остаётся на месте, приложение переставит её по y-reorder.
      const manual = list.hasAttribute('data-y-manual');
      const to = manual
        ? [...list.children].filter((x) => x !== item && !x.hidden && (x === ph || !x.classList.contains('y-sortable__drop'))).indexOf(ph)
        : -1;
      if (manual) ph.remove(); else ph.replaceWith(item);
      delete item.dataset.lift;
      item.setAttribute('aria-grabbed', 'false');
      item.style.top = '';
      g.focus({ preventScroll: true });
      emitReorder(list, from, manual ? to : sortItems(list).indexOf(item));
    };
    g.addEventListener('pointermove', move);
    g.addEventListener('pointerup', up);
    g.addEventListener('pointercancel', up);
  });
  document.addEventListener('keydown', (e) => {
    const list = e.target.closest?.('.y-sortable'); if (!list) return;
    const item = [...list.children].find((x) => x.contains(e.target)); if (!item) return;
    const handle = item.querySelector('.y-sortable__handle');
    const onHandle = !!e.target.closest?.('.y-sortable__handle');
    const grabbed = item.getAttribute('aria-grabbed') === 'true' && !item.hasAttribute('data-lift');
    const manual = list.hasAttribute('data-y-manual');
    // С data-y-manual «взять и нести» клавишами нет: стрелки на ручке сразу дают y-reorder.
    if (onHandle && (e.key === ' ' || e.key === 'Enter') && !manual) {
      e.preventDefault();
      if (!grabbed) {
        item._yKbFrom = sortItems(list).indexOf(item);
        item.setAttribute('aria-grabbed', 'true');
      } else {
        item.setAttribute('aria-grabbed', 'false');
        const from = item._yKbFrom ?? -1;
        delete item._yKbFrom;
        emitReorder(list, from, sortItems(list).indexOf(item));
      }
      return;
    }
    if (grabbed && e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      const from = item._yKbFrom; delete item._yKbFrom;
      item.setAttribute('aria-grabbed', 'false');
      if (typeof from === 'number' && from >= 0) {
        const rows = sortItems(list).filter((x) => x !== item);
        list.insertBefore(item, rows[from] ?? null);
      }
      (handle || e.target).focus({ preventScroll: true });
      return;
    }
    if (!['ArrowUp', 'ArrowDown'].includes(e.key) || !(grabbed || onHandle || e.altKey)) return;
    const rows = sortItems(list);
    const from = rows.indexOf(item);
    const to = from + (e.key === 'ArrowUp' ? -1 : 1);
    if (to < 0 || to >= rows.length) return;
    e.preventDefault();
    if (manual) { emitReorder(list, from, to); return; }
    list.insertBefore(item, e.key === 'ArrowUp' ? rows[to] : rows[to].nextElementSibling);
    (handle || e.target).focus({ preventScroll: true });
    if (!grabbed) emitReorder(list, from, to);
  });

  // ── ползунок ─────────────────────────────────────────────────────────
  const rangeFill = (r) => r.style.setProperty('--y-range-fill', `${((r.value - (r.min || 0)) / ((r.max || 100) - (r.min || 0))) * 100}%`);
  document.addEventListener('input', (e) => { if (e.target.matches?.('input[type="range"].y-range')) rangeFill(e.target); });

  // ── канбан ─────────────────────────────────────────────────────────────
  let drag = null;
  document.addEventListener('dragstart', (e) => { const c = e.target.closest?.('.y-board__card'); if (!c) return; drag = c; c.setAttribute('aria-grabbed', 'true'); e.dataTransfer.effectAllowed = 'move'; });
  document.addEventListener('dragend', () => { drag?.setAttribute('aria-grabbed', 'false'); drag = null; document.querySelectorAll('.y-board__list[data-over]').forEach((l) => l.removeAttribute('data-over')); });
  document.addEventListener('dragover', (e) => { const l = e.target.closest?.('.y-board__list'); if (!l || !drag) return; e.preventDefault(); l.setAttribute('data-over', '');
    const after = [...l.querySelectorAll('.y-board__card:not([aria-grabbed="true"])')].find((c) => e.clientY < c.getBoundingClientRect().top + c.offsetHeight / 2);
    after ? l.insertBefore(drag, after) : l.appendChild(drag); });
  document.addEventListener('dragleave', (e) => { const l = e.target.closest?.('.y-board__list'); if (l && !l.contains(e.relatedTarget)) l.removeAttribute('data-over'); });
  document.addEventListener('drop', (e) => { const l = e.target.closest?.('.y-board__list'); if (!l || !drag) return; e.preventDefault(); moved(drag, l); });
  document.addEventListener('keydown', (e) => {
    const c = e.target.closest?.('.y-board__card'); if (!c || !e.altKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    const cols = [...c.closest('.y-board').querySelectorAll('.y-board__list')]; const i = cols.indexOf(c.parentElement);
    const n = cols[i + (e.key === 'ArrowRight' ? 1 : -1)]; if (!n) return; n.prepend(c); c.focus({ preventScroll: true }); moved(c, n);
  });
  function moved(card, list) { card.dispatchEvent(new CustomEvent('y-move', { bubbles: true, detail: { card: card.dataset.id, column: list.dataset.column } })); }

  // ── уведомления ────────────────────────────────────────────────────────
  Y.toast = (text, { tone, action, onAction, timeout = 4000 } = {}) => {
    let host = $('.y-toasts'); if (!host) { host = el('div', 'y-toasts'); host.setAttribute('aria-live', 'polite'); if ('popover' in host) host.popover = 'manual'; document.body.appendChild(host); }
    // Без kit.css уведомления — в углу экрана, а не в конце страницы (и не по центру, как popover по умолчанию).
    if (!on()) host.style.cssText = 'position:fixed;inset:auto;right:16px;bottom:16px;margin:0;padding:0;border:0;background:transparent;overflow:visible;z-index:var(--y-z-toast,1100);display:flex;flex-direction:column;gap:8px;align-items:flex-end';
    // Поверх открытого диалога (07.12.2026): контейнер — в верхний слой заново при каждом уведомлении.
    if (host.popover) { try { if (host.matches(':popover-open')) host.hidePopover(); host.showPopover(); } catch { /* старый браузер */ } }
    const t = el('div', `y-toast${tone ? ` y-toast--${tone}` : ''}`, `<span>${esc(text)}</span>`);
    if (action) { const b = el('button', 'y-toast__action', esc(action)); b.onclick = () => { onAction && onAction(); t.remove(); }; t.appendChild(b); }
    host.appendChild(t); setTimeout(() => t.remove(), timeout);
    return t;
  };
  Y.open = (d) => (typeof d === 'string' ? $(d) : d)?.showModal();
  Y.close = (d) => (typeof d === 'string' ? $(d) : d)?.close();
  document.addEventListener('click', (e) => {
    const o = e.target.closest('[data-y-open]'); if (o) { Y.open(o.dataset.yOpen); return; }
    const c = e.target.closest('[data-y-close]'); if (c) {
      const dlg = c.closest('dialog');
      if (dlg) dlg.close();
      else if (openPopover && openPopover.pop.contains(c)) { const a = openPopover.anchor; closeAnchored(); a?.focus({ preventScroll: true }); }
      return;
    }
    if (e.target.matches?.('dialog.y-dialog, dialog.y-drawer')) { const r = e.target.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close(); }
  });

  // ── графики (SVG) ──────────────────────────────────────────────────────
  // Y.chart(el, {type:'bar'|'line'|'donut'|'spark', labels:[…], series:[{name, data:[…]}], stacked, format})
  const C = (i) => `var(--y-color-data-${(i % 8) + 1})`;
  const nice = (m) => { if (m <= 0) return 1; const p = 10 ** Math.floor(Math.log10(m)); const n = m / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; };
  const fmt0 = (v) => (Math.abs(v) >= 1e6 ? `${+(v / 1e6).toFixed(1)} млн` : Math.abs(v) >= 1e3 ? `${+(v / 1e3).toFixed(0)} тыс` : String(v));
  Y.chart = (host, o) => {
    const W = Math.max(280, Math.round(host.clientWidth || 560)); const H = o.height || 220; const fmt = (v) => esc((o.format || fmt0)(v));
    const S = o.series || []; const L = o.labels || [];
    let svg = '';
    if (o.type === 'donut') {
      const vals = S[0].data; const sum = vals.reduce((a, b) => a + b, 0) || 1; const R = 80; const r = 52; const cx = 100; const cy = 100; let a0 = -Math.PI / 2;
      vals.forEach((v, i) => { const a1 = a0 + (v / sum) * Math.PI * 2; const big = a1 - a0 > Math.PI ? 1 : 0;
        const p = (a, rr) => `${cx + rr * Math.cos(a)} ${cy + rr * Math.sin(a)}`;
        svg += `<path d="M${p(a0, R)} A${R} ${R} 0 ${big} 1 ${p(a1, R)} L${p(a1, r)} A${r} ${r} 0 ${big} 0 ${p(a0, r)}Z" fill="${C(i)}" stroke="var(--y-color-bg-surface)" stroke-width="2"><title>${esc(L[i])}: ${fmt(v)}</title></path>`; a0 = a1; });
      svg += `<text x="${cx}" y="${cy - 2}" text-anchor="middle" class="y-chart__val" style="font-size:18px">${fmt(sum)}</text><text x="${cx}" y="${cy + 16}" text-anchor="middle">${esc(o.total || 'всего')}</text>`;
      host.innerHTML = `<div class="y-row" style="align-items:center;gap:24px"><svg class="y-chart" viewBox="0 0 200 200" style="width:200px;height:200px" role="img" aria-label="${esc(o.title || '')}">${svg}</svg>${legend(L, (i) => fmt(vals[i]))}</div>`;
      return;
    }
    if (o.type === 'spark') {
      const d = S[0].data; const mx = Math.max(...d); const mn = Math.min(...d); const w = 120; const h = 32;
      const pts = d.map((v, i) => `${(i / (d.length - 1)) * w},${h - 2 - ((v - mn) / (mx - mn || 1)) * (h - 4)}`).join(' ');
      host.innerHTML = `<svg class="y-chart" viewBox="0 0 ${w} ${h}" style="width:${w}px;height:${h}px" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${esc(o.color || C(0))}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
      return;
    }
    const pl = 44; const pb = 24; const pt = 8; const iw = W - pl - 8; const ih = H - pb - pt;
    const tot = L.map((_, i) => (o.stacked ? S.reduce((a, s) => a + (s.data[i] || 0), 0) : Math.max(...S.map((s) => s.data[i] || 0))));
    const top = nice(Math.max(...tot)); const y = (v) => pt + ih - (v / top) * ih;
    for (let k = 0; k <= 4; k++) { const v = (top / 4) * k; svg += `<line class="y-chart__grid" x1="${pl}" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`; }
    const bw = iw / L.length;
    L.forEach((l, i) => { svg += `<text x="${pl + bw * i + bw / 2}" y="${H - 6}" text-anchor="middle">${esc(l)}</text>`; });
    if (o.type === 'line') {
      S.forEach((s, si) => { const pts = s.data.map((v, i) => `${pl + bw * i + bw / 2},${y(v)}`); svg += `<polyline points="${pts.join(' ')}" fill="none" stroke="${C(si)}" stroke-width="2.2" stroke-linejoin="round"/>`;
        s.data.forEach((v, i) => { svg += `<circle cx="${pl + bw * i + bw / 2}" cy="${y(v)}" r="3.5" fill="var(--y-color-bg-surface)" stroke="${C(si)}" stroke-width="2"><title>${esc(s.name)}, ${esc(L[i])}: ${fmt(v)}</title></circle>`; }); });
    } else {
      const n = o.stacked ? 1 : S.length; const gw = bw * 0.64; const w1 = gw / n;
      L.forEach((_, i) => { let acc = 0; S.forEach((s, si) => { const v = s.data[i] || 0; const x = pl + bw * i + (bw - gw) / 2 + (o.stacked ? 0 : w1 * si);
        const y1 = y(acc + v); const h = y(acc) - y1; svg += `<rect x="${x}" y="${y1}" width="${Math.max(1, w1 - 2)}" height="${Math.max(0, h)}" rx="3" fill="${C(si)}"><title>${esc(s.name)}, ${esc(L[i])}: ${fmt(v)}</title></rect>`; if (o.stacked) acc += v; }); });
    }
    host.innerHTML = `<svg class="y-chart" viewBox="0 0 ${W} ${H}" style="height:${H}px" role="img" aria-label="${esc(o.title || '')}">${svg}</svg>${S.length > 1 ? legend(S.map((s) => s.name)) : ''}`;
  };
  function legend(names, val) { return `<div class="y-legend">${names.map((n, i) => `<span class="y-legend__item"><i style="background:${C(i)}"></i>${esc(n)}${val ? ` · ${val(i)}` : ''}</span>`).join('')}</div>`; }

  // ── запуск и наблюдение за новыми элементами ───────────────────────────
  // Сам узел и его потомки: при перерисовке списка обходится только добавленное, а не весь родитель.
  const each = (root, q, fn) => { if (root.matches(q)) fn(root); root.querySelectorAll(q).forEach(fn); };
  // Что kit.js заменяет при «кит шаблона». Нет таких элементов — признак не проверяется (getComputedStyle не зовётся).
  const CAND = 'select.y-select, input.y-input, .y-search, datalist[id]';
  function scan(root, ok = on) {
    if (!root.querySelectorAll || root.nodeType !== 1 && root.nodeType !== 9) return;
    if (root.nodeType === 9) root = root.documentElement;
    each(root, '.y-board__card:not([draggable])', (c) => { c.draggable = true; c.tabIndex = 0; });
    each(root, '.y-table__expand', syncExpand);
    each(root, 'input[type="range"].y-range', rangeFill);
    if (!root.matches(CAND) && !root.querySelector(CAND) && !root.closest?.('.y-search')) return;
    if (!ok()) return;
    // Список подсказок добавили позже поля — заменить поле сейчас.
    each(root, 'datalist[id]', (dl) => document.querySelectorAll(`input.y-input[list="${CSS.escape(dl.id)}"]`).forEach(upgradeCombo));
    each(root, 'select.y-select', upgradeSelect);
    each(root, 'input.y-input[type="date"], input.y-input[type="time"], input.y-input[type="datetime-local"]', upgradeDate);
    each(root, 'input.y-input[list]', upgradeCombo);
    each(root, 'input.y-input[type="color"]', upgradeColor);
    each(root, '.y-search', upgradeSearch);
    // Поле поиска добавили внутрь уже стоящей .y-search — крестик тоже нужен.
    const g = root.closest?.('.y-search'); if (g) upgradeSearch(g);
  }
  Y.scan = scan;
  // Иконки: если на странице нет набора, кит подгружает icons.svg рядом с собой и вставляет его в документ —
  // тогда <svg class="y-icon"><use href="#i-имя"/></svg> работает и в рамке экрана (внешний <use> там запрещён).
  function ensureGripIcon() {
    if (document.getElementById('i-grip-vertical')) return;
    const box = document.createElement('div'); box.hidden = true;
    box.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg"><symbol id="i-grip-vertical" viewBox="0 0 24 24"><circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/></symbol></svg>';
    document.body.prepend(box);
  }
  function icons() {
    ensureGripIcon();
    if (!BASE || document.getElementById('i-search')) return;
    fetch(`${BASE}icons.svg`).then((r) => (r.ok ? r.text() : '')).then((t) => {
      if (!t || document.getElementById('i-search')) return;
      const box = document.createElement('div'); box.hidden = true; box.innerHTML = t; document.body.prepend(box);
    }).catch(() => {});
  }
  Y.icons = icons;
  // Исходный элемент удалили (перерисовка экрана) — убрать и его замену, иначе останется «сирота».
  function drop(n) {
    if (n.nodeType !== 1) return;
    const all = n.matches?.('[data-y-up]') ? [n] : [];
    all.push(...(n.querySelectorAll?.('[data-y-up]') || []));
    all.forEach((x) => { if (x._yBtn && !x.isConnected) { if (open && open.anchor === x._yBtn) closePop(); x._yBtn.remove(); } });
  }
  // Значение поменяли кодом (например, React перерисовал форму) — событий нет; сверяемся дважды в секунду.
  // Стили подключили позже скрипта — замены делаются при первой сверке, когда признак появился.
  let scanned = false;
  setInterval(() => {
    if (!scanned && document.querySelector(CAND) && on()) { scanned = true; scan(document); }
    document.querySelectorAll('[data-y-up]').forEach((x) => x._ySync && x._ySync());
  }, 500);
  const start = () => {
    icons(); scanned = on(); scan(document);
    new MutationObserver((ms) => { let v; const ok = () => (v ??= on()); ms.forEach((m) => { m.removedNodes.forEach(drop); m.addedNodes.forEach((n) => n.nodeType === 1 && scan(n, ok)); }); }).observe(document.body, { childList: true, subtree: true });
  };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
})();

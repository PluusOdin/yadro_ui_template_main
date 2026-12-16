# Гайд интерфейсов оболочки Main («Плюс один»)

Этот документ задаёт правила раскладки и готовые эталонные паттерны для экранов приложений внутри оболочки **Main** (`app: "main"`). Следуйте ему при создании любых экранов — тогда все приложения выглядят и ведут себя как единая система.

> **Терминология:** в текстах, заголовках и подсказках используем слова **объект**, **запись**, **поле**, **раздел**, **справочник**.

---

## 1. Подключение и технические правила

1. **Манифест приложения (`manifest.json`):**
   - Указывайте `"ui": { "entry": "index.html", "menu": [...], "kit": { "version": 2, "default": "full" } }`.
   - Для рабочих экранов (списки, доски, шахматки, справочники) ставьте `"mode": "fill"` — экран занимает всю рабочую область без двойной прокрутки и лишней рамки.
   - **Одна шапка на телефоне (`"mobileBack": true`):** для `fill`-экранов с собственной `.y-page-header` добавляйте в `ui` манифеста `"mobileBack": true` и ставьте слева в `.y-page-header` кнопку `<button class="y-btn y-btn--ghost y-btn--icon y-page-header__back" type="button" aria-label="Меню">…</button>` со стрелкой `←`. На ПК она скрыта, на телефоне открывает меню Main (`y.navigate('/a/main/menu')`) или ведёт на уровень выше, а Main не рисует вторую шапку сверху.
   - **Место чатов (`"chats": { "side": "side.html", "main": "index.html" }`):** приложение чатов объявляет в `ui` два экрана: `side` — список чатов в левом меню вкладки «Чаты», `main` — переписка справа. Нужны оба. Адрес — `/chats#<внутренний путь>`; один и тот же путь получают оба экрана: список подсвечивает открытый чат, переписка его показывает. Путь меняйте через `y.path(…)` в любом из двух экранов. Занимает место первое активное приложение с этой подсказкой; в обычное меню Main его экраны не попадают. Шапки Main в «Чатах» нет, на телефоне выбранный чат — на весь экран: вернуться к списку — кнопкой «←» в переписке, `y.path('/')` или `y.navigate('/a/main/menu')`.
   - **Справочники** не выносятся в левое меню Main отдельным системным списком объектов: прикладные разделы попадают в меню только через `ui.menu` приложения.
   - **Иконки пунктов меню (`icon`):** имя Lucide (`users`, `kanban`, `package`, `percent`, `calendar-range`, `calendar-clock`, `wallet`, `receipt`, `file-text`, `building-2`, `handshake`, `house`, `settings`, `bar-chart-3`, `table-2`, `list`, `tag`, `tags`, `truck`, `store`, `warehouse`, `sparkles` и др.) или файл `.svg`/`.png` внутри `ui/`.
2. **HTML-каркас экрана (`ui/index.html`):**
   - В `<head>`: `<link rel="stylesheet" href="/kit/<код_приложения>.css">`, затем свой раскладочный CSS, затем `<script src="/core/kit/2/kit.js" defer></script>`.
   - На `<body>` — класс `y-root`.
   - **Строгий CSP:** встроенные `<script>...</script>` и `onclick="..."` запрещены. Вся логика — во внешнем файле `<script type="module" src="./app.js"></script>`.
   - **Тему (`data-theme`)** ставит мост `/core/yadro.js` (`connectScreen()`) — не задавайте её вручную и не зашивайте `#hex`-цвета.
3. **Принцип Кита Ядра v2:**
   - Все элементы интерфейса (кнопки, поля, выпадающие списки, даты, переключатели, вкладки, таблицы, карточки, меню, диалоги, шторки, тосты) строятся **только на классах `y-*`** и смысловых переменных (`--y-color-*`, `--y-space-*`, `--y-radius-*`, `--y-font-*`, `--y-size-*`).
   - Никаких примитивов `--y-p-*`, самодельных выпадашек/кнопок и системных `alert()` / `confirm()` / `prompt()` (они заблокированы в песочнице рамки — используйте `<dialog class="y-dialog">` и `Y.toast(...)`).
   - В собственном CSS приложения допускается **только раскладка** (grid/flex, ширины колонок, отступы между блоками).
   - Форматы: даты — `дд.мм.гггг`, суммы — `7 500 ₽` (числа в таблицах — с классом `y-num`).
   - Main несёт копию эталона кита 2 ядра (`shell.kit`) и отдаёт её экранам поверх эталона. Копия совпадает с эталоном: чего не хватает в ките, правится сначала в ядре (`/core/kit/2/`), потом копируется в Main.

---

## 2. Конституция раскладки Main (правила UX)

### 2.1. Списки объектов
- **Шапка экрана (`y-page-header`):** заголовок раздела слева (`y-page-header__title`), главная кнопка действия («+ Добавить …», `y-btn y-btn--primary`) — **всегда справа сверху** после `y-spacer`.
- В шапке только заголовок, при необходимости переключатель видов (`y-segmented`) и главное действие. Никаких фильтров, длинных описаний и второстепенных кнопок в шапку не складываем.
- Одно главное действие (`y-btn--primary`) на экран. Текст кнопки — глагол («Добавить сделку», «Сохранить», «Создать»).

### 2.2. Фильтры, таблица и групповые действия
- **Фильтры:** единая строка `y-filterbar` непосредственно над таблицей (поиск `y-input-group y-search`, ключевые `y-select`, кнопка «Фильтр» для расширенных условий, настройка колонок).
- **Выделение строк:** чекбокс `input.y-check` в первой колонке (и в `<thead>` для «Выбрать все»). Выбранная строка получает `aria-selected="true"`.
- **Действия одной строки:** в последней колонке кнопка «⋯» (`y-btn y-btn--ghost y-btn--icon y-btn--sm` с `data-y-menu="#row-menu"`). Опасные действия — внизу меню с `y-option--danger` и через подтверждение.
- **Групповые действия:** появляются **снизу** в контекстной плашке `y-actionbar` **только когда выбрана хотя бы одна строка** (в обычном состоянии плашка скрыта атрибутом `hidden`).

### 2.3. Карточка конкретной записи (слайдер справа)
- **Открытие:** карточка записи открывается **слайдером справа** поверх списка (`y.slider(...)` через мост ядра, ширина до 60% окна / 864 px; вложенный слайдер смещается на −48 px). Внутри экрана разметка строится на каркасе `y-drawer__head` + `y-drawer__body`.
- **Чистая шапка карточки:** заголовок записи (название / номер) и статусный бейдж слева, меню действий «⋯» и закрытие справа. **Никакой кнопки «+ Добавить» в шапке карточки** — карточка показывает конкретную запись.
- **Путь стадий (`y-path`):** сразу под шапкой (для объектов со стадиями/статусами), не сжимается (`flex-shrink: 0`).
- **Вкладки (`y-tabs`):** под путём стадий, без сжатия (`flex-shrink: 0`).
- **Две колонки на широком экране (≥ 680 px):** слева — сгруппированные карточки полей (`y-card`), справа — лента истории и комментариев (`y-timeline`), выровненная по высоте колонки полей с внутренней прокруткой. На узком экране (< 680 px) — одна колонка, лента под полями.

### 2.4. Вложенные таблицы (позиции, товары, платежи внутри карточки)
- Кнопка действия («+ Добавить товар», «+ Добавить платёж») располагается **в правом верхнем углу непосредственно над вложенной таблицей** (в заголовке секции/панели `y-toolbar` с `y-spacer`), а не в общей шапке карточки и не внизу под таблицей.
- Итоги таблицы (сумма, скидка, итого) — справа под таблицей (`y-dl`, значения выровнены вправо с `y-num`).

### 2.5. Контекстная нижняя плашка сохранения (`y-actionbar`)
- Плашка `y-actionbar` закреплена внизу контейнера (`position: sticky; bottom: 0`).
- **Главное правило:** плашка **появляется (снимается `hidden`) только когда пользователь внёс изменения** (в карточке, во вложенной таблице, в настройках). Пока изменений нет — плашка скрыта и не отъедает высоту экрана.
- Состав плашки сохранения: слева `Сохранить` (`y-btn--primary`), `Отменить` (`y-btn--ghost`), затем счётчик изменений `y-actionbar__info` («Изменено: **3**»).

---

## 3. Эталонные паттерны (готовые фрагменты на Ките Ядра v2)

Во всех примерах ниже предполагается базовый раскладочный CSS экрана:
```css
/* Раскладка на всю высоту для mode: "fill" — чтобы y-actionbar держался у нижнего края */
#app { display: flex; flex-direction: column; min-height: 100vh; }
#app > .y-page { flex: 1; }
.app-slider { display: flex; flex-direction: column; height: 100vh; }
.app-slider > .y-drawer__body { min-height: 0; position: relative; }
```

---

### Паттерн 1. Полная таблица списка

Шапка с главной кнопкой справа, единая строка фильтров `y-filterbar`, таблица с чекбоксами, сортировкой и меню «⋯», контекстная панель групповых действий `y-actionbar`.

```html
<div id="app">
  <header class="y-page-header">
    <h1 class="y-page-header__title">Сделки</h1>
    <div class="y-segmented" role="group" aria-label="Вид" data-y-manual>
      <button class="y-segmented__item" type="button" aria-pressed="true" data-view="table">Список</button>
      <button class="y-segmented__item" type="button" aria-pressed="false" data-view="kanban">Канбан</button>
    </div>
    <span class="y-spacer"></span>
    <button class="y-btn y-btn--primary" type="button" id="btn-add">
      <svg class="y-icon"><use href="#i-plus"/></svg>Добавить сделку
    </button>
  </header>

  <main class="y-page">
    <div class="y-filterbar">
      <div class="y-input-group y-search">
        <svg class="y-icon"><use href="#i-search"/></svg>
        <input class="y-input" type="search" id="f-q" placeholder="Поиск по названию или номеру">
      </div>
      <select class="y-select" id="f-stage" aria-label="Стадия">
        <option value="">Все стадии</option>
        <option value="new">Новая</option>
        <option value="work">В работе</option>
        <option value="won">Оплачена</option>
      </select>
      <select class="y-select" id="f-owner" aria-label="Ответственный">
        <option value="">Все ответственные</option>
        <option value="e1">Иванов Алексей</option>
        <option value="e2">Петрова Мария</option>
      </select>
      <button class="y-btn" type="button" id="btn-more-filters">
        <svg class="y-icon"><use href="#i-filter"/></svg>Фильтр
      </button>
    </div>

    <div class="y-table-wrap">
      <table class="y-table y-table--clickable" id="deals-table">
        <thead>
          <tr>
            <th style="width:42px"><input class="y-check" type="checkbox" id="chk-all" aria-label="Выбрать все"></th>
            <th><button class="y-sort" type="button" aria-sort="none" data-sort="title">Сделка</button></th>
            <th>Стадия</th>
            <th>Клиент</th>
            <th class="y-num"><button class="y-sort" type="button" aria-sort="descending" data-sort="amount">Сумма</button></th>
            <th style="width:48px" aria-label="Действия"></th>
          </tr>
        </thead>
        <tbody>
          <tr data-id="d1">
            <td><input class="y-check row-chk" type="checkbox" aria-label="Выбрать"></td>
            <td><b>Поставка оборудования</b> <span class="y-muted y-small">№104</span></td>
            <td><span class="y-badge y-badge--accent y-badge--dot">В работе</span></td>
            <td>ООО «Вектор»</td>
            <td class="y-num">245 000 ₽</td>
            <td>
              <button class="y-btn y-btn--ghost y-btn--icon y-btn--sm" type="button" data-y-menu="#row-menu" data-row="d1" aria-label="Действия">
                <svg class="y-icon"><use href="#i-more-horizontal"/></svg>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <template id="row-menu">
      <div class="y-option" data-value="open"><svg class="y-icon"><use href="#i-external-link"/></svg>Открыть</div>
      <div class="y-option" data-value="copy"><svg class="y-icon"><use href="#i-copy"/></svg>Дублировать</div>
      <hr>
      <div class="y-option y-option--danger" data-value="delete"><svg class="y-icon"><use href="#i-trash-2"/></svg>В корзину</div>
    </template>

    <!-- Контекстная панель групповых действий: скрыта, пока ничего не выбрано -->
    <div class="y-actionbar" id="bulk-bar" role="region" aria-label="Групповые действия" hidden>
      <span class="y-actionbar__info">Выбрано: <b id="bulk-count">0</b></span>
      <select class="y-select" id="bulk-action" aria-label="Действие">
        <option value="">Выберите действие…</option>
        <option value="stage">Сменить стадию</option>
        <option value="owner">Назначить ответственного</option>
        <option value="trash">Переместить в корзину</option>
      </select>
      <button class="y-btn y-btn--primary" type="button" id="bulk-apply">Применить</button>
      <span class="y-spacer"></span>
      <button class="y-btn y-btn--ghost" type="button" id="bulk-clear">Снять выбор</button>
    </div>
  </main>
</div>
```

```js
// Управление выделением, открытием слайдера и меню строки
const table = document.getElementById('deals-table');
const bulkBar = document.getElementById('bulk-bar');
const bulkCount = document.getElementById('bulk-count');
const chkAll = document.getElementById('chk-all');

function syncSelection() {
  const rows = [...table.querySelectorAll('tbody tr')];
  const checked = rows.filter((tr) => tr.querySelector('.row-chk')?.checked);
  rows.forEach((tr) => tr.setAttribute('aria-selected', String(!!tr.querySelector('.row-chk')?.checked)));
  chkAll.checked = rows.length > 0 && checked.length === rows.length;
  chkAll.indeterminate = checked.length > 0 && checked.length < rows.length;
  bulkCount.textContent = String(checked.length);
  bulkBar.hidden = checked.length === 0;
}

chkAll.addEventListener('change', () => {
  table.querySelectorAll('.row-chk').forEach((c) => { c.checked = chkAll.checked; });
  syncSelection();
});
table.addEventListener('change', (e) => { if (e.target.matches('.row-chk')) syncSelection(); });
document.getElementById('bulk-clear').addEventListener('click', () => {
  table.querySelectorAll('.row-chk').forEach((c) => { c.checked = false; });
  syncSelection();
});

// Клик по строке → открыть карточку в слайдере справа (y — результат connectScreen())
table.querySelector('tbody').addEventListener('click', (e) => {
  if (e.target.closest('input, button, a')) return;
  const id = e.target.closest('tr')?.dataset.id;
  if (id) y.slider(`#/deal/${id}`);
});

// Меню «⋯» строки (совместимо с detail: { value } и detail: string)
table.addEventListener('y-menu', (e) => {
  const act = typeof e.detail === 'string' ? e.detail : e.detail?.value;
  const id = e.target.dataset.row;
  if (act === 'open') y.slider(`#/deal/${id}`);
  if (act === 'delete') Y.toast('Перемещено в корзину', { tone: 'success' });
});
```

---

### Паттерн 2. Детальная карточка записи в слайдере

Открывается через `y.slider('#/deal/104')`. Чистая шапка (без «Добавить»), путь стадий `y-path`, вкладки без сжатия, 2 колонки (блоки полей слева + `y-timeline` справа), контекстная плашка сохранения `y-actionbar` появляется только при изменении.

```css
.card-split { display: grid; grid-template-columns: minmax(0, 1fr) clamp(280px, 40%, 340px); gap: var(--y-space-400); align-items: stretch; }
.card-hist { contain: size; min-height: 320px; display: flex; flex-direction: column; }
.card-hist > .y-card__body { min-height: 0; overflow-y: auto; }
@media (max-width: 680px) {
  .card-split { grid-template-columns: minmax(0, 1fr); }
  .card-hist { contain: none; min-height: 0; }
  .card-hist > .y-card__body { overflow: visible; }
}
```

```html
<div class="app-slider">
  <!-- Чистая шапка карточки: название, статус, «⋯», закрытие — без кнопки «Добавить» -->
  <header class="y-drawer__head">
    <h2 class="y-drawer__title y-ellipsis">Поставка оборудования <span class="y-muted y-small">№104</span></h2>
    <span class="y-badge y-badge--accent y-badge--dot">В работе</span>
    <button class="y-btn y-btn--ghost y-btn--icon y-btn--sm" type="button" data-y-menu="#card-menu" aria-label="Ещё">
      <svg class="y-icon"><use href="#i-more-horizontal"/></svg>
    </button>
    <button class="y-btn y-btn--ghost y-btn--icon y-btn--sm" type="button" id="card-close" aria-label="Закрыть">
      <svg class="y-icon"><use href="#i-x"/></svg>
    </button>
  </header>

  <div class="y-drawer__body">
    <!-- Путь стадий -->
    <div class="y-path" role="list" aria-label="Стадия сделки">
      <button class="y-path__stage" type="button" data-state="done" data-stage="new">Новая</button>
      <button class="y-path__stage" type="button" aria-current="step" data-stage="work">В работе</button>
      <button class="y-path__stage" type="button" data-stage="invoice">Счёт</button>
      <button class="y-path__stage" type="button" data-stage="won">Оплачена</button>
    </div>

    <!-- Вкладки без сжатия -->
    <div class="y-tabs" role="tablist">
      <button class="y-tab" type="button" role="tab" aria-selected="true" aria-controls="tab-main">Общие</button>
      <button class="y-tab" type="button" role="tab" aria-selected="false" aria-controls="tab-goods">Товары <span class="y-badge">3</span></button>
      <button class="y-tab" type="button" role="tab" aria-selected="false" aria-controls="tab-docs">Документы</button>
    </div>

    <!-- Вкладка «Общие»: 2 колонки (поля слева, лента истории справа) -->
    <div id="tab-main" class="card-split">
      <div class="y-stack">
        <section class="y-card">
          <div class="y-card__head">О сделке</div>
          <div class="y-card__body y-stack">
            <div class="y-field">
              <label class="y-field__label" for="d-title">Название</label>
              <input class="y-input" id="d-title" data-field="title" value="Поставка оборудования">
            </div>
            <div class="y-form__row">
              <div class="y-field">
                <label class="y-field__label" for="d-amount">Сумма</label>
                <div class="y-input-group">
                  <input class="y-input" id="d-amount" data-field="amount" inputmode="decimal" value="245000">
                  <span class="y-input-group__suffix">₽</span>
                </div>
              </div>
              <div class="y-field">
                <label class="y-field__label" for="d-date">Дата закрытия</label>
                <input class="y-input" id="d-date" type="date" data-field="close_date" value="2026-12-25">
              </div>
            </div>
            <div class="y-field">
              <label class="y-field__label" for="d-owner">Ответственный</label>
              <select class="y-select" id="d-owner" data-field="owner">
                <option value="e1" selected>Иванов Алексей</option>
                <option value="e2">Петрова Мария</option>
              </select>
            </div>
          </div>
        </section>
      </div>

      <section class="y-card card-hist">
        <div class="y-card__head">История</div>
        <div class="y-card__body">
          <ul class="y-timeline">
            <li class="y-timeline__item">
              <span class="y-timeline__dot" data-tone="accent"><svg><use href="#i-check"/></svg></span>
              <div class="y-timeline__head"><b>Иванов Алексей</b> перевёл в «В работе»</div>
              <div class="y-timeline__time">10.12.2026, 14:20</div>
            </li>
            <li class="y-timeline__item">
              <span class="y-timeline__dot"><svg><use href="#i-plus"/></svg></span>
              <div class="y-timeline__head"><b>Петрова Мария</b> создала сделку</div>
              <div class="y-timeline__time">09.12.2026, 11:05</div>
            </li>
          </ul>
        </div>
      </section>
    </div>

    <div id="tab-goods" hidden><!-- Вложенная таблица — см. Паттерн 3 --></div>
    <div id="tab-docs" hidden><div class="y-empty"><p>Документов пока нет</p></div></div>

    <!-- Контекстная плашка сохранения: скрыта, пока пользователь ничего не менял -->
    <div class="y-actionbar" id="save-bar" role="region" aria-label="Несохранённые изменения" hidden>
      <button class="y-btn y-btn--primary" type="button" id="btn-save">Сохранить</button>
      <button class="y-btn y-btn--ghost" type="button" id="btn-cancel">Отменить</button>
      <span class="y-actionbar__info">Изменено полей: <b id="dirty-count">0</b></span>
    </div>
  </div>
</div>
```

```js
// Отслеживание изменений полей → показ контекстной плашки y-actionbar
const initial = { title: 'Поставка оборудования', amount: '245000', close_date: '2026-12-25', owner: 'e1' };
const draft = {};
const saveBar = document.getElementById('save-bar');
const dirtyCount = document.getElementById('dirty-count');

function syncDirty() {
  const n = Object.keys(draft).length;
  dirtyCount.textContent = String(n);
  saveBar.hidden = n === 0;
}

document.querySelectorAll('[data-field]').forEach((el) => {
  const onEdit = () => {
    const k = el.dataset.field;
    if (el.value === initial[k]) delete draft[k]; else draft[k] = el.value;
    syncDirty();
  };
  el.addEventListener('input', onEdit);
  el.addEventListener('change', onEdit);
});

document.getElementById('btn-cancel').addEventListener('click', () => {
  document.querySelectorAll('[data-field]').forEach((el) => { el.value = initial[el.dataset.field]; });
  Object.keys(draft).forEach((k) => delete draft[k]);
  syncDirty();
});
document.getElementById('btn-save').addEventListener('click', async () => {
  Object.assign(initial, draft);
  Object.keys(draft).forEach((k) => delete draft[k]);
  syncDirty();
  Y.toast('Сохранено', { tone: 'success' });
});
```

---

### Паттерн 3. Вложенная таблица (позиции / товары)

Кнопка **«+ Добавить товар»** находится в правом верхнем углу **непосредственно над таблицей**, под таблицей — строка применённых скидок и промокода, справа — итоги столбиком (`y-dl`), правки подтверждаются контекстной `y-actionbar`.

```css
.goods-totals { margin-left: auto; min-width: 260px; }
.goods-totals .y-dl { grid-template-columns: 1fr max-content; }
.goods-totals .y-dl dt, .goods-totals .y-dl dd { text-align: right; }
.goods-qty { width: 76px; }
.goods-promo { width: 170px; flex: none; }
```

```html
<section class="y-stack">
  <!-- Заголовок и кнопка действия — строго в правом верхнем углу над вложенной таблицей -->
  <div class="y-toolbar">
    <h3 class="y-h3">Товары и услуги</h3>
    <span class="y-muted y-small">2 позиции</span>
    <span class="y-spacer"></span>
    <button class="y-btn y-btn--primary y-btn--sm" type="button" id="goods-add">
      <svg class="y-icon"><use href="#i-plus"/></svg>Добавить товар
    </button>
  </div>

  <div class="y-table-wrap">
    <table class="y-table y-table--compact">
      <thead>
        <tr>
          <th>Наименование</th>
          <th class="y-num" style="width:96px">Кол-во</th>
          <th class="y-num" style="width:120px">Цена</th>
          <th class="y-num" style="width:110px">Скидка</th>
          <th class="y-num" style="width:120px">Сумма</th>
          <th style="width:42px" aria-label="Удалить"></th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Аренда конференц-зала</td>
          <td class="y-num"><input class="y-input y-input--sm goods-qty y-num" type="number" min="1" value="2"></td>
          <td class="y-num">15 000 ₽</td>
          <td class="y-num"><span class="y-badge y-badge--success">−10%</span></td>
          <td class="y-num"><b>27 000 ₽</b></td>
          <td><button class="y-btn y-btn--ghost y-btn--icon y-btn--sm" type="button" aria-label="Убрать"><svg class="y-icon"><use href="#i-trash-2"/></svg></button></td>
        </tr>
        <tr>
          <td>Проектор и звук</td>
          <td class="y-num"><input class="y-input y-input--sm goods-qty y-num" type="number" min="1" value="1"></td>
          <td class="y-num">5 000 ₽</td>
          <td class="y-num"><span class="y-muted">—</span></td>
          <td class="y-num"><b>5 000 ₽</b></td>
          <td><button class="y-btn y-btn--ghost y-btn--icon y-btn--sm" type="button" aria-label="Убрать"><svg class="y-icon"><use href="#i-trash-2"/></svg></button></td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- Применённые скидки + ввод промокода -->
  <div class="y-row">
    <span class="y-muted y-small">Скидки:</span>
    <span class="y-tag" data-c="2">Раннее бронирование −10% <button class="y-tag__x" type="button" aria-label="Снять">×</button></span>
    <span class="y-spacer"></span>
    <input class="y-input y-input--sm goods-promo" placeholder="Промокод">
    <button class="y-btn y-btn--sm" type="button">Применить</button>
  </div>

  <!-- Итоги справа столбиком -->
  <div class="goods-totals">
    <dl class="y-dl">
      <dt>Без скидки</dt><dd class="y-num">35 000 ₽</dd>
      <dt>Скидка</dt><dd class="y-num">−3 000 ₽</dd>
      <dt><b>Итого</b></dt><dd class="y-num"><b>32 000 ₽</b></dd>
    </dl>
  </div>
</section>
```

---

### Паттерн 4. Календарь / шахматка / расписание

Переключение периодов и вида («Шахматка» / «Месяц»), сетка ресурсов × дней `y-sched` с полосами событий `y-sched__bar` (или сетка месяца `y-month` с `y-event`); клик по полосе/слоту открывает карточку события в слайдере справа.

```html
<header class="y-page-header">
  <h1 class="y-page-header__title">Расписание</h1>
  <div class="y-btn-group">
    <button class="y-btn y-btn--icon" type="button" aria-label="Предыдущий период"><svg class="y-icon"><use href="#i-chevron-left"/></svg></button>
    <button class="y-btn" type="button">Сегодня</button>
    <button class="y-btn y-btn--icon" type="button" aria-label="Следующий период"><svg class="y-icon"><use href="#i-chevron-right"/></svg></button>
  </div>
  <span class="y-page-header__meta">Декабрь 2026</span>
  <span class="y-spacer"></span>
  <div class="y-segmented" role="group" aria-label="Режим календаря">
    <button class="y-segmented__item" type="button" aria-pressed="true" data-cal="sched">Шахматка</button>
    <button class="y-segmented__item" type="button" aria-pressed="false" data-cal="month">Месяц</button>
  </div>
  <button class="y-btn y-btn--primary" type="button" id="cal-add">
    <svg class="y-icon"><use href="#i-plus"/></svg>Новая бронь
  </button>
</header>

<main class="y-page">
  <!-- Вариант А: шахматка ресурсы × дни -->
  <div class="y-sched" style="--y-sched-col:72px;--y-sched-res:180px">
    <div class="y-sched__grid">
      <div class="y-sched__corner">Объект</div>
      <div class="y-sched__days">
        <div class="y-sched__day">Пн<b>14</b></div>
        <div class="y-sched__day" data-today>Вт<b>15</b></div>
        <div class="y-sched__day">Ср<b>16</b></div>
        <div class="y-sched__day">Чт<b>17</b></div>
        <div class="y-sched__day">Пт<b>18</b></div>
        <div class="y-sched__day" data-weekend>Сб<b>19</b></div>
        <div class="y-sched__day" data-weekend>Вс<b>20</b></div>
      </div>

      <div class="y-sched__res"><b>Домик №1</b><span>до 4 гостей</span></div>
      <div class="y-sched__track">
        <div class="y-sched__slot" data-date="2026-12-14"></div>
        <div class="y-sched__slot" data-date="2026-12-15"></div>
        <div class="y-sched__slot" data-date="2026-12-16"></div>
        <div class="y-sched__slot" data-date="2026-12-17"></div>
        <div class="y-sched__slot" data-date="2026-12-18"></div>
        <div class="y-sched__slot" data-date="2026-12-19" data-weekend></div>
        <div class="y-sched__slot" data-date="2026-12-20" data-weekend></div>
        <!-- Полоса брони: left и width кратны --y-sched-col -->
        <button class="y-sched__bar" type="button" data-tone="success" style="left:calc(1 * var(--y-sched-col) + 4px);width:calc(3 * var(--y-sched-col) - 8px)">
          <b>Смирнов А.</b><span>Оплачено · 24 000 ₽</span>
        </button>
      </div>

      <div class="y-sched__res"><b>Домик №2</b><span>до 2 гостей</span></div>
      <div class="y-sched__track">
        <div class="y-sched__slot" data-date="2026-12-14"></div>
        <div class="y-sched__slot" data-date="2026-12-15"></div>
        <div class="y-sched__slot" data-date="2026-12-16"></div>
        <div class="y-sched__slot" data-date="2026-12-17"></div>
        <div class="y-sched__slot" data-date="2026-12-18"></div>
        <div class="y-sched__slot" data-date="2026-12-19" data-weekend></div>
        <div class="y-sched__slot" data-date="2026-12-20" data-weekend></div>
        <button class="y-sched__bar" type="button" data-tone="warning" style="left:calc(4 * var(--y-sched-col) + 4px);width:calc(2 * var(--y-sched-col) - 8px)">
          <b>Кузнецова Е.</b><span>Бронь · 14 000 ₽</span>
        </button>
      </div>
    </div>
  </div>
</main>
```

> **Правило для слотов и полос:** клик по `.y-sched__bar` открывает существующую запись в слайдере справа; клик по пустому `.y-sched__slot` открывает в слайдере форму создания с предзаполненным ресурсом и датой.

---

### Паттерн 5. Формы, фильтры и конструктор условий

Поля `y-field`, одиночные и множественные списки `y-select` (при > 7 пунктах kit.js автоматически включает поиск), даты `type="date"`, переключатели `y-switch` внутри `y-choice` и конструктор условий И/ИЛИ с группами `y-fieldset`.

```css
.cond-row { display: grid; grid-template-columns: minmax(0, 220px) 140px minmax(0, 1fr) auto; gap: var(--y-space-200); align-items: start; }
.cond-join { width: max-content; }
@media (max-width: 760px) {
  .cond-row { grid-template-columns: minmax(0, 1fr) 130px auto; }
  .cond-row > .cond-val { grid-column: 1 / 3; grid-row: 2; }
}
```

```html
<form class="y-stack" id="rule-form">
  <section class="y-card">
    <div class="y-card__head">Основные параметры</div>
    <div class="y-card__body y-stack">
      <div class="y-form__row">
        <div class="y-field">
          <label class="y-field__label" for="r-name">Название правила</label>
          <input class="y-input" id="r-name" value="Скидка выходного дня" required>
        </div>
        <div class="y-field">
          <label class="y-field__label" for="r-size">Размер</label>
          <div class="y-input-group">
            <input class="y-input" id="r-size" inputmode="decimal" value="15">
            <span class="y-input-group__suffix">%</span>
          </div>
        </div>
      </div>

      <div class="y-form__row">
        <div class="y-field">
          <label class="y-field__label" for="r-from">Действует с</label>
          <input class="y-input" id="r-from" type="date" value="2026-12-01">
        </div>
        <div class="y-field">
          <label class="y-field__label" for="r-to">По дату</label>
          <input class="y-input" id="r-to" type="date" value="2026-12-31">
        </div>
      </div>

      <div class="y-field">
        <label class="y-field__label" for="r-items">Категории товаров</label>
        <select class="y-select" id="r-items" multiple data-placeholder="Выберите категории">
          <option selected>Аренда зала</option>
          <option selected>Проживание</option>
          <option>Дополнительные услуги</option>
          <option>Оборудование</option>
          <option>Питание</option>
          <option>Трансфер</option>
          <option>Мероприятия</option>
          <option>Сертификаты</option>
        </select>
      </div>

      <label class="y-choice" style="align-items:center">
        <input class="y-switch" type="checkbox" checked>
        <span>Применять автоматически при расчёте сделки</span>
      </label>
    </div>
  </section>

  <!-- Конструктор условий -->
  <section class="y-card">
    <div class="y-card__head">Когда действует</div>
    <div class="y-card__body y-stack">
      <fieldset class="y-fieldset y-stack">
        <div class="y-row">
          <span class="y-muted y-small">Выполняются</span>
          <select class="y-select y-select--sm cond-join" aria-label="Связка условий">
            <option value="all" selected>все условия (И)</option>
            <option value="any">любое из условий (ИЛИ)</option>
          </select>
        </div>
        <div class="cond-row">
          <select class="y-select" aria-label="Поле">
            <option value="sum" selected>Сумма сделки</option>
            <option value="weekday">День недели</option>
            <option value="segment">Сегмент клиента</option>
          </select>
          <select class="y-select" aria-label="Оператор">
            <option value="gte" selected>≥</option>
            <option value="gt">&gt;</option>
            <option value="eq">=</option>
            <option value="between">между</option>
          </select>
          <div class="cond-val">
            <div class="y-input-group">
              <input class="y-input" inputmode="decimal" value="10000" aria-label="Значение">
              <span class="y-input-group__suffix">₽</span>
            </div>
          </div>
          <button class="y-btn y-btn--ghost y-btn--icon" type="button" aria-label="Убрать условие">
            <svg class="y-icon"><use href="#i-x"/></svg>
          </button>
        </div>
      </fieldset>
      <div class="y-row">
        <button class="y-btn y-btn--sm" type="button"><svg class="y-icon"><use href="#i-plus"/></svg>Условие</button>
        <button class="y-btn y-btn--sm" type="button"><svg class="y-icon"><use href="#i-plus"/></svg>Группа</button>
      </div>
    </div>
  </section>
</form>
```

---

## 4. Чек-лист перед сдачей экрана

- [ ] Главная кнопка «+ Добавить …» — справа сверху в шапке списка (или в правом верхнем углу над вложенной таблицей).
- [ ] Шапка карточки записи в слайдере чистая — без кнопки «Добавить».
- [ ] Нижняя плашка сохранения (`y-actionbar`) скрыта (`hidden`), пока пользователь ничего не изменил.
- [ ] Выделение строк таблицы показывает `y-actionbar` групповых действий; действия одной строки — в меню «⋯».
- [ ] Нет встроенных `<script>` (CSP), системных `alert`/`confirm`/`prompt`, зашитых `#hex` и примитивов `--y-p-*`.
- [ ] Проверены обе темы (`light` и `dark`) и узкий экран (390 px).

// Сквозные тесты шаблона «Плюс один» (решение 7А, 02.12): настоящий Chromium, ядро из ../yadro_base со стендом ядра,
// шаблон установлен и включён. На 1280 и 390 px; снимки светлой и тёмной темы — в test-results/.
//
//   npm run build && npm run e2e
//
// Без sudo системные библиотеки браузера — как в docs/dev-setup.md ядра (LD_LIBRARY_PATH).
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type BrowserContext, type FrameLocator, type Page } from 'playwright';
import { patchRule, startTemplateStand } from './stand.ts';

const SHOTS = join(import.meta.dirname, '..', 'test-results');
const WIDTHS = [{ name: 'ПК', width: 1280, height: 860, phone: false }, { name: 'телефон', width: 390, height: 844, phone: true }] as const;

let stand: Awaited<ReturnType<typeof startTemplateStand>>;
let browser: Browser;
const errors: string[] = [];


before(async () => {
  stand = await startTemplateStand();
  browser = await chromium.launch();
  mkdirSync(SHOTS, { recursive: true });
});
after(async () => {
  await browser?.close();
  await stand?.close();
});

async function context(width: number, height: number, theme: 'light' | 'dark' = 'light'): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: theme, locale: 'ru-RU', timezoneId: 'Europe/Moscow' });
  ctx.setDefaultTimeout(10_000);
  const page = await ctx.newPage();
  // Шаблон не ходит наружу: всё — с адреса ядра (Ин-67, CSP).
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(stand.origin) && !u.startsWith('data:') && !u.startsWith('blob:') && u !== 'about:blank') errors.push(u); });
  page.on('pageerror', (e) => errors.push(`ошибка страницы: ${e.message}`));
  return { ctx, page };
}

/** Войти на адресе path: форма входа — страница ядра (Ин-62). */
async function enter(page: Page, login: string, path = '/'): Promise<FrameLocator> {
  await page.goto(`${stand.origin}${path}`);
  await page.getByLabel('Логин').fill(login);
  await page.getByLabel('Пароль').fill(stand.password);
  await page.getByRole('button', { name: 'Войти' }).click();
  const shell = page.frameLocator('iframe.shell-frame');
  await shell.locator('.app').waitFor();
  return shell;
}

/**
 * Открыть меню на телефоне: кнопкой «Меню» в шапке, если меню ещё не открыто (на «/» и в «Чатах» без чата оно
 * на весь экран само). На ПК меню всегда видно.
 */
async function openMenu(shell: FrameLocator, phone: boolean): Promise<void> {
  if (!phone || await shell.locator('aside.side.open').count()) return;
  await shell.getByRole('button', { name: 'Меню', exact: true }).click();
  await shell.locator('aside.side.open').waitFor();
}

/** Пункт меню (ссылка); на телефоне меню сначала открывается. */
async function menu(shell: FrameLocator, phone: boolean, name: string | RegExp): Promise<void> {
  await openMenu(shell, phone);
  await shell.locator('aside.side').getByRole('link', { name, exact: typeof name === 'string' }).click();
}

/** Раздел меню (приложение): раскрыть или свернуть до нужного положения. */
async function section(shell: FrameLocator, phone: boolean, title: string, open: boolean): Promise<void> {
  await openMenu(shell, phone);
  const b = shell.locator('aside.side').getByRole('button', { name: title, exact: true });
  if ((await b.getAttribute('aria-expanded')) !== String(open)) await b.click();
  await shell.locator('aside.side').getByRole('button', { name: title, exact: true, expanded: open }).waitFor();
}

/**
 * Пускает ли ядро PUT из рамки (Origin: null). Ядро до исправления отвечает на предварительный запрос CORS без PUT —
 * тогда личные настройки шаблона (/me/settings, Ин-60) живут только до перезагрузки.
 */
async function putFromFrame(): Promise<boolean> {
  const r = await fetch(`${stand.origin}/api/v1/me/settings`, { method: 'OPTIONS', headers: { origin: 'null', 'access-control-request-method': 'PUT' } });
  return (r.headers.get('access-control-allow-methods') ?? '').split(/,\s*/).includes('PUT');
}

/**
 * Пускает ли ядро загрузки из рамки шаблона: allow-downloads в CSP файлов шаблона (и в атрибуте рамки — ядро 0.16.1).
 * Без него браузер не скачивает файл из песочницы.
 */
async function downloadsInFrame(): Promise<boolean> {
  const r = await fetch(`${stand.origin}/apps/main/ui/`);
  return /^sandbox [^;]*\ballow-downloads\b/.test(r.headers.get('content-security-policy') ?? '');
}

/** Уведомления робота «Напомнить» у Иванова — через API под администратором. */
async function reminders(): Promise<number> {
  const r = await stand.db.call('POST', '/objects/notification/records/query', {
    cookie: stand.admin,
    body: { where: [{ field: 'responsible', op: 'eq', value: stand.db.e.ivanov }, { field: 'text', op: 'contains', value: 'Напоминание по сделке' }], limit: 500, fields: ['text'] },
  });
  assert.equal(r.status, 200, r.text);
  return (r.json.items as unknown[]).length;
}

/**
 * Вид «Все записи»: свой сохранённый вид другого теста (первый в списке) не должен мешать. Список «Вид» — свой список
 * кита 2 (kit.js заменяет select.y-select): открыть и выбрать строку.
 */
async function allRecords(shell: FrameLocator): Promise<void> {
  // Без сохранённых видов списка «Вид» нет (2.3): тогда и так «Все записи». Таблица или доска появляются после видов.
  await shell.locator('table.y-table, .kanban').first().waitFor();
  const pick = shell.getByRole('combobox', { name: 'Вид' });
  if (!(await pick.count())) return;
  await pick.click();
  await shell.getByRole('option', { name: 'Все записи', exact: true }).click();
}

/** Правка модели или прав администратором — «в это время» у сотрудника открыт экран. */
async function change(...ops: Record<string, unknown>[]): Promise<void> {
  const r = await stand.db.call('POST', '/model/changes', { cookie: stand.admin, body: { ops } });
  assert.ok(r.status < 300, r.text);
}

/** Сотрудник вернулся на вкладку: шаблон перечитывает права и модель (так — на любом ядре). Ждёт сами запросы. */
async function backToTab(page: Page): Promise<void> {
  const read = ['/me', '/model', '/apps'].map((p) => page.waitForResponse((r) => new URL(r.url()).pathname === `/api/v1${p}`));
  for (const f of page.frames()) if (new URL(f.url()).pathname.startsWith('/apps/main/ui/')) await f.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
  await Promise.all(read);
}

/** Сообщает ли ядро шаблону об изменении прав (watchAccess, ядро 0.44.0). */
const coreTellsAccess = async () => (await (await fetch(`${stand.origin}/core/yadro.js`)).text()).includes('watchAccess');

const shot = (page: Page, name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });
const path = (page: Page) => new URL(page.url()).pathname + new URL(page.url()).search + new URL(page.url()).hash;

for (const w of WIDTHS) {
  describe(`шаблон «Плюс один»: ${w.name} ${w.width}px`, () => {
    test('сотрудник без флажков: «/» — первый экран приложения (на телефоне — меню), в меню только приложения; тёмная тема', async () => {
      // Название системы — из «Основных» ядра (GET /system); заголовок вкладки — «<страница> — <название>».
      const sys = await stand.db.call('GET', '/system', { cookie: stand.admin });
      assert.equal(sys.status, 200, sys.text);
      const name = String(sys.json.name ?? '').trim() || 'Ядро';
      for (const theme of ['light', 'dark'] as const) {
        const { ctx, page } = await context(w.width, w.height, theme);
        const shell = await enter(page, 'kuznetsov');
        const side = shell.locator('aside.side');
        if (w.phone) {
          // На телефоне «/» — меню на весь экран: раздел выбирает сам сотрудник.
          await shell.locator('aside.side.full').waitFor();
          assert.equal(new URL(page.url()).pathname, '/');
          await shot(page, `menu-${theme}-${w.width}`);
        } else {
          // На ПК «/» сразу открывает первый экран первого приложения (без «Главной»-заглушки).
          await page.waitForURL((u) => u.pathname.startsWith('/a/'));
          await shell.locator('aside.side [aria-current="page"]').waitFor();
          await page.waitForFunction((n) => document.title.endsWith(` — ${n}`), name);
          await shot(page, `home-${theme}-${w.width}`);
        }
        await openMenu(shell, w.phone);
        await side.getByRole('button', { name: 'Касса для сквозных тестов', exact: true }).waitFor();
        await side.getByRole('button', { name: 'Экран для сквозных тестов', exact: true }).waitFor();
        // Зашитых разделов нет (В1А, 17.12): ни «Оргструктуры», ни «Сотрудников», «Структуры», «Ролей».
        assert.equal(await side.getByRole('button', { name: 'Оргструктура' }).count(), 0, 'без «Оргструктуры»');
        for (const n of ['Сотрудники', 'Структура', 'Роли']) assert.equal(await side.getByRole('link', { name: n, exact: true }).count(), 0, n);
        // Объекты и справочники в меню не выносятся (В1А, 16.12); приложение чатов — во вкладке «Чаты», не в меню.
        for (const n of ['Сделки', 'Компании', 'Валюты', 'Уведомления']) assert.equal(await side.getByRole('link', { name: n, exact: true }).count(), 0, n);
        assert.equal(await side.getByRole('button', { name: 'Чаты для сквозных тестов' }).count(), 0);
        await side.locator('.me-row').getByText(/^Кузнецов/).waitFor();
        assert.equal(await shell.getByRole('link', { name: /^Уведомления/ }).count(), 0, 'без колокольчика');
        if (theme === 'dark') assert.equal(await shell.locator('html').getAttribute('data-theme'), 'dark');
        await ctx.close();
      }
    });

    test('прежние адреса /org/… ведут на «/»; свёрнутый раздел приложения запоминается', async (t) => {
      const { ctx, page } = await context(w.width, w.height);
      const shell = await enter(page, 'ivanov', '/org/structure');
      // На ПК — первый экран приложения; на телефоне — «/» с меню на весь экран (а не вечный индикатор загрузки).
      if (w.phone) {
        await page.waitForURL((u) => u.pathname === '/');
        await shell.locator('aside.side.full').waitFor();
      } else await page.waitForURL((u) => u.pathname.startsWith('/a/'));
      assert.equal(await shell.locator('.tree').count(), 0, 'без «Структуры»');
      const side = shell.locator('aside.side');
      await section(shell, w.phone, 'Касса для сквозных тестов', true);
      await side.getByRole('link', { name: 'Касса', exact: true }).waitFor();
      await section(shell, w.phone, 'Касса для сквозных тестов', false);
      await side.getByRole('link', { name: 'Касса', exact: true }).waitFor({ state: 'detached' });
      // После перезагрузки — только если ядро пускает PUT из рамки (см. putFromFrame).
      if (await putFromFrame()) {
        await page.waitForTimeout(300);
        await page.reload();
        const again = page.frameLocator('iframe.shell-frame');
        await again.locator('.app').waitFor();
        await openMenu(again, w.phone);
        // На ПК «/» открыл экран «Кассы» — раздел с активным пунктом раскрыт; свёрнутость проверяем, если активен другой.
        const b = again.locator('aside.side').getByRole('button', { name: 'Касса для сквозных тестов', exact: true });
        await b.waitFor();
        if (!(await again.locator('aside.side [aria-current="page"]').count())) assert.equal(await b.getAttribute('aria-expanded'), 'false');
      } else t.diagnostic('ядро не пускает PUT из рамки: настройки шаблона живут до перезагрузки');
      await ctx.close();
    });

    test('дата сделки без времени и запрет частичного сохранения', async () => {
      const { ctx, page } = await context(w.width, w.height);
      let id = '';
      try {
        const original = '2026-12-20T05:35:00Z';
        id = await stand.db.create('deal', { title: 'Проверка дат', responsible: stand.db.e.ivanov, stage: 'new', start_at: original });
        const read = async () => (await stand.db.call('GET', '/records/' + id, { cookie: stand.admin })).json.values;
        const shell = await enter(page, 'ivanov', '/o/deal?rec=' + id);
        const card = shell.getByRole('dialog', { name: 'Проверка дат' });
        const start = card.locator('#f-start_at__btn input');
        const end = card.locator('#f-end_at__btn input');
        const save = card.getByRole('button', { name: 'Сохранить', exact: true });
        await start.waitFor({ timeout: 8000 });
        const time = (await start.inputValue()).slice(-5);
        await start.fill('28.12.2026');
        await card.getByLabel('Название').fill('Изменённая сделка');
        assert.equal(await start.inputValue(), '28.12.2026 ' + time);
        await end.fill('31.02.2026');
        await save.click();
        await card.getByText('Введите существующую дату в формате ДД.ММ.ГГГГ').waitFor({ timeout: 2500 });
        assert.equal((await read()).title, 'Проверка дат');
        await end.fill('29.12.2026 24:10');
        await save.click();
        await card.getByText('Введите время в формате ЧЧ:ММ от 00:00 до 23:59').waitFor({ timeout: 2500 });
        assert.equal(Date.parse((await read()).start_at), Date.parse(original));
        await end.fill('29.12.2026');
        await save.click();
        await shell.getByText('Сохранено').waitFor({ timeout: 5000 });
        const values = await read();
        assert.equal(values.title, 'Изменённая сделка');
        assert.equal(Date.parse(values.start_at), Date.parse('2026-12-28T05:35:00Z'));
        await page.reload();
        const reopened = shell.getByRole('dialog', { name: 'Изменённая сделка' });
        assert.equal(await reopened.locator('#f-start_at__btn input').inputValue(), '28.12.2026 ' + time);
        assert.equal(await reopened.locator('#f-end_at__btn input').inputValue(), '29.12.2026 12:00');
        await reopened.getByLabel('Название').fill('Изменение с календарём');
        // Поле — к верху карточки: иначе на ПК открытый календарь закрывает кнопку «Сохранить».
        await reopened.locator('#f-end_at__btn').evaluate((el) => el.scrollIntoView({ block: 'start' }));
        await reopened.locator('#f-end_at__btn button').click();
        const popup = shell.locator('.y-calendar');
        await popup.locator('.y-calendar__time').fill('25:00');
        const submit = reopened.getByRole('button', { name: 'Сохранить', exact: true });
        await submit.press('Enter');
        await shell.getByText('Примените дату в календаре или закройте его').waitFor({ timeout: 2500 });
        assert.equal((await read()).title, 'Изменённая сделка');
        await submit.click();
        await reopened.getByText('Введите время в формате ЧЧ:ММ от 00:00 до 23:59').waitFor({ timeout: 2500 });
        assert.equal((await read()).title, 'Изменённая сделка');
        await popup.locator('.y-calendar__time').fill('17:15');
        await popup.getByRole('button', { name: 'Применить' }).click();
        await submit.click();
        await shell.getByText('Сохранено').waitFor({ timeout: 5000 });
        const saved = await read();
        assert.equal(saved.title, 'Изменение с календарём');
        assert.equal(Date.parse(saved.end_at) - Date.parse(values.end_at), 315 * 60000);
      } finally {
        await ctx.close();
        if (id) await stand.db.call('DELETE', '/records/' + id, { cookie: stand.admin });
      }
    });

    test('список и карточка: правка, история с откатом, журнал «через интерфейс main», файл', async (t) => {
      const { ctx, page } = await context(w.width, w.height);
      // Объектов в меню нет (В1А): список открывается по адресу.
      const shell = await enter(page, 'ivanov', '/o/deal');
      await allRecords(shell);
      await shell.getByRole('cell', { name: 'Поставка станков' }).waitFor();
      assert.equal(await shell.getByText('Тайная сделка').count(), 0, 'чужая сделка не видна (права сотрудника)');
      await shot(page, `list-light-${w.width}`);
      await shell.getByRole('cell', { name: 'Поставка станков' }).click();
      const card = shell.getByRole('dialog', { name: 'Поставка станков' });
      await card.waitFor();
      assert.match(path(page), /^\/o\/deal\?rec=[0-9a-f-]{36}$/);
      await shot(page, `card-light-${w.width}`);
      const title = `Поставка станков ${w.width}`;
      await card.getByLabel('Название').fill(title);
      await card.getByRole('button', { name: 'Сохранить' }).click();
      await shell.getByText('Сохранено').waitFor();
      // Журнал: автор — Иванов, через что — шаблон main (06-ui-shell.md, А-33).
      const rec = new URL(page.url()).searchParams.get('rec') as string;
      const h = await stand.db.call('GET', `/records/${rec}/history?limit=5`, { cookie: stand.admin });
      assert.deepEqual(h.json.items[0].via, { kind: 'shell', id: 'main' });
      await shell.getByRole('dialog', { name: title }).getByRole('tab', { name: 'История' }).click();
      await shell.getByRole('button', { name: 'Откатить изменение' }).first().click();
      await shell.getByText('Откачено').waitFor();
      await shell.getByRole('tab', { name: 'Поля' }).click();
      await shell.getByRole('dialog', { name: 'Поставка станков' }).waitFor();
      // Файл: прикрепить и скачать из рамки — только если ядро пускает загрузки (см. downloadsInFrame).
      const fname = `договор-${w.width}.txt`;
      await card.locator('input[type=file]').first().setInputFiles({ name: fname, mimeType: 'text/plain', buffer: Buffer.from('текст договора') });
      const fileBtn = card.getByRole('button', { name: fname });
      await fileBtn.waitFor();
      if (await downloadsInFrame()) {
        const [d] = await Promise.all([page.waitForEvent('download'), fileBtn.click()]);
        assert.equal(d.suggestedFilename(), fname);
        assert.equal(await readFile(await d.path(), 'utf8'), 'текст договора');
      } else t.diagnostic('ядро не пускает загрузки из рамки шаблона: файл не скачать');
      // Esc закрывает карточку; «Назад» браузера возвращает её (адрес — в строке страницы ядра).
      await page.keyboard.press('Escape');
      await shell.getByRole('dialog').waitFor({ state: 'detached' });
      await page.waitForURL((u) => u.pathname === '/o/deal' && !u.search);
      await page.goBack();
      await shell.getByRole('dialog', { name: 'Поставка станков' }).waitFor();
      await ctx.close();
    });

    test('кнопка робота: тост и одно уведомление, без колокольчика', async () => {
      const { ctx, page } = await context(w.width, w.height);
      const shell = await enter(page, 'ivanov', `/r/${stand.deals.rollout}`);
      const card = shell.getByRole('dialog', { name: 'Внедрение CRM' });
      await card.waitFor();
      assert.equal(path(page), `/o/deal?rec=${stand.deals.rollout}`, '/r/<запись> открывает карточку поверх списка');
      const before = await reminders();
      await card.getByRole('button', { name: 'Напомнить' }).click();
      await shell.getByText('«Напомнить» выполнен').waitFor();
      assert.equal(await reminders(), before + 1, 'нажатие создало одно уведомление Иванову');
      assert.equal(await shell.getByRole('link', { name: /^Уведомления/ }).count(), 0, 'уведомлений в шаблоне нет');
      await ctx.close();
    });

    test('свой вид — своим диалогом (prompt в рамке не работает); канбан', async () => {
      const { ctx, page } = await context(w.width, w.height);
      const shell = await enter(page, 'ivanov', '/o/deal');
      await allRecords(shell);
      await shell.getByRole('cell', { name: /Внедрение CRM/ }).waitFor();
      await shell.getByRole('button', { name: 'Канбан' }).click();
      await shell.locator('.kanban').getByText('Внедрение CRM').waitFor();
      await shell.getByTitle('Сохранить вид').click();
      const dlg = shell.getByRole('alertdialog', { name: 'Сохранить вид' });
      await dlg.getByLabel('Название вида').fill(`Доска ${w.width}`);
      await dlg.getByRole('button', { name: 'Сохранить' }).click();
      await shell.getByText('Вид сохранён').waitFor();
      assert.match(path(page), /^\/o\/deal\?view=[0-9a-f-]{36}$/);
      await shell.locator('select.y-select option', { hasText: `Доска ${w.width} · мой` }).waitFor({ state: 'attached' });
      await shot(page, `kanban-light-${w.width}`);
      await allRecords(shell);
      await shell.getByRole('cell', { name: /Внедрение CRM/ }).waitFor();
      await ctx.close();
    });

    test('фильтр: условия своего вида видны и снимаются; в окне колонок нет «Сохранить для всех»', async () => {
      const { ctx, page } = await context(w.width, w.height);
      let shell = await enter(page, 'ivanov', '/o/deal');
      await allRecords(shell);
      await shell.getByRole('cell', { name: /Поставка станков/ }).waitFor();
      await shell.getByRole('button', { name: 'Фильтр', exact: true }).click();
      let pop = shell.getByRole('dialog', { name: 'Фильтр' });
      await pop.getByRole('combobox', { name: 'Поле' }).click();
      await shell.getByRole('option', { name: 'Название', exact: true }).click();
      await pop.getByRole('textbox', { name: 'Значение' }).fill('Внедрение');
      await pop.getByRole('button', { name: 'Найти' }).click();
      await shell.getByRole('cell', { name: /Поставка станков/ }).waitFor({ state: 'detached' });
      await shell.getByRole('cell', { name: /Внедрение CRM/ }).waitFor();
      await shell.getByTitle('Сохранить вид').click();
      const dlg = shell.getByRole('alertdialog', { name: 'Сохранить вид' });
      await dlg.getByLabel('Название вида').fill(`Фильтр ${w.width}`);
      await dlg.getByRole('button', { name: 'Сохранить' }).click();
      await shell.getByText('Вид сохранён').waitFor();
      // Свой вид с условием заново: условие вида — в окне фильтра, его видно и можно снять (в 2.3.7 оно было невидимым).
      await page.reload();
      shell = page.frameLocator('iframe.shell-frame');
      await shell.getByRole('cell', { name: /Внедрение CRM/ }).waitFor();
      assert.equal(await shell.getByRole('cell', { name: /Поставка станков/ }).count(), 0, 'условие вида действует');
      const btn = shell.getByRole('button', { name: 'Фильтр', exact: true });
      await btn.click();
      pop = shell.getByRole('dialog', { name: 'Фильтр' });
      assert.equal(await pop.getByRole('textbox', { name: 'Значение' }).inputValue(), 'Внедрение');
      await pop.getByRole('button', { name: 'Сбросить' }).click();
      await shell.getByRole('cell', { name: /Поставка станков/ }).waitFor();
      assert.doesNotMatch((await btn.getAttribute('class')) ?? '', /y-btn--primary/, 'условий не осталось');
      // Колонки: «Сохранить» есть, «Сохранить для всех» нет — общие колонки сессией шаблона не сохраняются (А-33).
      await shell.getByRole('button', { name: 'Колонки', exact: true }).click();
      const cols = shell.getByRole('dialog', { name: /^Колонки: / });
      await cols.getByRole('button', { name: /^Убрать: / }).first().click();
      await cols.getByRole('button', { name: 'Сохранить', exact: true }).waitFor();
      assert.equal(await cols.getByRole('button', { name: 'Сохранить для всех' }).count(), 0);
      await cols.getByRole('button', { name: 'Отмена' }).click();
      await cols.waitFor({ state: 'detached' });
      await ctx.close();
    });

    test('фильтр по дате: без времени — сутки целиком, неверная дата не снимает условие молча', async () => {
      const { ctx, page } = await context(w.width, w.height);
      const made: string[] = [];
      try {
        // Пояс компании в стенде — Москва: 9 января 23:59:30, 10 января 00:00, 14:00 и 23:59:30, 11 января 00:00.
        for (const [title, start_at] of [['Срок 1', '2031-01-09T20:59:30Z'], ['Срок 2', '2031-01-09T21:00:00Z'], ['Срок 3', '2031-01-10T11:00:00Z'],
          ['Срок 4', '2031-01-10T20:59:30Z'], ['Срок 5', '2031-01-10T21:00:00Z']]) {
          made.push(await stand.db.create('deal', { title, responsible: stand.db.e.ivanov, stage: 'new', start_at }));
        }
        const shell = await enter(page, 'ivanov', '/o/deal');
        await allRecords(shell);
        const rows = shell.getByRole('cell', { name: /^Срок \d$/ });
        /** Дождаться ровно этих сделок теста в списке. */
        const listed = async (want: string) => {
          let got = '';
          for (let k = 0; k < 50 && got !== want; k++) {
            if (k) await page.waitForTimeout(200);
            got = (await rows.allTextContents()).map((x) => x.replace(/\D/g, '')).sort().join('');
          }
          assert.equal(got, want);
        };
        await listed('12345');
        await shell.getByRole('button', { name: 'Фильтр', exact: true }).click();
        const pop = shell.getByRole('dialog', { name: 'Фильтр' });
        await pop.getByRole('combobox', { name: 'Поле' }).click();
        await shell.getByRole('option', { name: 'Начало', exact: true }).click();
        await pop.getByRole('combobox', { name: 'Условие' }).click();
        await shell.getByRole('option', { name: /^не меньше$/i }).click();
        const date = pop.locator('.y-datetime > input');
        const find = pop.getByRole('button', { name: 'Найти' });
        const wrong = pop.getByText('Введите существующую дату в формате ДД.ММ.ГГГГ');

        await date.fill('31.02.2031');
        await find.click();
        await wrong.waitFor();
        assert.equal(await pop.count(), 1, 'окно фильтра не закрылось');
        await date.fill('10.01.2031 24:10');
        await find.click();
        await pop.getByText('Введите время в формате ЧЧ:ММ от 00:00 до 23:59').waitFor();
        // Условию «пусто» дата не нужна — ошибка уходит вместе с полем.
        await pop.getByRole('combobox', { name: 'Условие' }).click();
        await shell.getByRole('option', { name: /^пусто$/i }).click();
        await date.waitFor({ state: 'detached' });
        assert.equal(await pop.locator('.err').count(), 0);
        await pop.getByRole('combobox', { name: 'Условие' }).click();
        await shell.getByRole('option', { name: /^не меньше$/i }).click();

        // Календарь открыт, день выбран, но не применён; «Найти» — с клавиатуры.
        await pop.getByRole('button', { name: 'Открыть календарь' }).click();
        await shell.locator('.y-calendar .y-calendar__day').first().click();
        await find.press('Enter');
        await shell.getByText('Примените дату в календаре или закройте его').waitFor();
        assert.equal(await pop.count(), 1);
        await page.keyboard.press('Escape');
        await shell.locator('.y-calendar').waitFor({ state: 'detached' });

        const op = async (name: RegExp) => {
          await pop.getByRole('combobox', { name: 'Условие' }).click();
          await shell.getByRole('option', { name }).click();
        };
        const reopen = () => shell.getByRole('button', { name: 'Фильтр', exact: true }).click();
        await date.fill('10.01.2031');
        await find.click();
        await listed('2345');
        for (const [name, want] of [[/^меньше$/i, '1'], [/^не больше$/i, '1234'], [/^больше$/i, '5'], [/^равно$/i, '234']] as const) {
          await reopen();
          assert.equal(await date.inputValue(), '10.01.2031', 'окно показывает дату, как её ввели');
          await op(name);
          await find.click();
          await listed(want);
        }
        // «Равно» возвращается одной строкой; то же число со временем 00:00 — уже момент, а не сутки.
        await reopen();
        await date.first().waitFor();
        assert.equal(await date.count(), 1);
        assert.match((await pop.getByRole('combobox', { name: 'Условие' }).textContent()) ?? '', /^\s*равно\s*$/i);
        await date.fill('10.01.2031 00:00');
        await find.click();
        await listed('2');
        // Календарь: день без времени — тоже сутки.
        await reopen();
        await pop.getByRole('button', { name: 'Открыть календарь' }).click();
        await shell.locator('.y-calendar__time').fill('');
        await shell.locator('.y-calendar [data-d="2031-01-11"]').click();
        await shell.locator('.y-calendar').getByRole('button', { name: 'Применить' }).click();
        assert.equal(await date.inputValue(), '11.01.2031');
        await find.click();
        await listed('5');
      } finally {
        await ctx.close();
        for (const id of made) await stand.db.call('DELETE', '/records/' + id, { cookie: stand.admin });
      }
    });

    test('колонки: общий вид ядра «Колонки по умолчанию» — колонки «Всех записей»; свои — запоминаются (в «Всех записях» и в своём виде)', async () => {
      // Колонки «для всех» сохраняет в /config_core сотрудник с правом «Модель: изменять» — здесь администратор через API.
      const m = await stand.db.call('GET', '/model', { cookie: stand.admin });
      assert.equal(m.status, 200, m.text);
      const deal = (m.json.objects as { key: string; fields: { id: string; title: string }[] }[]).find((x) => x.key === 'deal');
      const titleOf = (id: string) => deal?.fields.find((f) => f.id === id)?.title as string;
      const [name, stage, company] = [titleOf('title'), titleOf('stage'), titleOf('company')];
      assert.ok(name && stage && company, 'поля сделки');
      const v = await stand.db.call('POST', '/objects/deal/views', {
        cookie: stand.admin,
        body: { title: 'Колонки по умолчанию', shared: true, kind: 'table', columns: ['title', 'stage'], sort: [], where: [], groupBy: null, widths: {} },
      });
      assert.equal(v.status, 201, v.text);
      const { ctx, page } = await context(w.width, w.height);
      // Личные настройки шаблона — PUT /me/settings без ожидания ответа: перед перезагрузкой ждём его.
      const settingsSaved = () => page.waitForResponse((r) => r.request().method() === 'PUT' && r.url().includes('/me/settings'));
      const colsDialog = async (shell: FrameLocator) => {
        await shell.getByRole('button', { name: 'Колонки', exact: true }).click();
        return shell.getByRole('dialog', { name: /^Колонки: / });
      };
      try {
        let shell = await enter(page, 'ivanov', '/o/deal');
        await allRecords(shell);
        await shell.getByRole('cell', { name: /Поставка станков/ }).waitFor();
        // Свои колонки от прошлого упавшего прогона — снять, чтобы начать с колонок общего вида.
        let cols = await colsDialog(shell);
        const reset = cols.getByRole('button', { name: 'Сбросить' });
        if (await reset.count()) await reset.click(); else await cols.getByRole('button', { name: 'Закрыть' }).click();
        await cols.waitFor({ state: 'detached' });
        await shell.getByRole('columnheader', { name: stage }).waitFor();
        assert.equal(await shell.getByRole('columnheader', { name: company }).count(), 0, 'колонки — из общего вида колонок');
        assert.equal(await shell.locator('select.y-select option', { hasText: 'Колонки по умолчанию' }).count(), 0, 'в списке видов его нет');
        // «Все записи»: убрать «Этап» — после перезагрузки его нет.
        cols = await colsDialog(shell);
        await cols.getByRole('button', { name: `Убрать: ${stage}` }).click();
        let saved = settingsSaved();
        await cols.getByRole('button', { name: 'Сохранить', exact: true }).click();
        await shell.getByText('Колонки сохранены').waitFor();
        await saved;
        await shell.getByRole('columnheader', { name: stage }).waitFor({ state: 'detached' });
        await page.reload();
        shell = page.frameLocator('iframe.shell-frame');
        await allRecords(shell);
        await shell.getByRole('cell', { name: /Поставка станков/ }).waitFor();
        assert.equal(await shell.getByRole('columnheader', { name: stage }).count(), 0, 'свои колонки запомнились');
        await shell.getByRole('columnheader', { name }).waitFor();
        // «Сбросить» — снова колонки общего вида.
        cols = await colsDialog(shell);
        saved = settingsSaved();
        await cols.getByRole('button', { name: 'Сбросить' }).click();
        await shell.getByText('Колонки сброшены').waitFor();
        await saved;
        await shell.getByRole('columnheader', { name: stage }).waitFor();
        // Свой вид: колонки — в самом виде; «Все записи» от этого не меняются.
        await shell.getByTitle('Сохранить вид').click();
        const dlg = shell.getByRole('alertdialog', { name: 'Сохранить вид' });
        await dlg.getByLabel('Название вида').fill(`Колонки ${w.width}`);
        await dlg.getByRole('button', { name: 'Сохранить' }).click();
        await shell.getByText('Вид сохранён').waitFor();
        cols = await colsDialog(shell);
        await cols.getByRole('button', { name: `Убрать: ${stage}` }).click();
        await cols.getByRole('button', { name: 'Сохранить', exact: true }).click();
        await shell.getByText('Колонки сохранены').waitFor();
        await shell.getByRole('columnheader', { name: stage }).waitFor({ state: 'detached' });
        await page.waitForURL(/\?view=[0-9a-f-]{36}$/);
        await page.reload();
        shell = page.frameLocator('iframe.shell-frame');
        await shell.getByRole('cell', { name: /Поставка станков/ }).waitFor();
        assert.equal(await shell.getByRole('columnheader', { name: stage }).count(), 0, 'колонки своего вида сохранены в виде');
        await allRecords(shell);
        await shell.getByRole('columnheader', { name: stage }).waitFor();
      } finally {
        await ctx.close();
        await stand.db.call('DELETE', `/views/${v.json.id}`, { cookie: stand.admin });
      }
    });

    test('канбан: после «Показать ещё» правка карточки не теряет первые карточки', async () => {
      // 200 новых сделок Иванова — первая порция доски (200); прежние сделки уходят во вторую.
      const ops = Array.from({ length: 200 }, (_, i) => ({ op: 'create', object: 'deal', values: { title: `Пакет ${w.width}-${i}`, stage: 'new', responsible: stand.db.e.ivanov } }));
      const b = await stand.db.call('POST', '/batch', { cookie: stand.admin, body: { ops } });
      assert.equal(b.status, 200, b.text);
      const ids = (b.json.results as { id: string }[]).map((r) => r.id);
      const { ctx, page } = await context(w.width, w.height);
      try {
        const shell = await enter(page, 'ivanov', '/o/deal');
        await allRecords(shell);
        await shell.getByRole('button', { name: 'Канбан' }).click();
        const board = shell.locator('.kanban');
        // В колонке сначала 50 карточек — «Ещё N» раскрывает её целиком (раскрытие держится и после перечитывания).
        await board.getByRole('button', { name: /^Ещё \d+$/ }).first().click();
        const first = board.getByText(`Пакет ${w.width}-0`, { exact: true });
        await first.waitFor();
        assert.equal(await board.getByText('Внедрение CRM', { exact: true }).count(), 0, 'старая сделка — во второй порции');
        await shell.getByRole('button', { name: 'Показать ещё' }).click();
        await board.getByText('Внедрение CRM', { exact: true }).click();
        const card = shell.getByRole('dialog', { name: 'Внедрение CRM' });
        await card.getByLabel('Название').fill(`Внедрение CRM ${w.width}`);
        // Ждём перечитывания доски после сохранения: без этого проверка ниже прошла бы и на старой доске.
        const reread = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/objects/deal/records/query'));
        await card.getByRole('button', { name: 'Сохранить' }).click();
        await shell.getByText('Сохранено').waitFor();
        await reread;
        await page.keyboard.press('Escape');
        await shell.getByRole('dialog').waitFor({ state: 'detached' });
        // Доска перечитана в прежнем объёме: и первая порция, и исправленная карточка из второй — на месте.
        await first.waitFor();
        await board.getByText(`Внедрение CRM ${w.width}`, { exact: true }).waitFor();
      } finally {
        await ctx.close();
        // Прежнее название — другим тестам; новые сделки — в корзину.
        const r = await stand.db.call('PATCH', `/records/${stand.deals.rollout}`, { cookie: stand.admin, body: { values: { title: 'Внедрение CRM' } } });
        assert.equal(r.status, 200, r.text);
        const d = await stand.db.call('POST', '/batch', { cookie: stand.admin, body: { ops: ids.map((id) => ({ op: 'delete', id })) } });
        assert.equal(d.status, 200, d.text);
      }
    });

    test('права изменились при открытой карточке: черновик цел, открытое поле — со значением, отозванное не сохранить', async () => {
      // Кузнецов — без флажков: скрытого поля для него нет ни в модели, ни в записи (Иванов видит модель целиком).
      const roles = await stand.db.call('GET', '/roles', { cookie: stand.admin });
      const role = (roles.json as { id: string; title: string }[]).find((r) => r.title === 'Сотрудники')?.id;
      const secret = (access: string | null) => change({ op: 'setFieldRule', role, object: 'deal', field: 'my_secret', access });
      const title = `Сделка Кузнецова ${w.width}`;
      const deal = await stand.db.create('deal', { title, stage: 'new', responsible: stand.db.e.kuznetsov as string, my_secret: 'А-1' });
      const stored = async () => (await stand.db.call('GET', `/records/${deal}`, { cookie: stand.admin })).json.values as Record<string, unknown>;
      await secret('hidden');
      const { ctx, page } = await context(w.width, w.height);
      try {
        const shell = await enter(page, 'kuznetsov', `/o/deal?rec=${deal}`);
        const card = shell.getByRole('dialog');
        await card.getByLabel('Название').fill(`${title} — правка`);
        assert.equal(await card.getByLabel('Секрет').count(), 0, 'скрытого поля нет');

        await secret('write');
        await backToTab(page);
        await card.getByLabel('Секрет').waitFor();
        assert.equal(await card.getByLabel('Секрет').inputValue(), 'А-1', 'открытое поле — со значением из базы, а не пустое');
        assert.equal(await card.getByLabel('Название').inputValue(), `${title} — правка`, 'черновик цел');
        await card.getByRole('button', { name: 'Сохранить' }).click();
        await shell.getByText('Сохранено').waitFor();
        const v = await stored();
        assert.deepEqual([v.title, v.my_secret], [`${title} — правка`, 'А-1']);

        // Коллега изменил то же поле, пока сотрудник печатает: отметка держится и при дальнейшем вводе, до отмены.
        const colleague = card.getByText('Другой уже изменил это поле на: От коллеги');
        await card.getByLabel('Название').fill('Моя прав');
        const p = await stand.db.call('PATCH', `/records/${deal}`, { cookie: stand.admin, body: { values: { title: 'От коллеги' } } });
        assert.equal(p.status, 200, p.text);
        await backToTab(page);
        await colleague.waitFor();
        await card.getByLabel('Название').fill('Моя правка');
        assert.equal(await colleague.count(), 1, 'чужая правка не пропадает из виду');
        await card.getByRole('button', { name: 'Отменить правки' }).click();
        await colleague.waitFor({ state: 'detached' });

        // Допечатал, пока сохраняется: своя же правка — не «чужая».
        let release = () => {};
        const held = new Promise<void>((ok) => { release = ok; });
        await page.route(`**/api/v1/records/${deal}`, async (r) => { if (r.request().method() === 'PATCH') await held; await r.continue(); });
        await card.getByLabel('Название').fill('Первая часть');
        await card.getByRole('button', { name: 'Сохранить' }).click();
        await card.getByLabel('Название').fill('Первая часть и ещё');
        release();
        await shell.getByRole('dialog', { name: 'Первая часть', exact: true }).waitFor();
        assert.equal(await card.getByLabel('Название').inputValue(), 'Первая часть и ещё');
        assert.equal(await card.getByText('Другой уже изменил').count(), 0);
        await page.unroute(`**/api/v1/records/${deal}`);

        // Право менять отозвали: кнопки нет, о несохранённом сказано.
        await card.getByLabel('Название').fill('Не сохранится');
        await change({ op: 'setObjectRule', role, object: 'deal', rule: { read: 'all', create: 'none', update: 'none', delete: 'none' } });
        await backToTab(page);
        await card.getByText('правки в них не сохранятся: Название').waitFor();
        assert.equal(await card.getByRole('button', { name: 'Сохранить' }).count(), 0);
        await card.getByRole('button', { name: 'Убрать эти правки' }).click();
        await card.getByText('правки в них не сохранятся').waitFor({ state: 'detached' });
        assert.equal((await stored()).title, 'Первая часть');
      } finally {
        await ctx.close();
        await change({ op: 'setObjectRule', role, object: 'deal', rule: null });
        await secret(null);
        await stand.db.call('DELETE', `/records/${deal}`, { cookie: stand.admin });
      }
    });

    test('права или модель изменились при открытом списке: страница и выбор прежние, действия новые; сбой чтения повторяется', async (t) => {
      // Старше остальных — на второй странице: новое название покажет, что таблица перечитана.
      const beacon = await stand.db.create('deal', { title: `Маяк ${w.width}`, stage: 'new', responsible: stand.db.e.ivanov as string });
      const rename = async (title: string) => { const r = await stand.db.call('PATCH', `/records/${beacon}`, { cookie: stand.admin, body: { values: { title } } }); assert.equal(r.status, 200, r.text); };
      const ops = Array.from({ length: 120 }, (_, i) => ({ op: 'create', object: 'deal', values: { title: `Список ${w.width}-${i}`, stage: 'new', responsible: stand.db.e.ivanov } }));
      const b = await stand.db.call('POST', '/batch', { cookie: stand.admin, body: { ops } });
      assert.equal(b.status, 200, b.text);
      const ids = (b.json.results as { id: string }[]).map((r) => r.id);
      const { ctx, page } = await context(w.width, w.height);
      let was: Awaited<ReturnType<typeof patchRule>> = null;
      try {
        const checked = page.waitForResponse((r) => r.url().includes('/ops/revisions'), { timeout: 5000 }).catch(() => null);
        const shell = await enter(page, 'ivanov', '/o/deal');
        await allRecords(shell);
        await shell.getByRole('button', { name: 'Вперёд' }).click();
        await shell.getByText(/^Стр\. 2/).waitFor();
        await shell.locator('table.y-table tbody input[type=checkbox]').first().check();
        const same = async (what: string, title: string) => {
          await shell.getByText(title, { exact: true }).waitFor();
          await shell.getByText('Выбрано: 1').waitFor();
          assert.equal(await shell.getByText(/^Стр\. 2/).count(), 1, `${what}: страница прежняя`);
        };
        await rename(`Маяк ${w.width} А`);
        await backToTab(page);
        await same('возврат на вкладку', `Маяк ${w.width} А`);

        if (!(await coreTellsAccess())) { t.diagnostic('ядро не сообщает об изменении прав (нужно 0.44.0): только возврат на вкладку'); return; }
        await checked;
        const create = shell.getByRole('button', { name: 'Новая запись' });
        assert.equal(await create.count(), 1);
        // Первое чтение модели срывается: ядро больше не напомнит, шаблон повторяет сам.
        let failed = 0;
        await page.route('**/api/v1/model', (r) => (failed++ ? r.continue() : r.abort()));
        was = await patchRule(stand, stand.admin, 'Менеджеры', 'deal', { create: 'none' });
        await rename(`Маяк ${w.width} Б`);
        await page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
        await create.waitFor({ state: 'detached' });
        assert.ok(failed >= 2, 'сорванное чтение повторено');
        await same('смена прав', `Маяк ${w.width} Б`);
      } finally {
        await ctx.close();
        if (was) await patchRule(stand, stand.admin, 'Менеджеры', 'deal', was);
        const d = await stand.db.call('POST', '/batch', { cookie: stand.admin, body: { ops: [...ids, beacon].map((id) => ({ op: 'delete', id })) } });
        assert.equal(d.status, 200, d.text);
      }
    });

    test('закрыли поле сортировки на второй странице: список — с начала, без ошибки курсора', async () => {
      const roles = await stand.db.call('GET', '/roles', { cookie: stand.admin });
      const role = (roles.json as { id: string; title: string }[]).find((r) => r.title === 'Сотрудники')?.id;
      const ops = Array.from({ length: 120 }, (_, i) => ({ op: 'create', object: 'deal', values: { title: `Порядок ${w.width}-${i}`, stage: 'new', responsible: stand.db.e.kuznetsov, my_secret: `С-${i}` } }));
      const b = await stand.db.call('POST', '/batch', { cookie: stand.admin, body: { ops } });
      assert.equal(b.status, 200, b.text);
      const own = await stand.db.login('kuznetsov');
      const v = await stand.db.call('POST', '/objects/deal/views', { cookie: own, body: { title: 'По секрету', kind: 'table', columns: ['title', 'my_secret'], sort: [{ field: 'my_secret', dir: 'asc' }], where: [], groupBy: null, widths: {}, shared: false } });
      assert.ok(v.status < 300, v.text);
      const { ctx, page } = await context(w.width, w.height);
      try {
        const shell = await enter(page, 'kuznetsov', `/o/deal?view=${v.json.id}`);
        await shell.getByRole('button', { name: 'Вперёд' }).click();
        await shell.getByText(/^Стр\. 2/).waitFor();
        await change({ op: 'setFieldRule', role, object: 'deal', field: 'my_secret', access: 'hidden' });
        const [r] = await Promise.all([page.waitForResponse((x) => x.url().includes('/objects/deal/records/query')), backToTab(page)]);
        assert.equal(r.status(), 200, await r.text());
        await shell.getByText(/^Стр\. 1/).waitFor();
        assert.equal(await shell.locator('.toast.bad').count(), 0);
      } finally {
        await ctx.close();
        await change({ op: 'setFieldRule', role, object: 'deal', field: 'my_secret', access: null });
        await stand.db.call('DELETE', `/views/${v.json.id}`, { cookie: own });
        const d = await stand.db.call('POST', '/batch', { cookie: stand.admin, body: { ops: (b.json.results as { id: string }[]).map((x) => ({ op: 'delete', id: x.id })) } });
        assert.equal(d.status, 200, d.text);
      }
    });

    test('экраны приложений: fill, внутренний путь и «Назад», переход на другое приложение, открыть запись', async () => {
      const { ctx, page } = await context(w.width, w.height);
      // Иванов: экран tui открывает его сделку (права экрана — приложение ∩ сотрудник, Пр-24).
      const shell = await enter(page, 'ivanov');
      await section(shell, w.phone, 'Касса для сквозных тестов', true);
      await shell.locator('aside.side').getByRole('link', { name: 'Касса', exact: true }).click();
      await page.waitForURL((u) => u.pathname === '/a/tkit/');
      const screen = shell.frameLocator('iframe.y-frame');
      await screen.getByText('Касса: app через screen').waitFor();
      // fill: рамка — на всю область (на ПК шапки шаблона нет, на телефоне — 48 px).
      const box = await shell.locator('iframe.y-frame').boundingBox();
      assert.ok(box && box.height >= w.height - 64 - 2, `высота рамки fill: ${box?.height}`);
      if (!w.phone) {
        assert.equal(await shell.locator('header.top').isVisible(), false, 'fill на ПК — без шапки шаблона');
        await shell.locator('aside.side').getByRole('link', { name: 'Касса', exact: true }).and(shell.locator('[aria-current="page"]')).waitFor();
      }
      await shot(page, `screen-fill-light-${w.width}`);
      await screen.getByRole('button', { name: 'Шаг 2' }).click();
      await page.waitForURL(/\/a\/tkit\/#\/step\/2$/);
      await page.goBack();
      await screen.getByText('Путь: /').waitFor();
      assert.equal(path(page), '/a/tkit/');
      await screen.getByRole('button', { name: 'К экрану tui' }).click();
      await page.waitForURL(/\/a\/tui\/$/);
      const tui = shell.frameLocator('iframe.y-frame');
      await tui.getByText('Экран: app через screen').waitFor();
      await tui.getByRole('button', { name: 'Открыть запись' }).click();
      await page.waitForURL(/\/o\/deal\?rec=/);
      await shell.getByRole('dialog').waitFor();
      await page.goBack();
      await page.waitForURL(/\/a\/tui\/$/);
      await shell.frameLocator('iframe.y-frame').getByText('Экран: app через screen').waitFor();
      await ctx.close();
    });

    test('«Чаты»: список — в меню, переписка — справа, путь чата — в адресе и «Назад»', async () => {
      const { ctx, page } = await context(w.width, w.height);
      let shell = await enter(page, 'ivanov', '/chats');
      await shell.getByRole('tab', { name: 'Чаты', selected: true }).waitFor();
      const list = shell.frameLocator('aside.side iframe');
      const talk = shell.frameLocator('main iframe');
      await list.getByText('Открыт: /').waitFor();
      // В «Чатах» шапки и строки сотрудника нет; на телефоне без открытого чата список — на весь экран.
      assert.equal(await shell.locator('.me-row').count(), 0);
      assert.equal(await shell.locator('header.top').isVisible(), false);
      if (w.phone) await shell.locator('aside.side.full').waitFor();
      else await talk.getByText('Чат: /').waitFor();
      await shot(page, `chats-list-light-${w.width}`);
      await list.getByRole('button', { name: 'Чат с Ивановым' }).click();
      await page.waitForURL((u) => u.pathname === '/chats' && u.hash === '#/c/1');
      await talk.getByText('Чат: /c/1').waitFor();
      if (w.phone) {
        assert.equal(await shell.locator('aside.side.open').count(), 0, 'на телефоне выбранный чат — на весь экран');
        await page.waitForTimeout(300); // меню уезжает 0,18 с — снимок после
      }
      await shot(page, `chats-talk-light-${w.width}`);
      // Переход из переписки — тем же адресом /chats#…; список видит его.
      await talk.getByRole('button', { name: 'К Петрову' }).click();
      await page.waitForURL((u) => u.hash === '#/c/2');
      if (!w.phone) await list.getByText('Открыт: /c/2').waitFor();
      await page.goBack();
      await page.waitForURL((u) => u.hash === '#/c/1');
      await talk.getByText('Чат: /c/1').waitFor();
      // Экран другого приложения из переписки — обычный адрес экрана.
      await talk.getByRole('button', { name: 'В кассу' }).click();
      await page.waitForURL((u) => u.pathname === '/a/tkit/');
      shell = page.frameLocator('iframe.shell-frame');
      await shell.frameLocator('iframe.y-frame').getByText('Касса: app через screen').waitFor();
      await ctx.close();
    });

    test('шестерёнка — «Настройка» ядра с «Аккаунтом» у каждого; «Назад» — в шаблон; внизу «Выйти» (Ин-106)', async () => {
      const { ctx, page } = await context(w.width, w.height);
      let shell = await enter(page, 'kuznetsov');
      await openMenu(shell, w.phone);
      await shell.getByRole('link', { name: 'Настройки' }).click();
      // На телефоне ядро открывает раздел вместе со своим меню на весь экран (?menu=1) — «Назад» в нём сразу.
      await page.waitForURL((u) => u.pathname === '/config_core/settings/account');
      if (!w.phone) await page.getByRole('tablist', { name: 'Вкладки аккаунта' }).waitFor();
      await page.getByRole('link', { name: 'Назад' }).waitFor();
      await shot(page, `config-account-${w.width}`);
      await page.getByRole('link', { name: 'Назад' }).click();
      shell = page.frameLocator('iframe.shell-frame');
      await shell.locator('.app').waitFor();
      await openMenu(shell, w.phone);
      await shot(page, `menu-bottom-${w.width}`);
      await shell.locator('.me-row').getByRole('button', { name: 'Выйти' }).click();
      await page.getByLabel('Логин').waitFor();
      await ctx.close();
    });
  });
}

test('страницы без ошибок и внешних адресов', () => {
  writeFileSync(join(SHOTS, 'errors.txt'), errors.join('\n'));
  assert.deepEqual(errors, []);
});

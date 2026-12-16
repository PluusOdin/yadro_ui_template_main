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
import { startTemplateStand } from './stand.ts';

const SHOTS = join(import.meta.dirname, '..', 'test-results');
const WIDTHS = [{ name: 'ПК', width: 1280, height: 860, phone: false }, { name: 'телефон', width: 390, height: 844, phone: true }] as const;

let stand: Awaited<ReturnType<typeof startTemplateStand>>;
let browser: Browser;
const errors: string[] = [];

const JOB = 'Менеджер по продажам';

before(async () => {
  stand = await startTemplateStand();
  browser = await chromium.launch();
  mkdirSync(SHOTS, { recursive: true });
  // Должность Иванова: с каталога 3 (ядро 0.21.0) — ссылка на «Должности»; в «Сотрудниках» видна подпись, а не ID.
  const job = await stand.db.create('job_title', { title: JOB });
  const r = await stand.db.call('PATCH', `/records/${stand.db.e.ivanov}`, { cookie: stand.admin, body: { values: { position: job } } });
  assert.equal(r.status, 200, r.text);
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

/** Раздел меню (Оргструктура, приложение): раскрыть или свернуть до нужного положения. */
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
  await shell.getByRole('combobox', { name: 'Вид' }).click();
  await shell.getByRole('option', { name: 'Все записи', exact: true }).click();
}

const shot = (page: Page, name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });
const path = (page: Page) => new URL(page.url()).pathname + new URL(page.url()).search + new URL(page.url()).hash;

for (const w of WIDTHS) {
  describe(`шаблон «Плюс один»: ${w.name} ${w.width}px`, () => {
    test('сотрудник без флажков: «Сотрудники» на «/», в меню «Оргструктура» и приложения, объектов нет; тёмная тема', async () => {
      for (const theme of ['light', 'dark'] as const) {
        const { ctx, page } = await context(w.width, w.height, theme);
        const shell = await enter(page, 'kuznetsov');
        const side = shell.locator('aside.side');
        // На телефоне «/» начинается с меню на весь экран; «Сотрудники» — пунктом меню.
        if (w.phone) {
          await shell.locator('aside.side.full').waitFor();
          await shot(page, `menu-${theme}-${w.width}`);
          await menu(shell, true, 'Сотрудники');
          await page.waitForURL((u) => u.pathname === '/org/employees');
        }
        const row = shell.getByRole('row', { name: /Иванов И/ });
        await row.waitFor();
        // Должность — подпись записи «Должности», а не её ID; подразделение — названием.
        await row.getByRole('cell', { name: JOB, exact: true }).waitFor();
        await row.getByText('Отдел продаж', { exact: true }).waitFor();
        assert.equal(await row.getByText(/[0-9a-f]{8}-[0-9a-f]{4}-/).count(), 0, 'без ID записей в строке');
        // E-mail и телефон сотрудника — в «Каналах связи»: колонки «Контакты» нет.
        assert.equal(await shell.getByRole('columnheader', { name: 'Контакты' }).count(), 0);
        assert.equal(await page.title(), 'Сотрудники — Плюс один');
        await shot(page, `employees-${theme}-${w.width}`);
        await openMenu(shell, w.phone);
        await side.getByRole('link', { name: 'Структура', exact: true }).waitFor();
        await side.getByRole('button', { name: 'Касса для сквозных тестов', exact: true }).waitFor();
        await side.getByRole('button', { name: 'Экран для сквозных тестов', exact: true }).waitFor();
        // Объекты и справочники в меню не выносятся (В1А, 16.12); приложение чатов — во вкладке «Чаты», не в меню.
        for (const name of ['Сделки', 'Компании', 'Валюты', 'Уведомления']) assert.equal(await side.getByRole('link', { name, exact: true }).count(), 0, name);
        assert.equal(await side.getByRole('button', { name: 'Чаты для сквозных тестов' }).count(), 0);
        assert.equal(await side.getByRole('link', { name: 'Роли', exact: true }).count(), 0, 'без входа в настройку — без «Ролей»');
        await side.locator('.me-row').getByText(/^Кузнецов/).waitFor();
        assert.equal(await shell.getByRole('link', { name: /^Уведомления/ }).count(), 0, 'без колокольчика');
        if (theme === 'dark') assert.equal(await shell.locator('html').getAttribute('data-theme'), 'dark');
        await ctx.close();
      }
    });

    test('«Структура»: дерево подразделений, карточка подразделения; свёрнутый раздел меню запоминается', async (t) => {
      const { ctx, page } = await context(w.width, w.height);
      const shell = await enter(page, 'ivanov', '/org/structure');
      const top = shell.locator('.tree > div').filter({ has: shell.getByRole('link', { name: 'Отдел продаж', exact: true }) });
      await top.waitFor();
      const inner = shell.getByRole('link', { name: 'Продажи Москва', exact: true });
      await inner.waitFor();
      await shot(page, `structure-light-${w.width}`);
      await top.getByRole('button', { name: 'Свернуть' }).first().click();
      await inner.waitFor({ state: 'detached' });
      await top.getByRole('button', { name: 'Развернуть' }).first().click();
      await inner.click();
      await shell.getByRole('dialog', { name: 'Продажи Москва' }).waitFor();
      assert.match(path(page), /^\/org\/structure\?rec=[0-9a-f-]{36}$/);
      await page.keyboard.press('Escape');
      await shell.getByRole('dialog').waitFor({ state: 'detached' });
      // Иванов входит в настройку — «Роли» в «Оргструктуре» есть.
      await openMenu(shell, w.phone);
      const side = shell.locator('aside.side');
      await side.getByRole('link', { name: 'Роли', exact: true }).waitFor();
      await section(shell, w.phone, 'Оргструктура', false);
      await side.getByRole('link', { name: 'Структура', exact: true }).waitFor({ state: 'detached' });
      // После перезагрузки — только если ядро пускает PUT из рамки (см. putFromFrame).
      if (await putFromFrame()) {
        await page.waitForTimeout(300);
        await page.reload();
        const again = page.frameLocator('iframe.shell-frame');
        await again.locator('.app').waitFor();
        await openMenu(again, w.phone);
        await again.locator('aside.side').getByRole('button', { name: 'Оргструктура', exact: true, expanded: false }).waitFor();
      } else t.diagnostic('ядро не пускает PUT из рамки: настройки шаблона живут до перезагрузки');
      const again = page.frameLocator('iframe.shell-frame');
      await section(again, w.phone, 'Оргструктура', true);
      await again.locator('aside.side').getByRole('link', { name: 'Структура', exact: true }).waitFor();
      await page.waitForTimeout(300);
      await ctx.close();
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

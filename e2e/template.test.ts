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

/** Пункт меню; на телефоне меню сначала открывается кнопкой. */
async function menu(shell: FrameLocator, phone: boolean, name: string | RegExp): Promise<void> {
  if (phone) await shell.getByRole('button', { name: 'Меню', exact: true }).click();
  await shell.locator('aside.side').getByRole(typeof name === 'string' && /Настроить|Выйти/.test(name) ? 'button' : 'link', { name, exact: typeof name === 'string' }).click();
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

/** Вид «Все записи»: свой сохранённый вид другого теста (первый в списке) не должен мешать. */
async function allRecords(shell: FrameLocator): Promise<void> {
  await shell.getByRole('combobox', { name: 'Вид' }).selectOption({ label: 'Все записи' });
}

const shot = (page: Page, name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });
const path = (page: Page) => new URL(page.url()).pathname + new URL(page.url()).search + new URL(page.url()).hash;

for (const w of WIDTHS) {
  describe(`шаблон «Плюс один»: ${w.name} ${w.width}px`, () => {
    test('сотрудник без флажков: главная, меню, без «Настройки»; тёмная тема', async () => {
      for (const theme of ['light', 'dark'] as const) {
        const { ctx, page } = await context(w.width, w.height, theme);
        const shell = await enter(page, 'kuznetsov');
        await shell.getByRole('heading', { name: /Кузнецов/ }).waitFor();
        assert.equal(await page.title(), 'Плюс один');
        // Плитки объектов с числом записей; экраны приложений.
        await shell.getByRole('region', { name: 'Объекты: Ядро' }).getByRole('link', { name: /Сделки/ }).waitFor();
        await shell.getByRole('region', { name: 'Экраны приложений' }).getByRole('link', { name: /Касса/ }).waitFor();
        if (w.phone) await shell.getByRole('button', { name: 'Меню', exact: true }).click();
        const side = shell.locator('aside.side');
        await side.getByRole('link', { name: 'Сделки', exact: true }).waitFor();
        // Справочники свёрнуты, «Уведомления» — колокольчик, а не объект меню.
        assert.equal(await side.getByRole('link', { name: 'Валюты', exact: true }).count(), 0);
        assert.equal(await side.getByRole('link', { name: 'Уведомления', exact: true }).count(), 0);
        assert.equal(await side.getByRole('link', { name: 'Настройка', exact: true }).count(), 0, 'без входа в /config_core — без пункта');
        await side.getByRole('link', { name: 'Кузнецов' }).waitFor();
        await shot(page, `home-${theme}-${w.width}`);
        if (theme === 'dark') assert.equal(await shell.locator('html').getAttribute('data-theme'), 'dark');
        await ctx.close();
      }
    });

    test('список и карточка: правка, история с откатом, журнал «через интерфейс main», файл', async (t) => {
      const { ctx, page } = await context(w.width, w.height);
      const shell = await enter(page, 'ivanov');
      await menu(shell, w.phone, 'Сделки');
      await page.waitForURL((u) => u.pathname === '/o/deal');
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

    test('кнопка робота → уведомление: колокольчик, страница уведомлений, переход к записи', async () => {
      const { ctx, page } = await context(w.width, w.height);
      const shell = await enter(page, 'ivanov', `/r/${stand.deals.rollout}`);
      const card = shell.getByRole('dialog', { name: 'Внедрение CRM' });
      await card.waitFor();
      assert.equal(path(page), `/o/deal?rec=${stand.deals.rollout}`, '/r/<запись> открывает карточку поверх списка');
      // Уведомление робота проверяется по началу текста: с ядра 0.27.0 робот создаёт запись «Уведомлений» действием create
      // (шага «Уведомить» нет) — без названия сделки и без ссылки на запись. Переход к записи — на уведомлении со ссылкой,
      // которое создаёт тест (объект и запись, как у уведомлений ядра, Ро-27): так он не зависит от версии ядра.
      const linked = `Проверить сделку Внедрение CRM, ${w.width}px`;
      await stand.db.create('notification', { responsible: stand.db.e.ivanov, text: linked, object: 'deal', record: stand.deals.rollout });
      const before = await reminders();
      await card.getByRole('button', { name: 'Напомнить' }).click();
      await shell.getByText('«Напомнить» выполнен').waitFor();
      assert.equal(await reminders(), before + 1, 'нажатие создало одно уведомление Иванову');
      await page.keyboard.press('Escape');
      await shell.getByRole('link', { name: /^Уведомления: \d+$/ }).click();
      assert.equal(path(page), '/notifications');
      const reminder = shell.locator('.hist .it', { hasText: 'Напоминание по сделке' }).first();
      await reminder.waitFor();
      const item = shell.locator('.hist .it', { hasText: linked });
      await item.waitFor();
      await shot(page, `notifications-light-${w.width}`);
      await item.getByRole('link', { name: 'Открыть запись' }).click();
      await shell.getByRole('dialog', { name: 'Внедрение CRM' }).waitFor();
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
      await shell.getByRole('combobox', { name: 'Вид' }).locator('option', { hasText: `Доска ${w.width} · мой` }).waitFor({ state: 'attached' });
      await shot(page, `kanban-light-${w.width}`);
      await allRecords(shell);
      await shell.getByRole('cell', { name: /Внедрение CRM/ }).waitFor();
      await ctx.close();
    });

    test('«Настроить меню»: скрытый объект пропадает из меню, остаётся на главной', async (t) => {
      const { ctx, page } = await context(w.width, w.height);
      const shell = await enter(page, 'ivanov');
      const side = shell.locator('aside.side');
      await menu(shell, w.phone, 'Настроить меню');
      const dlg = shell.getByRole('dialog', { name: 'Настроить меню' });
      await dlg.getByLabel('Позиции').uncheck();
      await shot(page, `menu-tune-light-${w.width}`);
      await dlg.getByRole('button', { name: 'Сохранить' }).click();
      await side.getByRole('link', { name: 'Позиции', exact: true }).waitFor({ state: 'detached' });
      await shell.getByRole('region', { name: 'Объекты: Ядро' }).getByRole('link', { name: /Позиции/ }).waitFor();
      // После перезагрузки — только если ядро пускает PUT из рамки (см. putFromFrame).
      if (await putFromFrame()) {
        await page.waitForTimeout(300);
        await page.reload();
        await page.frameLocator('iframe.shell-frame').getByRole('heading', { name: /Иванов/ }).waitFor();
        assert.equal(await page.frameLocator('iframe.shell-frame').locator('aside.side').getByRole('link', { name: 'Позиции', exact: true }).count(), 0);
      } else t.diagnostic('ядро не пускает PUT из рамки: настройки шаблона живут до перезагрузки');
      const again = page.frameLocator('iframe.shell-frame');
      await menu(again, w.phone, 'Настроить меню');
      await again.getByRole('dialog', { name: 'Настроить меню' }).getByRole('button', { name: 'Показать все' }).click();
      await again.getByRole('dialog', { name: 'Настроить меню' }).getByRole('button', { name: 'Сохранить' }).click();
      await again.locator('aside.side').getByRole('link', { name: 'Позиции', exact: true }).waitFor({ state: 'attached' });
      await page.waitForTimeout(300);
      await ctx.close();
    });

    test('экраны приложений: fill, внутренний путь и «Назад», переход на другое приложение, открыть запись', async () => {
      const { ctx, page } = await context(w.width, w.height);
      // Иванов: экран tui открывает его сделку (права экрана — приложение ∩ сотрудник, Пр-24).
      const shell = await enter(page, 'ivanov');
      await menu(shell, w.phone, 'Касса для сквозных тестов');
      assert.equal(path(page), '/a/tkit/');
      const screen = shell.frameLocator('iframe.y-frame');
      await screen.getByText('Касса: app через screen').waitFor();
      // fill: рамка — на всю область под шапкой.
      const box = await shell.locator('iframe.y-frame').boundingBox();
      assert.ok(box && box.height >= w.height - 64 - 2, `высота рамки fill: ${box?.height}`);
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

    test('«Учётная запись» и «Настройка» — страницы ядра; «Выйти» — вход', async () => {
      const { ctx, page } = await context(w.width, w.height);
      let shell = await enter(page, 'ivanov');
      // Пункт учётной записи подписан именем сотрудника — в стенде ядра «Иванов И», поэтому по началу имени. Он ведёт на
      // /account; с ядра 0.22.0 страница ядра переводит этот адрес в раздел «Аккаунт» настройки (Ин-106) — ждём итоговый
      // адрес и вкладку.
      await menu(shell, w.phone, /^Иванов/);
      await page.waitForURL((u) => u.pathname.startsWith('/config_core/settings/account'));
      await page.getByRole('tab', { name: 'Профиль' }).waitFor();
      await page.goto(`${stand.origin}/`);
      shell = page.frameLocator('iframe.shell-frame');
      await shell.locator('.app').waitFor();
      await menu(shell, w.phone, 'Настройка');
      await page.waitForURL(/\/config_core/);
      await page.goto(`${stand.origin}/nope`);
      shell = page.frameLocator('iframe.shell-frame');
      await shell.getByText('Нет такой страницы').first().waitFor();
      await menu(shell, w.phone, 'Выйти');
      await page.getByLabel('Логин').waitFor();
      await ctx.close();
    });
  });
}

// Решения владельца 12.12 (2В, 3А): ссылки служебных уведомлений ядра и страницы без объекта «Уведомления» — в шаблоне
// и в интерфейсе ядра одинаково. Объекта нет в модели читающего, когда он не поставлен (Д-82, с ядра 0.27.0) или роль
// его не читает. На стенде ядра объект стоит, а удалить объект ядра нельзя — поэтому правом роли. Интерфейс ядра под
// сессией с правами настройки получает модель целиком (Иванов), поэтому «не установлен» — под Кузнецовым (без флажков),
// а под Ивановым — «нет прав».
test('уведомления: ссылки служебных уведомлений; без объекта «Уведомления» — без колокольчика и запросов', async () => {
  const iv = await stand.db.login('ivanov');
  const me = (await stand.db.call('GET', '/me', { cookie: iv })).json as { participant: string; config: boolean };
  assert.ok(me.config, 'у Иванова есть вход в настройку — ссылки на неё видны');
  const roles = (await stand.db.call('GET', '/roles', { cookie: stand.admin })).json as { id: string; title: string }[];
  const role = roles.find((r) => r.title === 'Менеджеры')?.id;
  assert.ok(role);
  const note = (text: string, object: string, record: string) => stand.db.create('notification', { responsible: stand.db.e.ivanov, text, object, record });
  await note('Срок вашей учётки заканчивается', 'participant', me.participant);
  await note('Роль «Менеджеры» сужена', 'role', role);
  await note('Служебное без страницы', 'something_else', stand.deals.rollout);

  const { ctx, page } = await context(1280, 860);
  const shell = await enter(page, 'ivanov', '/notifications');
  const it = (text: string) => shell.locator('.hist .it', { hasText: text });
  await it('Роль «Менеджеры» сужена').getByRole('link', { name: 'Открыть роль' }).waitFor();
  await it('Служебное без страницы').waitFor();
  assert.equal(await it('Служебное без страницы').getByRole('link').count(), 0, 'не объект данных — без «Открыть запись»');
  await it('Срок вашей учётки').getByRole('link', { name: 'Открыть аккаунт' }).click();
  await page.waitForURL((u) => u.pathname.startsWith('/config_core/settings/account'));
  // Переход в настройку ядра — только после отметки «прочитано» (полный переход оборвал бы запрос).
  const own = await stand.db.call('POST', '/objects/notification/records/query', {
    cookie: stand.admin, body: { where: [{ field: 'text', op: 'eq', value: 'Срок вашей учётки заканчивается' }], fields: ['read'] },
  });
  assert.equal(own.json.items[0]?.values.read, true, 'уведомление прочитано до перехода');
  // Интерфейс ядра — те же ссылки.
  await page.goto(`${stand.origin}/config_core/notifications`);
  await page.getByRole('tab', { name: 'Все' }).click();
  const card = (text: string) => page.locator('.y-card', { hasText: text });
  await card('Роль «Менеджеры» сужена').getByRole('link', { name: 'Открыть роль' }).waitFor();
  await card('Срок вашей учётки').getByRole('link', { name: 'Открыть аккаунт' }).waitFor();
  assert.equal(await card('Служебное без страницы').getByRole('link').count(), 0);

  const none = { read: 'none', create: 'none', update: 'none', delete: 'none' } as const;
  // Вернуть в finally только то, что успели поменять.
  const restore: [string, Awaited<ReturnType<typeof patchRule>>][] = [];
  try {
    restore.push(['Менеджеры', await patchRule(stand, stand.admin, 'Менеджеры', 'notification', none)]);
    restore.push(['Сотрудники', await patchRule(stand, stand.admin, 'Сотрудники', 'notification', none)]);
    const asked: string[] = [];
    page.on('request', (r) => { if (r.url().includes('/objects/notification/')) asked.push(r.url()); });
    await page.goto(`${stand.origin}/`);
    const sh = page.frameLocator('iframe.shell-frame');
    await sh.getByRole('heading', { level: 1 }).waitFor();
    assert.equal(await sh.getByRole('link', { name: /^Уведомления/ }).count(), 0, 'без колокольчика');
    assert.equal(await sh.getByRole('region', { name: 'Новые уведомления' }).count(), 0, 'без уведомлений на главной');
    await page.goto(`${stand.origin}/notifications`);
    await page.frameLocator('iframe.shell-frame').getByText('объект «Уведомления» не установлен').waitFor();
    await shot(page, 'notifications-none-light-1280');
    const k = await context(1280, 860);
    k.page.on('request', (r) => { if (r.url().includes('/objects/notification/')) asked.push(r.url()); });
    await k.page.goto(`${stand.origin}/config_core/notifications`);
    await k.page.getByLabel('Логин').fill('kuznetsov');
    await k.page.getByLabel('Пароль').fill(stand.password);
    await k.page.getByRole('button', { name: 'Войти' }).click();
    await k.page.getByText('объект «Уведомления» не установлен').waitFor();
    assert.equal(await k.page.getByRole('tab', { name: 'Непрочитанные' }).count(), 0);
    await k.ctx.close();
    assert.deepEqual(asked, [], 'ни шаблон, ни ядро не спрашивают «Уведомления»');
    // Ядро, модель целиком (Иванов с правами настройки — объект в модели есть, читать нельзя): настройка не опрашивает
    // «Уведомления» в фоне, страница — без сообщения об ошибке (решение 13.12, 1А): правило роли «нет» — API отдаёт пустой
    // список, объект скрыт от роли целиком — «не найден», и страница говорит «Нет прав».
    const ivAsked: string[] = [];
    page.on('request', (r) => { if (r.url().includes('/objects/notification/')) ivAsked.push(r.url()); });
    await page.goto(`${stand.origin}/config_core/settings/account`);
    await page.getByRole('tab', { name: 'Профиль' }).waitFor();
    await page.waitForTimeout(500);
    assert.deepEqual(ivAsked, [], 'настройка ядра не опрашивает «Уведомления» в фоне');
    await page.goto(`${stand.origin}/config_core/notifications`);
    await page.getByText(/^(Непрочитанных нет|Нет прав читать «Уведомления»\.)$/).waitFor();
    assert.equal(await page.getByText(/не найден/).count(), 0, 'без сообщения об ошибке');
    assert.ok(ivAsked.length <= 2, `список и счётчик, без опроса: ${ivAsked.length}`);
  } finally {
    for (const [role, was] of restore.reverse()) await patchRule(stand, stand.admin, role, 'notification', was);
  }
  await ctx.close();
});

test('страницы без ошибок и внешних адресов', () => {
  writeFileSync(join(SHOTS, 'errors.txt'), errors.join('\n'));
  assert.deepEqual(errors, []);
});

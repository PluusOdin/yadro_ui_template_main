// Стенд сквозных тестов шаблона (решение 7А, 02.12): ядро из соседней папки (YADRO_BASE, по умолчанию ../yadro_base)
// с его тестовым стендом (e2e/stand.ts ядра: база, сотрудники, сделки, роли, робот-кнопка, приложение с экраном tui),
// поверх — тестовый экран ядра tkit, тестовое приложение чатов tchats (e2e/apps/tchats) и пакет этого шаблона из ui/:
// установка администратором и «Сделать интерфейсом» с паролем.
//
// Нужно: PostgreSQL как для тестов ядра (docs/dev-setup.md ядра), npm ci в ядре, собранный интерфейс ядра
// (npm run ui:build в ядре) и собранный шаблон (npm run build здесь).
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
// @ts-expect-error сборщик SDK — JS без типов
import { packDir } from '@yadro/sdk/pack';

const ROOT = join(import.meta.dirname, '..');
export const CORE = resolve(process.env.YADRO_BASE ?? join(ROOT, '..', 'yadro_base'));

/** Стенд ядра (yadro_base/e2e/stand.ts) — тип не тянем: ядро меняется, шаблону нужны несколько полей. */
export interface CoreStand {
  db: {
    login(login: string): Promise<string>;
    call(method: string, path: string, o?: { cookie?: string; body?: unknown }): Promise<{ status: number; json: any; text: string }>;
    install(bytes: Uint8Array, choices?: Record<string, unknown>): Promise<any>;
    create(object: string, values: Record<string, unknown>): Promise<string>;
    e: Record<string, string>;
    p: Record<string, string>;
  };
  origin: string;
  password: string;
  deals: { supply: string; rollout: string; hidden: string };
  company: string;
  settle(): Promise<unknown>;
  close(): Promise<void>;
}

type Level = 'none' | 'own' | 'dept' | 'dept_nested' | 'all';
type Levels = { read: Level; create: Level; update: Level; delete: Level };

/**
 * Уровни правила роли стенда ядра на объект — через API настройки (setObjectRule, А-25). setObjectRule заменяет правило
 * целиком, поэтому остальное (флажки, условие «свои», доступ к полям) берётся из нынешнего. Правила нет — нужны все
 * четыре уровня; null — снять правило (действует база роли). Отдаёт прежние уровни или null, если правила не было.
 */
export async function patchRule(stand: CoreStand, admin: string, role: string, object: string, patch: Partial<Levels> | null): Promise<Levels | null> {
  const roles = await stand.db.call('GET', '/roles', { cookie: admin });
  const id = (roles.json as { id: string; title: string }[]).find((r) => r.title === role)?.id;
  if (!id) throw new Error(`Нет роли «${role}» в стенде ядра: ${roles.status} ${roles.text.slice(0, 300)}`);
  const detail = await stand.db.call('GET', `/roles/${id}`, { cookie: admin });
  if (detail.status !== 200) throw new Error(`Роль «${role}»: ${detail.status} ${detail.text.slice(0, 300)}`);
  const cur = (detail.json.objects as Record<string, any>[]).find((o) => o.object === object);
  const was: Levels | null = cur ? { read: cur.read, create: cur.create, update: cur.update, delete: cur.delete } : null;
  let rule: Record<string, unknown> | null = null;
  if (patch) {
    const levels = { ...was, ...patch };
    if (!levels.read || !levels.create || !levels.update || !levels.delete) throw new Error(`Нет правила «${role}» на ${object}: нужны все четыре уровня`);
    rule = cur ? { ...levels, destroy: cur.destroy, export: cur.export, import: cur.import, fields: cur.fields, ...(cur.own?.length ? { own: cur.own } : {}) } : levels;
  }
  const r = await stand.db.call('POST', '/model/changes', { cookie: admin, body: { ops: [{ op: 'setObjectRule', role: id, object, rule }] } });
  if (r.status >= 300) throw new Error(`Права «${role}» на ${object}: ${r.status} ${r.text}`);
  return was;
}

export async function startTemplateStand(): Promise<CoreStand & { admin: string; pack: { app: string; version: string; sha256: string } }> {
  if (!existsSync(join(CORE, 'e2e', 'stand.ts'))) throw new Error(`Нет ядра в ${CORE}: задайте YADRO_BASE`);
  if (!existsSync(join(ROOT, 'ui', 'index.html'))) throw new Error('Шаблон не собран: npm run build');
  const { startStand } = await import(pathToFileURL(join(CORE, 'e2e', 'stand.ts')).href) as { startStand(): Promise<CoreStand> };
  const stand = await startStand();
  try {
    const admin = await stand.db.login('admin');
    // С ядра 0.27.0 шага «Уведомить» у роботов нет: «Напомнить» создаёт запись «Уведомлений» действием create, а кнопка
    // действует правами нажавшего (Ро-43). В стенде ядра у «Менеджеров» создавать уведомления нельзя — Иванову 403.
    // Достаточно «свои»: уведомление создаётся на ответственного сделки, то есть на самого Иванова.
    await patchRule(stand, admin, 'Менеджеры', 'notification', { create: 'own' });
    // Второе приложение с экраном: режим fill, внутренний путь, переход на другое приложение (Ин-68, Ин-69).
    const { pack } = await import(pathToFileURL(join(CORE, 'tests', 'apps-fixtures.ts')).href) as { pack(name: string): Promise<Uint8Array> };
    await stand.db.install(await pack('../../e2e/apps/tkit'), { needs: { tkit__deals: 'deal' } });
    // Приложение чатов: место чатов main (подсказка ui.chats, Пр-79) — список в меню вкладки «Чаты», переписка справа.
    await stand.db.install((await packDir(join(ROOT, 'e2e', 'apps', 'tchats'))).bytes);
    const p = await packDir(ROOT);
    await stand.db.install(p.bytes);
    const r = await stand.db.call('POST', `/apps/${p.app}/shell/activate`, { cookie: admin, body: { password: stand.password } });
    if (r.status >= 300) throw new Error(`Сделать интерфейсом: ${r.status} ${r.text}`);
    return { ...stand, admin, pack: { app: p.app, version: p.version, sha256: p.sha256 } };
  } catch (e) {
    await stand.close();
    throw e;
  }
}

// Куда ведёт уведомление (06-ui.md, Ин-10, решения владельца 12.12 2В и 3А) — как в интерфейсе ядра.
// «Открыть запись» — только у записи объекта данных из модели. Служебные уведомления ядра (Ро-27) ведут в «Настройку»
// ядра: своя учётка — в «Аккаунт» (он есть у каждого, Ин-106), остальное — только с входом в настройку (me.config).
import type { Me, RecordOut } from '../api/client.ts';
import type { ObjectM } from '../api/model.ts';
import { linkProps, navigate } from '../router.ts';

export interface NoteLink { to: string; label: string }

export function noteLink(x: RecordOut, me: Me, object: (key: string) => ObjectM | undefined): NoteLink | null {
  const rec = typeof x.values.record === 'string' && /^[0-9a-f-]{36}$/i.test(x.values.record) ? x.values.record : null;
  const kind = x.values.object;
  if (!rec || typeof kind !== 'string') return null;
  // Срок учётки (ИИ-65): своей — «Аккаунт», чужой — карточка участника в настройке.
  if (kind === 'participant' && rec === me.participant) return { to: '/config_core/settings/account', label: 'Открыть аккаунт' };
  const config: Record<string, NoteLink> = {
    proposal: { to: `/config_core/settings/proposals/${rec}`, label: 'Открыть предложение в настройке' },
    oauth_connection: { to: '/config_core/settings/connections', label: 'Открыть подключения' },
    participant: { to: `/config_core/settings/participants/${rec}`, label: 'Открыть участника' },
    role: { to: `/config_core/settings/roles/${rec}`, label: 'Открыть роль' },
  };
  if (Object.hasOwn(config, kind)) return me.config ? config[kind]! : null;
  return object(kind) ? { to: `/r/${rec}`, label: 'Открыть запись' } : null;
}

/**
 * Свойства ссылки: отметить прочитанным и перейти. В «Настройку» ядра — полный переход страницы, поэтому сначала
 * дождаться отметки, иначе запрос оборвётся; в новой вкладке — отметить сразу, страница остаётся.
 */
export function noteLinkProps(link: NoteLink, mark: () => Promise<void>): ReturnType<typeof linkProps> & { onClickCapture?: () => void } {
  if (!link.to.startsWith('/config_core/')) return { ...linkProps(link.to), onClickCapture: () => void mark() };
  return {
    href: link.to,
    onClick: (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || (e.button ?? 0) !== 0) { void mark(); return; }
      e.preventDefault();
      void mark().then(() => navigate(link.to));
    },
  };
}

// Окно личных настроек сотрудника (Ин-106) — по структуре окна настроек Rabot (rabot-window, modules/settings):
// шапка с «Закрыть», слева разделы, справа карточки со строками «подпись — значение». Тема и пояс — PATCH
// /me/preferences; сессии, токены, подключения — список и отзыв; выдать новый доступ (пароль, токен, помощник) —
// окно «Учётной записи» ядра поверх шаблона: шаблону это ядро не открывает.
import { Bot, Clock, KeyRound, LogOut, MonitorSmartphone, Palette, User, X } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { call } from '../api/client.ts';
import { openAccount } from '../bridge.ts';
import { navigate } from '../router.ts';
import { logout, useApp, type Settings } from '../state.tsx';
import { fmtMoment } from '../time.ts';

type Tab = 'profile' | 'look' | 'time' | 'sessions' | 'access';
const TABS: { id: Tab; title: string; icon: ReactNode }[] = [
  { id: 'profile', title: 'Профиль', icon: <User /> },
  { id: 'look', title: 'Оформление', icon: <Palette /> },
  { id: 'time', title: 'Время', icon: <Clock /> },
  { id: 'sessions', title: 'Сессии', icon: <MonitorSmartphone /> },
  { id: 'access', title: 'Токены и помощники', icon: <Bot /> },
];

export const initials = (name: string): string => {
  const w = name.split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? '?') + (w[1]?.[0] ?? '')).toUpperCase();
};

/** Окно ядра «Учётная запись» поверх шаблона; у ядра до 0.21 — переход на страницу. */
const toAccount = () => { if (!openAccount()) void navigate('/account'); };

function Section({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <section className="sw-sec">
      <div><h3>{title}</h3>{text && <p className="muted">{text}</p>}</div>
      {children}
    </section>
  );
}
const Card = ({ children }: { children: ReactNode }) => <div className="sw-card">{children}</div>;
function Row({ label, text, children }: { label: string; text?: ReactNode; children?: ReactNode }) {
  return (
    <div className="sw-row">
      <div className="sw-l"><div className="sw-t">{label}</div>{text && <div className="muted">{text}</div>}</div>
      {children && <div className="sw-v">{children}</div>}
    </div>
  );
}

export function SettingsWindow({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('profile');
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="sw-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sw" role="dialog" aria-modal="true" aria-label="Настройки">
        <header className="sw-head">
          <h2>Настройки</h2>
          <button className="btn icon ghost" aria-label="Закрыть" title="Закрыть" onClick={onClose}><X /></button>
        </header>
        <div className="sw-body">
          <aside className="sw-side">
            <nav aria-label="Разделы настроек">
              {TABS.map((t) => (
                <button key={t.id} className={`sw-item${tab === t.id ? ' on' : ''}`} aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
                  {t.icon}<span>{t.title}</span>
                </button>
              ))}
              <div className="sw-sep" />
              <button className="sw-item out" onClick={logout}><LogOut /><span>Выйти</span></button>
            </nav>
          </aside>
          <main className="sw-main" key={tab}>
            {tab === 'profile' && <Profile />}
            {tab === 'look' && <Look />}
            {tab === 'time' && <Time />}
            {tab === 'sessions' && <Sessions />}
            {tab === 'access' && <Access />}
          </main>
        </div>
      </div>
    </div>
  );
}

function Profile() {
  const { me } = useApp();
  return (
    <>
      <div className="sw-me">
        <span className="ava big">{initials(me.title)}</span>
        <div><div className="sw-name">{me.title}</div><div className="muted">{me.roles.map((r) => r.title).join(', ') || 'Без ролей'}</div></div>
      </div>
      <Section title="Безопасность">
        <Card>
          <Row label="Пароль" text="Меняется в окне ядра: шаблон пароль не видит">
            <button className="btn" onClick={toAccount}><KeyRound />Сменить</button>
          </Row>
        </Card>
      </Section>
    </>
  );
}

function Look() {
  const { settings, setPreferences, fail } = useApp();
  const cur = settings.theme ?? 'system';
  const set = (t: NonNullable<Settings['theme']>) => { setPreferences({ theme: t }).catch(fail); };
  return (
    <Section title="Оформление">
      <Card>
        <Row label="Тема" text="Для шаблона, «Настройки» и входа">
          <div className="seg" role="radiogroup" aria-label="Тема">
            {(['light', 'dark', 'system'] as const).map((t) => (
              <button key={t} role="radio" aria-checked={cur === t} className={cur === t ? 'on' : ''} onClick={() => set(t)}>
                {t === 'light' ? 'Светлая' : t === 'dark' ? 'Тёмная' : 'Как в системе'}
              </button>
            ))}
          </div>
        </Row>
      </Card>
    </Section>
  );
}

const ZONES: string[] = (Intl as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? [];
const validZone = (z: string) => { try { new Intl.DateTimeFormat('ru-RU', { timeZone: z }); return true; } catch { return false; } };

function Time() {
  const { settings, setPreferences, fail, toast } = useApp();
  const browser = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [v, setV] = useState(settings.timezone ?? '');
  const save = (z: string) => {
    if (z !== '' && !validZone(z)) return;
    setPreferences({ timezone: z || null }).then(() => toast('Пояс сохранён'), fail);
  };
  return (
    <Section title="Время" text="Пояс, в котором показываются даты и время">
      <Card>
        <Row label="Часовой пояс" text={`Пусто — как в браузере: ${browser}`}>
          <input className="sw-zone" list="sw-zones" value={v} placeholder={browser} aria-label="Часовой пояс" aria-invalid={v !== '' && !validZone(v)}
            onChange={(e) => setV(e.target.value)} onBlur={() => { if (v !== (settings.timezone ?? '')) save(v); }}
            onKeyDown={(e) => { if (e.key === 'Enter') save(v); }} />
          <datalist id="sw-zones">{ZONES.map((z) => <option key={z} value={z} />)}</datalist>
        </Row>
      </Card>
    </Section>
  );
}

interface Sess { id: string; createdAt: string; lastSeenAt: string; ip: string | null; userAgent: string | null; current: boolean }
const device = (ua: string | null) => {
  if (!ua) return 'Неизвестное устройство';
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  const br = /YaBrowser/.test(ua) ? 'Яндекс Браузер' : /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Браузер';
  return os ? `${br}, ${os}` : br;
};

/** Список с загрузкой; ошибка «недоступно шаблону» — у ядра до 0.21 (Ин-106): тогда — в окно ядра. */
function useList<T>(path: string): { list: T[] | null; old: boolean; reload: () => void } {
  const [list, setList] = useState<T[] | null>(null);
  const [old, setOld] = useState(false);
  const reload = useCallback(() => {
    call<T[]>('GET', path).then(setList, (e: { status?: number }) => { if (e?.status === 403) setOld(true); setList([]); });
  }, [path]);
  useEffect(reload, [reload]);
  return { list, old, reload };
}
const OldCore = () => (
  <Card><Row label="Доступно в окне ядра" text="Ядро этой установки ещё не открывает этот раздел шаблону"><button className="btn" onClick={toAccount}>Открыть</button></Row></Card>
);

function Sessions() {
  const { fail, confirm } = useApp();
  const { list, old, reload } = useList<Sess>('/auth/sessions');
  const close = (id: string) => call('DELETE', `/auth/sessions/${id}`).then(reload, fail);
  const all = async () => {
    if (!await confirm({ title: 'Выйти везде?', text: 'Закроются все сессии, и эта тоже. Подключения ИИ-помощников через OAuth отключатся.', ok: 'Выйти везде', danger: true })) return;
    await call('POST', '/auth/logout-all').catch(() => undefined);
    logout();
  };
  return (
    <Section title="Сессии" text="Где вы вошли">
      {old ? <OldCore /> : (
        <Card>
          {list === null && <Row label="Загрузка…" />}
          {list?.map((s) => (
            <Row key={s.id} label={device(s.userAgent)} text={`${s.current ? 'Эта сессия · ' : ''}активна ${fmtMoment(s.lastSeenAt)}${s.ip ? ` · ${s.ip}` : ''}`}>
              {!s.current && <button className="btn ghost" onClick={() => void close(s.id)}>Закрыть</button>}
            </Row>
          ))}
          <Row label="Выйти на всех устройствах"><button className="btn danger" onClick={() => void all()}><LogOut />Выйти везде</button></Row>
        </Card>
      )}
    </Section>
  );
}

interface Token { id: string; title: string | null; createdAt: string; expiresAt: string | null; lastUsedAt: string | null; revokedAt: string | null }
interface Assistant { id: string; title: string; blocked: boolean }
interface Conn { id: string; assistant: { title: string }; client: { name?: string | null } | null; state: string; lastUsedAt: string | null }

function Access() {
  const { fail, confirm } = useApp();
  const tokens = useList<Token>('/me/tokens');
  const assistants = useList<Assistant>('/me/assistants');
  const conns = useList<Conn>('/me/connections');
  const revoke = async (t: Token) => {
    if (!await confirm({ title: 'Отозвать токен?', text: `«${t.title ?? 'Без названия'}» перестанет работать сразу.`, ok: 'Отозвать', danger: true })) return;
    call('DELETE', `/me/tokens/${t.id}`).then(tokens.reload, fail);
  };
  const disconnect = async (c: Conn) => {
    if (!await confirm({ title: 'Отключить?', text: `Помощник «${c.assistant.title}» потеряет доступ через это подключение.`, ok: 'Отключить', danger: true })) return;
    call('DELETE', `/oauth/connections/${c.id}`).then(conns.reload, fail);
  };
  if (tokens.old) return <Section title="Токены и помощники"><OldCore /></Section>;
  const live = (tokens.list ?? []).filter((t) => !t.revokedAt);
  const active = (conns.list ?? []).filter((c) => c.state === 'active' || c.state === 'unused');
  return (
    <>
      <Section title="Личные токены" text="Для своих скриптов и программ. Выпускаются в окне ядра — токен показывается один раз">
        <Card>
          {live.map((t) => (
            <Row key={t.id} label={t.title ?? 'Без названия'} text={`${t.expiresAt ? `до ${fmtMoment(t.expiresAt)}` : 'бессрочный'}${t.lastUsedAt ? ` · был в работе ${fmtMoment(t.lastUsedAt)}` : ' · не использовался'}`}>
              <button className="btn ghost" onClick={() => void revoke(t)}>Отозвать</button>
            </Row>
          ))}
          {tokens.list && !live.length && <Row label="Токенов нет" />}
          <Row label="Новый токен"><button className="btn" onClick={toAccount}><KeyRound />Выпустить</button></Row>
        </Card>
      </Section>
      <Section title="ИИ-помощники" text="Работают от вашего имени в пределах ваших прав">
        <Card>
          {(assistants.list ?? []).map((a) => <Row key={a.id} label={a.title} text={a.blocked ? 'Отключён' : 'Действует'} />)}
          {active.map((c) => (
            <Row key={c.id} label={`${c.assistant.title}: ${c.client?.name ?? 'подключение'}`} text={c.lastUsedAt ? `был в работе ${fmtMoment(c.lastUsedAt)}` : 'ещё не работал'}>
              <button className="btn ghost" onClick={() => void disconnect(c)}>Отключить</button>
            </Row>
          ))}
          {assistants.list && !assistants.list.length && <Row label="Помощников нет" />}
          <Row label="Завести помощника или выдать ему ключ"><button className="btn" onClick={toAccount}><Bot />Открыть</button></Row>
        </Card>
      </Section>
    </>
  );
}

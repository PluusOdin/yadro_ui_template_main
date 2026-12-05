// Общее состояние шаблона: сотрудник, модель, приложения, личные настройки шаблона, уведомления, сообщения и диалоги.
// Без библиотеки состояния: контекст React и запросы. Работает сессией интерфейса (06-ui-shell.md, А-33): флажки
// настройки в ней выключены, вход в /config_core — признак me.config.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { onPreferences, preferencesChanged, shell } from './bridge.ts';
import { call, errorText, type Me } from './api/client.ts';
import type { ModelM, ObjectM } from './api/model.ts';
import { setZone } from './time.ts';

/**
 * Личные настройки шаблона — свой документ шаблона в /me/settings (Ин-60): ядро его не видит и не затирает.
 * theme и timezone приходят в нём только для чтения; меняет их setPreferences — PATCH /me/preferences (Ин-106).
 */
export interface Settings {
  theme?: 'light' | 'dark' | 'system';
  timezone?: string;
  /** Объекты, скрытые из меню. */
  hidden?: string[];
  /** Последний открытый вид объекта. */
  lastView?: Record<string, string>;
  /** Раскрытые разделы меню: приложения, «Справочники». */
  open?: Record<string, boolean>;
}
const READ_ONLY = ['theme', 'timezone'] as const;

/** Пункт меню экрана (Пр-22, Пр-61): иконка, группа, порядок, описание, режим области (Ин-69). */
export interface MenuItem { title: string; path: string; icon?: string; group?: string; order?: number; description?: string; mode?: 'auto' | 'fill' }
export interface AppMenu { code: string; title: string; status: string; menu: MenuItem[] }
export interface ToastAction { label: string; run: () => void }
interface Toast { id: number; text: string; bad: boolean; action?: ToastAction }

/** Вопрос сотруднику: confirm() и prompt() в рамке шаблона не работают (песочница без allow-modals). */
export interface Ask {
  title: string;
  text?: string;
  ok?: string;
  danger?: boolean;
  /** Поле ввода с начальным значением — ответ строкой (как prompt). */
  input?: { label: string; value: string };
}
interface AskState extends Ask { id: number; resolve: (v: string | boolean | null) => void }

interface Ctx {
  me: Me;
  model: ModelM;
  object(key: string): ObjectM | undefined;
  settings: Settings;
  saveSettings(patch: Partial<Settings>): void;
  /** Тема и пояс сотрудника — для ядра и шаблона (Ин-106); null — убрать. */
  setPreferences(p: { theme?: Settings['theme'] | null; timezone?: string | null }): Promise<void>;
  apps: AppMenu[];
  unread: number;
  refreshUnread(): void;
  toast(text: string, bad?: boolean, action?: ToastAction): void;
  fail(e: unknown): void;
  /** Подтверждение: true — да. */
  confirm(a: Ask): Promise<boolean>;
  /** Ввод строки: null — отказ. */
  prompt(a: Ask & { input: { label: string; value: string } }): Promise<string | null>;
  reloadModel(): Promise<void>;
}

const AppCtx = createContext<Ctx | null>(null);
export const useApp = (): Ctx => {
  const c = useContext(AppCtx);
  if (!c) throw new Error('Нет контекста приложения');
  return c;
};

/** Условие «мои непрочитанные» (Ин-10). */
export const unreadWhere = (employee: string) => [{ field: 'read', op: 'eq', value: false }, { field: 'responsible', op: 'eq', value: employee }];

function Toasts({ list }: { list: Toast[] }) {
  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`toast${t.bad ? ' bad' : ''}`}>
          {t.text}{t.action && <button className="tact" onClick={t.action.run}>{t.action.label}</button>}
        </div>
      ))}
    </div>
  );
}

function AskDialog({ a, close }: { a: AskState; close: (v: string | boolean | null) => void }) {
  const [v, setV] = useState(a.input?.value ?? '');
  const ok = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    (a.input ? field.current : ok.current)?.focus();
    field.current?.select();
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(a.input ? null : false); } };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [a, close]);
  const done = () => close(a.input ? (v.trim() || null) : true);
  return (
    <>
      <div className="scrim top-layer" onClick={() => close(a.input ? null : false)} />
      <form className="dialog" role="alertdialog" aria-modal="true" aria-label={a.title} onSubmit={(e) => { e.preventDefault(); done(); }}>
        <h2>{a.title}</h2>
        {a.text && <p className="muted">{a.text}</p>}
        {a.input && <label className="fld">{a.input.label}<input ref={field} value={v} onChange={(e) => setV(e.target.value)} /></label>}
        <div className="row-flex end">
          <button type="button" className="btn ghost" onClick={() => close(a.input ? null : false)}>Отмена</button>
          <button ref={ok} type="submit" className={`btn ${a.danger ? 'danger solid' : 'pri'}`} disabled={!!a.input && !v.trim()}>{a.ok ?? 'Да'}</button>
        </div>
      </form>
    </>
  );
}

export function AppProvider({ me, children }: { me: Me; children: ReactNode }) {
  const [model, setModel] = useState<ModelM | null>(null);
  const [settings, setSettings] = useState<Settings>({});
  // null — настройки ещё не пришли; false — не загрузились: тогда не сохраняем, чтобы не затереть их на сервере.
  const [settingsOk, setSettingsOk] = useState<boolean | null>(null);
  const current = useRef<Settings>({});
  const [apps, setApps] = useState<AppMenu[]>([]);
  const [unread, setUnread] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [asks, setAsks] = useState<AskState[]>([]);
  const seq = useRef(0);

  const toast = useCallback((text: string, bad = false, action?: ToastAction) => {
    const id = ++seq.current;
    const drop = () => setToasts((l) => l.filter((t) => t.id !== id));
    const act = action ? { label: action.label, run: () => { drop(); action.run(); } } : undefined;
    setToasts((l) => [...l, { id, text, bad, ...(act ? { action: act } : {}) }]);
    setTimeout(drop, action ? 8000 : bad ? 5000 : 2600);
  }, []);
  const fail = useCallback((e: unknown) => toast(errorText(e), true), [toast]);
  const ask = useCallback((a: Ask) => new Promise<string | boolean | null>((resolve) => setAsks((l) => [...l, { ...a, id: ++seq.current, resolve }])), []);
  const closeAsk = useCallback((v: string | boolean | null) => setAsks((l) => { l[0]?.resolve(v); return l.slice(1); }), []);

  const loadModel = useCallback(async () => { setModel(await call<ModelM>('GET', '/model')); }, []);
  const loadApps = useCallback(() => call<{ items: AppMenu[] }>('GET', '/apps').then((r) => setApps(r.items), () => setApps([])), []);
  // Только свои уведомления (Ин-10): адресат — запись «Сотрудники» вошедшего.
  const refreshUnread = useCallback(() => {
    if (!me.employee) { setUnread(0); return; }
    call<{ count?: number }>('POST', '/objects/notification/records/query', { body: { where: unreadWhere(me.employee), count: true, limit: 1 } })
      .then((r) => setUnread(r.count ?? 0), () => setUnread(0));
  }, [me.employee]);

  const loadSettings = useCallback(() => call<Settings>('GET', '/me/settings').then(
    (s) => { current.current = s; setSettings(s); setZone(s.timezone); setSettingsOk(true); },
    () => setSettingsOk((ok) => ok ?? false),
  ), []);
  useEffect(() => onPreferences(() => { void loadSettings(); }), [loadSettings]);
  const setPreferences = useCallback(async (p: { theme?: Settings['theme'] | null; timezone?: string | null }) => {
    const r = await call<Pick<Settings, 'theme' | 'timezone'>>('PATCH', '/me/preferences', { body: p });
    const { theme: _t, timezone: _z, ...rest } = current.current;
    void _t; void _z;
    const next = { ...rest, ...r };
    current.current = next;
    setSettings(next);
    setZone(next.timezone);
    // Тему рисует страница ядра (yadro.theme): пусть перечитает.
    preferencesChanged();
  }, []);

  useEffect(() => {
    loadModel().catch(fail);
    void loadSettings();
    void loadApps();
    refreshUnread();
    // Уведомления — раз в минуту; модель и приложения — при возврате на вкладку: заголовок версии модели (Ин-18)
    // из рамки шаблона не виден — ядро не открывает его для чужого источника.
    const t = setInterval(refreshUnread, 60_000);
    const vis = () => {
      if (document.visibilityState !== 'visible') return;
      refreshUnread();
      loadModel().catch(() => undefined);
      void loadApps();
    };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, [loadModel, loadApps, refreshUnread, fail, loadSettings]);

  const saveSettings = useCallback((patch: Partial<Settings>) => {
    const next = { ...current.current, ...patch };
    current.current = next;
    setSettings(next);
    if (!settingsOk) return;
    const body = Object.fromEntries(Object.entries(next).filter(([k]) => !(READ_ONLY as readonly string[]).includes(k)));
    call('PUT', '/me/settings', { body }).catch(() => undefined);
  }, [settingsOk]);

  const value = useMemo<Ctx | null>(() => (model && settingsOk !== null ? {
    me, model,
    // По основному ключу, а если его сменили — по любому ID объекта (Д-22): ссылка с прежним ID не ломается.
    object: (key) => model.objects.find((o) => o.key === key && !o.deleted) ?? model.objects.find((o) => !o.deleted && o.ids?.some((x) => x.id === key)),
    settings, saveSettings, setPreferences, apps, unread, refreshUnread, toast, fail, reloadModel: loadModel,
    confirm: async (a) => (await ask(a)) === true,
    prompt: async (a) => { const v = await ask(a); return typeof v === 'string' ? v : null; },
  } : null), [me, model, settings, saveSettings, setPreferences, apps, unread, refreshUnread, toast, fail, loadModel, ask]);

  if (!value) return <div className="center"><div className="muted">Загрузка…</div><Toasts list={toasts} /></div>;
  return (
    <AppCtx.Provider value={value}>
      {children}
      <Toasts list={toasts} />
      {asks[0] && <AskDialog key={asks[0].id} a={asks[0]} close={closeAsk} />}
    </AppCtx.Provider>
  );
}

/** Выйти: страница ядра закрывает сессию и показывает вход (Ин-66). */
export const logout = (): void => shell.logout();

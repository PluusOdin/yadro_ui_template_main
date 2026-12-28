// Общее состояние шаблона: сотрудник, модель, приложения, личные настройки шаблона, уведомления, сообщения и диалоги.
// Без библиотеки состояния: контекст React и запросы. Работает сессией интерфейса (06-ui-shell.md, А-33): флажки
// настройки в ней выключены, вход в /config_core — признак me.config.
import { X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { shell, watchAccess } from './bridge.ts';
import { call, errorText, type Me } from './api/client.ts';
import type { ModelM, ObjectM } from './api/model.ts';
import { setCompanyZone, setZone } from './time.ts';

/**
 * Личные настройки шаблона — свой документ шаблона в /me/settings (Ин-60): ядро его не видит и не затирает.
 * theme и timezone приходят в нём только для чтения: их меняет сотрудник на «Учётной записи».
 */
export interface Settings {
  theme?: 'light' | 'dark' | 'system';
  timezone?: string;
  /** Последний открытый вид объекта. */
  lastView?: Record<string, string>;
  /** Раскрытые разделы меню (приложения). */
  open?: Record<string, boolean>;
  /**
   * Свои колонки списка (как settings.columns в ядре): ключ — объект («Все записи») или «объект:вид» (общий вид).
   * У своего сохранённого вида колонки — в самом виде.
   */
  columns?: Record<string, string[]>;
  /** Показывать колонку ID в списке объекта /o/<ключ> (по умолчанию скрыта). */
  showIdColumn?: Record<string, boolean>;
}
const READ_ONLY = ['theme', 'timezone'] as const;

/** Пункт меню экрана (Пр-22, Пр-61): иконка, группа, порядок, описание, режим области (Ин-69). */
export interface MenuItem { menuRank?:number|null;menuSection?:string; title: string; path: string; icon?: string; group?: string; order?: number; description?: string; mode?: 'auto' | 'fill' }
/** ui — раздел манифеста как есть, с подсказками для main (Пр-78), например ui.chats — место чатов. */
export interface AppMenu { hiddenScreens?:MenuItem[]; deniedPaths?:string[]; code: string; title: string; status: string; menu: MenuItem[]; ui?: Record<string, unknown> | null }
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
  systemName: string;
  model: ModelM;
  object(key: string): ObjectM | undefined;
  settings: Settings;
  saveSettings(patch: Partial<Settings>): void;
  apps: AppMenu[];
  /** Список приложений уже пришёл (или не пришёл с ошибкой): до этого режим экрана приложения неизвестен. */
  appsLoaded: boolean;
  toast(text: string, bad?: boolean, action?: ToastAction): void;
  fail(e: unknown): void;
  /** Подтверждение: true — да. */
  confirm(a: Ask): Promise<boolean>;
  /** Ввод строки: null — отказ. */
  prompt(a: Ask & { input: { label: string; value: string } }): Promise<string | null>;
  reloadModel(): Promise<void>;
  /** Сколько раз права и модель перечитаны после открытия: сменилось — перечитать показанные записи на месте. */
  refreshed: number;
}

const AppCtx = createContext<Ctx | null>(null);
export const useApp = (): Ctx => {
  const c = useContext(AppCtx);
  if (!c) throw new Error('Нет контекста приложения');
  return c;
};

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

/** Диалог подтверждения/ввода на классах Кит 2 (без системных confirm/prompt). */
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
  const downOnOverlay = useRef(false);
  const done = () => close(a.input ? (v.trim() || null) : true);
  return (
    <div
      className="m-overlay"
      onMouseDown={(e) => { downOnOverlay.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (downOnOverlay.current && e.target === e.currentTarget) close(a.input ? null : false); }}
    >
      <form className="y-dialog m-modal" role="alertdialog" aria-modal="true" aria-label={a.title} onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); done(); }}>
        <div className="y-dialog__head">
          <h2 className="y-dialog__title">{a.title}</h2>
          <button type="button" className="y-btn y-btn--ghost y-btn--icon y-btn--sm" aria-label="Закрыть" onClick={() => close(a.input ? null : false)}><X size={16} /></button>
        </div>
        <div className="y-dialog__body y-stack">
          {a.text && <p className="y-muted m-text">{a.text}</p>}
          {a.input && (
            <label className="y-field">
              <span className="y-field__label">{a.input.label}</span>
              <input ref={field} className="y-input" value={v} onChange={(e) => setV(e.target.value)} />
            </label>
          )}
        </div>
        <div className="y-dialog__foot">
          <button type="button" className="y-btn y-btn--ghost" onClick={() => close(a.input ? null : false)}>Отмена</button>
          <button ref={ok} type="submit" className={`y-btn ${a.danger ? 'y-btn--danger' : 'y-btn--primary'}`} disabled={!!a.input && !v.trim()}>{a.ok ?? 'Да'}</button>
        </div>
      </form>
    </div>
  );
}

export interface AppInit {
  model: ModelM;
  settings: Settings;
  settingsOk: boolean;
  /** null — список приложений при старте не пришёл: провайдер запросит его сам. */
  apps: AppMenu[] | null;
}

export function AppProvider({ me: initialMe, init, children }: { me: Me; init?: AppInit; children: ReactNode }) {
  const [me, setMe] = useState(initialMe);
  useMemo(() => { setCompanyZone(me.system?.timezone); }, [me.system?.timezone]);
  const systemName = me.system?.name?.trim() || 'Ядро';
  const [model, setModel] = useState<ModelM | null>(init?.model ?? null);
  const [settings, setSettings] = useState<Settings>(() => {
    if (init?.settingsOk) setZone(init.settings.timezone);
    return init?.settings ?? {};
  });
  const [settingsOk, setSettingsOk] = useState<boolean | null>(init ? init.settingsOk : null);
  const current = useRef<Settings>(init?.settings ?? {});
  const [apps, setApps] = useState<AppMenu[]>(init?.apps ?? []);
  const [appsLoaded, setAppsLoaded] = useState(init?.apps != null);
  const appsOnce = useRef(init?.apps != null);
  const [refreshed, setRefreshed] = useState(0);
  /** Номер последнего чтения прав; права изменились, а прочитать их ещё не вышло. */
  const turn = useRef(0);
  const stale = useRef(false);
  /** Растёт с каждым списком приложений из refresh: поздний ответ стартового чтения его не заменит. */
  const appsTurn = useRef(0);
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
  const loadApps = useCallback(async () => {
    const my = appsTurn.current;
    for (let i = 0; ; i++) {
      try {
        const r = await call<{ items: AppMenu[] }>('GET', '/apps');
        if (my === appsTurn.current) setApps(r.items);
        break;
      } catch {
        if (appsOnce.current || i >= 2) break;
        await new Promise((ok) => setTimeout(ok, 1000));
      }
    }
    appsOnce.current = true;
    setAppsLoaded(true);
  }, []);

  useEffect(() => {
    if (!init) {
      loadModel().catch(fail);
      call<Settings>('GET', '/me/settings').then(
        (s) => { current.current = s; setSettings(s); setZone(s.timezone); setSettingsOk(true); },
        () => setSettingsOk(false),
      );
      void loadApps();
    } else if (init.apps == null) void loadApps();
  }, [init, loadModel, loadApps, fail]);

  // Права и модель — вместе: ответ прежнего чтения новый не заменит. Сбой одного списка приложений их не задерживает. refreshed растёт в той же
  // отрисовке, что и модель: открытые список и карточка перечитываются на месте (страница, выбор и черновик — прежние).
  const refresh = useCallback(async () => {
    const my = ++turn.current;
    const [profile, next, list] = await Promise.all([
      call<Me>('GET', '/me'), call<ModelM>('GET', '/model'), call<{ items: AppMenu[] }>('GET', '/apps').catch(() => null),
    ]);
    if (my !== turn.current) return;
    setMe(profile);
    setModel(next);
    if (list) {
      stale.current = false;
      appsOnce.current = true;
      appsTurn.current++;
      setApps(list.items);
      setAppsLoaded(true);
    }
    setRefreshed((n) => n + 1);
  }, []);

  useEffect(() => {
    // Возврат на вкладку и связь после сбоя: не вышло — молча, до следующего раза.
    const quiet = () => { refresh().catch(() => undefined); };
    const vis = () => { if (document.visibilityState === 'visible') quiet(); };
    const online = () => { if (stale.current) quiet(); };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('online', online);
    // Ядро сообщает об изменении прав один раз: сбой чтения повторяем сами, потом — предупреждение библиотеки моста.
    const off = watchAccess(async () => {
      stale.current = true;
      let err: unknown = null;
      for (const wait of [0, 2000, 8000]) {
        if (wait) await new Promise((ok) => setTimeout(ok, wait));
        if (!stale.current) return;
        try { await refresh(); } catch (e) { err = e; }
        if (!stale.current) return;
      }
      throw err ?? new Error('Права не обновились');
    });
    return () => {
      off();
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('online', online);
    };
  }, [refresh]);

  const saveSettings = useCallback((patch: Partial<Settings>) => {
    const next = { ...current.current, ...patch };
    current.current = next;
    setSettings(next);
    if (!settingsOk) return;
    const body = Object.fromEntries(Object.entries(next).filter(([k]) => !(READ_ONLY as readonly string[]).includes(k)));
    call('PUT', '/me/settings', { body }).catch(() => undefined);
  }, [settingsOk]);

  const value = useMemo<Ctx | null>(() => (model && settingsOk !== null ? {
    me, systemName, model,
    object: (key) => model.objects.find((o) => o.key === key && !o.deleted) ?? model.objects.find((o) => !o.deleted && o.ids?.some((x) => x.id === key)),
    settings, saveSettings, apps, appsLoaded, toast, fail, reloadModel: loadModel, refreshed,
    confirm: async (a) => (await ask(a)) === true,
    prompt: async (a) => { const v = await ask(a); return typeof v === 'string' ? v : null; },
  } : null), [me, systemName, model, settings, saveSettings, apps, appsLoaded, toast, fail, loadModel, refreshed, ask]);

  if (!value) return <div className="center"><span className="y-spinner" role="status" aria-label="Загрузка" /><Toasts list={toasts} /></div>;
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

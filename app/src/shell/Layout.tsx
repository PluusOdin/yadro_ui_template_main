// Оболочка шаблона main 2.0 — по прототипу интерфейса ядра (yadro-ui, 20–22.11.2026, «Окно Rabot»): слева
// переключатель «Меню | Чаты» и шестерёнка настройки (знака «// ядро» нет с 2.1.2 — как в Telegram); в «Меню» — разделы
// (Оргструктура и активные приложения со своими экранами; справочники в левое меню не выносятся); шестерёнка —
// «Настройка» ядра у каждого сотрудника (первый раздел — «Аккаунт», Ин-106); внизу (кроме «Чатов») аватар, имя и «Выйти».
// Шапка 64 px — заголовок и действия. Объекты и записи по-прежнему открываются по адресам /o/, /r/ (Ин-63).
import { ArrowLeft, ChevronDown, ChevronRight, LogOut, Network, Settings, Shield, Users } from 'lucide-react';
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { shell } from '../bridge.ts';
import { ChatList, chatsApp } from '../chats/Chats.tsx';
import { linkProps, navigate, useRoute } from '../router.ts';
import { logout, useApp } from '../state.tsx';
import { ScreenIcon } from './icons.tsx';
import { activeScreenIndex, screenPath, screensOf } from './menu.ts';
import { Ava, useMyPhoto } from './photos.tsx';

export interface Crumb { title: string; to?: string }

export const LOGO = './brand/logo.svg';
export const BRAND = 'Плюс один';

export function Layout({ crumbs, actions, children, fill, bare, nochrome, openTick }: { crumbs: Crumb[]; actions?: ReactNode; children: ReactNode; fill?: boolean; bare?: boolean; nochrome?: boolean; openTick?: number }) {
  const app = useApp();
  const { me, apps, settings, saveSettings } = app;
  const route = useRoute();
  const [open, setOpen] = useState(false);
  const myPhoto = useMyPhoto();
  // Телефон — как в «Настройках» и «Чатах» (по-телеграмному): меню на весь экран; вход на «/» начинается с меню;
  // в «Чатах» без открытого чата список занимает весь экран; слева сверху «←»: первый уровень → меню, глубже → назад.
  const [phone, setPhone] = useState(() => window.matchMedia('(max-width: 760px)').matches);
  useEffect(() => {
    const q = window.matchMedia('(max-width: 760px)');
    const on = () => { setPhone(q.matches); if (!q.matches) setOpen(false); };
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  useEffect(() => { setOpen(false); }, [route.raw]);
  useEffect(() => { if (openTick) setOpen(true); }, [openTick]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  const chats = route.path === '/chats';
  const listOnly = chats && phone && !route.hash.replace(/^\//, '');
  const rootMenu = !chats && phone && route.path === '/' && !route.query.get('rec');
  const fullMenu = listOnly || rootMenu;
  const back = crumbs.length > 1 ? crumbs[crumbs.length - 2]?.to : undefined;
  const isOpen = (k: string, dflt: boolean) => settings.open?.[k] ?? dflt;
  const toggle = (k: string, dflt: boolean) => saveSettings({ open: { ...(settings.open ?? {}), [k]: !isOpen(k, dflt) } });
  const close = () => setOpen(false);
  const last = crumbs[crumbs.length - 1]?.title;
  useEffect(() => { shell.title(last ? `${last} — ${BRAND}` : BRAND); }, [last]);

  const nav = (to: string, icon: ReactNode, title: string, active: boolean, key = to) => (
    <a key={key} className={`nav${active ? ' on' : ''}`} aria-current={active ? 'page' : undefined} {...linkProps(to)} onClickCapture={close}>
      {icon}<span className="t">{title}</span>
    </a>
  );
  const section = (k: string, title: string, dflt: boolean, body: ReactNode) => (
    <div key={k}>
      <button className="nav appsec" aria-expanded={isOpen(k, dflt)} onClick={() => toggle(k, dflt)}>
        {isOpen(k, dflt) ? <ChevronDown /> : <ChevronRight />}<span className="t">{title}</span>
      </button>
      {isOpen(k, dflt) && <div className="appsub">{body}</div>}
    </div>
  );
  // В меню — только активные приложения со своими экранами; приложение чатов живёт во вкладке «Чаты».
  const chatsCode = chatsApp(apps)?.app.code;
  const withScreens = apps.filter((a) => a.status === 'active' && a.menu.length > 0 && a.code !== chatsCode);
  const toConfig = (path: string) => (e: MouseEvent) => { e.preventDefault(); close(); void navigate(path); };

  return (
    <div className="app">
      <aside className={`side${open || fullMenu ? ' open' : ''}${fullMenu ? ' full' : ''}`} aria-label="Меню">
        <div className="sw">
          <div className="seg" role="tablist" aria-label="Меню или чаты">
            <button role="tab" aria-selected={!chats} className={chats ? '' : 'on'} onClick={() => { if (chats) void navigate('/'); }}>Меню</button>
            <button role="tab" aria-selected={chats} className={chats ? 'on' : ''} onClick={() => { if (!chats) void navigate('/chats'); }}>Чаты</button>
          </div>
          {/* «Настройка» — у всех: без флажков в ней только «Аккаунт» (Ин-106). */}
          <a className="gear" href="/config_core" title="Настройки" aria-label="Настройки" onClick={toConfig('/config_core')}><Settings /></a>
        </div>
        {chats ? <ChatList onPick={close} /> : (
          <nav className="side-nav" aria-label="Разделы">
            {section('org', 'Оргструктура', true, <>
              {nav('/org/employees', <Users />, 'Сотрудники', route.path === '/org/employees' || route.path === '/')}
              {nav('/org/structure', <Network />, 'Структура', route.path === '/org/structure')}
              {/* По me.config: право на сами «Роли» под сессией шаблона не видно — ядро показывает права настройки как «нет»
                  (А-33, GET /me); без права на роли настройка ответит «Нет прав на этот раздел». */}
              {me.config
                ? <a className="nav" href="/config_core/settings/roles" onClick={toConfig('/config_core/settings/roles')}><Shield /><span className="t">Роли</span></a>
                : null}
            </>)}
            {withScreens.map((a) => {
              const items = screensOf(a, apps);
              if (!items.length) return null;
              const activeIdx = activeScreenIndex(a.code, items, route.path, route.hash, apps);
              return section(`app:${a.code}`, a.title, activeIdx >= 0, items.map((m, idx) =>
                nav(screenPath(a.code, m), <ScreenIcon app={a.code} icon={m.icon} />, m.title, idx === activeIdx, `${a.code}:${idx}:${m.path}`)));
            })}
            {app.appsLoaded && !withScreens.length && <div className="side-empty">Здесь появятся интерфейсы приложений, когда их установят.</div>}
          </nav>
        )}
        <div className="sp" />
        {!chats && (
          <div className="me-row">
            <div className="nav me">
              <Ava name={me.title} photo={myPhoto} /><span className="t">{me.title}</span>
            </div>
            <button className="gear me-gear" title="Выйти" aria-label="Выйти" onClick={logout}><LogOut /></button>
          </div>
        )}
      </aside>
      <div className="main">
        <header className={`top${bare ? ' bare' : ''}${chats || nochrome ? ' nochrome' : ''}`}>
          <button className="btn icon ghost burger" aria-label={back ? 'Назад' : 'Меню'} onClick={() => (back ? void navigate(back) : setOpen(true))}><ArrowLeft /></button>
          <nav className="crumbs" aria-label="Путь">
            {crumbs.map((c, i) => (
              <span key={i} className="crumb">
                {i > 0 && <span className="sep">/</span>}
                {c.to && i < crumbs.length - 1 ? <a {...linkProps(c.to)}>{c.title}</a> : <span className={i === crumbs.length - 1 ? 'cur' : ''}>{c.title}</span>}
              </span>
            ))}
          </nav>
          <div className="sp" />
          {actions}
        </header>
        <main className={`content${fill ? ' fill' : ''}`}>{children}</main>
      </div>
    </div>
  );
}

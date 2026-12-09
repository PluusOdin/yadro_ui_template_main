// Оболочка шаблона main 2.0 — по прототипу интерфейса ядра (yadro-ui, 20–22.11.2026, «Окно Rabot»): слева
// переключатель «Меню | Чаты» и шестерёнка настройки (знака «// ядро» нет с 2.1.2 — как в Telegram); в «Меню» — разделы
// (Оргструктура и приложения со своими экранами); шестерёнка — «Настройка» ядра у каждого сотрудника (первый раздел —
// «Аккаунт», Ин-106); внизу (кроме «Чатов») аватар, имя и «Выйти». Шапка 64 px — заголовок и действия.
// Объекты и записи по-прежнему открываются по адресам /o/, /r/ (Ин-63).
import { ChevronDown, ChevronRight, LogOut, Menu, Network, Settings, Shield, Users } from 'lucide-react';
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { shell } from '../bridge.ts';
import { ChatList, chatsApp } from '../chats/Chats.tsx';
import { linkProps, navigate, useRoute } from '../router.ts';
import { logout, useApp } from '../state.tsx';
import { ScreenIcon } from './icons.tsx';
import { Ava, useMyPhoto } from './photos.tsx';

import { screenPath, screensOf } from './menu.ts';

export interface Crumb { title: string; to?: string }

export const LOGO = './brand/logo.svg';
export const BRAND = 'Плюс один';

export function Layout({ crumbs, actions, children, fill, bare }: { crumbs: Crumb[]; actions?: ReactNode; children: ReactNode; fill?: boolean; bare?: boolean }) {
  const app = useApp();
  const { me, apps, settings, saveSettings } = app;
  const route = useRoute();
  const [open, setOpen] = useState(false);
  const myPhoto = useMyPhoto();
  // Телефон: в «Чатах» без открытого чата список занимает весь экран (как в Telegram), шапки нет — назад из чата
  // ведёт стрелка в самом чате.
  const [phone, setPhone] = useState(() => window.matchMedia('(max-width: 760px)').matches);
  useEffect(() => {
    const q = window.matchMedia('(max-width: 760px)');
    const on = () => setPhone(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  const chats = route.path === '/chats';
  const listOnly = chats && phone && !route.hash.replace(/^\//, '');
  const isOpen = (k: string, dflt: boolean) => settings.open?.[k] ?? dflt;
  const toggle = (k: string, dflt: boolean) => saveSettings({ open: { ...(settings.open ?? {}), [k]: !isOpen(k, dflt) } });
  const close = () => setOpen(false);
  const last = crumbs[crumbs.length - 1]?.title;
  useEffect(() => { shell.title(last ? `${last} — ${BRAND}` : BRAND); }, [last]);

  const nav = (to: string, icon: ReactNode, title: string, active: boolean) => (
    <a key={to} className={`nav${active ? ' on' : ''}`} aria-current={active ? 'page' : undefined} {...linkProps(to)} onClickCapture={close}>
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
  // Приложение, занявшее место чатов, живёт во вкладке «Чаты», а не в меню.
  const chatsCode = chatsApp(apps)?.app.code;
  const withScreens = apps.filter((a) => a.menu.length && a.code !== chatsCode);
  // Пункт экрана активен по файлу и внутреннему пути: «/a/x/» и «/a/x/#/houses» — разные пункты одного экрана.
  // Файл входа приложения и «/a/<код>/» — один адрес: «/a/crm/index.html#/deals» подсвечивает пункт «/a/crm/#/deals».
  const normScreen = (p: string) => {
    const m = /^\/a\/([a-z][a-z0-9]{1,15})\/([^#]*)(#.*)?$/.exec(p);
    if (!m) return p;
    const ui = apps.find((x) => x.code === m[1])?.ui;
    const entry = typeof ui?.entry === 'string' ? ui.entry.replace(/^\//, '') : 'index.html';
    return `/a/${m[1]}/${m[2] === entry ? '' : m[2]}${m[3] ?? ''}`;
  };
  const herePath = normScreen(route.path);
  const here = `${herePath}${route.hash ? `#${route.hash}` : ''}`;
  const screenActive = (raw: string) => {
    const to = normScreen(raw);
    return to.includes('#') ? here.startsWith(to) : here === to || (herePath === to && !route.hash.startsWith('/')) || (herePath === to && route.hash === '/');
  };
  const toConfig = (path: string) => (e: MouseEvent) => { e.preventDefault(); close(); void navigate(path); };

  return (
    <div className="app">
      {open && !listOnly && <div className="scrim" onClick={close} />}
      <aside className={`side${open || listOnly ? ' open' : ''}${listOnly ? ' full' : ''}`} aria-label="Меню">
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
              {me.config
                ? <a className="nav" href="/config_core/settings/roles" onClick={toConfig('/config_core/settings/roles')}><Shield /><span className="t">Роли</span></a>
                : null}
            </>)}
            {withScreens.map((a) => section(`app:${a.code}`, a.title, false, screensOf(a).map((m) =>
              nav(screenPath(a.code, m), <ScreenIcon app={a.code} icon={m.icon} />, m.title, screenActive(screenPath(a.code, m))))))}
            {!withScreens.length && <div className="side-empty">Здесь появятся интерфейсы приложений, когда их установят.</div>}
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
        <header className={`top${bare ? ' bare' : ''}${chats ? ' nochrome' : ''}`}>
          <button className="btn icon ghost burger" aria-label="Меню" onClick={() => setOpen(true)}><Menu /></button>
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

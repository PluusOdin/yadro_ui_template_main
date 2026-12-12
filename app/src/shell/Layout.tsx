// Оболочка шаблона в стиле «Окна Rabot» (crm_core, 20.11; 06-ui.md, Ин-02): меню слева 288 px — знак, «Главная»,
// объекты группами, справочники, экраны приложений разделами; внизу — «Настроить меню», «Настройка» (если есть вход
// в /config_core), «Учётная запись» и «Выйти». Шапка 64 px — путь, действия страницы и колокольчик уведомлений.
// На телефоне меню выдвижное.
import { Bell, ChevronDown, ChevronRight, House, LogOut, Menu, Settings, SlidersHorizontal, UserRound } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { shell } from '../bridge.ts';
import { linkProps, navigate, useRoute } from '../router.ts';
import { logout, useApp } from '../state.tsx';
import { ScreenIcon } from './icons.tsx';
import { MenuSettings } from './MenuSettings.tsx';
import { menuGroups, objectIcon, screenPath, screensOf } from './menu.ts';

export interface Crumb { title: string; to?: string }

export const LOGO = './brand/logo.svg';
export const BRAND = 'Плюс один';

export function Layout({ crumbs, actions, children, fill }: { crumbs: Crumb[]; actions?: ReactNode; children: ReactNode; fill?: boolean }) {
  const app = useApp();
  const { me, model, apps, settings, saveSettings, unread, notifications } = app;
  const route = useRoute();
  const [open, setOpen] = useState(false);
  const [tune, setTune] = useState(false);
  const { groups, directories } = menuGroups(model.objects, apps, settings.hidden);
  const isOpen = (k: string, dflt: boolean) => settings.open?.[k] ?? dflt;
  const toggle = (k: string, dflt: boolean) => saveSettings({ open: { ...(settings.open ?? {}), [k]: !isOpen(k, dflt) } });
  const objActive = (key: string) => route.path === `/o/${key}` || route.path === `/o/${encodeURIComponent(key)}`;
  const close = () => setOpen(false);
  // Заголовок вкладки — последняя крошка (Ин-66).
  const last = crumbs[crumbs.length - 1]?.title;
  useEffect(() => { shell.title(last && last !== 'Главная' ? `${last} — ${BRAND}` : BRAND); }, [last]);

  const nav = (to: string, icon: ReactNode, title: string, active: boolean, extra?: ReactNode) => (
    <a key={to} className={`nav${active ? ' on' : ''}`} aria-current={active ? 'page' : undefined} {...linkProps(to)} onClickCapture={close}>
      {icon}<span className="t">{title}</span>{extra}
    </a>
  );
  const section = (k: string, title: string, dflt: boolean, body: ReactNode, icon?: ReactNode) => (
    <div key={k}>
      <button className="nav sec-head" aria-expanded={isOpen(k, dflt)} onClick={() => toggle(k, dflt)}>
        {isOpen(k, dflt) ? <ChevronDown /> : <ChevronRight />}{icon}<span className="t">{title}</span>
      </button>
      {isOpen(k, dflt) && <div className="sub">{body}</div>}
    </div>
  );

  return (
    <div className="app">
      {open && <div className="scrim" onClick={close} />}
      <aside className={`side${open ? ' open' : ''}`} aria-label="Меню">
        <div className="brand"><img src={LOGO} alt="" /><span>{BRAND}</span></div>
        <nav className="side-nav" aria-label="Разделы">
          {nav('/', <House />, 'Главная', route.path === '/')}
          {groups.map((g) => (
            <div key={g.key} role="group" aria-label={g.title}>
              <div className="sgroup">{g.title}</div>
              {g.list.map((o) => { const I = objectIcon(o); return nav(`/o/${encodeURIComponent(o.key)}`, <I />, o.title, objActive(o.key)); })}
            </div>
          ))}
          {directories.length > 0 && (
            <div className="sgap">
              {section('dir', 'Справочники', false, directories.map((o) => { const I = objectIcon(o); return nav(`/o/${encodeURIComponent(o.key)}`, <I />, o.title, objActive(o.key)); }))}
            </div>
          )}
          {apps.some((a) => a.menu.length) && (
            <div role="group" aria-label="Приложения">
              <div className="sgroup">Приложения</div>
              {apps.filter((a) => a.menu.length).map((a) => {
                const items = screensOf(a);
                const one = items.length === 1 ? items[0] : undefined;
                if (one) return nav(screenPath(a.code, one), <ScreenIcon app={a.code} icon={one.icon} />, a.title, route.path.startsWith(screenPath(a.code, one)));
                return section(`app:${a.code}`, a.title, true, items.map((m) => nav(screenPath(a.code, m), <ScreenIcon app={a.code} icon={m.icon} />, m.title, route.path === screenPath(a.code, m))));
              })}
            </div>
          )}
        </nav>
        <div className="sp" />
        <div className="side-foot">
          <button className="nav" onClick={() => { close(); setTune(true); }}><SlidersHorizontal /><span className="t">Настроить меню</span></button>
          {me.config && <a className="nav" href="/config_core" onClick={(e) => { e.preventDefault(); void navigate('/config_core'); }}><Settings /><span className="t">Настройка</span></a>}
          <a className="nav" href="/account" onClick={(e) => { e.preventDefault(); void navigate('/account'); }}><UserRound /><span className="t">{me.title}</span></a>
          <button className="nav" onClick={logout}><LogOut /><span className="t">Выйти</span></button>
        </div>
      </aside>
      <div className="main">
        <header className="top">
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
          {notifications && <a className={`btn icon ghost bell${route.path === '/notifications' ? ' on' : ''}`} aria-label={unread ? `Уведомления: ${unread}` : 'Уведомления'} title="Уведомления" {...linkProps('/notifications')}>
            <Bell />{unread > 0 && <span className="count">{unread > 99 ? '99+' : unread}</span>}
          </a>}
        </header>
        <main className={`content${fill ? ' fill' : ''}`}>{children}</main>
      </div>
      {tune && <MenuSettings onClose={() => setTune(false)} />}
    </div>
  );
}

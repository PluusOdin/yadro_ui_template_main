// Экран приложения внутри шаблона (06-ui-shell.md, Ин-67…Ин-69): вложенная рамка и всё хозяйство по Ин-13 — через
// библиотеку моста (mountScreen). Шаблон — хозяин экрана: переходы экрана (navigate, open) идут в адресную строку,
// внутренний путь экрана (yadro.path) — шаг истории /a/<код>/<файл>#<путь>, «Назад» внутри экрана — setPath.
import {denied} from './access.ts';
import type { MountedScreen } from '/core/yadro.js';
import { useEffect, useRef, useState } from 'react';
import { shell } from '../bridge.ts';
import { navigate, recordLocation } from '../router.ts';
import { Layout } from '../shell/Layout.tsx';
import { type AppMenu, type MenuItem, useApp } from '../state.tsx';

/**
 * Пункт меню экрана по адресу /a/<код>/<файл>#<путь>: режим области (Ин-69) — из объявления приложения, а не из
 * точного вида адреса. «/a/crm/», «/a/crm/index.html» и «/a/crm/#/deals» — один файл входа. Сначала пункт с тем же
 * внутренним путём (или его началом), затем общий режим всех пунктов файла, затем пункт самого файла без пути; нет пунктов — auto.
 */
function screenItem(a: AppMenu, file: string, hash: string): MenuItem | undefined {
  const entry = typeof a.ui?.entry === 'string' ? a.ui.entry.replace(/^\//, '') : 'index.html';
  const norm = (f: string) => (f === '' ? entry : f);
  const split = (p: string) => {
    const i = p.indexOf('#');
    return { f: norm((i < 0 ? p : p.slice(0, i)).replace(/^\//, '')), h: i < 0 ? '' : p.slice(i + 1) };
  };
  const own = a.menu.filter((m) => split(m.path).f === norm(file));
  const trim = (x: string) => x.replace(/\/+$/, '');
  const h = trim(hash);
  // Пункт с тем же внутренним путём или его началом («/deals» для «/deals/list»), самый длинный.
  const exact = own
    .map((m) => ({ m, x: trim(split(m.path).h) }))
    .filter(({ x }) => x && (h === x || h.startsWith(`${x}/`)))
    .sort((p, q) => q.x.length - p.x.length)[0]?.m;
  if (exact) return exact;
  if (own.length && own.every((m) => (m.mode ?? 'auto') === (own[0]?.mode ?? 'auto'))) return own[0];
  return own.find((m) => !split(m.path).h) ?? own[0];
}

const drawerApps = new Set(["booking","crm","marketing","docs","comm"]);

export function AppScreen({ code, file, hash }: { code: string; file: string; hash: string }) {
  const app = useApp();
  const a = app.apps.find((x) => x.code === code);
  // Режим — по адресу открытия: внутренние переходы экрана (yadro.path) и «Назад» его не меняют;
  // крошки и заголовок — по текущему hash, чтобы обновлялись при переходах между пунктами одного приложения.
  const [first, setFirst] = useState(hash);
  const blocked=denied(a,file,hash);
  const modeItem = a ? screenItem(a, file, first) : undefined;
  const item = a ? screenItem(a, file, hash) : undefined;
  // Встроенные разделы настроек могут отсутствовать в видимом меню.
  const fullEntry = (code === 'comm' || code === 'msgplus') && (!file || file === 'index.html');
  const mode = fullEntry || modeItem?.mode === 'fill' ? 'fill' : 'auto';
  const box = useRef<HTMLDivElement>(null);
  const screen = useRef<MountedScreen | null>(null);
  const shown = useRef(hash);
  const [err, setErr] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [openTick, setOpenTick] = useState(0);
  const { toast } = app;

  useEffect(() => {
    const el = box.current;
    // До списка приложений режим неизвестен: рамку не создаём, чтобы не пересоздавать её с другим режимом.
    if (blocked || !el || !app.appsLoaded) return;
    setErr(null);
    shown.current = hash;
    let m: MountedScreen;
    try {
      m = shell.mountScreen(el, {
        app: code, file, path: hash, mode, title: item?.title ?? a?.title ?? code,
        onPath: (p) => { shown.current = p; recordLocation(`/a/${code}/${file}#${encodeURI(p)}`); },
        onNavigate: (p) => { if (p === '/a/main/menu') setOpenTick((n) => n + 1); else void navigate(p); },
        onOpen: (id) => { void navigate(`/r/${id}`); },
        onToast: (t, kind) => toast(t, kind === 'error'),
        onError: (c, reason) => setErr(reason === 'paused' ? 'Приложение на паузе: экран недоступен.' : c === 'not_found' ? 'Нет такого приложения или у него нет экранов.' : `Экран не открылся: ${c}`),
      });
    } catch {
      setErr('Неверный адрес экрана.');
      return;
    }
    screen.current = m;
    // Только основные рамки приложений из drawerApps. Слайдеры и другие приложения меню не меняют.
    const sendWidth = () => {
      m.frame.contentWindow?.postMessage({ type: `main.${code}.viewport`, width: window.innerWidth }, '*');
    };
    const handleView = (event: MessageEvent) => {
      const child = m.frame.contentWindow;
      if (!child || event.source !== child) return;
      if (event.data === `${code}.viewport.request`) sendWidth();
      else if (code !== 'booking') {
        if (event.data === `${code}.drawer.open`) setDrawer(true);
        if (event.data === `${code}.drawer.closed` || event.data === `${code}.view.ready`) setDrawer(false);
      }
      else if (event.data === 'booking.view.expand') setExpanded(true);
      else if (event.data === 'booking.view.restore') setExpanded(false);
      else if (event.data === 'booking.drawer.open') setDrawer(true);
      else if (event.data === 'booking.drawer.closed') setDrawer(false);
      else if (event.data === 'booking.view.ready') {
        setDrawer(false);
        setExpanded(false);
        child.postMessage('main.view.normal', '*');
      }
    };
    if (drawerApps.has(code) && mode === 'fill') {
      window.addEventListener('message', handleView);
      window.addEventListener('resize', sendWidth);
    }
    return () => {
      window.removeEventListener('message', handleView);
      window.removeEventListener('resize', sendWidth);
      setDrawer(false);
      setExpanded(false);
      m.destroy();
      screen.current = null;
    };
    // mode — в зависимостях: переход к пункту с другим режимом пересоздаёт рамку.
  }, [code, file, mode, app.appsLoaded,blocked]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (code !== 'booking' || mode !== 'fill') return;
    screen.current?.frame.contentWindow?.postMessage(expanded ? 'main.view.expanded' : 'main.view.normal', '*');
    if (!expanded) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) setExpanded(false);
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [expanded, code, mode]);

  // «Назад»/«Вперёд» на шаг внутри того же экрана (Ин-68).
  useEffect(() => {
    if (!screen.current || hash === shown.current) return;
    // Переход снаружи (меню, «Назад») к пункту того же файла с другим режимом — рамка пересоздаётся с его режимом.
    const next = a ? screenItem(a, file, hash) : undefined;
    if ((fullEntry || next?.mode === 'fill' ? 'fill' : 'auto') !== mode) { setFirst(hash); return; }
    shown.current = hash;
    screen.current.setPath(hash || '/');
  }, [hash]);

  const crumbs = [{ title: a?.title ?? code }, ...(item && item.title !== a?.title ? [{ title: item.title }] : [])];
  // Подсказка ui.mobileBack (Пр-79): приложение само рисует «←» в .y-page-header на телефоне — Main не дублирует шапку.
  const mobileBack = (a?.ui as { mobileBack?: boolean } | null | undefined)?.mobileBack === true;
  const dismiss = drawer && !err && drawerApps.has(code) && mode === 'fill'
    ? () => screen.current?.frame.contentWindow?.postMessage('main.drawer.dismiss', '*')
    : undefined;
  return (
    <Layout onDrawerDismiss={dismiss} expanded={expanded && !err && code === 'booking'} crumbs={crumbs} fill={mode === 'fill'} bare={mode === 'fill'} nochrome={mode === 'fill' && mobileBack && !err} openTick={openTick}>
      {blocked && <div className="note warn" role="alert">Нет доступа к разделу</div>}
      {err && <div className="note warn" role="alert">{err}</div>}
      <div ref={box} className={`screen${mode === 'fill' ? ' fill' : ''}`} hidden={blocked||!!err} />
    </Layout>
  );
}

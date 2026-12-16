// Раздел «Чаты» — место для приложения-чата (Пр-78): main сам решает, где что показать. Приложение объявляет в манифесте
// подсказку `ui.chats: { side, main }`: экран `side` — список чатов в левом меню вкладки «Чаты», экран `main` — переписка
// в области содержимого. Адрес — /chats#<внутренний путь>; один и тот же путь получают оба экрана (список подсвечивает
// открытый чат); экран меняет путь через yadro.path — main переводит его в адрес. Своего чата у main нет: нет приложения — подсказка, как его поставить.
import type { MountedScreen } from '/core/yadro.js';
import { useEffect, useRef, useState } from 'react';
import { shell } from '../bridge.ts';
import { navigate, useRoute } from '../router.ts';
import { Layout } from '../shell/Layout.tsx';
import { useApp, type AppMenu } from '../state.tsx';

interface ChatsHint { side: string; main: string }

/** Приложение, которое заняло место чатов: первое активное с подсказкой ui.chats. */
export function chatsApp(apps: AppMenu[]): { app: AppMenu; hint: ChatsHint } | null {
  for (const a of apps) {
    const h = (a.ui as { chats?: Partial<ChatsHint> } | null | undefined)?.chats;
    if (a.status === 'active' && h && typeof h.side === 'string' && typeof h.main === 'string') return { app: a, hint: { side: h.side, main: h.main } };
  }
  return null;
}

/** Переход из экрана приложения: внутренний путь своего же экрана — в /chats#…, остальное — как есть. */
function routeFrom(code: string, hint: ChatsHint, p: string): string {
  for (const f of [hint.main, hint.side]) {
    const pre = `/a/${code}/${f.replace(/^\//, '')}`;
    if (p === pre) return '/chats';
    if (p.startsWith(`${pre}#`)) return `/chats#${p.slice(pre.length + 1)}`;
  }
  return p;
}

/** Внутренний путь любого из двух экранов — адрес /chats#…: оба экрана получают его (Ин-68). */
const toChats = (p: string) => { void navigate(p === '/' || !p ? '/chats' : `/chats#${encodeURI(p)}`); };

/** Рамка экрана приложения чатов; путь меняется без перезагрузки рамки. */
function Frame({ code, file, path, hint, onPath, className }: { code: string; file: string; path: string; hint: ChatsHint; onPath?: (p: string) => void; className: string }) {
  const app = useApp();
  const box = useRef<HTMLDivElement>(null);
  const screen = useRef<MountedScreen | null>(null);
  const shown = useRef(path);
  const [err, setErr] = useState<string | null>(null);
  const { toast } = app;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    setErr(null);
    shown.current = path;
    let m: MountedScreen;
    try {
      m = shell.mountScreen(el, {
        app: code, file, path, mode: 'fill', title: 'Чаты',
        onPath: (p) => { shown.current = p; onPath?.(p); },
        // «Меню» из экрана (кнопка «←» по ui-guide, /a/main/menu): в «Чатах» — к списку чатов.
        onNavigate: (p) => { void navigate(p === '/a/main/menu' ? '/chats' : routeFrom(code, hint, p)); },
        onOpen: (id) => { void navigate(`/r/${id}`); },
        onToast: (t, kind) => toast(t, kind === 'error'),
        onError: (c, reason) => setErr(reason === 'paused' ? 'Приложение чатов на паузе.' : `Чаты не открылись: ${c}`),
      });
    } catch (e) {
      // Подсказка ui.chats свободная (Пр-79): неверное имя файла — заметка, а не падение страницы.
      setErr(`Чаты не открылись: ${e instanceof Error ? e.message : String(e)}`);
      return;
    }
    screen.current = m;
    return () => { m.destroy(); screen.current = null; };
  }, [code, file]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!screen.current || path === shown.current) return;
    shown.current = path;
    screen.current.setPath(path || '/');
  }, [path]);
  return (
    <>
      {err && <div className="note warn" role="alert">{err}</div>}
      <div ref={box} className={`screen fill ${className}`} hidden={!!err} />
    </>
  );
}

/** Список чатов в левом меню (вкладка «Чаты»). */
export function ChatList({ onPick }: { onPick: () => void }) {
  const app = useApp();
  const route = useRoute();
  const c = chatsApp(app.apps);
  const path = route.hash || '/';
  // Выбор чата в списке — переход на /chats#…: на телефоне меню закрывается.
  const last = useRef(path);
  useEffect(() => { if (path !== last.current) { last.current = path; onPick(); } }, [path, onPick]);
  if (!c) return app.appsLoaded ? <div className="side-empty">Чатов пока нет: поставьте приложение чатов в настройке, раздел «Приложения».</div> : null;
  // Выбор в списке — смена его внутреннего пути: main открывает тот же путь в переписке.
  return <Frame code={c.app.code} file={c.hint.side} path={path} hint={c.hint} className="chside" onPath={toChats} />;
}

/** Переписка: /chats#<путь> — экран `main` приложения чатов. */
export function ChatPage() {
  const app = useApp();
  const route = useRoute();
  const c = chatsApp(app.apps);
  const path = route.hash || '/';
  return (
    <Layout crumbs={[{ title: 'Чаты' }]} fill bare>
      {c
        ? <Frame code={c.app.code} file={c.hint.main} path={path} hint={c.hint} className="chview" onPath={toChats} />
        : app.appsLoaded && <div className="note">Чаты появятся, когда в установке будет приложение чатов.</div>}
    </Layout>
  );
}

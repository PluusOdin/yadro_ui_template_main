// Экран приложения внутри шаблона (06-ui-shell.md, Ин-67…Ин-69): вложенная рамка и всё хозяйство по Ин-13 — через
// библиотеку моста (mountScreen). Шаблон — хозяин экрана: переходы экрана (navigate, open) идут в адресную строку,
// внутренний путь экрана (yadro.path) — шаг истории /a/<код>/<файл>#<путь>, «Назад» внутри экрана — setPath.
import type { MountedScreen } from '/core/yadro.js';
import { useEffect, useRef, useState } from 'react';
import { shell } from '../bridge.ts';
import { navigate, recordLocation } from '../router.ts';
import { Layout } from '../shell/Layout.tsx';
import { useApp } from '../state.tsx';

export function AppScreen({ code, file, hash }: { code: string; file: string; hash: string }) {
  const app = useApp();
  const a = app.apps.find((x) => x.code === code);
  const item = a?.menu.find((m) => m.path.replace(/^\//, '') === file);
  const mode = item?.mode === 'fill' ? 'fill' : 'auto';
  const box = useRef<HTMLDivElement>(null);
  const screen = useRef<MountedScreen | null>(null);
  const shown = useRef(hash);
  const [err, setErr] = useState<string | null>(null);
  const { toast } = app;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    setErr(null);
    shown.current = hash;
    let m: MountedScreen;
    try {
      m = shell.mountScreen(el, {
        app: code, file, path: hash, mode, title: item?.title ?? a?.title ?? code,
        onPath: (p) => { shown.current = p; recordLocation(`/a/${code}/${file}#${encodeURI(p)}`); },
        onNavigate: (p) => { void navigate(p); },
        onOpen: (id) => { void navigate(`/r/${id}`); },
        onToast: (t, kind) => toast(t, kind === 'error'),
        onError: (c, reason) => setErr(reason === 'paused' ? 'Приложение на паузе: экран недоступен.' : c === 'not_found' ? 'Нет такого приложения или у него нет экранов.' : `Экран не открылся: ${c}`),
      });
    } catch {
      setErr('Неверный адрес экрана.');
      return;
    }
    screen.current = m;
    return () => { m.destroy(); screen.current = null; };
  }, [code, file]); // eslint-disable-line react-hooks/exhaustive-deps

  // «Назад»/«Вперёд» на шаг внутри того же экрана (Ин-68).
  useEffect(() => {
    if (!screen.current || hash === shown.current) return;
    shown.current = hash;
    screen.current.setPath(hash || '/');
  }, [hash]);

  const crumbs = [{ title: a?.title ?? code }, ...(item && item.title !== a?.title ? [{ title: item.title }] : [])];
  return (
    <Layout crumbs={crumbs} fill={mode === 'fill'} bare={mode === 'fill'}>
      {err && <div className="note warn" role="alert">{err}</div>}
      <div ref={box} className={`screen${mode === 'fill' ? ' fill' : ''}`} hidden={!!err} />
    </Layout>
  );
}

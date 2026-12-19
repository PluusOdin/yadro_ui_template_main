// Вход шаблона: ждём сессию интерфейса и адрес от страницы ядра (Ин-66), спрашиваем, кто вошёл, и рисуем.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { call, errorText, type Me } from './api/client.ts';
import type { ModelM } from './api/model.ts';
import { onShellLocation, shell, shellLocation } from './bridge.ts';
import { AppProvider, type AppMenu, type Settings } from './state.tsx';
import './styles/base.css';
import './styles/proto.css';
import './manual.ts';

/** Адрес приходит вслед за сессией; на всякий случай не ждём дольше секунды. */
const located = () => new Promise<void>((resolve) => {
  if (shellLocation() !== null) { resolve(); return; }
  const off = onShellLocation(() => { off(); resolve(); });
  setTimeout(() => { off(); resolve(); }, 1000);
});

const root = createRoot(document.getElementById('root') as HTMLElement);

async function start() {
  await shell.ready;
  try {
    // Стартуем все 4 начальных запроса одновременно (1 раундтрип вместо 2, без мелькания «Загрузка…»).
    const [, me, model, settingsRes, apps] = await Promise.all([
      located(),
      call<Me>('GET', '/me'),
      call<ModelM>('GET', '/model'),
      call<Settings>('GET', '/me/settings').then((s) => ({ ok: true as const, s }), () => ({ ok: false as const, s: {} as Settings })),
      call<{ items: AppMenu[] }>('GET', '/apps').then((r): AppMenu[] | null => r.items, () => null),
    ]);
    root.render(
      <StrictMode>
        <AppProvider me={me} init={{ model, settings: settingsRes.s, settingsOk: settingsRes.ok, apps }}><App /></AppProvider>
      </StrictMode>,
    );
  } catch (e) {
    root.render(
      <div className="center">
        <div className="box sec" role="alert">
          <b>Интерфейс не открылся</b>
          <span className="muted small">{errorText(e)}</span>
          <button className="btn" onClick={() => shell.logout()}>Выйти</button>
        </div>
      </div>,
    );
  }
}

void start();

// Вход шаблона: ждём сессию интерфейса и адрес от страницы ядра (Ин-66), спрашиваем, кто вошёл, и рисуем.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { call, errorText, type Me } from './api/client.ts';
import { onShellLocation, shell, shellLocation } from './bridge.ts';
import { AppProvider } from './state.tsx';
import './styles/base.css';
import './styles/proto.css';

/** Адрес приходит вслед за сессией; на всякий случай не ждём дольше секунды. */
const located = () => new Promise<void>((resolve) => {
  if (shellLocation() !== null) { resolve(); return; }
  const off = onShellLocation(() => { off(); resolve(); });
  setTimeout(() => { off(); resolve(); }, 1000);
});

const root = createRoot(document.getElementById('root') as HTMLElement);

async function start() {
  await shell.ready;
  await located();
  try {
    const me = await call<Me>('GET', '/me');
    root.render(<StrictMode><AppProvider me={me}><App /></AppProvider></StrictMode>);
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

// Связь со страницей ядра (06-ui-shell.md, Ин-66): сессия интерфейса, адресная строка, тема, выход. Одна на документ.
// Тему (data-theme на <html>) библиотека моста ставит сама; адрес слушает маршрутизатор (router.ts).
import { connectShell } from '/core/yadro.js';

type Fn<T> = (v: T) => void;
const locationListeners = new Set<Fn<string>>();
let knownLocation: string | null = null;

export const shell = connectShell({
  onLocation: (p) => { knownLocation = p; for (const f of locationListeners) f(p); },
});

/** Адрес от страницы ядра: null — ещё не пришёл (рамка только загрузилась). */
export const shellLocation = (): string | null => knownLocation;
/**
 * Права сотрудника могли измениться при открытом экране (06-ui-shell.md, ядро 0.44.0): библиотека вызывает fn без
 * перекрытий и сама показывает предупреждение, если fn не справился. Возвращает отписку. На прежнем ядре события нет —
 * права обновляются при возврате на вкладку. В типах @yadro/sdk 0.12 метода ещё нет.
 */
export const watchAccess = (fn: () => Promise<void>): (() => void) =>
  (shell as { watchAccess?: (refresh: () => Promise<void>) => () => void }).watchAccess?.(fn) ?? (() => undefined);
export function onShellLocation(fn: Fn<string>): () => void { locationListeners.add(fn); return () => { locationListeners.delete(fn); }; }

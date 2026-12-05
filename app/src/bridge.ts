// Связь со страницей ядра (06-ui-shell.md, Ин-66): сессия интерфейса, адресная строка, тема, выход. Одна на документ.
// Тему (data-theme на <html>) библиотека моста ставит сама; адрес слушает маршрутизатор (router.ts).
import { connectShell } from '/core/yadro.js';

type Fn<T> = (v: T) => void;
const locationListeners = new Set<Fn<string>>();
const prefListeners = new Set<() => void>();
let knownLocation: string | null = null;

export const shell = connectShell({
  onLocation: (p) => { knownLocation = p; for (const f of locationListeners) f(p); },
  // Тема или пояс сотрудника изменились в окне «Учётной записи» ядра (Ин-106).
  onPreferences: () => { for (const f of prefListeners) f(); },
} as Parameters<typeof connectShell>[0]);

/** Мост ядра 0.21+ (Ин-106): окно «Учётной записи» и «тема сменилась»; у старого ядра их нет. */
const ext = shell as typeof shell & { account?: () => void; preferences?: () => void };
export const openAccount = (): boolean => { if (!ext.account) return false; ext.account(); return true; };
export const preferencesChanged = (): void => ext.preferences?.();
export function onPreferences(fn: () => void): () => void { prefListeners.add(fn); return () => { prefListeners.delete(fn); }; }

/** Адрес от страницы ядра: null — ещё не пришёл (рамка только загрузилась). */
export const shellLocation = (): string | null => knownLocation;
export function onShellLocation(fn: Fn<string>): () => void { locationListeners.add(fn); return () => { locationListeners.delete(fn); }; }

// Маршрутизатор шаблона (06-ui-shell.md, Ин-63, Ин-66). Шаблон живёт в рамке, адресную строку держит страница ядра:
// переход — сообщение yadro.go, «Назад»/«Вперёд» — yadro.location. Своей истории в рамке шаблон не ведёт: адрес —
// значение в памяти, которое совпадает со строкой браузера.
//
// Адреса шаблона: «/» — главная, /o/<объект>?view=&rec=&trash=&tab= — объект, /r/<запись> — запись,
// /a/<код>/<файл>#<путь> — экран приложения, /notifications — уведомления. Служебные адреса ядра (/account,
// /config_core) — полный переход страницы, его делает страница ядра.
import { useEffect, useState } from 'react';
import { onShellLocation, shell, shellLocation } from './bridge.ts';

export interface Route {
  /** Путь без параметров и «#». */
  path: string;
  query: URLSearchParams;
  /** Внутренний путь экрана после «#», без самого знака. */
  hash: string;
  /** Адрес целиком: путь, параметры, «#». */
  raw: string;
}

const SERVICE = /^\/(config_core|account)(\/|$|\?|#)/;

let current = shellLocation() ?? '/';
const listeners = new Set<() => void>();
const notify = () => { for (const fn of listeners) fn(); };
onShellLocation((p) => { if (p !== current) { current = p; notify(); } });

function parse(raw: string): Route {
  const u = new URL(raw, 'http://x');
  let hash = '';
  try { hash = decodeURI(u.hash.slice(1)); } catch { hash = ''; }
  return { path: u.pathname, query: u.searchParams, hash, raw };
}

export const currentRoute = (): Route => parse(current);

// Страница с несохранённым (карточка записи) спрашивает перед уходом. Спрашивает свой диалог: confirm() в рамке
// без allow-modals не работает. «Назад» браузера не перехватывается.
let leaveGuard: (() => Promise<boolean>) | null = null;
export function setLeaveGuard(fn: (() => Promise<boolean>) | null): void { leaveGuard = fn; }

export interface NavOptions { replace?: boolean; /** Без вопроса о несохранённом. */ force?: boolean }

/** Перейти по адресу шаблона; /account и /config_core — полный переход страницы ядра. */
export async function navigate(to: string, o: NavOptions = {}): Promise<void> {
  if (SERVICE.test(to)) { shell.go(to.replace(/[?#].*$/, '')); return; }
  if (to === current) return;
  if (!o.force && !o.replace && leaveGuard && !(await leaveGuard())) return;
  current = to;
  shell.go(to, o.replace === true);
  notify();
}

/**
 * Записать адрес в строку без перерисовки маршрута: экран приложения сам перешёл внутри себя (Ин-68) —
 * шаг в истории нужен, а пересоздавать рамку — нет.
 */
export function recordLocation(to: string): void {
  if (to === current) return;
  current = to;
  shell.go(to);
  notify();
}

export function useRoute(): Route {
  const [r, setR] = useState(() => current);
  useEffect(() => {
    const fn = () => setR(current);
    listeners.add(fn);
    fn();
    return () => { listeners.delete(fn); };
  }, []);
  return parse(r);
}

/** Перейти по адресу после отрисовки (в отрисовке переходить нельзя). */
export function Redirect({ to }: { to: string }): null {
  useEffect(() => { void navigate(to, { replace: true, force: true }); }, [to]);
  return null;
}

/**
 * Ссылка без перезагрузки рамки. href — адрес в строке браузера: с Ctrl/⌘ или средней кнопкой браузер откроет
 * его в новой вкладке — это обычная страница ядра, она откроет шаблон на этом адресе.
 */
export function linkProps(to: string): { href: string; target?: string; onClick: (e: { preventDefault(): void; stopPropagation?(): void; metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean; button?: number }) => void } {
  return {
    href: to,
    onClick: (e) => {
      // Новая вкладка — сама по href; в рамке переход по href пересоздал бы шаблон — его не допускаем.
      if (e.metaKey || e.ctrlKey || e.shiftKey || (e.button ?? 0) !== 0) return;
      e.preventDefault();
      void navigate(to);
    },
  };
}

/** Заменить параметры адреса, не трогая путь. */
export function setQuery(patch: Record<string, string | null>, o: NavOptions = {}): void {
  const r = currentRoute();
  const q = new URLSearchParams(r.query);
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) q.delete(k);
    else q.set(k, v);
  }
  const s = q.toString();
  void navigate(`${r.path}${s ? `?${s}` : ''}`, o);
}

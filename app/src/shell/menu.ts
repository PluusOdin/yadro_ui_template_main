// Состав меню (решение 3А, 02.12): объекты группами «Ядро», приложения, «Свои»; справочники — своей свёрнутой
// группой; экраны приложений — разделами по приложению. Скрытые сотрудником объекты в меню не попадают, но остаются
// на главной. «Уведомления» — колокольчик в шапке, а не объект в меню.
import { BookOpen, Box, Building2, Coins, FileText, Handshake, List, Network, Package, Percent, Ruler, UserRound, Users, type LucideIcon } from 'lucide-react';
import { objectGroups, type ObjectM } from '../api/model.ts';
import type { AppMenu, MenuItem } from '../state.tsx';

/** Объекты, которых нет в меню: их показывает шаблон по-своему. */
const NOT_IN_MENU = new Set(['notification']);

export const inMenu = (o: ObjectM): boolean => !o.deleted && !NOT_IN_MENU.has(o.key);

export interface Groups { groups: { key: string; title: string; list: ObjectM[] }[]; directories: ObjectM[] }

export function menuGroups(objects: ObjectM[], apps: AppMenu[], hidden: string[] = []): Groups {
  const appTitle = (code: string) => apps.find((a) => a.code === code)?.title ?? code;
  const shown = objects.filter((o) => inMenu(o) && !hidden.includes(o.key));
  return {
    groups: objectGroups(shown.filter((o) => !o.directory), appTitle),
    directories: shown.filter((o) => o.directory),
  };
}

/** Экраны приложения по порядку из манифеста, затем по названию (Пр-61). */
export const screensOf = (a: AppMenu): MenuItem[] =>
  [...a.menu].sort((x, y) => (x.order ?? 0) - (y.order ?? 0) || x.title.localeCompare(y.title, 'ru'));

/** Адрес экрана приложения (Ин-63): /a/<код>/<файл>. */
export const screenPath = (code: string, m: { path: string }): string => `/a/${code}/${m.path.replace(/^\//, '')}`;

/** Иконки объектов ядра по типу (coreType) или ключу; прочие — документ, справочники — книга. */
const OBJECT_ICONS: Record<string, LucideIcon> = {
  employee: Users, company: Building2, contact: UserRound, deal: Handshake, product: Package, position: List,
  currency: Coins, department: Network, unit: Ruler, tax: Percent,
};
export function objectIcon(o: ObjectM): LucideIcon {
  return OBJECT_ICONS[o.coreType ?? ''] ?? OBJECT_ICONS[o.key] ?? (o.directory ? BookOpen : o.owner === 'core' ? Box : FileText);
}

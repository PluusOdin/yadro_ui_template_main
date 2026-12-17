// Экраны приложений в левом меню (Пр-61, Ин-63): порядок, адреса, нормализация и точное определение активного пункта.
// Справочники и объекты в левое меню НЕ выносятся (решение 22.11): в меню только активные приложения (с 2.3.0 «Оргструктуры» нет, решение 17.12, В1А).
import type { AppMenu, MenuItem } from '../state.tsx';

/** Адрес экрана приложения (Ин-63): /a/<код>/<файл>. */
export const screenPath = (code: string, m: { path: string }): string => `/a/${code}/${m.path.replace(/^\//, '')}`;

/**
 * Нормализованный адрес экрана: убирает файл входа (index.html ≡ /a/<код>/) и лишний хвостовой «/» во внутреннем пути
 * («/a/crm/index.html#/deals/» → «/a/crm/#/deals», «/a/crm/#/» → «/a/crm/»).
 */
export function normScreen(p: string, apps: readonly AppMenu[]): string {
  const m = /^\/a\/([a-z][a-z0-9]{1,15})(?:\/([^#]*))?(#.*)?$/.exec(p);
  if (!m) return p;
  const code = m[1] as string;
  const file = m[2] ?? '';
  const ui = apps.find((x) => x.code === code)?.ui;
  const entry = typeof ui?.entry === 'string' ? ui.entry.replace(/^\//, '') : 'index.html';
  const normFile = file === entry ? '' : file;
  let hash = m[3] ?? '';
  if (hash === '#' || hash === '#/') hash = '';
  else if (hash.length > 2) hash = hash.replace(/\/+$/, '');
  return `/a/${code}/${normFile}${hash}`;
}

/** Экраны приложения по порядку из манифеста, затем по названию (Пр-61); без дублей по нормализованному адресу. */
export function screensOf(a: AppMenu, apps: readonly AppMenu[] = [a]): MenuItem[] {
  const sorted = [...a.menu].sort((x, y) => (x.order ?? 0) - (y.order ?? 0) || x.title.localeCompare(y.title, 'ru'));
  const seen = new Set<string>();
  return sorted.filter((m) => {
    const key = normScreen(screenPath(a.code, m), apps);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Индекс единственного активного пункта в списке экранов приложения (или -1):
 * учитывает границу сегмента («/deals» не подсветит «/deal») и выбирает наиболее точное (самое длинное) совпадение;
 * пункт файла без пути — запасной для любого пути этого файла (как заголовок экрана, screenItem в AppScreen).
 */
export function activeScreenIndex(code: string, items: readonly MenuItem[], routePath: string, routeHash: string, apps: readonly AppMenu[]): number {
  const herePath = normScreen(routePath, apps);
  const rawHash = routeHash && routeHash !== '/' ? `#${routeHash.replace(/\/+$/, '')}` : '';
  const here = normScreen(`${herePath}${rawHash}`, apps);
  let bestIdx = -1;
  let bestScore = -1;
  for (let i = 0; i < items.length; i++) {
    const to = normScreen(screenPath(code, items[i] as MenuItem), apps);
    let score = -1;
    if (here === to) {
      score = to.length + 1000;
    } else if (to.includes('#')) {
      if (here.startsWith(`${to}/`) || here.startsWith(`${to}?`)) score = to.length;
    } else if (herePath === to) {
      // Пункт файла без внутреннего пути — и при любом внутреннем пути экрана («Касса» после y.path('/step/2')), если
      // пункта точнее нет: у пунктов с совпавшим путём счёт выше.
      score = to.length;
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

type ScreenApp = {
  deniedPaths?: string[];
  menu: { path: string }[];
  hiddenScreens?: { path: string }[];
  ui?: Record<string, unknown> | null;
};
export function denied(a: ScreenApp | undefined, file: string, hash: string) {
  if (!a?.deniedPaths?.length) return false;
  const allowed = [...a.menu, ...(a.hiddenScreens ?? [])].map((m) => m.path);
  if (!allowed.length) return true;
  const norm = (f: string) => f.replace(/^\//, '') || String(a.ui?.entry || 'index.html').replace(/^\//, '');
  const clean = (h: string) => ('/' + h.split('?')[0]).replace(/\/+/g, '/').replace(/\/$/, '');
  const h = clean(hash);
  let best = -1,
    blocked = false;
  for (const path of [...allowed, ...a.deniedPaths]) {
    const [f, p] = path.split('#');
    if (norm(f || '') !== norm(file)) continue;
    const x = clean(p || '');
    if ((!x || h === x || h.startsWith(x + '/')) && x.length >= best) {
      blocked = a.deniedPaths.includes(path);
      best = x.length;
    }
  }
  return blocked;
}

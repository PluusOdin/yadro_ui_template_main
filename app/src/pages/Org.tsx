// Оргструктура — раздел шаблона по прототипу (yadro-ui, приложение org, 22.11.2026): «Сотрудники» — поиск, подразделение,
// статус и таблица с инициалами и подразделениями; «Структура» — дерево подразделений с руководителем и числом людей.
// Данные — объекты ядра «Сотрудники» (employee) и «Подразделения» (department); карточка — общая карточка записи шаблона.
import { ChevronDown, ChevronRight, Crown, Network, UserPlus, Users } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { call, type ListOut, type RecordOut } from '../api/client.ts';
import { RecordDrawer } from '../record/RecordDrawer.tsx';
import { refTitle, type Refs } from '../record/values.tsx';
import { useRoute, setQuery } from '../router.ts';
import { Layout } from '../shell/Layout.tsx';
import { Ava, photoRef } from '../shell/photos.tsx';
import { useApp } from '../state.tsx';

const str = (v: unknown) => (v == null ? '' : String(v));
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : v ? [String(v)] : []);
const fieldSet = (o: { fields: { id: string; deleted?: boolean }[] } | undefined) => (o ? new Set(o.fields.filter((f) => !f.deleted).map((f) => f.id)) : undefined);

/**
 * Только поля, которые есть в модели: каталог ядра меняется (e-mail и телефон сотрудника — «Каналы связи», 07.12.2026).
 * refs — подписи связанных записей (Ин-15): должность с каталога 3 (ядро 0.21.0) — ссылка на «Должности».
 */
async function all(object: string, want: string[], has?: Set<string>): Promise<{ items: RecordOut[]; refs: Refs }> {
  const fields = has ? want.filter((f) => has.has(f)) : want;
  const items: RecordOut[] = [];
  const refs: Refs = {};
  let after: string | null = null;
  for (let i = 0; i < 20; i++) {
    const r: ListOut = await call<ListOut>('POST', `/objects/${object}/records/query`, { body: { limit: 200, fields, ...(after ? { after } : {}) } });
    items.push(...r.items);
    Object.assign(refs, r.refs);
    if (!r.next) break;
    after = r.next;
  }
  return { items, refs };
}

/** Телефон — та же граница, что у меню на весь экран (Layout): поворот и смена ширины окна меняют значение. */
function usePhone(): boolean {
  const [phone, setPhone] = useState(() => window.matchMedia('(max-width: 760px)').matches);
  useEffect(() => {
    const q = window.matchMedia('(max-width: 760px)');
    const on = () => setPhone(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return phone;
}

/** skip — пока не грузить: страница не видна (на телефоне «/» целиком закрыта меню, Layout); стала видна — загрузка. */
function useOrg(skip = false) {
  const app = useApp();
  const [emps, setEmps] = useState<RecordOut[] | null>(null);
  const [deps, setDeps] = useState<RecordOut[]>([]);
  const [refs, setRefs] = useState<Refs>({});
  const [err, setErr] = useState<string | null>(null);
  const load = () => {
    // Объекта нет в модели (роль его не читает: невидимое — несуществующее) — пустой список без запроса и без ошибки.
    const none = Promise.resolve({ items: [] as RecordOut[], refs: {} as Refs });
    const emp = app.object('employee');
    const dep = app.object('department');
    Promise.all([
      emp ? all('employee', ['full_name', 'position', 'departments', 'email', 'phone', 'active', 'photo'], fieldSet(emp)) : none,
      dep ? all('department', ['title', 'parent', 'head', 'description'], fieldSet(dep)).catch(() => ({ items: [] as RecordOut[], refs: {} })) : none,
    ]).then(([e, d]) => { setEmps(e.items); setRefs(e.refs); setDeps(d.items); setErr(null); }, (e: unknown) => { setErr(e instanceof Error ? e.message : String(e)); app.fail(e); });
  };
  const loaded = useRef(false);
  useEffect(() => {
    if (skip || loaded.current) return;
    loaded.current = true;
    load();
  }, [skip]); // eslint-disable-line react-hooks/exhaustive-deps
  return { emps, deps, refs, err, reload: load, denied: !app.object('employee') };
}

export function Employees() {
  const app = useApp();
  const route = useRoute();
  // На телефоне «/» начинается с меню на весь экран (Layout): список под ним не виден — не грузим.
  const phone = usePhone();
  const hidden = route.path === '/' && !route.query.get('rec') && phone;
  const { emps, deps, refs, err, reload, denied } = useOrg(hidden);
  const [q, setQ] = useState('');
  const [dep, setDep] = useState('');
  const [status, setStatus] = useState<'on' | 'off' | 'all'>('on');
  const rec = route.query.get('rec');
  const canCreate = app.object('employee')?.access.create ?? false;
  const depTitle = useMemo(() => new Map(deps.map((d) => [d.id, str(d.values.title)])), [deps]);
  const emp = app.object('employee');
  const has = (id: string) => emp?.fields.some((f) => !f.deleted && f.id === id) ?? false;
  // Должность — ссылка на «Должности» (каталог 3, ядро 0.21.0), раньше — строка: подпись — из refs; нет доступа — пусто.
  const positionLink = emp?.fields.some((f) => !f.deleted && f.id === 'position' && f.type === 'link') ?? false;
  const position = (v: unknown): string => {
    if (!positionLink) return str(v);
    if (typeof v !== 'string' || !v) return '';
    const r = refTitle(refs, v);
    return r.hidden ? '' : r.text;
  };
  // E-mail и телефон сотрудника с 07.12.2026 — в «Каналах связи»: нет полей — нет колонки.
  const contacts = has('email') || has('phone');

  const list = (emps ?? []).filter((e) => {
    const v = e.values;
    if (status === 'on' && v.active === false) return false;
    if (status === 'off' && v.active !== false) return false;
    if (dep && !ids(v.departments).includes(dep)) return false;
    if (q.trim()) {
      const hay = [v.full_name, position(v.position), v.email, v.phone, ...ids(v.departments).map((x) => depTitle.get(x))].map(str).join(' ').toLowerCase();
      if (!hay.includes(q.trim().toLowerCase())) return false;
    }
    return true;
  }).sort((a, b) => str(a.values.full_name).localeCompare(str(b.values.full_name), 'ru'));

  return (
    <Layout crumbs={[{ title: 'Сотрудники' }]} actions={canCreate && <button className="btn pri" onClick={() => setQuery({ rec: 'new' })}><UserPlus /><span className="bt">Сотрудник</span></button>}>
      <div className="org">
        <div className="filters">
          <input type="search" placeholder={`Поиск: имя, должность, подразделение${has('email') ? ', e-mail' : ''}`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Поиск сотрудников" />
          <select className="y-select" value={dep} onChange={(e) => setDep(e.target.value)} aria-label="Подразделение">
            <option value="">Все подразделения</option>
            {deps.map((d) => <option key={d.id} value={d.id}>{str(d.values.title)}</option>)}
          </select>
          <select className="y-select" value={status} onChange={(e) => setStatus(e.target.value as 'on' | 'off' | 'all')} aria-label="Статус">
            <option value="on">Работают</option>
            <option value="off">Уволены</option>
            <option value="all">Все</option>
          </select>
        </div>
        {err && <div className="note" role="alert">{err}</div>}
        {denied ? <div className="muted">Нет прав читать «Сотрудников».</div> : emps === null ? <div className="muted">Загружаем…</div> : (
          <>
            <div className="muted small">Найдено: {list.length}</div>
            {list.length > 0 && (
              <div className="tbl org-tbl">
                <table>
                  <thead><tr><th>Сотрудник</th><th>Должность</th><th>Подразделения</th>{contacts && <th>Контакты</th>}<th aria-hidden="true" /></tr></thead>
                  <tbody>
                    {list.map((e) => (
                      <tr key={e.id} className="click" onClick={() => setQuery({ rec: e.id })}>
                        <td><span className="who"><Ava name={str(e.values.full_name)} photo={photoRef(e.values.photo)} /><span className="t">{str(e.values.full_name) || 'Без имени'}</span></span></td>
                        <td>{position(e.values.position)}</td>
                        <td><span className="dchips">{ids(e.values.departments).map((d) => depTitle.get(d) ? <span key={d} className="dchip">{depTitle.get(d)}</span> : null)}</span></td>
                        {contacts && <td className="muted small">{[str(e.values.email), str(e.values.phone)].filter(Boolean).join(' · ')}</td>}
                        <td className="chev"><ChevronRight /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
      {rec && <RecordDrawer objectKey="employee" id={rec === 'new' ? null : rec} query={route.query} onClose={() => setQuery({ rec: null, tab: null })} onChanged={reload} />}
    </Layout>
  );
}

export function Structure() {
  const app = useApp();
  const route = useRoute();
  const { emps, deps, err, reload } = useOrg();
  const [shut, setShut] = useState<Record<string, boolean>>({});
  const rec = route.query.get('rec');
  const canCreate = app.object('department')?.access.create ?? false;
  const name = useMemo(() => new Map((emps ?? []).map((e) => [e.id, str(e.values.full_name)])), [emps]);
  const people = (d: string) => (emps ?? []).filter((e) => e.values.active !== false && ids(e.values.departments).includes(d)).length;
  const known = new Set(deps.map((d) => d.id));
  const kids = (p: string | null) => deps.filter((d) => (p === null ? !d.values.parent || !known.has(String(d.values.parent)) : String(d.values.parent) === p))
    .sort((a, b) => str(a.values.title).localeCompare(str(b.values.title), 'ru'));

  const node = (d: RecordOut, depth: number): React.ReactNode => {
    const ch = depth < 20 ? kids(d.id) : [];
    const closed = shut[d.id];
    const head = d.values.head ? name.get(String(d.values.head)) : '';
    return (
      <div key={d.id}>
        <div className="dcard">
          <div className="hd">
            <button className={`tg${ch.length ? '' : ' none'}`} aria-label={closed ? 'Развернуть' : 'Свернуть'} onClick={() => setShut((s) => ({ ...s, [d.id]: !closed }))}>
              {closed ? <ChevronRight /> : <ChevronDown />}
            </button>
            <h3><a href="#" onClick={(e) => { e.preventDefault(); setQuery({ rec: d.id }); }}>{str(d.values.title) || 'Без названия'}</a></h3>
          </div>
          <div className="meta">
            {head && <span><Crown />{head}</span>}
            <span><Users />{people(d.id)}</span>
            {ch.length > 0 && <span><Network />{ch.length}</span>}
          </div>
        </div>
        {ch.length > 0 && !closed && <div className="kids">{ch.map((c) => node(c, depth + 1))}</div>}
      </div>
    );
  };

  return (
    <Layout crumbs={[{ title: 'Структура' }]} actions={canCreate && <button className="btn pri" onClick={() => setQuery({ rec: 'new' })}><Network /><span className="bt">Подразделение</span></button>}>
      <div className="org">
        {err && <div className="note" role="alert">{err}</div>}
        {emps === null ? <div className="muted">Загружаем…</div>
          : deps.length ? <div className="tree">{kids(null).map((d) => node(d, 0))}</div>
            : <div className="muted">Подразделений пока нет.</div>}
      </div>
      {rec && <RecordDrawer objectKey="department" id={rec === 'new' ? null : rec} query={route.query} onClose={() => setQuery({ rec: null, tab: null })} onChanged={reload} />}
    </Layout>
  );
}

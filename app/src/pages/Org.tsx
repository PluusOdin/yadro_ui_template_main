// Оргструктура — раздел шаблона по прототипу (yadro-ui, приложение org, 22.11.2026): «Сотрудники» — поиск, подразделение,
// статус и таблица с инициалами и подразделениями; «Структура» — дерево подразделений с руководителем и числом людей.
// Данные — объекты ядра «Сотрудники» (employee) и «Подразделения» (department); карточка — общая карточка записи шаблона.
import { ChevronDown, ChevronRight, Crown, Network, UserPlus, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { call, type ListOut, type RecordOut } from '../api/client.ts';
import { RecordDrawer } from '../record/RecordDrawer.tsx';
import { useRoute, setQuery } from '../router.ts';
import { Layout } from '../shell/Layout.tsx';
import { useApp } from '../state.tsx';

const str = (v: unknown) => (v == null ? '' : String(v));
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : v ? [String(v)] : []);
const fieldSet = (o: { fields: { id: string; deleted?: boolean }[] } | undefined) => (o ? new Set(o.fields.filter((f) => !f.deleted).map((f) => f.id)) : undefined);
const initials = (name: string) => {
  const w = name.split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? '?') + (w[1]?.[0] ?? '')).toUpperCase();
};

/** Только поля, которые есть в модели: каталог ядра меняется (e-mail и телефон сотрудника — «Каналы связи», 07.12.2026). */
async function all(object: string, want: string[], has?: Set<string>): Promise<RecordOut[]> {
  const fields = has ? want.filter((f) => has.has(f)) : want;
  const out: RecordOut[] = [];
  let after: string | null = null;
  for (let i = 0; i < 20; i++) {
    const r: ListOut = await call<ListOut>('POST', `/objects/${object}/records/query`, { body: { limit: 200, fields, ...(after ? { after } : {}) } });
    out.push(...r.items);
    if (!r.next) break;
    after = r.next;
  }
  return out;
}

function useOrg() {
  const app = useApp();
  const [emps, setEmps] = useState<RecordOut[] | null>(null);
  const [deps, setDeps] = useState<RecordOut[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const load = () => {
    Promise.all([
      all('employee', ['full_name', 'position', 'departments', 'email', 'phone', 'active'], fieldSet(app.object('employee'))),
      all('department', ['title', 'parent', 'head', 'description'], fieldSet(app.object('department'))).catch(() => [] as RecordOut[]),
    ]).then(([e, d]) => { setEmps(e); setDeps(d); setErr(null); }, (e: unknown) => { setErr(e instanceof Error ? e.message : String(e)); app.fail(e); });
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { emps, deps, err, reload: load };
}

export function Employees() {
  const app = useApp();
  const route = useRoute();
  const { emps, deps, err, reload } = useOrg();
  const [q, setQ] = useState('');
  const [dep, setDep] = useState('');
  const [status, setStatus] = useState<'on' | 'off' | 'all'>('on');
  const rec = route.query.get('rec');
  const canCreate = app.object('employee')?.access.create ?? false;
  const depTitle = useMemo(() => new Map(deps.map((d) => [d.id, str(d.values.title)])), [deps]);

  const list = (emps ?? []).filter((e) => {
    const v = e.values;
    if (status === 'on' && v.active === false) return false;
    if (status === 'off' && v.active !== false) return false;
    if (dep && !ids(v.departments).includes(dep)) return false;
    if (q.trim()) {
      const hay = [v.full_name, v.position, v.email, v.phone, ...ids(v.departments).map((x) => depTitle.get(x))].map(str).join(' ').toLowerCase();
      if (!hay.includes(q.trim().toLowerCase())) return false;
    }
    return true;
  }).sort((a, b) => str(a.values.full_name).localeCompare(str(b.values.full_name), 'ru'));

  return (
    <Layout crumbs={[{ title: 'Сотрудники' }]} actions={canCreate && <button className="btn pri" onClick={() => setQuery({ rec: 'new' })}><UserPlus /><span className="bt">Сотрудник</span></button>}>
      <div className="org">
        <div className="filters">
          <input type="search" placeholder={`Поиск: имя, должность, подразделение${app.object('employee')?.fields.some((f) => f.id === 'email') ? ', e-mail' : ''}`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Поиск сотрудников" />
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
        {emps === null ? <div className="muted">Загружаем…</div> : (
          <>
            <div className="muted small">Найдено: {list.length}</div>
            {list.length > 0 && (
              <div className="tbl org-tbl">
                <table>
                  <thead><tr><th>Сотрудник</th><th>Должность</th><th>Подразделения</th><th>Контакты</th><th aria-hidden="true" /></tr></thead>
                  <tbody>
                    {list.map((e) => (
                      <tr key={e.id} className="click" onClick={() => setQuery({ rec: e.id })}>
                        <td><span className="who"><span className="ava">{initials(str(e.values.full_name))}</span><span className="t">{str(e.values.full_name) || 'Без имени'}</span></span></td>
                        <td>{str(e.values.position)}</td>
                        <td><span className="dchips">{ids(e.values.departments).map((d) => depTitle.get(d) ? <span key={d} className="dchip">{depTitle.get(d)}</span> : null)}</span></td>
                        <td className="muted small">{[str(e.values.email), str(e.values.phone)].filter(Boolean).join(' · ')}</td>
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

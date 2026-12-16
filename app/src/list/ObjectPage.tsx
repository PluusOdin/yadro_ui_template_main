// Список объекта (06-ui.md, Ин-04…Ин-06): виды (общие и личные), таблица и канбан, фильтры, поиск, сортировка,
// подгрузка курсором, корзина, выбор строк. Карточка записи открывается поверх списка (?rec=…).
// Перенесено из интерфейса ядра (yadro_base/ui/src/list) для шаблона: общие виды сессией интерфейса только читаются
// (А-33), свой вид — «Сохранить вид»; вопросы — свои диалоги (confirm и prompt в рамке не работают).
import { Columns3, Filter, Kanban, Plus, RotateCcw, Save, Search, Table2, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { call, errorText, type ListOut, type RecordOut } from '../api/client.ts';
import { liveFields, SORTABLE, type FieldM, type ObjectM } from '../api/model.ts';
import { RecordDrawer } from '../record/RecordDrawer.tsx';
import { Show, type Refs } from '../record/values.tsx';
import { setQuery, useRoute } from '../router.ts';
import { Layout } from '../shell/Layout.tsx';
import { useApp } from '../state.tsx';
import { FilterPanel } from './Filter.tsx';
import { KanbanBoard } from './Kanban.tsx';

export interface Cond { field: string; op: string; value?: unknown; currency?: string }
export interface View {
  id: string | null; title: string; kind: 'table' | 'kanban'; shared: boolean; columns: string[];
  sort: { field: string; dir: 'asc' | 'desc' }[]; where: Cond[]; groupBy: string | null; widths: Record<string, number>; partial?: boolean;
}

/** Вид по умолчанию (Ин-06): поле-подпись и до 6 следующих полей, сортировка по созданию. */
function defaultView(o: ObjectM): View {
  const fields = liveFields(o).filter((f) => f.type !== 'richtext' && f.type !== 'file');
  const cap = o.captionField;
  const cols = [...(cap ? [cap] : []), ...fields.map((f) => f.id).filter((k) => k !== cap)].slice(0, 7);
  return { id: null, title: 'Все записи', kind: 'table', shared: true, columns: cols, sort: [{ field: '$createdAt', dir: 'desc' }], where: [], groupBy: null, widths: {} };
}

export function ObjectPage({ objectKey }: { objectKey: string }) {
  const app = useApp();
  const o = app.object(objectKey);
  const route = useRoute();
  const rec = route.query.get('rec');
  const trash = route.query.get('trash') === '1';
  const [views, setViews] = useState<View[]>([]);
  const [view, setView] = useState<View | null>(null);
  const [temp, setTemp] = useState<Cond[]>([]);
  const [q, setQ] = useState('');
  const [items, setItems] = useState<RecordOut[]>([]);
  const [refs, setRefs] = useState<Refs>({});
  const [next, setNext] = useState<string | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [panel, setPanel] = useState<'filter' | 'columns' | null>(null);
  const reqSeq = useRef(0);
  const { fail } = app;

  // Виды объекта: общие и свои; выбранный — из адреса или последний открытый (Ин-06).
  useEffect(() => {
    if (!o) return;
    call<{ items: View[] }>('GET', `/objects/${o.key}/views`).then((r) => {
      setViews(r.items);
      const want = route.query.get('view') ?? app.settings.lastView?.[o.key];
      setView(r.items.find((v) => v.id === want) ?? r.items[0] ?? defaultView(o));
    }, () => setView(defaultView(o)));
  }, [o?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const fieldOf = useCallback((k: string) => o?.fields.find((f) => f.id === k && !f.deleted), [o]);
  const fieldsWanted = useMemo(() => {
    if (!o || !view) return [];
    return [...new Set([...view.columns, ...(o.captionField ? [o.captionField] : []), ...(view.groupBy ? [view.groupBy] : [])])].filter((k) => fieldOf(k));
  }, [o, view, fieldOf]);

  const load = useCallback(async (after: string | null) => {
    if (!o || !view) return;
    const seq = ++reqSeq.current;
    setLoading(true);
    try {
      const body = {
        where: [...view.where, ...temp], sort: view.sort.filter((s) => s.field.startsWith('$') || fieldOf(s.field)),
        limit: view.kind === 'kanban' ? 200 : 50, ...(after ? { after } : {}), ...(trash ? { trash: true } : {}),
        ...(q.trim() ? { q: q.trim() } : {}), fields: fieldsWanted,
      };
      const r = await call<ListOut>('POST', `/objects/${o.key}/records/query`, { body });
      if (seq !== reqSeq.current) return;
      setItems((cur) => (after ? [...cur, ...r.items] : r.items));
      setRefs((cur) => (after ? { ...cur, ...r.refs } : r.refs));
      setNext(r.next);
      if (!after) { setSelected(new Set()); setCount(null); }
    } catch (e) {
      if (seq === reqSeq.current) fail(e);
    } finally {
      if (seq === reqSeq.current) setLoading(false);
    }
    // Только fail, а не весь контекст: иначе счётчик уведомлений раз в минуту перечитывал бы список и сбрасывал «Показать ещё».
  }, [o, view, temp, q, trash, fieldsWanted, fieldOf, fail]);

  useEffect(() => {
    const t = setTimeout(() => void load(null), q ? 250 : 0);
    return () => clearTimeout(t);
  }, [load]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!o) return <Layout crumbs={[{ title: 'Объект не найден' }]}><div className="empty">Нет такого объекта или он вам не виден</div></Layout>;
  if (!view) return <Layout crumbs={[{ title: o.title }]}><div className="empty">Загрузка…</div></Layout>;

  const pickView = (v: View) => {
    setView(v);
    setTemp([]);
    if (v.id) { setQuery({ view: v.id }, { replace: true }); app.saveSettings({ lastView: { ...(app.settings.lastView ?? {}), [o.key]: v.id } }); }
    else {
      // «Все записи» — тоже выбор: в следующий раз откроется он, а не прежний свой вид.
      setQuery({ view: null }, { replace: true });
      const { [o.key]: _drop, ...rest } = app.settings.lastView ?? {};
      void _drop;
      app.saveSettings({ lastView: rest });
    }
  };
  const patchView = (p: Partial<View>) => setView({ ...view, ...p });
  const saveView = async (shared: boolean) => {
    const title = await app.prompt({ title: 'Сохранить вид', text: shared ? 'Вид увидят все, кому виден объект.' : 'Вид увидите только вы.', ok: 'Сохранить', input: { label: 'Название вида', value: view.id && view.shared === shared ? view.title : `${view.title} (мой)` } });
    if (!title) return;
    const body = { title, kind: view.kind, columns: view.columns, sort: view.sort.filter((s) => !s.field.startsWith('$')), where: [...view.where, ...temp], groupBy: view.groupBy, widths: view.widths };
    try {
      const saved = view.id && view.shared === shared && (!shared || app.me.flags.structure || app.me.flags.admin)
        ? await call<View>('PATCH', `/views/${view.id}`, { body: { ...body } })
        : await call<View>('POST', `/objects/${o.key}/views`, { body: { ...body, shared } });
      setViews((l) => [...l.filter((x) => x.id !== saved.id), saved]);
      setTemp([]);
      pickView(saved);
      app.toast('Вид сохранён');
    } catch (e) { app.fail(e); }
  };
  // Клик — сортировка по одному полю; Shift+клик — добавить ключ или сменить его направление (несколько ключей, Ин-04).
  const sortBy = (k: string, add: boolean) => {
    const cur = view.sort.find((x) => x.field === k);
    const dir: 'asc' | 'desc' = cur?.dir === 'asc' ? 'desc' : 'asc';
    if (!add) { patchView({ sort: [{ field: k, dir: view.sort.length === 1 && cur ? dir : 'asc' }] }); return; }
    const keep = view.sort.filter((x) => !x.field.startsWith('$'));
    patchView({ sort: cur ? keep.map((x) => (x.field === k ? { field: k, dir } : x)) : [...keep, { field: k, dir: 'asc' as const }].slice(0, 10) });
  };
  // Ширина колонки (Ин-04): в своём сохранённом виде — сразу; в общем или несохранённом — до «Сохранить вид».
  const setWidth = (k: string, w: number) => {
    const widths = { ...view.widths, [k]: Math.min(2000, Math.max(40, w)) };
    patchView({ widths });
    if (view.id && !view.shared) call('PATCH', `/views/${view.id}`, { body: { widths } }).catch(() => undefined);
  };
  const enumFields = liveFields(o).filter((f) => (f.type === 'enum' || f.type === 'status') && !f.multiple);
  const toKanban = () => patchView({ kind: 'kanban', groupBy: view.groupBy ?? enumFields[0]?.id ?? null });
  const open = (id: string) => setQuery({ rec: id, tab: null });
  const toTrash = async () => {
    try {
      await call('POST', '/batch', { body: { ops: [...selected].map((id) => ({ op: 'delete', id })) } });
      app.toast(`В корзине: ${selected.size}`);
      void load(null);
    } catch (e) { app.fail(e); }
  };
  const canDeleteAll = selected.size > 0 && items.filter((x) => selected.has(x.id)).every((x) => x.access.delete);

  const actions = (
    <div className="row-flex">
      {o.access.create && !trash && <button title="Новая запись" className="btn pri" onClick={() => setQuery({ rec: 'new', tab: null })}><Plus /><span className="bt">Новая запись</span></button>}
    </div>
  );
  return (
    <Layout crumbs={trash ? [{ title: o.title, to: `/o/${encodeURIComponent(o.key)}` }, { title: 'Корзина' }] : [{ title: o.title }]} actions={actions}>
      <div className="tools">
        <select className="y-select" aria-label="Вид" value={view.id ?? ''} style={{ width: 'auto' }} onChange={(e) => pickView(views.find((v) => v.id === e.target.value) ?? defaultView(o))}>
          {!views.some((v) => v.id === null) && <option value="">Все записи</option>}
          {views.map((v) => <option key={v.id} value={v.id ?? ''}>{v.title}{v.shared ? '' : ' · мой'}</option>)}
        </select>
        <div className="seg" role="tablist" aria-label="Представление">
          <button className={view.kind === 'table' ? 'on' : ''} onClick={() => patchView({ kind: 'table' })}><Table2 />Таблица</button>
          {enumFields.length > 0 && <button className={view.kind === 'kanban' ? 'on' : ''} onClick={toKanban}><Kanban />Канбан</button>}
        </div>
        <label className="search" style={{ position: 'relative', display: 'flex' }}>
          <Search size={16} style={{ position: 'absolute', left: 12, top: 12, color: 'var(--muted)' }} />
          <input className="search" aria-label="Поиск" placeholder="Поиск по тексту или номеру" style={{ paddingLeft: 36 }} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <button title="Фильтр" className={`btn${panel === 'filter' ? ' pri' : ''}`} onClick={() => setPanel(panel === 'filter' ? null : 'filter')}><Filter /><span className="bt">Фильтр</span>{temp.length + view.where.length ? <span className="n">{temp.length + view.where.length}</span> : null}</button>
        {view.kind === 'table' && <button title="Колонки" className="btn" onClick={() => setPanel(panel === 'columns' ? null : 'columns')}><Columns3 /><span className="bt">Колонки</span></button>}
        <button title="Сохранить вид" className="btn" onClick={() => void saveView(false)}><Save /><span className="bt">Сохранить вид</span></button>
        {(app.me.flags.structure || app.me.flags.admin) && <button className="btn ghost" onClick={() => void saveView(true)}>Как общий</button>}
        <button title="Корзина" className={`btn${trash ? ' pri' : ''}`} onClick={() => setQuery({ trash: trash ? null : '1', rec: null, tab: null })}><Trash2 /><span className="bt">Корзина</span></button>
      </div>
      {view.kind === 'kanban' && next && <div className="note warn">На доске — первые {items.length} записей: счётчики колонок — по ним. Сузьте условием или «Показать ещё».</div>}
      {view.partial && <div className="note warn">Часть колонок или условий этого вида вам не видна — они пропущены.</div>}
      {panel === 'filter' && <FilterPanel o={o} view={view} temp={temp} setTemp={setTemp} patchView={patchView} />}
      {panel === 'columns' && (
        <div className="box chips">
          {liveFields(o).map((f) => (
            <label key={f.id} className="chip"><input type="checkbox" style={{ width: 'auto' }} checked={view.columns.includes(f.id)}
              onChange={(e) => patchView({ columns: e.target.checked ? [...view.columns, f.id] : view.columns.filter((x) => x !== f.id) })} />{f.title}</label>
          ))}
        </div>
      )}
      {selected.size > 0 && !trash && (
        <div className="row-flex">
          <span className="muted">Выбрано: {selected.size}</span>
          <button className="btn danger" disabled={!canDeleteAll} title={canDeleteAll ? '' : 'Удалять можно не все выбранные'} onClick={() => void toTrash()}><Trash2 />В корзину</button>
          <button className="btn ghost" onClick={() => setSelected(new Set())}><X />Снять выбор</button>
        </div>
      )}
      {view.kind === 'kanban' && view.groupBy && fieldOf(view.groupBy) ? (
        <KanbanBoard o={o} field={fieldOf(view.groupBy) as FieldM} view={view} items={items} refs={refs} onOpen={open} onMoved={() => void load(null)}
          setGroupBy={(g) => patchView({ groupBy: g })} groupFields={enumFields} />
      ) : (
        <Table o={o} view={view} items={items} refs={refs} fieldOf={fieldOf} onSort={sortBy} onOpen={open} selected={selected} setSelected={setSelected}
          trash={trash} onWidth={setWidth} reload={() => void load(null)} />
      )}
      <div className="row-flex">
        {next && <button className="btn" disabled={loading} onClick={() => void load(next)}>Показать ещё</button>}
        {next && !loading && view.kind === 'table' && <MoreOnScroll onVisible={() => void load(next)} />}
        {loading && <span className="muted">Загрузка…</span>}
        <span className="sp" />
        {count === null
          ? <button className="btn ghost small" onClick={() => call<ListOut & { count?: number }>('POST', `/objects/${o.key}/records/query`, { body: { where: [...view.where, ...temp], ...(trash ? { trash: true } : {}), ...(q.trim() ? { q: q.trim() } : {}), count: true, limit: 1 } }).then((r) => setCount(r.count ?? 0), app.fail)}>Сколько записей?</button>
          : <span className="muted small">Записей: {count.toLocaleString('ru-RU')}</span>}
      </div>
      {rec && <RecordDrawer objectKey={o.key} id={rec === 'new' ? null : rec} query={route.query} onClose={() => setQuery({ rec: null, tab: null })} onChanged={() => void load(null)} />}
    </Layout>
  );
}

function Table({ o, view, items, refs, fieldOf, onSort, onOpen, selected, setSelected, trash, onWidth, reload }: {
  o: ObjectM; view: View; items: RecordOut[]; refs: Refs; fieldOf: (k: string) => FieldM | undefined; onSort: (k: string, add: boolean) => void; onOpen: (id: string) => void;
  selected: Set<string>; setSelected: (s: Set<string>) => void; trash: boolean; onWidth: (k: string, w: number) => void; reload: () => void;
}) {
  const app = useApp();
  const cols = view.columns.map(fieldOf).filter((f): f is FieldM => !!f);
  const dir = (k: string) => {
    const i = view.sort.findIndex((x) => x.field === k);
    if (i < 0) return '';
    return `${view.sort[i]?.dir === 'asc' ? ' ↑' : ' ↓'}${view.sort.length > 1 ? i + 1 : ''}`;
  };
  const toggle = (id: string) => { const s = new Set(selected); if (s.has(id)) s.delete(id); else s.add(id); setSelected(s); };
  const resize = (k: string, e: React.PointerEvent) => {
    const th = (e.target as HTMLElement).closest('th') as HTMLElement;
    const start = e.clientX;
    const w0 = th.getBoundingClientRect().width;
    const move = (ev: PointerEvent) => { th.style.width = `${Math.max(60, w0 + ev.clientX - start)}px`; };
    const up = (ev: PointerEvent) => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); onWidth(k, Math.round(Math.max(60, w0 + ev.clientX - start))); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    e.preventDefault();
    e.stopPropagation();
  };
  const act = async (path: string, ok: string) => { try { await call('POST', path); app.toast(ok); reload(); } catch (e) { app.toast(errorText(e), true); } };
  if (!items.length) return <div className="tbl"><div className="empty">{trash ? 'Корзина пуста' : 'Записей нет'}</div></div>;
  return (
    <div className="tbl">
      <table>
        <thead>
          <tr>
            {!trash && <th className="check"><input type="checkbox" aria-label="Выбрать все" checked={selected.size === items.length} onChange={(e) => setSelected(new Set(e.target.checked ? items.map((x) => x.id) : []))} /></th>}
            {cols.map((f) => (
              <th key={f.id} style={view.widths[f.id] ? { width: view.widths[f.id] } : undefined}>
                {SORTABLE.has(f.type) && !f.multiple ? <button title="Shift+клик — добавить к сортировке" onClick={(e) => onSort(f.id, e.shiftKey)}>{f.title}{dir(f.id)}</button> : f.title}
                <span className="resize" onPointerDown={(e) => resize(f.id, e)} />
              </th>
            ))}
            {trash && <th />}
          </tr>
        </thead>
        <tbody>
          {items.map((r) => (
            <tr key={r.id} onClick={() => onOpen(r.id)}>
              {!trash && <td className="check" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label="Выбрать" checked={selected.has(r.id)} onChange={() => toggle(r.id)} /></td>}
              {cols.map((f) => <td key={f.id}>{r.hidden.includes(f.id) ? <span className="muted">скрыто</span> : <Show f={f} v={r.values[f.id]} refs={refs} />}</td>)}
              {trash && (
                <td onClick={(e) => e.stopPropagation()}>
                  <span className="row-flex">
                    <button className="btn" onClick={() => void act(`/records/${r.id}/restore`, 'Возвращено')}><RotateCcw />Вернуть</button>
                    {r.access.destroy && <button className="btn danger" onClick={() => void app.confirm({ title: 'Удалить навсегда?', text: 'Вернуть запись будет нельзя.', ok: 'Удалить навсегда', danger: true }).then((y) => { if (y) void act(`/records/${r.id}/destroy`, 'Удалено навсегда'); })}>Навсегда</button>}
                  </span>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <span hidden>{o.key}</span>
    </div>
  );
}

/** Подгрузка прокруткой (Ин-04): метка внизу списка видна — следующая страница. */
function MoreOnScroll({ onVisible }: { onVisible: () => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) onVisible(); }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [onVisible]);
  return <span ref={ref} aria-hidden="true" />;
}

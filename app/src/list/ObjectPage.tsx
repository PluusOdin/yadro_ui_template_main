// Список объекта (/o/<объект>): Кит 2 (.y-filterbar, .y-table), всплывающий фильтр и перетаскиваемые колонки 1-в-1 как в CRM/Ядре,
// виды (общие и личные), таблица и канбан, поиск, сортировка, подгрузка курсором, корзина, выбор строк.
import { ChevronLeft, ChevronRight, Filter, Kanban, MoreHorizontal, Play, Plus, RotateCcw, Save, Search, Table2, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { ApiError, call, errorText, type ListOut, type RecordOut } from '../api/client.ts';
import { liveFields, SORTABLE, type FieldM, type ObjectM } from '../api/model.ts';
import { RecordDrawer } from '../record/RecordDrawer.tsx';
import { datesReady } from '../record/dates.ts';
import { Editor, Show, empty, type Refs } from '../record/values.tsx';
import { setQuery, useRoute } from '../router.ts';
import { Layout } from '../shell/Layout.tsx';
import { useApp } from '../state.tsx';
import { ColumnsDialog } from './ColumnsDialog.tsx';
import { dayConds, foldDays, isDay } from './days.ts';
import { opsFor } from './Filter.tsx';
import { KanbanBoard } from './Kanban.tsx';

export interface Cond { field: string; op: string; value?: unknown; currency?: string }
export interface View {
  id: string | null; title: string; kind: 'table' | 'kanban'; shared: boolean; columns: string[];
  sort: { field: string; dir: 'asc' | 'desc' }[]; where: Cond[]; groupBy: string | null; widths: Record<string, number>; partial?: boolean;
}

const ID_COL = '$id';
const PAGE_SIZE = 100;
/**
 * Общий вид колонок «для всех» — его сохраняет в /config_core сотрудник с правом «Модель: изменять» (ядро 0.35.0):
 * это колонки «Всех записей», в списке видов его нет (как в ядре).
 */
const SHARED_COLS = 'Колонки по умолчанию';
type LoadArgs = [pageIdx: number, cursor: string | null, append?: boolean, limit?: number, keep?: boolean];
interface ManualRobot { id: string; title: string; paused?: boolean }
const TYPE_RU: Record<string, string> = {
  string: 'Строка', text: 'Текст', richtext: 'Текст', extkey: 'Внешний ключ', number: 'Число', money: 'Деньги',
  autonumber: 'Автономер', date: 'Дата', datetime: 'Дата и время', bool: 'Да/нет', enum: 'Список', status: 'Статус',
  link: 'Ссылка', poly: 'Ссылка', phone: 'Телефон', email: 'E-mail', url: 'Адрес сайта', address: 'Адрес', file: 'Файл',
};
const OP_TITLE: Record<string, string> = {
  contains: 'содержит', eq: 'равно', gt: 'больше', gte: 'не меньше', lt: 'меньше', lte: 'не больше',
  in: 'любое из', empty: 'пусто', notEmpty: 'заполнено',
};

/** Вид по умолчанию (Ин-06): поле-подпись и до 6 следующих полей; ID и Порядок (sort) скрыты по умолчанию. */
function defaultView(o: ObjectM): View {
  const fields = liveFields(o).filter((f) => f.type !== 'richtext' && f.type !== 'file' && f.id !== 'sort');
  const cap = o.captionField;
  const cols = [...(cap && cap !== 'sort' ? [cap] : []), ...fields.map((f) => f.id).filter((k) => k !== cap)].slice(0, 7);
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
  // «Все записи» объекта: вид по умолчанию с колонками общего вида SHARED_COLS, если он есть.
  const [allView, setAllView] = useState<View | null>(null);
  const [temp, setTemp] = useState<Cond[]>([]);
  const [q, setQ] = useState('');
  const [items, setItems] = useState<RecordOut[]>([]);
  const [refs, setRefs] = useState<Refs>({});
  const [next, setNext] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [count, setCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [robots, setRobots] = useState<ManualRobot[]>([]);
  const [robotBusy, setRobotBusy] = useState(false);
  const [panel, setPanel] = useState<'filter' | 'columns' | null>(null);
  const filterBtn = useRef<HTMLButtonElement>(null);
  const reqSeq = useRef(0);
  /** Запрос, на который ещё нет ответа, и отложенный запрос (ввод в поиске, новый вид). */
  const inflight = useRef<{ args: LoadArgs; sort: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Сортировка показанного списка: курсоры страниц — по ней. */
  const usedSort = useRef('');
  const { fail } = app;

  // Свои колонки (личные настройки шаблона) — у «Всех записей» и общих видов; свой вид хранит колонки сам.
  // Ключ — основной ключ объекта (как lastView и showIdColumn), а не адрес: /o/<прежний ID> — тот же объект (Д-22).
  const colsKey = (v: View) => { const k = o?.key ?? objectKey; return v.id ? `${k}:${v.id}` : k; };
  const withMine = (v: View): View => {
    if (v.id && !v.shared) return v;
    // Колонки удалённых или скрытых полей пропускаются; не осталось ни одной — колонки самого вида.
    const mine = app.settings.columns?.[colsKey(v)]?.filter((k) => o?.fields.some((f) => f.id === k && !f.deleted));
    return mine?.length ? { ...v, columns: mine } : v;
  };

  useEffect(() => {
    if (!o) { setRobots([]); return; }
    let cancelled = false;
    call<{ items: ManualRobot[] }>('GET', `/robots/buttons?object=${encodeURIComponent(o.key)}`)
      .then(
        (r) => { if (!cancelled) setRobots((r.items ?? []).filter((b) => !b.paused)); },
        (e) => { if (!cancelled && e instanceof ApiError) setRobots([]); },
      );
    return () => { cancelled = true; };
  }, [o?.key, app.refreshed]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!o) return;
    let cancelled = false;
    const base = defaultView(o);
    call<{ items: View[] }>('GET', `/objects/${encodeURIComponent(o.key)}/views`).then((r) => {
      if (cancelled) return;
      const sharedCols = r.items.find((v) => v.shared && v.title === SHARED_COLS);
      const list = r.items.filter((v) => v !== sharedCols);
      const all = sharedCols ? { ...base, columns: sharedCols.columns, widths: sharedCols.widths ?? {} } : base;
      setViews(list);
      setAllView(all);
      const want = route.query.get('view') ?? app.settings.lastView?.[o.key];
      setView(withMine(list.find((v) => v.id === want) ?? list[0] ?? all));
    }, () => { if (cancelled) return; setAllView(base); setView(withMine(base)); });
    return () => { cancelled = true; };
  }, [o?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const fieldOf = useCallback((k: string) => o?.fields.find((f) => f.id === k && !f.deleted), [o]);
  const fieldsWanted = useMemo(() => {
    if (!o || !view) return [];
    return [...new Set([...view.columns, ...(o.captionField ? [o.captionField] : []), ...(view.groupBy ? [view.groupBy] : [])])].filter((k) => fieldOf(k));
  }, [o, view, fieldOf]);

  // Модель — нынешняя, но не причина начинать список сначала: её правка перечитывает его на месте (ниже).
  const latest = useRef({ o, fieldsWanted });
  latest.current = { o, fieldsWanted };
  const sortNow = () => view?.sort.filter((s) => s.field.startsWith('$') || latest.current.o?.fields.some((f) => f.id === s.field && !f.deleted)) ?? [];
  /** keep — перечитать то же самое: выбор строк, которые остались, сохраняется. */
  const load = useCallback(async (...args: LoadArgs) => {
    const [pageIdx, cursor, append = false, limit, keep = false] = args;
    const { o, fieldsWanted } = latest.current;
    if (!o || !view) return;
    const sort = sortNow();
    const sortKey = JSON.stringify(sort);
    // Поле сортировки скрыли или открыли — прежний курсор не подходит: с начала.
    if (cursor && sortKey !== usedSort.current) { void load(0, null, false, undefined, keep); return; }
    const seq = ++reqSeq.current;
    inflight.current = { args, sort: sortKey };
    setLoading(true);
    try {
      const body = {
        where: [...view.where, ...temp], sort,
        limit: limit ?? (view.kind === 'kanban' ? 200 : PAGE_SIZE), ...(cursor ? { after: cursor } : {}), ...(trash ? { trash: true } : {}),
        ...(q.trim() ? { q: q.trim() } : {}), fields: fieldsWanted,
      };
      const r = await call<ListOut>('POST', `/objects/${encodeURIComponent(o.key)}/records/query`, { body });
      if (seq !== reqSeq.current) return;
      // Записей стало меньше, и страницы больше нет — с начала.
      if (keep && pageIdx > 0 && !r.items.length) { void load(0, null, false, undefined, true); return; }
      if (append) {
        setItems((prev) => [...prev, ...r.items]);
        setRefs((prev) => ({ ...prev, ...r.refs }));
      } else {
        setItems(r.items);
        setRefs(r.refs);
        setSelected((cur) => (keep ? new Set(r.items.filter((x) => cur.has(x.id)).map((x) => x.id)) : new Set()));
      }
      usedSort.current = sortKey;
      setNext(r.next);
      setPage(pageIdx);
      if (pageIdx === 0 && !append) {
        setCursors(r.next ? [null, r.next] : [null]);
        // Число записей — по запросу (Д-57, как в ядре): полный подсчёт на каждый ввод в поиске нагружал бы базу.
        setCount(r.next ? null : r.items.length);
      } else if (!append && r.next) {
        setCursors((cur) => { const n = cur.slice(0, pageIdx + 1); n[pageIdx + 1] = r.next; return n; });
        // Права другие — и записей может быть другое число.
        if (keep) setCount(null);
      } else if (!append) setCount(pageIdx * PAGE_SIZE + r.items.length);
    } catch (e) {
      if (seq === reqSeq.current) fail(e);
    } finally {
      if (seq === reqSeq.current) { inflight.current = null; setLoading(false); }
    }
  }, [o?.key, view, temp, q, trash, fail]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = setTimeout(() => { timer.current = null; void load(0, null); }, q ? 250 : 0);
    timer.current = t;
    return () => { clearTimeout(t); timer.current = null; };
  }, [load]); // eslint-disable-line react-hooks/exhaustive-deps

  // Перечитать то, что на экране: таблицу — текущую страницу; доску — с начала и столько же карточек, сколько было
  // (после «Показать ещё» на ней несколько порций: перечитать одну по курсору — потерять первые, 200 — дозагруженные).
  // Предел запроса ядра — 500; больше — снова «Показать ещё».
  const reload = (keep = false) => void (view?.kind === 'kanban'
    ? load(0, null, false, Math.min(500, Math.max(200, items.length)), keep)
    : load(page, cursors[page] ?? null, false, undefined, keep));

  // Права или модель перечитаны (возврат на вкладку, событие ядра): строки и действия — новые, страница и выбор — прежние.
  const seen = useRef(app.refreshed);
  useEffect(() => {
    if (seen.current === app.refreshed) return;
    seen.current = app.refreshed;
    // Запрос ещё не ушёл — уйдёт уже с новой моделью.
    if (timer.current !== null) return;
    const w = inflight.current;
    // Поле сортировки скрыли или открыли — прежние курсоры не подходят: с начала.
    if (JSON.stringify(sortNow()) !== (w?.sort ?? usedSort.current)) void load(0, null, false, w && !w.args[1] ? w.args[3] : undefined, true);
    // Запрос ушёл — повторить его же, а не прежнюю страницу. Дозагрузка доски — перечитать показанное: права новые у всех.
    else if (w && !w.args[2]) void load(...w.args);
    else reload(true);
  }, [app.refreshed]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!o) return <Layout crumbs={[{ title: 'Объект не найден' }]}><div className="y-muted">Нет такого объекта или он вам не виден</div></Layout>;
  if (!view) return <Layout crumbs={[{ title: o.title }]}><div className="y-muted">Загрузка…</div></Layout>;

  const showId = Boolean(app.settings.showIdColumn?.[o.key]);

  const pickView = (v: View) => {
    setView(withMine(v));
    setTemp([]);
    if (v.id) { setQuery({ view: v.id }, { replace: true }); app.saveSettings({ lastView: { ...(app.settings.lastView ?? {}), [o.key]: v.id } }); }
    else {
      setQuery({ view: null }, { replace: true });
      const { [o.key]: _drop, ...rest } = app.settings.lastView ?? {};
      void _drop;
      app.saveSettings({ lastView: rest });
    }
  };
  const patchView = (p: Partial<View>) => setView({ ...view, ...p });
  // Только свой вид: общие виды сессией интерфейса не сохраняются (А-33, Ин-06) — их настраивают в /config_core.
  const saveView = async () => {
    const own = !!view.id && !view.shared;
    const title = await app.prompt({ title: 'Сохранить вид', text: 'Вид увидите только вы.', ok: 'Сохранить', input: { label: 'Название вида', value: own ? view.title : `${view.title} (мой)` } });
    if (!title) return;
    const body = { title, kind: view.kind, columns: view.columns, sort: view.sort.filter((s) => !s.field.startsWith('$')), where: [...view.where, ...temp], groupBy: view.groupBy, widths: view.widths };
    try {
      const saved = own
        ? await call<View>('PATCH', `/views/${view.id}`, { body })
        : await call<View>('POST', `/objects/${encodeURIComponent(o.key)}/views`, { body: { ...body, shared: false } });
      setViews((l) => [...l.filter((x) => x.id !== saved.id), saved]);
      setTemp([]);
      pickView(saved);
      app.toast('Вид сохранён');
    } catch (e) { app.fail(e); }
  };

  const sortBy = (k: string, add: boolean) => {
    const cur = view.sort.find((x) => x.field === k);
    const dir: 'asc' | 'desc' = cur?.dir === 'asc' ? 'desc' : 'asc';
    if (!add) { patchView({ sort: [{ field: k, dir: view.sort.length === 1 && cur ? dir : 'asc' }] }); return; }
    const keep = view.sort.filter((x) => !x.field.startsWith('$'));
    patchView({ sort: cur ? keep.map((x) => (x.field === k ? { field: k, dir } : x)) : [...keep, { field: k, dir: 'asc' as const }].slice(0, 10) });
  };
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
      void load(0, null);
    } catch (e) { app.fail(e); }
  };
  const runRobotBulk = async (rb: ManualRobot) => {
    if (robotBusy || !selected.size) return;
    if (selected.size > 1) {
      const okConfirm = await app.confirm({ title: rb.title, text: `Запустить для ${selected.size} выбранных записей? Записи обрабатываются по одной.`, ok: 'Запустить' });
      if (!okConfirm) return;
    }
    setRobotBusy(true);
    let ok = 0; let skipped = 0; let err = 0; let firstErr = '';
    try {
      // Ответ кнопки (Ро-43): done — выполнено; skipped — условие робота не выполнено (это не «выполнено»).
      for (const id of selected) {
        try {
          const res = await call<{ state?: 'done' | 'skipped' }>('POST', `/robots/${encodeURIComponent(rb.id)}/run`, { body: { record: id } });
          if (res.state === 'skipped') skipped++; else ok++;
        } catch (e) { err++; if (!firstErr) firstErr = errorText(e); }
      }
      const parts = [`выполнено ${ok}`, ...(skipped ? [`условие не выполнено ${skipped}`] : []), ...(err ? [`ошибок ${err}${firstErr ? ` (${firstErr})` : ''}`] : [])];
      app.toast(`«${rb.title}»: ${parts.join(', ')}`, ok === 0);
      reload();
    } finally { setRobotBusy(false); }
  };
  // Колонки запоминаются, как в ядре: свой вид — в самом виде; «Все записи» и общий вид — в личных настройках шаблона
  // (общий вид сессией шаблона не меняется, А-33). Колонка ID — личная настройка объекта.
  const ownView = !!view.id && !view.shared;
  const saveCols = async (ids: string[]) => {
    const hasId = ids.includes(ID_COL);
    const cols = ids.filter((x) => x !== ID_COL);
    if (!cols.length) return;
    const patch = {
      ...(ownView ? {} : { columns: { ...(app.settings.columns ?? {}), [colsKey(view)]: cols } }),
      showIdColumn: { ...(app.settings.showIdColumn ?? {}), [o.key]: hasId },
    };
    if (ownView) {
      // Сначала вид на сервере: не сохранился — окно остаётся открытым, а таблица — прежней.
      try {
        const saved = await call<View>('PATCH', `/views/${view.id}`, { body: { columns: cols } });
        setViews((l) => l.map((x) => (x.id === saved.id ? saved : x)));
      } catch (e) { app.fail(e); throw e; }
    }
    patchView({ columns: cols });
    app.saveSettings(patch);
    app.toast('Колонки сохранены');
  };
  // «Сбросить» (как в ядре) — снять свои колонки и колонку ID: снова колонки «Всех записей» или общего вида. У своего
  // вида колонки — сам вид, их меняют в окне колонок; сброс снимает только колонку ID.
  const resetCols = () => {
    const { [colsKey(view)]: _drop, ...rest } = app.settings.columns ?? {};
    void _drop;
    const { [o.key]: _id, ...restId } = app.settings.showIdColumn ?? {};
    void _id;
    if (!ownView) patchView({ columns: (view.id ? views.find((v) => v.id === view.id)?.columns : allView?.columns) ?? defaultView(o).columns });
    app.saveSettings({ ...(ownView ? {} : { columns: rest }), showIdColumn: restId });
    app.toast('Колонки сброшены');
  };
  const canDeleteAll = selected.size > 0 && items.filter((x) => selected.has(x.id)).every((x) => x.access.delete);
  const activeConds = [...view.where, ...temp];

  const colItems = [
    { id: ID_COL, title: 'ID', meta: 'Системное' },
    ...liveFields(o).map((f) => ({ id: f.id, title: f.title, meta: TYPE_RU[f.type] ?? f.type })),
  ];
  const selectedCols = [...(showId ? [ID_COL] : []), ...view.columns];

  const actions = (
    <div className="y-row">
      {o.access.create && !trash && <button title="Новая запись" className="y-btn y-btn--primary" onClick={() => setQuery({ rec: 'new', tab: null })}><Plus />Новая запись</button>}
    </div>
  );
  return (
    <Layout crumbs={trash ? [{ title: o.title, to: `/o/${encodeURIComponent(o.key)}` }, { title: 'Корзина' }] : [{ title: o.title }]} actions={actions}>
      <div className="y-filterbar" role="search">
        <div className="y-input-group y-search">
          <Search className="y-icon" aria-hidden="true" />
          <input className="y-input" aria-label="Поиск" placeholder="Поиск по тексту или номеру" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {views.length > 0 && (
          <select className="y-select" aria-label="Вид" value={view.id ?? ''} onChange={(e) => pickView(views.find((v) => v.id === e.target.value) ?? allView ?? defaultView(o))}>
            {!views.some((v) => v.id === null) && <option value="">Все записи</option>}
            {views.map((v) => <option key={v.id} value={v.id ?? ''}>{v.title}{v.shared ? '' : ' · мой'}</option>)}
          </select>
        )}
        <select className="y-select" aria-label="Что показать" value={trash ? 'trash' : 'all'} onChange={(e) => setQuery({ trash: e.target.value === 'trash' ? '1' : null, rec: null, tab: null })}>
          <option value="all">Все данные</option>
          <option value="trash">Корзина</option>
        </select>
        <button
          ref={filterBtn}
          type="button"
          className={`y-btn y-btn--icon${panel === 'filter' || activeConds.length > 0 ? ' y-btn--primary' : ''}`}
          aria-pressed={panel === 'filter'}
          aria-label="Фильтр"
          title={activeConds.length ? `Фильтр: условий ${activeConds.length}` : 'Фильтр'}
          onClick={() => setPanel(panel === 'filter' ? null : 'filter')}
        >
          <Filter />
        </button>
        <span className="y-spacer" />
        <button type="button" title="Сохранить вид" className="y-btn y-btn--ghost y-btn--sm" onClick={() => void saveView()}><Save size={15} />Сохранить вид</button>
        {enumFields.length > 0 && (
          <div className="y-segmented" role="tablist" aria-label="Представление" data-y-manual="">
            <button type="button" className="y-segmented__item" aria-selected={view.kind === 'table'} onClick={() => patchView({ kind: 'table' })}><Table2 size={15} />Таблица</button>
            <button type="button" className="y-segmented__item" aria-selected={view.kind === 'kanban'} onClick={toKanban}><Kanban size={15} />Канбан</button>
          </div>
        )}
      </div>
      {view.kind === 'kanban' && next && (
        <div className="y-alert y-alert--warning y-row">
          <span>На доске — первые {items.length} записей: счётчики колонок — по ним.</span>
          <span className="y-spacer" />
          <button type="button" className="y-btn y-btn--sm" disabled={loading} onClick={() => void load(page + 1, next, true)}>
            {loading ? 'Загрузка…' : 'Показать ещё'}
          </button>
        </div>
      )}
      {view.partial && <div className="y-alert y-alert--warning">Часть колонок или условий этого вида вам не видна — они пропущены.</div>}
      {panel === 'filter' && (
        <FilterPopover
          anchor={filterBtn}
          o={o}
          initialConds={activeConds}
          onApply={(nextConds) => {
            // Условия вида — в окне тоже, их можно изменить и снять; дальше все условия временные, как в ядре.
            // Свой вид с новыми условиями — «Сохранить вид».
            if (view.where.length) patchView({ where: [] });
            setTemp(nextConds);
            setPanel(null);
          }}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === 'columns' && (
        <ColumnsDialog
          title={`Колонки: ${o.title}`}
          items={colItems}
          selected={selectedCols}
          onSave={saveCols}
          onReset={(!ownView && app.settings.columns?.[colsKey(view)]) || showId ? resetCols : undefined}
          onClose={() => setPanel(null)}
        />
      )}
      {selected.size > 0 && !trash && (
        <div className="y-row">
          <span className="y-muted">Выбрано: {selected.size}</span>
          {robots.map((rb) => (
            <button key={rb.id} type="button" className="y-btn" disabled={robotBusy} onClick={() => void runRobotBulk(rb)}>
              <Play size={14} />{rb.title}
            </button>
          ))}
          <button className="y-btn y-btn--danger" disabled={robotBusy || !canDeleteAll} title={canDeleteAll ? '' : 'Удалять можно не все выбранные'} onClick={() => void toTrash()}><Trash2 />В корзину</button>
          <button className="y-btn y-btn--ghost" disabled={robotBusy} onClick={() => setSelected(new Set())}><X />Снять выбор</button>
        </div>
      )}
      {view.kind === 'kanban' && view.groupBy && fieldOf(view.groupBy) ? (
        <KanbanBoard o={o} field={fieldOf(view.groupBy) as FieldM} view={view} items={items} refs={refs} onOpen={open} onMoved={() => reload()}
          setGroupBy={(g) => patchView({ groupBy: g })} groupFields={enumFields} />
      ) : (
        <Table view={view} items={items} refs={refs} fieldOf={fieldOf} onSort={sortBy} onOpen={open} selected={selected} setSelected={setSelected}
          showId={showId} trash={trash} onWidth={setWidth} reload={() => reload()} onOpenCols={() => setPanel('columns')} />
      )}
      {view.kind !== 'kanban' && (
        <div className="y-row">
          <span className="y-muted y-small">
            {loading ? 'Загрузка…' : items.length
              ? `Показано ${page * PAGE_SIZE + 1}–${page * PAGE_SIZE + items.length}${count !== null ? ` из ${count.toLocaleString('ru-RU')}` : ''}`
              : count !== null ? `Всего: ${count.toLocaleString('ru-RU')}` : ''}
          </span>
          {!loading && count === null && items.length > 0 && (
            <button type="button" className="y-btn y-btn--ghost y-btn--sm" onClick={() => {
              // Ответ — только для списка, который ещё на экране: сменили фильтр — число старого не показываем.
              const seq = reqSeq.current;
              call<ListOut & { count?: number }>('POST', `/objects/${encodeURIComponent(o.key)}/records/query`, {
                body: { where: activeConds, ...(trash ? { trash: true } : {}), ...(q.trim() ? { q: q.trim() } : {}), count: true, limit: 1, fields: [] },
              }).then((r) => { if (seq === reqSeq.current) setCount(r.count ?? 0); }, fail);
            }}>Сколько записей?</button>
          )}
          <span className="y-spacer" />
          {(page > 0 || next) && (
            <div className="y-row" style={{ gap: 6 }}>
              <button type="button" className="y-btn y-btn--sm" disabled={loading || page === 0} onClick={() => void load(page - 1, cursors[page - 1] ?? null)}>
                <ChevronLeft size={15} />Назад
              </button>
              <span className="y-small y-muted">
                Стр. {page + 1}{count !== null ? ` из ${Math.max(1, Math.ceil(count / PAGE_SIZE))}` : ''}
              </span>
              <button type="button" className="y-btn y-btn--sm" disabled={loading || !next} onClick={() => void load(page + 1, next)}>
                Вперёд<ChevronRight size={15} />
              </button>
            </div>
          )}
        </div>
      )}
      {rec && <RecordDrawer objectKey={o.key} id={rec === 'new' ? null : rec} query={route.query} onClose={() => setQuery({ rec: null, tab: null })} onChanged={() => reload()} />}
    </Layout>
  );
}

function Table({ view, items, refs, fieldOf, onSort, onOpen, selected, setSelected, showId, trash, onWidth, reload, onOpenCols }: {
  view: View; items: RecordOut[]; refs: Refs; fieldOf: (k: string) => FieldM | undefined; onSort: (k: string, add: boolean) => void; onOpen: (id: string) => void;
  selected: Set<string>; setSelected: (s: Set<string>) => void; showId: boolean; trash: boolean; onWidth: (k: string, w: number) => void; reload: () => void;
  onOpenCols: () => void;
}) {
  const app = useApp();
  const cols = view.columns.map(fieldOf).filter((f): f is FieldM => !!f);
  const sortOf = (k: string) => {
    const i = view.sort.findIndex((x) => x.field === k);
    if (i < 0) return { aria: undefined, n: '' };
    return { aria: view.sort[i]?.dir === 'asc' ? 'ascending' as const : 'descending' as const, n: view.sort.length > 1 ? String(i + 1) : '' };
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
  const colSpan = (!trash ? 1 : 0) + (showId ? 1 : 0) + cols.length + 1;
  return (
    <div className="y-table-wrap">
      <table className="y-table y-table--clickable y-table--nowrap">
        <thead>
          <tr>
            {!trash && <th style={{ width: '40px' }}><input className="y-check" type="checkbox" aria-label="Выбрать все" checked={items.length > 0 && selected.size === items.length} disabled={!items.length} onChange={(e) => setSelected(new Set(e.target.checked ? items.map((x) => x.id) : []))} /></th>}
            {showId && <th>ID</th>}
            {cols.map((f) => (
              <th key={f.id} style={view.widths[f.id] ? { width: view.widths[f.id] } : undefined}>
                {SORTABLE.has(f.type) && !f.multiple ? <button className="y-sort" aria-sort={sortOf(f.id).aria} title="Shift+клик — добавить к сортировке" onClick={(e) => onSort(f.id, e.shiftKey)}>{f.title}{sortOf(f.id).n}</button> : f.title}
                <span className="y-table__resize" onPointerDown={(e) => resize(f.id, e)} />
              </th>
            ))}
            <th style={{ width: trash ? '1%' : '40px', textAlign: 'right' }}>
              <button type="button" className="y-btn y-btn--icon y-btn--ghost y-btn--sm" aria-label="Колонки" title="Настроить колонки" onClick={onOpenCols}>
                <MoreHorizontal size={16} />
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((r) => (
            <tr key={r.id} onClick={() => onOpen(r.id)}>
              {!trash && <td onClick={(e) => e.stopPropagation()}><input className="y-check" type="checkbox" aria-label="Выбрать" checked={selected.has(r.id)} onChange={() => toggle(r.id)} /></td>}
              {showId && <td className="y-mono y-small y-muted" title={r.id} onClick={(e) => e.stopPropagation()}>{r.id}</td>}
              {cols.map((f) => <td key={f.id}>{r.hidden.includes(f.id) ? <span className="y-muted">скрыто</span> : <Show f={f} v={r.values[f.id]} refs={refs} />}</td>)}
              <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                {trash ? (
                  <span className="y-row">
                    <button className="y-btn y-btn--sm" onClick={() => void act(`/records/${r.id}/restore`, 'Возвращено')}><RotateCcw />Вернуть</button>
                    {r.access.destroy && <button className="y-btn y-btn--danger y-btn--sm" onClick={() => void app.confirm({ title: 'Удалить навсегда?', text: 'Вернуть запись будет нельзя.', ok: 'Удалить навсегда', danger: true }).then((y) => { if (y) void act(`/records/${r.id}/destroy`, 'Удалено навсегда'); })}>Навсегда</button>}
                  </span>
                ) : null}
              </td>
            </tr>
          ))}
          {!items.length && (
            <tr>
              <td colSpan={colSpan} className="y-muted" style={{ textAlign: 'center', height: '64px' }}>
                {trash ? 'Корзина пуста' : 'Записей нет'}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

interface DraftRow { key: number; field: string; op: string; value: unknown }

function FilterPopover({ anchor, o, initialConds, onApply, onClose }: {
  anchor: RefObject<HTMLButtonElement | null>; o: ObjectM; initialConds: Cond[]; onApply: (conds: Cond[]) => void; onClose: () => void;
}) {
  const app = useApp();
  const fields = useMemo(() => liveFields(o).filter((f) => f.type !== 'file' && f.type !== 'richtext' && f.type !== 'address'), [o]);
  const seq = useRef(1);
  const blankVal = (f: FieldM | undefined): unknown => {
    if (!f) return '';
    if (f.type === 'money') return { value: '', currency: 'RUB' };
    if (f.type === 'enum' || f.type === 'status' || f.type === 'bool') return '';
    return null;
  };
  const makeBlank = (): DraftRow => {
    const f = fields[0];
    return { key: seq.current++, field: f?.id ?? '', op: f ? (opsFor(f)[0] as string) : 'eq', value: blankVal(f) };
  };
  // Условия, которые строкой окна не изменить (поле без строки фильтра, оператор, которого у строки нет, например result
  // или «любое из» у числа; «любое из» нескольких значений), — плашками:
  // их видно и можно снять, иначе они действовали бы незаметно.
  const isKept = (c: Cond) => {
    const f = fields.find((x) => x.id === c.field);
    return !f || !opsFor(f).includes(c.op) || (c.op === 'in' && Array.isArray(c.value) && c.value.length > 1);
  };
  const [kept, setKept] = useState<Cond[]>(() => initialConds.filter(isKept));
  const keptTitle = (c: Cond) => {
    const f = o.fields.find((x) => x.id === c.field);
    const v = c.value;
    const shown = v === undefined || v === null ? '' : Array.isArray(v)
      ? `: ${v.length} знач.`
      : `: ${f && (f.type === 'enum' || f.type === 'status') ? (f.values?.find((x) => x.id === v)?.title ?? String(v)) : typeof v === 'object' ? '…' : String(v)}`;
    return `${f?.title ?? c.field} ${OP_TITLE[c.op] ?? c.op}${shown}`;
  };
  const [rows, setRows] = useState<DraftRow[]>(() => {
    const editable = foldDays(initialConds.filter((c) => !isKept(c)), (id) => fields.find((x) => x.id === id)?.type === 'datetime');
    if (!editable.length) return [makeBlank()];
    return editable.map((c) => {
      const f = fields.find((x) => x.id === c.field);
      let v: unknown = c.value;
      if (c.op === 'in' && Array.isArray(c.value)) v = c.value[0] ?? '';
      else if (f?.type === 'money') v = { value: c.value !== undefined && c.value !== null ? String(c.value) : '', currency: c.currency ?? 'RUB' };
      else if (f?.type === 'bool') v = c.value === true ? 'true' : c.value === false ? 'false' : '';
      else if ((f?.type === 'number' || f?.type === 'autonumber') && v !== undefined && v !== null) v = String(v);
      return { key: seq.current++, field: c.field, op: c.op, value: v ?? blankVal(f) };
    });
  });
  const [refs, setRefs] = useState<Refs>({});
  const pop = useRef<HTMLFormElement>(null);
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    const place = () => {
      const r = anchor.current?.getBoundingClientRect();
      const w = pop.current?.offsetWidth ?? 640;
      if (r) setAt({ top: Math.round(r.bottom + 6), left: Math.round(Math.max(8, Math.min(r.left, innerWidth - 8 - w))) });
    };
    place();
    addEventListener('resize', place); document.addEventListener('scroll', place, true);
    return () => { removeEventListener('resize', place); document.removeEventListener('scroll', place, true); };
  }, [anchor]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const out = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t || pop.current?.contains(t) || anchor.current?.contains(t) || t.closest('.y-popover, .y-listbox, .y-cal')) return;
      onClose();
    };
    window.addEventListener('keydown', k); document.addEventListener('pointerdown', out, true);
    return () => { window.removeEventListener('keydown', k); document.removeEventListener('pointerdown', out, true); };
  }, [onClose, anchor]);

  const setField = (idx: number, fieldId: string) => {
    const f = fields.find((x) => x.id === fieldId);
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, field: fieldId, op: f ? (opsFor(f)[0] as string) : 'eq', value: blankVal(f) } : r)));
  };
  const setOp = (idx: number, op: string) => setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, op } : r)));
  const setVal = (idx: number, value: unknown) => setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, value } : r)));
  const dropRow = (idx: number) => setRows((prev) => { const next = prev.filter((_, i) => i !== idx); return next.length ? next : [makeBlank()]; });

  const apply = (e?: { preventDefault(): void }) => {
    e?.preventDefault();
    // Неверная дата не становится условием, а без условия в списке были бы все записи — окно остаётся открытым.
    if (!datesReady(pop.current, app.toast)) return;
    const out: Cond[] = [...kept];
    for (const r of rows) {
      const f = fields.find((x) => x.id === r.field);
      if (!f) continue;
      if (r.op === 'empty' || r.op === 'notEmpty') { out.push({ field: f.id, op: r.op }); continue; }
      if (f.type === 'money') {
        const mv = r.value as { value?: string; currency?: string } | null;
        if (mv?.value === undefined || mv.value === null || String(mv.value).trim() === '') continue;
        out.push({ field: f.id, op: r.op, value: String(mv.value).trim().replace(',', '.'), currency: mv.currency ?? 'RUB' });
        continue;
      }
      if (f.type === 'bool') {
        if (r.value !== 'true' && r.value !== 'false') continue;
        out.push({ field: f.id, op: r.op, value: r.value === 'true' });
        continue;
      }
      if (empty(r.value)) continue;
      if (f.type === 'datetime' && isDay(r.value)) {
        // У множественного поля ядро сравнивает только на равенство: суток для него нет.
        if (f.multiple) { app.toast(`«${f.title}»: укажите время`, true); return; }
        out.push(...dayConds(f.id, r.op, r.value));
        continue;
      }
      if (f.type === 'number' || f.type === 'autonumber') {
        const num = Number(String(r.value).replace(/\s+/g, '').replace(',', '.'));
        if (!Number.isFinite(num)) continue;
        out.push({ field: f.id, op: r.op, value: num });
        continue;
      }
      out.push({ field: f.id, op: r.op, value: r.op === 'in' ? [r.value] : r.value });
    }
    onApply(out);
  };

  const renderVal = (r: DraftRow, i: number, f: FieldM | undefined) => {
    if (!f || r.op === 'empty' || r.op === 'notEmpty') return <span />;
    if (f.type === 'enum' || f.type === 'status') {
      return (
        <select className="y-select" aria-label="Значение" value={typeof r.value === 'string' ? r.value : ''} onChange={(e) => setVal(i, e.target.value)}>
          <option value="">Все</option>
          {(f.values ?? []).filter((v) => !v.disabled).map((v) => <option key={v.id} value={v.id}>{v.title}</option>)}
        </select>
      );
    }
    if (f.type === 'bool') {
      return (
        <select className="y-select" aria-label="Значение" value={typeof r.value === 'string' ? r.value : ''} onChange={(e) => setVal(i, e.target.value)}>
          <option value="">Все</option><option value="true">Да</option><option value="false">Нет</option>
        </select>
      );
    }
    if (f.type === 'autonumber') {
      return <input className="y-input" aria-label="Значение" placeholder="Значение" inputMode="numeric" value={typeof r.value === 'string' ? r.value : ''} onChange={(e) => setVal(i, e.target.value.replace(/\D/g, '') || null)} />;
    }
    if (['string', 'text', 'phone', 'email', 'url', 'extkey', 'number'].includes(f.type)) {
      return <input className="y-input" aria-label="Значение" placeholder="Значение" inputMode={f.type === 'number' ? 'decimal' : undefined} value={typeof r.value === 'string' ? r.value : ''} onChange={(e) => setVal(i, e.target.value || null)} />;
    }
    const single: FieldM = { ...f, multiple: false, required: false };
    // recordDate — неверная дата с ошибкой под полем, как в карточке; 'day' — дата без времени — сутки целиком. Обёртка — ячейка строки:
    // подсказку с ошибкой kit.js ставит рядом с полем. key — у другого поля ввод начинается заново.
    if (f.type === 'datetime') {
      return <div key={f.id}><Editor recordDate="day" f={single} v={r.value} set={(v) => setVal(i, v)} refs={refs} setRefs={(next) => setRefs((c) => ({ ...c, ...next }))} model={app.model} /></div>;
    }
    return <Editor f={single} v={r.value} set={(v) => setVal(i, v)} refs={refs} setRefs={(next) => setRefs((c) => ({ ...c, ...next }))} model={app.model} />;
  };

  return (
    <form ref={pop} onSubmit={apply} className="y-popover y-stack y-flt" role="dialog" aria-label="Фильтр" style={{ top: at?.top ?? -9999, left: at?.left ?? -9999 }}>
      <div className="y-row"><span className="y-h3">Фильтр</span></div>
      {kept.length > 0 && (
        <div className="y-row" aria-label="Другие условия">
          {kept.map((c, i) => (
            <span key={`${c.field}:${i}`} className="y-tag">
              <span className="y-tag__label">{keptTitle(c)}</span>
              <button type="button" className="y-tag__x" aria-label={`Снять условие: ${keptTitle(c)}`} onClick={() => setKept((l) => l.filter((_, j) => j !== i))}>×</button>
            </span>
          ))}
        </div>
      )}
      <div className="y-stack">
        {rows.map((r, i) => {
          const f = fields.find((x) => x.id === r.field);
          const ops = f ? opsFor(f) : ['eq'];
          return (
            <div key={r.key} className="y-flt__row">
              <select className="y-select" aria-label="Поле" value={r.field} onChange={(e) => setField(i, e.target.value)}>
                {fields.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
              </select>
              <select className="y-select" aria-label="Условие" value={r.op} onChange={(e) => setOp(i, e.target.value)}>
                {ops.map((op) => <option key={op} value={op}>{OP_TITLE[op] ?? op}</option>)}
              </select>
              {renderVal(r, i, f)}
              <button type="button" className="y-btn y-btn--ghost y-btn--icon y-btn--sm" aria-label="Убрать условие" onClick={() => dropRow(i)}><X size={14} /></button>
            </div>
          );
        })}
      </div>
      <div><button type="button" className="y-btn y-btn--link" onClick={() => setRows((prev) => [...prev, makeBlank()])}><Plus size={14} />Добавить условие</button></div>
      <div className="y-row">
        <button type="submit" className="y-btn y-btn--primary">Найти</button>
        <button type="button" className="y-btn y-btn--ghost" onClick={() => onApply([])}>Сбросить</button>
      </div>
    </form>
  );
}

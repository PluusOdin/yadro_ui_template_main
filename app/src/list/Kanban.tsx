// Канбан (06-ui.md, Ин-05): колонки — значения поля «Список» или «Статус» по порядку; перетаскивание — PATCH с If-Match.
// Поле только для чтения в записи (Ин-14) — карточку не перетащить; запись изменили — вид перечитывается.
import { useRef, useState } from 'react';
import { ApiError, call, type RecordOut } from '../api/client.ts';
import type { FieldM, ObjectM } from '../api/model.ts';
import { Show, type Refs } from '../record/values.tsx';
import { useApp } from '../state.tsx';
import type { View } from './ObjectPage.tsx';

const PER_COLUMN = 50;
const RESULT: Record<string, string> = { work: 'в работе', success: 'успех', fail: 'отказ' };

export function KanbanBoard({ o, field, view, items, refs, onOpen, onMoved, setGroupBy, groupFields }: {
  o: ObjectM; field: FieldM; view: View; items: RecordOut[]; refs: Refs; onOpen: (id: string) => void; onMoved: () => void;
  setGroupBy: (k: string) => void; groupFields: FieldM[];
}) {
  const app = useApp();
  const [more, setMore] = useState<Set<string>>(new Set());
  const [over, setOver] = useState<string | null>(null);
  const [moving, setMoving] = useState<Record<string, string>>({});
  const drag = useRef<{ id: string; from: string; x: number; y: number; started: boolean; can: boolean; el: HTMLElement } | null>(null);

  // Поле колонок скрыто в записи (П-21) — её место неизвестно: не в «Без значения», а отдельной пометкой.
  const placed = items.filter((r) => !r.hidden.includes(field.id));
  const unplaced = items.length - placed.length;
  const valueOf = (r: RecordOut) => moving[r.id] ?? ((r.values[field.id] as string | null) ?? '');
  const values = [...(field.values ?? [])].sort((a, b) => a.position - b.position);
  // Отключённые значения — только если в них есть записи (Ин-05).
  const cols = [
    ...values.filter((v) => !v.disabled || placed.some((r) => valueOf(r) === v.id)).map((v) => ({ id: v.id, title: v.title, result: v.result, color: v.color })),
    { id: '', title: 'Без значения', result: null, color: null },
  ];
  const cap = o.captionField ? o.fields.find((f) => f.id === o.captionField) : undefined;
  const extra = view.columns.filter((k) => k !== o.captionField && k !== field.id).map((k) => o.fields.find((f) => f.id === k && !f.deleted)).filter((f): f is FieldM => !!f).slice(0, 4);
  const movable = (r: RecordOut) => r.access.update && !r.access.readOnly.includes(field.id) && !r.hidden.includes(field.id);

  const drop = async (id: string, to: string) => {
    const r = items.find((x) => x.id === id);
    if (!r || valueOf(r) === to) return;
    if (to === '' && field.required) { app.toast(`Поле «${field.title}» обязательное`, true); return; }
    setMoving((m) => ({ ...m, [id]: to }));
    try {
      await call('PATCH', `/records/${id}`, { body: { values: { [field.id]: to === '' ? null : to } }, version: r.version });
    } catch (e) {
      app.toast(e instanceof ApiError && e.code === 'version_conflict' ? 'Запись успели изменить — вид перечитан' : (e as Error).message, true);
    } finally {
      setMoving((m) => { const n = { ...m }; delete n[id]; return n; });
      onMoved();
    }
  };

  // Перетаскивание указателем: работает и мышью, и пальцем (на телефоне канбан листается вбок).
  const down = (r: RecordOut, e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    // Неперемещаемую карточку можно только открыть.
    drag.current = { id: r.id, from: valueOf(r), x: e.clientX, y: e.clientY, started: false, can: movable(r), el: e.currentTarget };
  };
  // Колонка под указателем, не считая самой перетаскиваемой карточки (она лежит поверх).
  const colAt = (x: number, y: number) => {
    const el = drag.current?.el;
    const hit = document.elementsFromPoint(x, y).find((e) => !el || (e !== el && !el.contains(e)));
    return (hit?.closest('[data-col]') as HTMLElement | null)?.dataset.col ?? null;
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !d.can) return;
    if (!d.started && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
    if (!d.started) { d.started = true; d.el.setPointerCapture(e.pointerId); d.el.classList.add('dragging'); }
    d.el.style.transform = `translate(${e.clientX - d.x}px, ${e.clientY - d.y}px)`;
    setOver(colAt(e.clientX, e.clientY));
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const to = d.started ? colAt(e.clientX, e.clientY) : null;
    drag.current = null;
    if (!d.started) { onOpen(d.id); return; }
    d.el.style.transform = '';
    d.el.classList.remove('dragging');
    setOver(null);
    if (to !== null && to !== d.from) void drop(d.id, to);
  };

  return (
    <>
      {groupFields.length > 1 && (
        <div className="row-flex">
          <span className="muted small">Колонки по полю</span>
          <select className="y-select" aria-label="Поле канбана" style={{ width: 'auto' }} value={field.id} onChange={(e) => setGroupBy(e.target.value)}>
            {groupFields.map((f) => <option key={f.id} value={f.id}>{f.title}</option>)}
          </select>
        </div>
      )}
      {unplaced > 0 && <div className="note">Записей, где поле «{field.title}» вам не видно: {unplaced} — их нет на доске.</div>}
      <div className="kanban" onPointerMove={move} onPointerUp={up} onPointerCancel={() => { if (drag.current) { drag.current.el.style.transform = ''; drag.current.el.classList.remove('dragging'); } drag.current = null; setOver(null); }}>
        {cols.map((c) => {
          const list = placed.filter((r) => valueOf(r) === c.id);
          const shown = more.has(c.id) ? list : list.slice(0, PER_COLUMN);
          return (
            <section key={c.id || '_'} className={`kcol${over === c.id ? ' over' : ''}`} data-col={c.id} aria-label={c.title}>
              <header>
                {c.color && <span className="dot" style={{ background: c.color }} />}
                <b>{c.title}</b>
                {c.result && field.type === 'status' && <span className={`pill ${c.result}`}>{RESULT[c.result]}</span>}
                <span className="sp" /><span className="muted small">{list.length}</span>
              </header>
              {shown.map((r) => (
                <article key={r.id} className={`kcard${movable(r) ? '' : ' fixed'}`} onPointerDown={(e) => down(r, e)} tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter') onOpen(r.id); }} title={movable(r) ? '' : 'Перемещать нельзя: поле только для чтения'}>
                  <b>{cap && !r.hidden.includes(cap.id) ? <Show f={cap} v={r.values[cap.id]} refs={refs} link={false} /> : `Запись ${r.id.slice(0, 8)}`}</b>
                  {extra.map((f) => (r.hidden.includes(f.id) || r.values[f.id] === null || r.values[f.id] === undefined ? null : (
                    <div key={f.id} className="small"><span className="muted">{f.title}: </span><Show f={f} v={r.values[f.id]} refs={refs} link={false} /></div>
                  )))}
                </article>
              ))}
              {list.length > shown.length && <button className="btn ghost small" onClick={() => setMore(new Set([...more, c.id]))}>Ещё {list.length - shown.length}</button>}
            </section>
          );
        })}
      </div>
    </>
  );
}

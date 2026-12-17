// Окно настройки колонок списка (1-в-1 как в CRM/Мэйне и Ядре):
// перетаскивание порядка за ⋮⋮, приглушённый тип поля, убрать ×, «+ Добавить колонку» с поиском и «Сбросить».
import { GripVertical, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export interface ColItem {
  id: string;
  title: string;
  meta?: string;
}

export function ColumnsDialog({
  title,
  items,
  selected,
  onSave,
  onReset,
  onClose,
}: {
  title: string;
  items: ColItem[];
  selected: string[];
  onSave: (ids: string[]) => void | Promise<unknown>;
  onReset?: () => void;
  onClose: () => void;
}) {
  const byId = new Map(items.map((x) => [x.id, x]));
  const initialRef = useRef<string[]>(selected.filter((id) => byId.has(id)));
  const [order, setOrder] = useState<string[]>(() => initialRef.current);
  const dirty = order.length !== initialRef.current.length || order.some((id, i) => id !== initialRef.current[i]);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  // Закрывать по фону — только если и нажали на фоне: протяжка из окна (выделение в поиске) правки не теряет.
  const downOnOverlay = useRef(false);

  const runSave = async (fn: (ids: string[]) => void | Promise<unknown>) => {
    if (busy || !order.length) return;
    setBusy(true);
    try { await fn(order); onClose(); } catch { /* ошибка показана вызывающим кодом, окно остаётся открытым */ } finally { setBusy(false); }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const activeSet = new Set(order);
  const remaining = items.filter((x) => !activeSet.has(x.id));
  const filteredRest = remaining.filter((x) => `${x.title} ${x.meta ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()));

  const move = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || to >= order.length) return;
    setOrder((prev) => {
      const next = [...prev];
      const [item] = next.splice(from, 1);
      if (item !== undefined) next.splice(to, 0, item);
      return next;
    });
  };

  const realCount = order.filter((x) => x !== '$id').length;
  const canRemove = (id: string) => (id === '$id' ? order.length > 1 : realCount > 1);

  const remove = (id: string) => {
    if (!canRemove(id)) return;
    setOrder((prev) => prev.filter((x) => x !== id));
  };

  const add = (id: string) => {
    setOrder((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setQ('');
    if (remaining.length <= 1) setAdding(false);
  };

  const startPointerDrag = (idx: number, e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    let cur = idx;
    setDragIdx(idx);
    setOverIdx(idx);

    const onMove = (ev: PointerEvent) => {
      const ul = listRef.current;
      if (!ul) return;
      const rows = [...ul.children] as HTMLElement[];
      let nextIdx = 0;
      for (let i = 0; i < rows.length; i++) {
        if (i === cur) continue;
        const rect = rows[i]!.getBoundingClientRect();
        if (ev.clientY >= rect.top + rect.height / 2) nextIdx++;
      }
      if (nextIdx !== cur) {
        const from = cur;
        cur = nextIdx;
        setOrder((prev) => {
          const next = [...prev];
          const [moved] = next.splice(from, 1);
          if (moved !== undefined) next.splice(nextIdx, 0, moved);
          return next;
        });
        setDragIdx(nextIdx);
        setOverIdx(nextIdx);
      }
    };
    const onUp = () => {
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
      setDragIdx(null);
      setOverIdx(null);
    };
    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onUp);
  };

  return (
    <div
      className="m-overlay"
      onMouseDown={(e) => { downOnOverlay.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (downOnOverlay.current && e.target === e.currentTarget) onClose(); }}
    >
      <div className="y-dialog m-modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="y-dialog__head">
          <h2 className="y-dialog__title">{title}</h2>
          <button type="button" className="y-btn y-btn--ghost y-btn--icon y-btn--sm" aria-label="Закрыть" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="y-dialog__body y-stack">
          <ul ref={listRef} className="y-list y-fl" aria-label={title}>
            {order.map((id, i) => {
              const it = byId.get(id);
              if (!it) return null;
              const canDel = canRemove(id);
              return (
                <li
                  key={id}
                  className={`y-list__item y-fl__row${dragIdx === i ? ' is-drag' : ''}${overIdx === i && dragIdx !== null && dragIdx !== i ? ' is-over' : ''}`}
                >
                  <button
                    type="button"
                    className="y-btn y-btn--ghost y-btn--icon y-btn--sm y-fl__grip"
                    aria-label={`Перетащить: ${it.title}`}
                    onPointerDown={(e) => startPointerDrag(i, e)}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); move(i, i - 1); }
                      if (e.key === 'ArrowDown' && i < order.length - 1) { e.preventDefault(); move(i, i + 1); }
                    }}
                  >
                    <GripVertical size={15} />
                  </button>
                  <span className="y-list__main y-ellipsis">{it.title}</span>
                  {it.meta && <span className="y-list__meta">{it.meta}</span>}
                  <button
                    type="button"
                    className="y-btn y-btn--ghost y-btn--icon y-btn--sm"
                    disabled={!canDel}
                    aria-label={`Убрать: ${it.title}`}
                    onClick={() => remove(id)}
                    style={canDel ? undefined : { visibility: 'hidden' }}
                  >
                    <X size={14} />
                  </button>
                </li>
              );
            })}
          </ul>

          {(remaining.length > 0 || onReset) && (
            <div className="y-fl__add">
              {!adding ? (
                <div className="y-row">
                  {remaining.length > 0 && (
                    <button type="button" className="y-btn y-btn--link" onClick={() => setAdding(true)}>
                      <Plus size={15} />Добавить колонку
                    </button>
                  )}
                  <span className="y-spacer" />
                  {onReset && (
                    <button type="button" className="y-btn y-btn--ghost y-btn--sm" onClick={() => { onReset(); onClose(); }}>
                      Сбросить
                    </button>
                  )}
                </div>
              ) : (
                <div className="y-fl__picker">
                  <div className="y-row y-row--nowrap">
                    <input
                      className="y-input y-input--sm"
                      style={{ flex: '1 1 auto' }}
                      placeholder="Найти поле…"
                      aria-label="Найти поле"
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                      autoFocus
                    />
                    <button type="button" className="y-btn y-btn--ghost y-btn--icon y-btn--sm" aria-label="Скрыть выбор" onClick={() => { setAdding(false); setQ(''); }}>
                      <X size={14} />
                    </button>
                  </div>
                  <div className="y-fl__opts" role="listbox" aria-label="Добавить колонку">
                    {filteredRest.map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        role="option"
                        aria-selected={false}
                        className="y-option"
                        style={{ border: 0, background: 'transparent', width: '100%', textAlign: 'left' }}
                        onClick={() => add(it.id)}
                      >
                        <span style={{ flex: '1 1 auto' }} className="y-ellipsis">{it.title}</span>
                        {it.meta && <span className="y-muted y-small">{it.meta}</span>}
                      </button>
                    ))}
                    {!filteredRest.length && <div className="y-muted y-small" style={{ padding: '6px 8px' }}>Ничего не найдено</div>}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        {dirty && (
          <div className="y-dialog__foot y-dialog__foot--left">
            <button type="button" className="y-btn y-btn--primary" disabled={busy || !order.length} onClick={() => void runSave(onSave)}>Сохранить</button>
            <button type="button" className="y-btn y-btn--ghost" disabled={busy} onClick={onClose}>Отмена</button>
          </div>
        )}
      </div>
    </div>
  );
}

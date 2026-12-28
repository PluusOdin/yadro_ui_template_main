// Значения полей: показ в таблице и канбане и редакторы по типу (06-ui.md, Ин-04, Ин-07). Форматы — как во входе
// и ответе API (Д-43): деньги { value, currency }, даты ISO, список — ID значения, ссылка — ID записи.
import { Bold, Italic, Link2, List, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { call, download, type ListOut, type Ref } from '../api/client.ts';
import { linkTargets, type FieldM, type ModelM } from '../api/model.ts';
import { linkProps } from '../router.ts';
import { useApp } from '../state.tsx';
import { fmtMoment, fromLocalInput, toLocalInput } from '../time.ts';

export type Refs = Record<string, Ref>;

const empty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);

/** Подпись связанной записи (Ин-15): видимая — название; невидимая — «нет доступа» без названия. */
export function refTitle(refs: Refs, id: string): { text: string; hidden: boolean } {
  const r = refs[id];
  // Нет в refs (например, старое значение в истории) — подписи не знаем, но и «нет доступа» не утверждаем.
  if (!r) return { text: `Запись ${id.slice(0, 8)}`, hidden: false };
  if ('hidden' in r) return { text: 'нет доступа', hidden: true };
  return { text: r.title ?? `Запись ${id.slice(0, 8)}`, hidden: false };
}

const fmtDate = (v: string) => { const [y, m, d] = v.split('-'); return `${d}.${m}.${y}`; };
const fmtNumber = (v: string) => { const [i, f] = v.split('.'); return `${(i ?? '').replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}${f ? `,${f}` : ''}`; };

function valuePill(f: FieldM, id: string): ReactNode {
  const v = f.values?.find((x) => x.id === id);
  if (!v) return <span className="pill">{id}</span>;
  return <span className={`pill ${v.result ?? ''}`} style={v.color ? { background: `${v.color}22` } : undefined}>{f.type === 'status' && <span className="dot" />}{v.title}</span>;
}

/** Значение для показа (таблица, канбан, карточка только для чтения). */
export function Show({ f, v, refs, link = true }: { f: FieldM; v: unknown; refs: Refs; link?: boolean }): ReactNode {
  if (empty(v)) return <span className="muted">—</span>;
  const many = (list: unknown[], one: (x: unknown, i: number) => ReactNode) => <span className="chips">{list.map((x, i) => <span key={i}>{one(x, i)}</span>)}</span>;
  const one = (x: unknown): ReactNode => {
    switch (f.type) {
      case 'money': { const m = x as { value: string; currency: string }; return `${fmtNumber(m.value)} ${m.currency}`; }
      case 'number': return fmtNumber(String(x));
      case 'bool': return x ? 'Да' : 'Нет';
      case 'date': return fmtDate(String(x));
      case 'datetime': return fmtMoment(String(x));
      case 'enum': case 'status': return valuePill(f, String(x));
      case 'autonumber': return `${f.autonumberPrefix ?? ''}${String(x)}`;
      case 'link': case 'poly': {
        const r = refTitle(refs, String(x));
        return r.hidden || !link ? <span className={r.hidden ? 'muted' : ''}>{r.text}</span> : <a {...linkProps(`/r/${String(x)}`)} onClick={(e) => { e.stopPropagation(); linkProps(`/r/${String(x)}`).onClick(e); }}>{r.text}</a>;
      }
      case 'email': return link ? <a href={`mailto:${String(x)}`} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>{String(x)}</a> : String(x);
      case 'phone': return link ? <a href={`tel:${String(x)}`} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>{String(x)}</a> : String(x);
      case 'url': return link ? <a href={String(x)} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>{String(x)}</a> : String(x);
      case 'address': { const a = x as Record<string, string>; return ['zip', 'country', 'region', 'city', 'street', 'house', 'flat'].map((k) => a[k]).filter(Boolean).join(', '); }
      case 'richtext': return String(x).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      case 'file': { const fl = x as { id: string; name: string }; return link ? <FileLink id={fl.id} name={fl.name} /> : fl.name; }
      default: return String(x);
    }
  };
  if (Array.isArray(v) && f.type !== 'file') return many(v, one);
  if (f.type === 'file') return many(v as unknown[], one);
  return one(v);
}

// ── Редакторы ───────────────────────────────────────────────────────────────


/** Метка kit.js «сутки целиком» в значении datetime-local (WHOLE_DAY). */
const WHOLE_DAY = 'T00:00:00.001';

/** recordDate — ввод даты с проверкой, как в карточке; 'day' (фильтр) — дата без времени остаётся датой ГГГГ-ММ-ДД. */
interface EditorProps { recordDate?: boolean | 'day'; f: FieldM; v: unknown; set: (v: unknown) => void; refs: Refs; setRefs: (r: Refs) => void; model: ModelM; disabled?: boolean }

/** Редактор по типу поля (Ин-07). */
export function Editor(p: EditorProps): ReactNode {
  const { f, v, set, disabled } = p;
  const id = `f-${f.id}`;
  if (f.multiple && ['string', 'text', 'phone', 'email', 'url', 'number', 'date', 'extkey'].includes(f.type)) return <MultiText {...p} />;
  switch (f.type) {
    case 'string': case 'extkey': case 'phone': case 'email': case 'url':
      return <input id={id} type={f.type === 'email' ? 'email' : f.type === 'url' ? 'url' : f.type === 'phone' ? 'tel' : 'text'} value={(v as string) ?? ''} disabled={disabled} onChange={(e) => set(e.target.value === '' ? null : e.target.value)} />;
    case 'text':
      return <textarea id={id} value={(v as string) ?? ''} disabled={disabled} onChange={(e) => set(e.target.value === '' ? null : e.target.value)} />;
    case 'number':
      return <input id={id} inputMode="decimal" value={(v as string) ?? ''} disabled={disabled} onChange={(e) => set(e.target.value.trim() === '' ? null : e.target.value.replace(',', '.').replace(/\s/g, ''))} />;
    case 'money': {
      const m = (v as { value: string; currency: string } | null) ?? null;
      return (
        <div className="money">
          <input id={id} inputMode="decimal" value={m?.value ?? ''} disabled={disabled} onChange={(e) => {
            const value = e.target.value.replace(',', '.').replace(/\s/g, '');
            set(value === '' ? null : { value, currency: m?.currency ?? 'RUB' });
          }} />
          <input aria-label="Валюта" value={m?.currency ?? 'RUB'} maxLength={3} disabled={disabled} onChange={(e) => m && set({ ...m, currency: e.target.value.toUpperCase() })} />
        </div>
      );
    }
    case 'bool':
      return <label className="switch"><input id={id} type="checkbox" checked={v === true} disabled={disabled} onChange={(e) => set(e.target.checked)} />{v === true ? 'Да' : 'Нет'}</label>;
    case 'date':
      return <input id={id} className="y-input" type="date" value={(v as string) ?? ''} disabled={disabled} onChange={(e) => set(e.target.value || null)} />;
    case 'datetime':
      if (p.recordDate === 'day') {
        const shown = !v ? '' : String(v).length === 10 ? `${String(v)}${WHOLE_DAY}` : toLocalInput(String(v));
        const read = (x: string) => (!x ? null : x.endsWith(WHOLE_DAY) ? x.slice(0, 10) : fromLocalInput(x));
        return <input id={id} className="y-input" type="datetime-local" step="any" data-record-date="day" value={shown} disabled={disabled} onChange={(e) => set(read(e.target.value))} />;
      }
      return <input id={id} className="y-input" type="datetime-local" data-record-date={p.recordDate || undefined} value={v ? toLocalInput(String(v)) : ''} disabled={disabled} onChange={(e) => set(e.target.value ? fromLocalInput(e.target.value) : null)} />;
    case 'enum': case 'status': {
      const values = (f.values ?? []).filter((x) => !x.disabled || (Array.isArray(v) ? v.includes(x.id) : v === x.id)).sort((a, b) => a.position - b.position);
      if (f.multiple) {
        const list = (v as string[] | null) ?? [];
        return (
          <div className="chips">
            {values.map((x) => <label key={x.id} className="chip"><input type="checkbox" style={{ width: 'auto' }} checked={list.includes(x.id)} disabled={disabled}
              onChange={(e) => set(e.target.checked ? [...list, x.id] : list.filter((y) => y !== x.id))} />{x.title}</label>)}
          </div>
        );
      }
      return (
        <select className="y-select" id={id} value={(v as string) ?? ''} disabled={disabled} onChange={(e) => set(e.target.value || null)}>
          <option value="">—</option>
          {values.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
        </select>
      );
    }
    case 'link': case 'poly': return <LinkPicker {...p} />;
    case 'address': {
      const a = (v as Record<string, string> | null) ?? {};
      const keys: [string, string][] = [['zip', 'Индекс'], ['country', 'Страна'], ['region', 'Регион'], ['city', 'Город'], ['street', 'Улица'], ['house', 'Дом'], ['flat', 'Квартира']];
      return (
        <div className="addr">
          {keys.map(([k, t]) => <input key={k} placeholder={t} aria-label={t} value={a[k] ?? ''} disabled={disabled}
            onChange={(e) => { const next = { ...a, [k]: e.target.value }; if (!e.target.value) delete next[k]; set(Object.keys(next).length ? next : null); }} />)}
        </div>
      );
    }
    case 'richtext': return <RichText {...p} />;
    default: return <div className="ro"><Show f={f} v={v} refs={p.refs} /></div>;
  }
}

function MultiText({ f, v, set, disabled }: EditorProps) {
  const list = ((v as string[] | null) ?? []).map(String);
  const [add, setAdd] = useState('');
  return (
    <div className="form" style={{ gap: 6 }}>
      <div className="chips">{list.map((x, i) => <span key={i} className="chip">{x}{!disabled && <button type="button" aria-label="Убрать" onClick={() => set(list.filter((_, j) => j !== i))}><X size={13} /></button>}</span>)}</div>
      {!disabled && <input placeholder="Добавить и Enter" value={add} type={f.type === 'date' ? 'date' : 'text'}
        onChange={(e) => setAdd(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && add.trim()) { e.preventDefault(); set([...list, add.trim()]); setAdd(''); } }} />}
    </div>
  );
}

/** Ссылка (Ин-07): поиск записи цели по q (Ин-16), подписи — refs (Ин-15). */
function LinkPicker({ f, v, set, refs, setRefs, model, disabled }: EditorProps) {
  const targets = linkTargets(f, model.objects);
  const ids = f.multiple ? ((v as string[] | null) ?? []) : v ? [String(v)] : [];
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ id: string; title: string; object: string }[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      const out: { id: string; title: string; object: string }[] = [];
      for (const o of targets) {
        try {
          const r = await call<ListOut>('POST', `/objects/${o.key}/records/query`, { body: { ...(q.trim() ? { q: q.trim() } : {}), limit: 20 }, signal: ctrl.signal });
          const cap = o.captionField;
          for (const it of r.items) out.push({ id: it.id, object: o.title, title: cap && it.values[cap] != null ? String(it.values[cap]) : `Запись ${it.id.slice(0, 8)}` });
        } catch { /* нет прав или отменено */ }
      }
      setFound(out);
    }, 200);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q, open]); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (x: { id: string; title: string; object: string }) => {
    const objKey = targets.find((o) => o.title === x.object)?.key ?? '';
    setRefs({ ...refs, [x.id]: { object: objKey, title: x.title } });
    set(f.multiple ? [...ids, x.id] : x.id);
    setOpen(false);
    setQ('');
  };
  return (
    <div className="pick">
      <div className="chips" style={{ marginBottom: ids.length ? 6 : 0 }}>
        {ids.map((x) => <span key={x} className="chip">{refTitle(refs, x).text}{!disabled && <button type="button" aria-label="Убрать" onClick={() => set(f.multiple ? ids.filter((y) => y !== x) : null)}><X size={13} /></button>}</span>)}
      </div>
      {!disabled && (f.multiple || !ids.length) && (
        <input placeholder={`Найти: ${targets.map((o) => o.title).join(', ')}`} value={q} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }} />
      )}
      {open && found.length > 0 && (
        <div className="res" role="listbox">{found.filter((x) => !ids.includes(x.id)).map((x) => (
          <button type="button" key={x.id} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(x)}>{x.title}{targets.length > 1 && <span className="muted small"> · {x.object}</span>}</button>
        ))}</div>
      )}
    </div>
  );
}

/** Текст с форматированием (Д-14): жирный, курсив, список, ссылка; чистит ядро при записи. */
function RichText({ v, set, disabled }: EditorProps) {
  const app = useApp();
  const ref = useRef<HTMLDivElement>(null);
  // Диалог ссылки забирает фокус — выделение в тексте запоминается и возвращается перед вставкой.
  const saveSel = () => { const s = getSelection(); return s && s.rangeCount ? s.getRangeAt(0).cloneRange() : null; };
  const restoreSel = (r: Range | null) => { if (!r) return; ref.current?.focus(); const s = getSelection(); s?.removeAllRanges(); s?.addRange(r); };
  useEffect(() => {
    if (ref.current && ref.current.innerHTML !== ((v as string) ?? '')) ref.current.innerHTML = (v as string) ?? '';
  }, [v]);
  const cmd = (c: string, arg?: string) => { document.execCommand(c, false, arg); set(ref.current?.innerHTML || null); };
  return (
    <div>
      {!disabled && (
        <div className="rt-bar">
          <button type="button" aria-label="Жирный" onClick={() => cmd('bold')}><Bold size={13} /></button>
          <button type="button" aria-label="Курсив" onClick={() => cmd('italic')}><Italic size={13} /></button>
          <button type="button" aria-label="Список" onClick={() => cmd('insertUnorderedList')}><List size={13} /></button>
          <button type="button" aria-label="Ссылка" onClick={() => { const sel = saveSel(); void app.prompt({ title: 'Ссылка', ok: 'Вставить', input: { label: 'Адрес ссылки', value: 'https://' } }).then((u) => { restoreSel(sel); if (u) cmd('createLink', u); }); }}><Link2 size={13} /></button>
        </div>
      )}
      <div ref={ref} className="rt" contentEditable={!disabled} suppressContentEditableWarning onInput={() => set(ref.current?.innerHTML || null)} />
    </div>
  );
}

/** Файл значения (П-19): ядро отдаёт его вложением — берём сессией интерфейса и сохраняем. */
function FileLink({ id, name }: { id: string; name: string }) {
  const app = useApp();
  return <button type="button" className="linkbtn" onClick={(e) => { e.stopPropagation(); download(id, name).catch(app.fail); }}>{name}</button>;
}

export { empty };

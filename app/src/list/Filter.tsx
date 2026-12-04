// Построитель условий списка (06-ui.md, Ин-04; Д-57): оператор и ввод значения — по типу поля. Значения — как во
// входе API: деньги — { value, currency }, список — ID значения, ссылка — ID записи, дата и время — момент UTC.
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { liveFields, type FieldM, type ObjectM } from '../api/model.ts';
import { Editor, Show, empty, type Refs } from '../record/values.tsx';
import { useApp } from '../state.tsx';
import type { Cond, View } from './ObjectPage.tsx';

const TEXT = new Set(['string', 'text', 'phone', 'email', 'url', 'extkey']);
const RANGE = new Set(['number', 'money', 'date', 'datetime', 'autonumber']);
const OP_TITLE: Record<string, string> = { contains: 'содержит', eq: '=', gt: '>', gte: '≥', lt: '<', lte: '≤', in: 'одно из', empty: 'пусто', notEmpty: 'заполнено' };

/** Операторы, которые ядро принимает для поля (Д-57): у множественных — без сравнений «больше/меньше». */
export function opsFor(f: FieldM): string[] {
  const tail = ['empty', 'notEmpty'];
  if (TEXT.has(f.type)) return ['contains', 'eq', ...tail];
  if (RANGE.has(f.type)) return f.multiple ? ['eq', ...tail] : ['eq', 'gt', 'gte', 'lt', 'lte', ...tail];
  if (f.type === 'enum' || f.type === 'status') return ['in', ...tail];
  return ['eq', ...tail];
}

/** Начальное значение ввода: у «Да/нет» — да, у списка — первое значение, у денег — рубли. */
function initial(f: FieldM): unknown {
  if (f.type === 'bool') return true;
  if (f.type === 'enum' || f.type === 'status') return f.values?.find((v) => !v.disabled)?.id ?? null;
  if (f.type === 'money') return { value: '', currency: 'RUB' };
  return null;
}

export function FilterPanel({ o, view, temp, setTemp, patchView }: { o: ObjectM; view: View; temp: Cond[]; setTemp: (c: Cond[]) => void; patchView: (p: Partial<View>) => void }) {
  const app = useApp();
  const fields = liveFields(o).filter((f) => f.type !== 'file' && f.type !== 'richtext' && f.type !== 'address');
  const [fieldId, setFieldId] = useState(fields[0]?.id ?? '');
  const f = fields.find((x) => x.id === fieldId);
  const [op, setOp] = useState(f ? (opsFor(f)[0] as string) : 'eq');
  const [value, setValue] = useState<unknown>(f ? initial(f) : null);
  const [refs, setRefs] = useState<Refs>({});
  const [err, setErr] = useState('');
  const pick = (id: string) => {
    const nf = fields.find((x) => x.id === id);
    setFieldId(id);
    setOp(nf ? (opsFor(nf)[0] as string) : 'eq');
    setValue(nf ? initial(nf) : null);
    setErr('');
  };
  const noValue = op === 'empty' || op === 'notEmpty';
  const add = () => {
    if (!f) return;
    if (!noValue && (empty(value) || (f.type === 'money' && !(value as { value: string }).value))) { setErr('Укажите значение'); return; }
    let v: unknown = value;
    if (op === 'in') v = [value];
    // Деньги в условии — число и валюта отдельно (Д-57).
    const extra = f.type === 'money' && !noValue ? { value: (value as { value: string }).value, currency: (value as { currency: string }).currency } : null;
    setTemp([...temp, extra ? { field: f.id, op, ...extra } : { field: f.id, op, ...(noValue ? {} : { value: v }) }]);
    setValue(initial(f));
    setErr('');
  };
  // Ввод одного значения: редактор поля без множественности (ссылка — поиск записи, список — выбор, дата — календарь).
  const single = f ? { ...f, multiple: false, required: false } : null;
  const chip = (c: Cond, key: string, drop: () => void) => {
    const cf = o.fields.find((x) => x.id === c.field);
    const shown = c.value === undefined ? null : cf?.type === 'money'
      ? `${String(c.value)} ${String((c as Cond & { currency?: string }).currency ?? '')}`
      : cf ? <Show f={{ ...cf, multiple: Array.isArray(c.value) }} v={c.value} refs={refs} link={false} /> : String(c.value);
    return <span key={key} className="chip">{cf?.title ?? c.field} {OP_TITLE[c.op] ?? c.op} {shown}<button aria-label="Убрать условие" onClick={drop}><X size={13} /></button></span>;
  };
  return (
    <div className="box form">
      <div className="chips">
        {view.where.map((c, i) => chip(c, `v${i}`, () => patchView({ where: view.where.filter((_, j) => j !== i) })))}
        {temp.map((c, i) => chip(c, `t${i}`, () => setTemp(temp.filter((_, j) => j !== i))))}
        {!view.where.length && !temp.length && <span className="muted small">Условий нет</span>}
      </div>
      <div className="row-flex">
        <select className="y-select" aria-label="Поле" style={{ width: 'auto' }} value={fieldId} onChange={(e) => pick(e.target.value)}>
          {fields.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
        </select>
        <select className="y-select" aria-label="Условие" style={{ width: 'auto' }} value={op} onChange={(e) => setOp(e.target.value)}>
          {(f ? opsFor(f) : []).map((k) => <option key={k} value={k}>{OP_TITLE[k]}</option>)}
        </select>
        {!noValue && single && (
          <div style={{ minWidth: 200, flex: '0 1 320px' }} role="group" aria-label="Значение">
            {f?.type === 'autonumber'
              ? <input aria-label="Значение" inputMode="numeric" value={(value as string) ?? ''} onChange={(e) => setValue(e.target.value.replace(/\D/g, '') || null)} />
              : <Editor f={single} v={value} set={setValue} refs={refs} setRefs={(r) => setRefs((c) => ({ ...c, ...r }))} model={app.model} />}
          </div>
        )}
        <button className="btn" onClick={add}><Plus />Добавить</button>
        {err && <span className="err small" role="alert" style={{ color: 'var(--danger)' }}>{err}</span>}
      </div>
    </div>
  );
}

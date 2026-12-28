// Дата без времени в фильтре по полю «дата и время» — сутки целиком (решение 28.12.2026, вариант А). Ядро сравнивает
// моменты, поэтому «10.01» превращается в границы суток в поясе показа, а при открытии окна границы — снова в дату.
import { fromLocalInput, toLocalInput } from '../time.ts';
import type { Cond } from './ObjectPage.tsx';

/** Значение строки фильтра «дата без времени»: ГГГГ-ММ-ДД. Момент — всегда ISO со временем. */
export const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

const startOf = (day: string): string => fromLocalInput(`${day}T00:00`);
const endOf = (day: string): string => new Date(Date.parse(fromLocalInput(`${day}T23:59`)) + 59_999).toISOString();

/** Условия для ядра: «не меньше» и «меньше» — от начала суток, «не больше» и «больше» — от их конца, «равно» — весь день. */
export function dayConds(field: string, op: string, day: string): Cond[] {
  if (op === 'gte' || op === 'lt') return [{ field, op, value: startOf(day) }];
  if (op === 'lte' || op === 'gt') return [{ field, op, value: endOf(day) }];
  return [{ field, op: 'gte', value: startOf(day) }, { field, op: 'lte', value: endOf(day) }];
}

/** Сутки, границей которых для этого условия служит момент; не граница — null. */
function dayOf(c: Cond): string | null {
  const t = typeof c.value === 'string' ? Date.parse(c.value) : NaN;
  if (Number.isNaN(t)) return null;
  const end = c.op === 'lte' || c.op === 'gt';
  if (!end && c.op !== 'gte' && c.op !== 'lt') return null;
  const day = toLocalInput(new Date(t).toISOString()).slice(0, 10);
  // Год не из четырёх цифр («бесконечная» дата в виде, сохранённом через API) поле ввода не покажет — оставить моментом.
  if (!isDay(day)) return null;
  return Date.parse(end ? endOf(day) : startOf(day)) === t ? day : null;
}

/** Обратно к тому, что ввёл сотрудник: границы суток — датой, пара «от начала до конца» одних суток подряд — «равно». */
export function foldDays(conds: Cond[], isMoment: (field: string) => boolean): Cond[] {
  const out: Cond[] = [];
  for (const c of conds) {
    const day = isMoment(c.field) ? dayOf(c) : null;
    const prev = out[out.length - 1];
    if (day && c.op === 'lte' && prev?.field === c.field && prev.op === 'gte' && prev.value === day) out[out.length - 1] = { ...prev, op: 'eq' };
    else out.push(day ? { ...c, value: day } : c);
  }
  return out;
}

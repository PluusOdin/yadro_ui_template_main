// Время в поясе показа сотрудника (06-ui.md, Ин-11; А-23): личная настройка, иначе — пояс браузера.
// Ядро хранит и отдаёт моменты в UTC; здесь — только показ и ввод.

let zone: string | undefined;

/** Пояс допустим, если браузер его знает. */
export function validZone(z: string): boolean {
  try {
    new Intl.DateTimeFormat('ru-RU', { timeZone: z });
    return true;
  } catch {
    return false;
  }
}

/** Задать пояс показа; пустой или неизвестный — пояс браузера. */
export function setZone(z: string | undefined): void {
  zone = z && validZone(z) ? z : undefined;
}

const opts = (): Intl.DateTimeFormatOptions => (zone ? { timeZone: zone } : {});

/** Момент коротко: «30.11.2026, 14:05». */
export const fmtMoment = (iso: string): string => new Date(iso).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short', ...opts() });

/** Части даты и времени момента в поясе показа. */
function parts(d: Date): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of new Intl.DateTimeFormat('en-US', { ...opts(), hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(d)) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return out;
}

/** Момент UTC → значение поля datetime-local в поясе показа. */
export function toLocalInput(iso: string): string {
  const x = parts(new Date(iso));
  const p = (n: number | undefined) => String(n ?? 0).padStart(2, '0');
  return `${x.year}-${p(x.month)}-${p(x.day)}T${p(x.hour)}:${p(x.minute)}`;
}

/** Значение datetime-local в поясе показа → момент UTC (ISO). */
export function fromLocalInput(v: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v);
  if (!m) return new Date(v).toISOString();
  const want = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!);
  // Смещение пояса в этот момент: два шага — на случай перевода часов между догадкой и ответом.
  let t = want;
  for (let i = 0; i < 2; i++) {
    const x = parts(new Date(t));
    const shown = Date.UTC(x.year!, x.month! - 1, x.day!, x.hour!, x.minute!);
    t += want - shown;
  }
  return new Date(t).toISOString();
}

// Модель установки в правах читающего (А-24) — как её отдаёт GET /model. Ответ описан в API как «любой объект»,
// поэтому тип здесь — по src/model/describe.ts ядра (06-ui-plan.md, «Отличия от плана»).

/** Внешний ID с владельцем (Д-22). */
export interface ExtIdM { id: string; owner: string; deprecated: boolean }

export interface ValueM { id: string; ids: ExtIdM[]; title: string; description: string | null; result: 'work' | 'success' | 'fail' | null; color: string | null; position: number; disabled: boolean }

export interface FieldM {
  id: string; ids: ExtIdM[]; title: string; description: string | null; type: string; owner: string; multiple: boolean; required: boolean;
  pii: boolean; unique: boolean; defaultValue: unknown; constraints: Record<string, unknown> | null;
  target?: string | null; targets?: string[]; linkType: string | null; onDelete: string | null;
  autonumberPrefix: string | null; maintainedBy: string | null; position: number; deleted: boolean; values?: ValueM[];
}

export interface ObjectM {
  key: string; ids: ExtIdM[]; title: string; description: string | null; owner: string; coreType: string | null; directory: boolean; deleted: boolean;
  rules: { id: string; kind: string; owner: string; message: string; disabled: { at: string; by: string; reason: string } | null }[];
  fields: FieldM[]; captionField: string | null; captionExplicit?: boolean;
  access: { create: boolean; createFields: string[] };
}

export interface ModelM { version: string; complete: boolean; objects: ObjectM[] }

/** Живые поля объекта по порядку модели. */
export const liveFields = (o: ObjectM): FieldM[] => o.fields.filter((f) => !f.deleted).sort((a, b) => a.position - b.position);

/** Типы, по которым сортирует список ядра (Д-57, SORT_TYPES в records/read.ts): «Список» и «Статус» — нет. */
export const SORTABLE = new Set(['string', 'text', 'number', 'money', 'date', 'datetime', 'bool', 'autonumber', 'email', 'phone', 'url', 'extkey']);

/** Группа меню (Ин-03): ядро, приложение по коду, свои. */
export function groupOf(o: ObjectM): string {
  if (o.owner === 'core') return 'Ядро';
  if (o.owner === 'own') return 'Свои';
  return o.owner;
}

/**
 * Объекты группами (Ин-03, Ин-86; 06-ui-config.md, Ин-89): «Ядро», приложения по названию, «Свои»; внутри — порядок
 * модели. Удалённые — не показываются.
 */
export function objectGroups(objects: ObjectM[], appTitle: (code: string) => string): { key: string; title: string; list: ObjectM[] }[] {
  const rank = (g: string) => (g === 'Ядро' ? '0' : g === 'Свои' ? '2' : `1${appTitle(g)}`);
  const groups = new Map<string, ObjectM[]>();
  for (const o of objects.filter((x) => !x.deleted).sort((x, y) => rank(groupOf(x)).localeCompare(rank(groupOf(y)), 'ru'))) groups.set(groupOf(o), [...(groups.get(groupOf(o)) ?? []), o]);
  return [...groups].map(([key, list]) => ({ key, title: key === 'Ядро' || key === 'Свои' ? key : appTitle(key), list }));
}

/**
 * Цели ссылки: «ссылка на любой объект» — targets; ссылка с типом (linkType, например позиции → сделка) —
 * объекты этого типа ядра; иначе — target (Д-11).
 */
export function linkTargets(f: FieldM, objects: ObjectM[]): ObjectM[] {
  const live = objects.filter((o) => !o.deleted);
  if (f.type === 'poly') return live.filter((o) => f.targets?.includes(o.key));
  if (f.type !== 'link') return [];
  if (f.linkType) return live.filter((o) => o.coreType === f.linkType);
  return live.filter((o) => o.key === f.target);
}

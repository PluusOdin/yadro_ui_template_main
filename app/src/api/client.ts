// Клиент API ядра для шаблона: те же правила, что у интерфейса ядра (ключ повтора у изменений — А-09, If-Match —
// А-17, ошибки кодами), но запросы идут сессией интерфейса через мост (06-ui-shell.md, А-33): Bearer ydi_…, без cookie.
// Новую сессию по 401 мост просит у страницы ядра сам.
import { shell } from '../bridge.ts';
import { IDEMPOTENT, type Api } from './types.gen.ts';

// Шаблоны путей операций с ключом повтора → проверка по методу и пути запроса.
const idemRe = IDEMPOTENT.map((k) => {
  const [m, p] = k.split(' ') as [string, string];
  return { m, re: new RegExp(`^${p.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{[^}]+\}/g, '[^/]+')}$`) };
});
const takesKey = (method: string, path: string) => { const p = path.split('?')[0] as string; return idemRe.some((x) => x.m === method && x.re.test(p)); };

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown>;
  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface CallOptions {
  body?: unknown;
  /** Версия записи для If-Match (А-17). */
  version?: number;
  /** multipart (файлы). */
  form?: FormData;
  signal?: AbortSignal;
}

/** Запрос к API; путь — после /api/v1. */
export async function call<T = unknown>(method: string, path: string, o: CallOptions = {}): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json' };
  let body: BodyInit | undefined;
  if (o.form) body = o.form;
  else if (o.body !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(o.body);
  } else if (method === 'POST' || method === 'PATCH' || method === 'PUT') headers['content-type'] = 'application/json';
  // Ключ повтора (А-09): одно действие — один ключ, повтор сети не создаёт дубль.
  if (method !== 'GET' && method !== 'HEAD' && takesKey(method, path)) headers['idempotency-key'] = crypto.randomUUID();
  if (o.version !== undefined) headers['if-match'] = `"${o.version}"`;
  const res = await shell.api(path, { method, headers, body, ...(o.signal ? { signal: o.signal } : {}) });
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    const err = (json as { error?: { code?: string; message?: string; details?: Record<string, unknown> } } | null)?.error;
    throw new ApiError(res.status, err?.code ?? 'http_error', err?.message ?? `Ошибка ${res.status}`, err?.details ?? {});
  }
  return json as T;
}

/** Файл записи (П-19): ядро отдаёт его только вложением — берём сессией и сохраняем у сотрудника. */
export async function download(fileId: string, name: string): Promise<void> {
  const res = await shell.api(`/files/${encodeURIComponent(fileId)}`, { method: 'GET' });
  if (!res.ok) throw new ApiError(res.status, 'http_error', res.status === 404 ? 'Файла нет' : `Ошибка ${res.status}`);
  const url = URL.createObjectURL(await res.blob());
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

/** Тип ответа операции по описанию API. */
export type Res<K extends keyof Api> = Api[K]['response'];

export type ListOut = Res<'POST /objects/{object}/records/query'>;
/** Запись в списке; у одной записи (GET /records/{id}) — ещё и refs. */
export type RecordOut = ListOut['items'][number];
/** Общие настройки установки в GET /me (ядро 0.35.0, раздел «Основные»): название и часовой пояс компании. */
export interface SystemInfo {
  name: string;
  timezone: string;
  phoneCountry: string;
  domain: string;
}
export type Me = Res<'GET /me'> & { system?: SystemInfo };
export type Ref = ListOut['refs'][string];

/** Понятный текст ошибки API для человека: без кода в начале и без номеров правил в скобках. */
export function errorText(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  return raw.replace(/^[a-z_]+: /, '').replace(/\s*\((?:[А-ЯA-Z][а-яa-z]{0,2}-\d+(?:[,;]\s*)?)+\)/g, '');
}

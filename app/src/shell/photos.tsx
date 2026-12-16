// Фото сотрудников (поле photo сотрудника ядра, файл — GET /files/:id). Рамка шаблона показывает картинки только из
// data: (CSP img-src ядра), поэтому файл берётся сессией интерфейса через мост (права на файл проверяет ядро),
// ужимается до 64×64 и хранится как data: на время жизни рамки; нет фото или нет доступа — инициалы.
import { useEffect, useRef, useState } from 'react';
import { call } from '../api/client.ts';
import { shell } from '../bridge.ts';

type FileRef = { id?: unknown; mime?: unknown; size?: unknown };
const IMG = /^image\/(jpeg|png|webp|gif)$/;
const MAX = 5e6;
const LIMIT = 1000; // не больше стольких фото в памяти рамки (миниатюра ≈ 3–5 КБ)
const PARALLEL = 2; // одновременных скачиваний и разборов картинок

const cache = new Map<string, Promise<string | null>>();
const done = new Map<string, string | null>(); // готовые — чтобы при повторном показе не мелькали инициалы
const queue: (() => void)[] = [];
let running = 0;

function slot<T>(job: () => Promise<T>): Promise<T> {
  return new Promise<T>((ok, no) => {
    const run = () => { running++; job().then(ok, no).finally(() => { running--; queue.shift()?.(); }); };
    if (running < PARALLEL) run(); else queue.push(run);
  });
}

async function thumb(blob: Blob): Promise<string | null> {
  const bmp = await createImageBitmap(blob);
  try {
    const side = Math.min(bmp.width, bmp.height);
    if (!side) return null;
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    if (!g) return null;
    g.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 64, 64);
    const url = c.toDataURL('image/jpeg', 0.85);
    return url.startsWith('data:image/jpeg;base64,') ? url : null;
  } finally {
    bmp.close();
  }
}

/** Первый файл из значения поля photo, если это картинка разумного размера (mime/size могут не прийти — тогда проверит decode). */
export function photoRef(v: unknown): string | null {
  const f = (Array.isArray(v) ? v[0] : v) as FileRef | null | undefined;
  if (!f || typeof f !== 'object' || typeof f.id !== 'string' || !f.id) return null;
  if (f.mime != null && !IMG.test(String(f.mime))) return null;
  if (typeof f.size === 'number' && f.size > MAX) return null;
  return f.id;
}

/** data: миниатюра файла или null (нет доступа, не картинка). Один файл скачивается один раз. */
export function loadPhoto(fileId: string): Promise<string | null> {
  let p = cache.get(fileId);
  if (p) { cache.delete(fileId); cache.set(fileId, p); return p; } // недавние — в конец очереди вытеснения
  if (cache.size >= LIMIT) { const first = cache.keys().next().value; if (first !== undefined) { cache.delete(first); done.delete(first); } }
  // null навсегда — только «нет доступа / нет файла / не картинка»; сбой сети и 5xx/429 не запоминаем.
  const forget = () => { cache.delete(fileId); return null; };
  p = slot(async () => {
    const res = await shell.api(`/files/${encodeURIComponent(fileId)}`, { method: 'GET' });
    if (!res.ok) return res.status === 403 || res.status === 404 ? null : forget();
    const blob = await res.blob();
    if (blob.size > MAX || (blob.type && !IMG.test(blob.type.split(';')[0]!.trim()))) return null;
    return thumb(blob).catch(() => null);
  }).catch(forget);
  cache.set(fileId, p);
  void p.then((u) => { if (cache.get(fileId) === p) done.set(fileId, u); });
  return p;
}

/** Миниатюра для React: null, пока нет (показываем инициалы). */
export function usePhoto(fileId: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(() => (fileId && done.get(fileId)) || null);
  useEffect(() => {
    setUrl((fileId && done.get(fileId)) || null);
    if (!fileId) return;
    let live = true;
    void loadPhoto(fileId).then((u) => { if (live) setUrl(u); });
    return () => { live = false; };
  }, [fileId]);
  return url;
}

export const initials = (name: string) => {
  const w = name.split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? '?') + (w[1]?.[0] ?? '')).toUpperCase();
};

/**
 * Аватар — кружок .ava: фото сотрудника или инициалы. Файл фото — оригинал до 5 МБ без кеша браузера (ядро отдаёт
 * no-store), поэтому качается, только когда кружок рядом с видимой частью страницы: длинный список не тянет все фото.
 */
export function Ava({ name, photo }: { name: string; photo: string | null | undefined }) {
  const el = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(() => !!photo && done.has(photo));
  useEffect(() => {
    const node = el.current;
    if (seen || !photo || !node) return;
    if (typeof IntersectionObserver !== 'function') { setSeen(true); return; }
    const io = new IntersectionObserver((list) => { if (list.some((x) => x.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: '200px' });
    io.observe(node);
    return () => io.disconnect();
  }, [photo, seen]);
  const url = usePhoto(seen ? photo : null);
  return <span ref={el} className="ava">{url ? <img src={url} alt="" /> : initials(name)}</span>;
}

// Своё фото — из GET /me/profile (в /me его нет); один запрос на рамку.
let mine: Promise<string | null> | null = null;
export function useMyPhoto(): string | null {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    // Сбой — не повторять на каждой странице (участник без записи «Сотрудники» получает 403 всегда): до перезагрузки — инициалы.
    mine ??= call<{ photo?: { id?: unknown } | null }>('GET', '/me/profile').then((p) => photoRef(p?.photo ?? null), () => null);
    void mine.then((v) => { if (live) setId(v); });
    return () => { live = false; };
  }, []);
  return id;
}

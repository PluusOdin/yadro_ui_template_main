// Карточка записи (06-ui.md, Ин-07…Ин-09): выезжает справа поверх списка, на телефоне — на весь экран.
// Поля по модели и ответу API (Ин-14), сохранение изменённых полей с If-Match, связанные записи, файлы,
// кнопки роботов (Ро-44), история с откатом (А-22, Ро-25), новая запись.
import { ExternalLink, Paperclip, Plus, Save, Trash2, Undo2, X, Zap } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError, call, download, errorText, type ListOut, type RecordOut } from '../api/client.ts';
import { linkTargets, liveFields, type FieldM, type ObjectM } from '../api/model.ts';
import { linkProps, navigate, setQuery } from '../router.ts';
import { useApp } from '../state.tsx';
import { fmtMoment } from '../time.ts';
import { Editor, Show, empty, type Refs } from './values.tsx';

type Rec = RecordOut & { refs: Refs };
interface Problem { field: string; code: string; message: string }
interface Button { id: string; title: string; app: string | null; paused: boolean }
interface Entry { id: string; group: string; at: string; op: string; actor: string; via?: { kind?: string; by?: string; id?: string } | null; undoOf?: string | null; changes?: Record<string, [unknown, unknown]> }
type Tab = 'fields' | 'related' | 'history';

/** Подписи участников (А-28) с запоминанием на время страницы. */
const titles = new Map<string, string>();
/** «Через что» для людей; у приглашения — кто его выпустил (02-rights-invites.md, П-32: автор — система). */
export function viaText(via: { kind?: string; by?: string; id?: string } | null | undefined, who: Map<string, string>, names: Record<string, string>): string {
  const k = via?.kind;
  if (!k) return '';
  const t = names[k] ?? k;
  // Шаблон интерфейса — с кодом (06-ui-shell.md, А-33): «интерфейс tshell».
  if (k === 'shell' && via?.id) return `${t} ${via.id}`;
  // Предложение ИИ-помощника (07-ai.md, ИИ-14): применил участник группы, предложил — помощник.
  if (k === 'proposal' && via?.by) return `по предложению ИИ-помощника «${who.get(via.by) ?? '…'}»`;
  return k === 'invite' && via?.by ? `${t}, выпустил ${who.get(via.by) ?? '…'}` : t;
}

export async function participantTitles(ids: string[]): Promise<Map<string, string>> {
  const need = [...new Set(ids)].filter((x) => x && !titles.has(x));
  for (let i = 0; i < need.length; i += 400) {
    const part = need.slice(i, i + 400);
    const got = await call<{ id: string; title: string }[]>('GET', `/participants/titles?ids=${part.join(',')}`).catch(() => []);
    for (const x of got) titles.set(x.id, x.title);
    for (const x of part) if (!titles.has(x)) titles.set(x, 'участник');
  }
  return titles;
}

/** Ссылки других объектов на этот (Ин-07, «Связанные записи»). */
function backLinks(objects: ObjectM[], key: string): { o: ObjectM; f: FieldM }[] {
  const out: { o: ObjectM; f: FieldM }[] = [];
  for (const o of objects) {
    if (o.deleted) continue;
    for (const f of liveFields(o)) if (linkTargets(f, objects).some((t) => t.key === key)) out.push({ o, f });
  }
  return out;
}

export function RecordDrawer({ objectKey, id, query, onClose, onChanged }: {
  objectKey: string; id: string | null; query: URLSearchParams; onClose: () => void; onChanged: () => void;
}) {
  const app = useApp();
  const o = app.object(objectKey) as ObjectM;
  const [rec, setRec] = useState<Rec | null>(null);
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const [refs, setRefs] = useState<Refs>({});
  const [problems, setProblems] = useState<Problem[]>([]);
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  // Вкладка — в адресе (06-ui-config.md, Ин-93): ссылкой можно поделиться, «назад» работает.
  const asked = query.get('tab');
  const tab: Tab = asked === 'related' || asked === 'history' ? asked : 'fields';
  const setTab = (t: Tab) => setQuery({ tab: t === 'fields' ? null : t });
  const [buttons, setButtons] = useState<Button[]>([]);
  const [gone, setGone] = useState<string | null>(null);
  const [theirs, setTheirs] = useState<Record<string, unknown>>({});
  const isNew = id === null;

  // Ответ о другой записи (успели открыть следующую) не показывается: иначе «Сохранить» ушло бы не туда.
  const current = useRef(id);
  current.current = id;
  const recRef = useRef<Rec | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const load = useCallback(async () => {
    if (!id) return;
    try {
      const r = await call<Rec>('GET', `/records/${id}`);
      if (current.current !== id) return;
      // После конфликта — какие из моих правок другой уже поменял: показать его значение у поля (Ин-07).
      const prev = recRef.current;
      if (prev && prev.id === r.id && prev.version !== r.version) {
        const t: Record<string, unknown> = {};
        for (const k of Object.keys(draftRef.current)) if (JSON.stringify(prev.values[k]) !== JSON.stringify(r.values[k])) t[k] = r.values[k];
        setTheirs(t);
      }
      recRef.current = r;
      setRec(r);
      setRefs((cur) => ({ ...cur, ...r.refs }));
      setConflict(false);
    } catch (e) {
      if (current.current !== id) return;
      setGone(e instanceof ApiError && (e.status === 404 || e.status === 403) ? 'Записи нет или она вам не видна' : errorText(e));
    }
  }, [id]);

  useEffect(() => {
    setRec(null); recRef.current = null; setDraft({}); setTheirs({}); setProblems([]); setGone(null);
    if (isNew) {
      // Новая запись (Ин-09): значения по умолчанию и подстановка из адреса (f.<поле>=…) — для «Добавить» в связанных.
      const d: Record<string, unknown> = {};
      for (const f of liveFields(o)) {
        const pre = query.get(`f.${f.id}`);
        if (pre !== null) d[f.id] = f.multiple ? [pre] : pre;
      }
      setDraft(d);
    } else void load();
    call<{ items: Button[] }>('GET', `/robots/buttons?object=${encodeURIComponent(o.key)}`).then((r) => setButtons(r.items), () => setButtons([]));
  }, [id, o.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Esc закрывает карточку.
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  const fields = useMemo(() => liveFields(o).filter((f) => {
    if (isNew) return o.access.createFields.includes(f.id) && f.type !== 'autonumber' && !f.maintainedBy;
    return rec ? !rec.hidden.includes(f.id) : false;
  }), [o, rec, isNew]);
  const dirty = Object.keys(draft).length > 0;
  const value = (f: FieldM) => (f.id in draft ? draft[f.id] : isNew ? f.defaultValue ?? null : rec?.values[f.id]);
  const readOnly = (f: FieldM) => !isNew && (!rec?.access.update || rec.access.readOnly.includes(f.id) || f.type === 'autonumber' || !!f.maintainedBy || rec.trash);
  const setValue = (f: FieldM, v: unknown) => {
    setDraft((d) => ({ ...d, [f.id]: v }));
    setProblems((p) => p.filter((x) => x.field !== f.id));
    setTheirs((t) => { if (!(f.id in t)) return t; const n = { ...t }; delete n[f.id]; return n; });
  };

  const handle = (e: unknown) => {
    if (e instanceof ApiError) {
      const ps = e.details.problems as Problem[] | undefined;
      if (ps?.length) { setProblems(ps); app.toast('Проверьте поля', true); return; }
      if (e.code === 'version_conflict') { setConflict(true); return; }
    }
    app.fail(e);
  };

  const save = async () => {
    setBusy(true);
    try {
      const values = Object.fromEntries(Object.entries(draft).filter(([k]) => o.fields.some((f) => f.id === k && f.type !== 'file')));
      if (isNew) {
        const r = await call<{ id: string }>('POST', `/objects/${o.key}/records`, { body: { values } });
        onChanged();
        // «Создавать» не даёт «читать» (П-10): созданная может быть не видна.
        try {
          await call('GET', `/records/${r.id}`);
          setQuery({ rec: r.id, ...Object.fromEntries(liveFields(o).map((f) => [`f.${f.id}`, null])) }, { replace: true });
        } catch {
          app.toast('Запись создана');
          onClose();
        }
        return;
      }
      if (!rec) return;
      await call('PATCH', `/records/${rec.id}`, { body: { values }, version: rec.version });
      // Набранное во время сохранения не теряется: убираются только отправленные и с тех пор не тронутые правки.
      setDraft((d) => Object.fromEntries(Object.entries(d).filter(([k, v]) => !(k in values) || JSON.stringify(v) !== JSON.stringify(values[k]))));
      setTheirs({});
      setProblems([]);
      onChanged();
      // «Сохранено» — когда карточка уже показывает сохранённую версию.
      await load();
      app.toast('Сохранено');
    } catch (e) {
      handle(e);
    } finally {
      setBusy(false);
    }
  };

  const toTrash = async () => {
    if (!rec || !(await app.confirm({ title: 'Переместить запись в корзину?', text: 'Её можно будет вернуть из корзины объекта.', ok: 'В корзину', danger: true }))) return;
    try { await call('DELETE', `/records/${rec.id}`); app.toast('В корзине'); onChanged(); onClose(); } catch (e) { app.fail(e); }
  };
  const restore = async () => {
    if (!rec) return;
    try { await call('POST', `/records/${rec.id}/restore`); app.toast('Возвращено'); onChanged(); await load(); } catch (e) { app.fail(e); }
  };
  const run = async (b: Button) => {
    if (!rec) return;
    if (dirty && !(await app.confirm({ title: `Запустить «${b.title}»?`, text: 'Есть несохранённые изменения. Робот увидит запись без них.', ok: 'Запустить' }))) return;
    try {
      // Ответ кнопки (Ро-43): done — выполнено; skipped — условие не выполнено; ошибка действия — ответом с кодом.
      const r = await call<{ state: 'done' | 'skipped'; reason: string | null }>('POST', `/robots/${b.id}/run`, { body: { record: rec.id } });
      if (r.state === 'skipped') app.toast(`«${b.title}»: условие не выполнено`, true);
      else app.toast(`«${b.title}» выполнен`);
      // Робот мог прислать уведомление — счётчик колокольчика сразу.
      app.refreshUnread();
      onChanged();
      await load();
    } catch (e) { app.fail(e); }
  };

  const capId = o.captionField;
  const capField = capId ? o.fields.find((f) => f.id === capId) : undefined;
  const auto = liveFields(o).find((f) => f.type === 'autonumber');
  const title = isNew ? 'Новая запись' : rec && capField && !rec.hidden.includes(capField.id) && !empty(rec.values[capField.id])
    ? String(capField.type === 'autonumber' ? `${capField.autonumberPrefix ?? ''}${String(rec.values[capField.id])}` : rec.values[capField.id])
    : rec ? `Запись ${rec.id.slice(0, 8)}` : 'Загрузка…';

  let body: ReactNode;
  if (gone) body = <div className="empty">{gone}</div>;
  else if (!isNew && !rec) body = <div className="empty">Загрузка…</div>;
  else if (tab === 'fields') {
    body = (
      <>
        {conflict && (
          <div className="note warn" role="alert">
            <span>Запись успели изменить. Введённое не потеряно — перечитайте запись и сохраните снова.</span>
            <button className="btn" onClick={() => void load()}>Перечитать</button>
          </div>
        )}
        {rec && Object.keys(theirs).length > 0 && <div className="note warn" role="status">Запись изменил <Who id={rec.updatedBy} />: поля, которые он поменял поверх ваших правок, отмечены.</div>}
        {rec?.trash && <div className="note warn">Запись в корзине. <button className="btn" onClick={() => void restore()}>Вернуть</button></div>}
        <div className="form">
          {fields.map((f) => {
            const err = problems.find((p) => p.field === f.id);
            const missing = rec?.missing.includes(f.id) && empty(value(f));
            const ro = readOnly(f);
            return (
              <div key={f.id} className="fld">
                <label className="lbl" htmlFor={`f-${f.id}`}>{f.title}{f.required && <span className="req" title="обязательное">*</span>}</label>
                {f.type === 'file'
                  ? <Files rec={rec} f={f} ro={ro || isNew} onDone={() => { onChanged(); void load(); }} />
                  : ro
                    ? <div className="ro">{empty(value(f)) ? <span className="muted">—</span> : <Show f={f} v={value(f)} refs={refs} />}</div>
                    : <Editor f={f} v={value(f)} set={(v) => setValue(f, v)} refs={refs} setRefs={(r) => setRefs((c) => ({ ...c, ...r }))} model={app.model} />}
                {f.description && <span className="small muted">{f.description}</span>}
                {missing && !err && <span className="hint">Требует заполнения</span>}
                {f.id in theirs && (
                  <span className="hint" role="alert">Другой уже изменил это поле на: <Show f={f} v={theirs[f.id]} refs={refs} link={false} />. Сохранение заменит его значение вашим.</span>
                )}
                {err && <span className="err" role="alert">{err.message}</span>}
              </div>
            );
          })}
          {isNew && !fields.length && <div className="note">Заполнить при создании вам нечего — запись создастся со значениями по умолчанию.</div>}
        </div>
        {problems.filter((p) => !fields.some((f) => f.id === p.field)).map((p, i) => <div key={i} className="note warn" role="alert">{p.message}</div>)}
        {rec && <Meta rec={rec} />}
      </>
    );
  } else if (tab === 'related' && rec) body = <Related rec={rec} o={o} />;
  else if (tab === 'history' && rec) body = <History rec={rec} o={o} onUndone={() => { onChanged(); void load(); }} />;

  const back = backLinks(app.model.objects, o.key);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={title}>
        <div className="dh">
          <h2>{title}</h2>
          <span className="muted small">{o.title}{rec && auto && !rec.hidden.includes(auto.id) ? ` · №${String(rec.values[auto.id] ?? '')}` : ''}</span>
          {rec && <a className="btn ghost icon" title="Открыть ссылкой" aria-label="Открыть ссылкой" {...linkProps(`/r/${rec.id}`)}><ExternalLink /></a>}
          <button className="btn ghost icon" aria-label="Закрыть" onClick={onClose}><X /></button>
        </div>
        {rec && (
          <div style={{ padding: '10px 20px 0', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="seg" role="tablist">
              <button role="tab" aria-selected={tab === 'fields'} className={tab === 'fields' ? 'on' : ''} onClick={() => setTab('fields')}>Поля</button>
              {back.length > 0 && <button role="tab" aria-selected={tab === 'related'} className={tab === 'related' ? 'on' : ''} onClick={() => setTab('related')}>Связанные</button>}
              <button role="tab" aria-selected={tab === 'history'} className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')}>История</button>
            </div>
            {!rec.trash && buttons.map((b) => (
              <button key={b.id} className="btn" disabled={b.paused} title={b.paused ? 'Приложение робота на паузе' : ''} onClick={() => void run(b)}><Zap />{b.title}</button>
            ))}
          </div>
        )}
        <div className="db">{rec && <RobotAsks record={rec.id} onAnswered={() => { onChanged(); void load(); }} />}{body}</div>
        {tab === 'fields' && !gone && (isNew || rec) && (
          <div className="df">
            {(isNew || (rec?.access.update && !rec.trash)) && <button className="btn pri" disabled={busy || (!dirty && !isNew)} onClick={() => void save()}><Save />{isNew ? 'Создать' : 'Сохранить'}</button>}
            {dirty && !isNew && <button className="btn ghost" onClick={() => { setDraft({}); setProblems([]); }}>Отменить правки</button>}
            <span className="sp" />
            {rec?.access.delete && !rec.trash && <button className="btn danger" onClick={() => void toTrash()}><Trash2 />В корзину</button>}
          </div>
        )}
      </aside>
    </>
  );
}

/** Подпись участника (А-28). */
function Who({ id }: { id: string }) {
  const [t, setT] = useState<string | undefined>(titles.get(id));
  useEffect(() => { void participantTitles([id]).then((m) => setT(m.get(id))); }, [id]);
  return <b>{t ?? '…'}</b>;
}

function Meta({ rec }: { rec: Rec }) {
  const [t, setT] = useState<Map<string, string>>(titles);
  useEffect(() => { void participantTitles([rec.createdBy, rec.updatedBy]).then((m) => setT(new Map(m))); }, [rec.createdBy, rec.updatedBy]);
  const at = fmtMoment;
  return (
    <dl className="kv small">
      <dt>Создано</dt><dd>{at(rec.createdAt)} · {t.get(rec.createdBy) ?? '…'}</dd>
      <dt>Изменено</dt><dd>{at(rec.updatedAt)} · {t.get(rec.updatedBy) ?? '…'}</dd>
    </dl>
  );
}

/** Файлы поля (А-21): прикрепить, скачать, открепить. */
function Files({ rec, f, ro, onDone }: { rec: Rec | null; f: FieldM; ro: boolean; onDone: () => void }) {
  const app = useApp();
  const list = ((rec?.values[f.id] as { id: string; name: string; size?: number }[] | undefined) ?? []);
  const [busy, setBusy] = useState(false);
  if (!rec) return <div className="ro muted">Файлы — после создания записи</div>;
  const attach = async (file: File) => {
    const form = new FormData();
    form.append('file', file, file.name);
    setBusy(true);
    try { await call('POST', `/records/${rec.id}/files/${f.id}`, { form }); app.toast('Файл прикреплён'); onDone(); } catch (e) { app.fail(e); } finally { setBusy(false); }
  };
  const detach = async (fileId: string) => {
    if (!(await app.confirm({ title: 'Открепить файл?', ok: 'Открепить', danger: true }))) return;
    try { await call('DELETE', `/records/${rec.id}/files/${f.id}/${fileId}`); onDone(); } catch (e) { app.fail(e); }
  };
  return (
    <div className="sec">
      {list.length === 0 && <span className="muted">Файлов нет</span>}
      {list.map((x) => (
        <span key={x.id} className="row-flex">
          <Paperclip size={15} /><button type="button" className="linkbtn" onClick={() => download(x.id, x.name).catch(app.fail)}>{x.name}</button>
          {!ro && <button className="btn ghost small" onClick={() => void detach(x.id)}>Открепить</button>}
        </span>
      ))}
      {!ro && (f.multiple || list.length === 0) && (
        <label className="btn" style={{ width: 'fit-content' }} aria-disabled={busy}>
          <Plus />Прикрепить
          <input id={`f-${f.id}`} type="file" hidden disabled={busy} onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) void attach(x); }} />
        </label>
      )}
    </div>
  );
}

/** Связанные записи (Ин-07): по каждой ссылке другого объекта на этот — список и «Добавить». */
function Related({ rec, o }: { rec: Rec; o: ObjectM }) {
  const app = useApp();
  const links = backLinks(app.model.objects, o.key);
  return <>{links.map(({ o: other, f }) => <RelatedSection key={`${other.key}.${f.id}`} rec={rec} other={other} f={f} />)}{!links.length && <div className="empty">Связей нет</div>}</>;
}

function RelatedSection({ rec, other, f }: { rec: Rec; other: ObjectM; f: FieldM }) {
  const [data, setData] = useState<ListOut | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const cap = other.captionField ? other.fields.find((x) => x.id === other.captionField) : undefined;
  const cols = [...(cap ? [cap] : []), ...liveFields(other).filter((x) => x.id !== cap?.id && x.id !== f.id && x.type !== 'richtext' && x.type !== 'file').slice(0, 2)];
  useEffect(() => {
    call<ListOut>('POST', `/objects/${other.key}/records/query`, { body: { where: [{ field: f.id, op: 'eq', value: rec.id }], limit: 20, fields: cols.map((x) => x.id) } })
      .then(setData, (e) => setErr(errorText(e)));
  }, [rec.id, rec.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const add = () => navigate(`/o/${other.key}?rec=new&f.${encodeURIComponent(f.id)}=${rec.id}`);
  return (
    <section className="sec">
      <h2>{other.title} · {f.title}</h2>
      {err && <div className="note">{err}</div>}
      {data && !data.items.length && <span className="muted small">Нет записей</span>}
      {data && data.items.length > 0 && (
        <div className="tbl">
          <table>
            <thead><tr>{cols.map((c) => <th key={c.id}>{c.title}</th>)}</tr></thead>
            <tbody>{data.items.map((r) => (
              <tr key={r.id} onClick={() => navigate(`/r/${r.id}`)}>{cols.map((c) => <td key={c.id}>{r.hidden.includes(c.id) ? <span className="muted">скрыто</span> : <Show f={c} v={r.values[c.id]} refs={data.refs} link={false} />}</td>)}</tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <div className="row-flex">
        {data?.next && <a className="small" {...linkProps(`/o/${other.key}`)}>Все записи</a>}
        {other.access.create && other.access.createFields.includes(f.id) && <button className="btn small" onClick={add}><Plus />Добавить</button>}
        
      </div>
    </section>
  );
}

const OPS: Record<string, string> = { create: 'Создание', update: 'Изменение', delete: 'В корзину', restore: 'Возврат', destroy: 'Удаление', attach: 'Файл прикреплён', detach: 'Файл откреплён' };
const VIA: Record<string, string> = { robot: 'робот', operation: 'операция приложения', import: 'импорт', token: 'API', screen: 'экран приложения', shell: 'интерфейс', http: 'HTTP приложения', hook: 'вебхук', schedule: 'расписание', undo: 'откат', recalc: 'пересчёт', install: 'установка', invite: 'приглашение', mcp: 'ИИ через MCP', proposal: 'предложение ИИ-помощника' };

/** История и откат (Ин-08). */
function History({ rec, o, onUndone }: { rec: Rec; o: ObjectM; onUndone: () => void }) {
  const app = useApp();
  const { fail } = app;
  const [items, setItems] = useState<Entry[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [who, setWho] = useState<Map<string, string>>(titles);
  const [robots, setRobots] = useState<Record<string, { items: { group: string; via: { kind?: string } | null; changes: number; undone: boolean }[]; hidden: number; deliveries: { notUndoable: boolean }[] }>>({});
  const load = useCallback(async (after: string | null) => {
    try {
      const r = await call<{ items: Entry[]; next: string | null }>('GET', `/records/${rec.id}/history?limit=30${after ? `&after=${encodeURIComponent(after)}` : ''}`);
      setItems((cur) => (after ? [...cur, ...r.items] : r.items));
      setNext(r.next);
      setWho(new Map(await participantTitles(r.items.flatMap((x) => [x.actor, ...(x.via?.by ? [x.via.by] : [])]))));
    } catch (e) { fail(e); }
  }, [rec.id, fail]);
  useEffect(() => { void load(null); }, [load, rec.version]);

  const undo = async (path: string) => {
    try { await call('POST', path); app.toast('Откачено'); onUndone(); } catch (e) { app.toast(errorText(e), true); }
  };
  const showRobots = async (group: string) => {
    try {
      const r = await call<(typeof robots)[string]>('GET', `/journal/groups/${group}/robots`);
      setRobots((m) => ({ ...m, [group]: r }));
    } catch (e) { app.fail(e); }
  };
  const fieldOf = (k: string) => o.fields.find((f) => f.id === k);
  if (!items.length) return <div className="empty">Изменений нет</div>;
  return (
    <div className="hist">
      {items.map((x) => {
        const rb = robots[x.group];
        return (
          <div key={x.id} className="it">
            <div className="row-flex">
              <b>{OPS[x.op] ?? x.op}</b>
              <span className="muted">{fmtMoment(x.at)} · {who.get(x.actor) ?? '…'}{x.via?.kind ? ` · ${viaText(x.via, who, VIA)}` : ''}</span>
              {x.undoOf && <span className="pill">откат</span>}
            </div>
            {Object.entries(x.changes ?? {}).map(([k, [a, b]]) => {
              const f = fieldOf(k);
              if (!f) return null;
              return <div key={k} className="ch">{f.title}: <Show f={f} v={a} refs={rec.refs} link={false} /> → <b><Show f={f} v={b} refs={rec.refs} link={false} /></b></div>;
            })}
            {!x.undoOf && (
              <div className="row-flex">
                <button className="btn ghost small" onClick={() => void undo(`/journal/${x.id}/undo`)}><Undo2 />Откатить изменение</button>
                <button className="btn ghost small" onClick={() => void undo(`/journal/groups/${x.group}/undo`)}>Откатить группу</button>
                {!rb && <button className="btn ghost small" onClick={() => void showRobots(x.group)}>Роботы группы</button>}
              </div>
            )}
            {rb && (rb.items.length || rb.hidden ? (
              <div className="note">
                <div>
                  <div>Группа вызвала роботов: {rb.items.length + rb.hidden}{rb.hidden ? ` (не видны вам: ${rb.hidden})` : ''}.</div>
                  <ul style={{ margin: '6px 0', paddingLeft: 18 }}>
                    {rb.items.map((g) => (
                      <li key={g.group}>{g.via?.kind ? (VIA[g.via.kind] ?? g.via.kind) : 'робот'}: изменений — {g.changes}{g.undone ? ' · уже откачено' : ''}</li>
                    ))}
                  </ul>
                  {rb.deliveries.length > 0 && <div>Вебхуков: {rb.deliveries.length}{rb.deliveries.some((d) => d.notUndoable) ? `, из них уже отправлялись и не откатываются: ${rb.deliveries.filter((d) => d.notUndoable).length}` : ' — ещё не отправлены, снимутся'}.</div>}
                  <button className="btn small" style={{ marginTop: 8 }} onClick={() => void undo(`/journal/groups/${x.group}/undo-with-robots`)}>Откатить вместе с роботами</button>
                </div>
              </div>
            ) : <span className="muted small">Роботы этой группой не вызывались</span>)}
          </div>
        );
      })}
      {next && <button className="btn" onClick={() => void load(next)}>Показать ещё</button>}
    </div>
  );
}

interface AskOut { id: string; robotTitle: string; text: string; options: string[]; deadline: string }

/** Вопросы роботов мне по записи («спросить человека», ядро — роботы v2): текст и кнопки вариантов. */
function RobotAsks({ record, onAnswered }: { record: string; onAnswered: () => void }) {
  const app = useApp();
  const [items, setItems] = useState<AskOut[]>([]);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => call<{ items: AskOut[] }>('GET', `/me/asks?record=${record}`).then((r) => setItems(r.items), () => setItems([])), [record]);
  useEffect(() => { void load(); }, [load]);
  const answer = async (id: string, a: string) => {
    setBusy(true);
    try { await call('POST', `/robots/asks/${id}/answer`, { body: { answer: a } }); app.toast(`Ответ «${a}» отправлен роботу`); await load(); setTimeout(onAnswered, 1500); } catch (e) { app.fail(e); } finally { setBusy(false); }
  };
  if (!items.length) return null;
  return (
    <>{items.map((q) => (
      <div key={q.id} className="y-alert y-alert--warning" role="alert" style={{ marginBottom: 12 }}><div className="y-alert__body">
        <div><b>Робот «{q.robotTitle}» спрашивает:</b> {q.text}</div>
        <div className="y-row" style={{ marginTop: 8, gap: 8, display: 'flex', flexWrap: 'wrap', alignItems: 'center' }}>
          {q.options.map((o, k) => <button key={o} type="button" className={`y-btn y-btn--sm${k === 0 ? ' y-btn--primary' : ''}`} disabled={busy} onClick={() => void answer(q.id, o)}>{o}</button>)}
          <span className="muted small">ответить до {fmtMoment(q.deadline)}</span>
        </div>
      </div></div>
    ))}</>
  );
}

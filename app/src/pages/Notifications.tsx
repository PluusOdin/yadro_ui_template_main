// Уведомления роботов (06-ui.md, Ин-10, Ро-27): свои, новые первыми; переход к записи, «Прочитано», «Прочитать все».
// Перенесено из интерфейса ядра; предложения ИИ-помощника открываются в /config_core — только с входом туда.
import { Check, CheckCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { call, type ListOut, type RecordOut } from '../api/client.ts';
import { linkProps, navigate } from '../router.ts';
import { Layout } from '../shell/Layout.tsx';
import { unreadWhere, useApp } from '../state.tsx';
import { fmtMoment } from '../time.ts';

export function Notifications() {
  const app = useApp();
  const [items, setItems] = useState<RecordOut[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [onlyUnread, setOnlyUnread] = useState(true);
  const [loaded, setLoaded] = useState(false);
  // Только свои (Ин-10): адресат — моя запись «Сотрудники»; администратор иначе видел бы и отмечал чужие.
  const mine = app.me.employee;
  const where = !mine ? [] : onlyUnread ? unreadWhere(mine) : [{ field: 'responsible', op: 'eq', value: mine }];
  const load = useCallback(async (after: string | null) => {
    if (!mine) { setItems([]); setNext(null); setLoaded(true); return; }
    try {
      const r = await call<ListOut>('POST', '/objects/notification/records/query', {
        body: { where, sort: [{ field: '$createdAt', dir: 'desc' }], limit: 50, ...(after ? { after } : {}), fields: ['text', 'object', 'record', 'read'] },
      });
      setItems((c) => (after ? [...c, ...r.items] : r.items));
      setNext(r.next);
      setLoaded(true);
    } catch (e) { app.fail(e); }
  }, [onlyUnread]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load(null); }, [load]);

  const toOps = (list: RecordOut[]) => list.filter((x) => x.values.read !== true && x.access.update).map((x) => ({ op: 'update', id: x.id, values: { read: true }, expectVersion: x.version }));
  const mark = async (list: RecordOut[]) => {
    const ops = toOps(list);
    if (!ops.length) return;
    try {
      await call('POST', '/batch', { body: { ops } });
      app.refreshUnread();
      void load(null);
    } catch (e) { app.fail(e); }
  };
  // «Прочитать все» — все мои непрочитанные, а не только загруженная страница: пакетами по 500 (предел Д-46).
  const markAll = async () => {
    if (!mine) return;
    try {
      for (let round = 0; round < 100; round++) {
        const r = await call<ListOut>('POST', '/objects/notification/records/query', { body: { where: unreadWhere(mine), limit: 500, fields: ['read'] } });
        const ops = toOps(r.items);
        if (!ops.length) break;
        await call('POST', '/batch', { body: { ops } });
        if (!r.next) break;
      }
      app.refreshUnread();
      void load(null);
    } catch (e) { app.fail(e); }
  };
  const actions = <button className="btn" onClick={() => void markAll()} disabled={!app.unread && !items.some((x) => x.values.read !== true)}><CheckCheck />Прочитать все</button>;
  return (
    <Layout crumbs={[{ title: 'Уведомления' }]} actions={actions}>
      <div className="seg" role="tablist" style={{ width: 'fit-content' }}>
        <button className={onlyUnread ? 'on' : ''} onClick={() => setOnlyUnread(true)}>Непрочитанные</button>
        <button className={onlyUnread ? '' : 'on'} onClick={() => setOnlyUnread(false)}>Все</button>
      </div>
      {loaded && !items.length && <div className="empty">{onlyUnread ? 'Непрочитанных нет' : 'Уведомлений нет'}</div>}
      <div className="hist">
        {items.map((x) => {
          const rec = typeof x.values.record === 'string' && /^[0-9a-f-]{36}$/i.test(x.values.record) ? x.values.record : null;
          return (
            <div key={x.id} className="it" style={x.values.read === true ? { opacity: 0.65 } : undefined}>
              <div className="row-flex">
                <span className="muted small">{fmtMoment(x.createdAt)}</span>
                <span className="sp" />
                {x.values.read !== true && x.access.update && <button className="btn ghost small" onClick={() => void mark([x])}><Check />Прочитано</button>}
              </div>
              <div style={{ whiteSpace: 'pre-wrap' }}>{String(x.values.text ?? '')}</div>
              {rec && x.values.object === 'proposal' && app.me.config && <a className="small" href={`/config_core/settings/proposals/${rec}`} onClick={(e) => { e.preventDefault(); void mark([x]).then(() => navigate(`/config_core/settings/proposals/${rec}`)); }}>Открыть предложение в настройке</a>}
              {rec && x.values.object !== 'proposal' && <a className="small" {...linkProps(`/r/${rec}`)} onClickCapture={() => void mark([x])}>Открыть запись</a>}
            </div>
          );
        })}
      </div>
      {next && <button className="btn" onClick={() => void load(next)}>Показать ещё</button>}
    </Layout>
  );
}

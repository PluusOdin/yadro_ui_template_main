// Главная (решение 4А, 02.12): непрочитанные уведомления, объекты группами с числом записей и экраны приложений.
// Скрытые из меню объекты здесь остаются: до любого объекта можно дойти с главной.
import { ArrowRight, Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { call, type ListOut, type RecordOut } from '../api/client.ts';
import { linkProps } from '../router.ts';
import { ScreenIcon } from '../shell/icons.tsx';
import { Layout } from '../shell/Layout.tsx';
import { menuGroups, objectIcon, screenPath, screensOf } from '../shell/menu.ts';
import { unreadWhere, useApp } from '../state.tsx';
import { fmtMoment } from '../time.ts';

function greeting(): string {
  const h = new Date().getHours();
  return h < 5 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер';
}

export function Home() {
  const app = useApp();
  const { me, model, apps } = app;
  const { groups, directories } = menuGroups(model.objects, apps);
  const [counts, setCounts] = useState<Record<string, number | null>>({});
  const [news, setNews] = useState<RecordOut[] | null>(null);
  const name = me.title.split(/\s+/)[0] ?? me.title;

  // Число записей у плиток — отдельными лёгкими запросами; нет прав — без числа.
  useEffect(() => {
    let stop = false;
    for (const o of [...groups.flatMap((g) => g.list), ...directories]) {
      call<{ count?: number }>('POST', `/objects/${encodeURIComponent(o.key)}/records/query`, { body: { count: true, limit: 1 } })
        .then((r) => { if (!stop) setCounts((c) => ({ ...c, [o.key]: r.count ?? null })); }, () => undefined);
    }
    return () => { stop = true; };
  }, [model.version]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadNews = () => {
    if (!me.employee) { setNews([]); return; }
    call<ListOut>('POST', '/objects/notification/records/query', { body: { where: unreadWhere(me.employee), sort: [{ field: '$createdAt', dir: 'desc' }], limit: 5, fields: ['text', 'object', 'record', 'read'] } })
      .then((r) => setNews(r.items), () => setNews([]));
  };
  useEffect(loadNews, [me.employee, app.unread]); // eslint-disable-line react-hooks/exhaustive-deps

  const read = async (x: RecordOut) => {
    try {
      await call('PATCH', `/records/${x.id}`, { body: { values: { read: true } }, version: x.version });
      app.refreshUnread();
      loadNews();
    } catch (e) { app.fail(e); }
  };

  const tile = (key: string, title: string, sub: string | null, icon: React.ReactNode, count?: number | null) => (
    <a key={key} className="tile" {...linkProps(`/o/${encodeURIComponent(key)}`)}>
      <span className="tile-h">{icon}<b>{title}</b>{count != null && <span className="muted small num">{count.toLocaleString('ru-RU')}</span>}</span>
      {sub && <span className="muted small clamp">{sub}</span>}
    </a>
  );
  const screens = apps.filter((a) => a.menu.length);

  return (
    <Layout crumbs={[{ title: 'Главная' }]}>
      <div className="hello">
        <h1>{greeting()}, {name}</h1>
        <p className="muted">Записи объектов и экраны приложений — с вашими правами.</p>
      </div>

      <section className="sec" aria-label="Новые уведомления">
        <div className="row-flex"><h2>Новые уведомления</h2><span className="sp" /><a className="small" {...linkProps('/notifications')}>Все уведомления <ArrowRight size={14} /></a></div>
        {news === null ? <div className="muted small">Загрузка…</div> : news.length === 0 ? <div className="box muted small">Новых уведомлений нет</div> : (
          <div className="tlist">
            {news.map((x) => {
              const rec = typeof x.values.record === 'string' && /^[0-9a-f-]{36}$/i.test(x.values.record) && x.values.object !== 'proposal' ? x.values.record : null;
              return (
                <div key={x.id} className="nrow">
                  <span className="dot-new" aria-hidden="true" />
                  <div className="nm">
                    <span className="clamp">{String(x.values.text ?? '')}</span>
                    <span className="muted small">{fmtMoment(x.createdAt)}{rec && <> · <a {...linkProps(`/r/${rec}`)} onClickCapture={() => void read(x)}>Открыть запись</a></>}</span>
                  </div>
                  {x.access.update && <button className="btn ghost small" onClick={() => void read(x)} aria-label="Прочитано" title="Прочитано"><Check /></button>}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {groups.map((g) => (
        <section key={g.key} className="sec" aria-label={`Объекты: ${g.title}`}>
          <h2>{g.title}</h2>
          <div className="tiles">{g.list.map((o) => { const I = objectIcon(o); return tile(o.key, o.title, o.description, <I />, counts[o.key]); })}</div>
        </section>
      ))}
      {directories.length > 0 && (
        <section className="sec" aria-label="Справочники">
          <h2>Справочники</h2>
          <div className="tiles">{directories.map((o) => { const I = objectIcon(o); return tile(o.key, o.title, o.description, <I />, counts[o.key]); })}</div>
        </section>
      )}
      {!groups.length && !directories.length && <div className="empty">Вам пока не виден ни один объект. Обратитесь к администратору.</div>}

      {screens.length > 0 && (
        <section className="sec" aria-label="Экраны приложений">
          <h2>Экраны приложений</h2>
          <div className="tiles">
            {screens.flatMap((a) => screensOf(a).map((m) => (
              <a key={`${a.code}:${m.path}`} className="tile" {...linkProps(screenPath(a.code, m))}>
                <span className="tile-h"><ScreenIcon app={a.code} icon={m.icon} /><b>{m.title}</b></span>
                <span className="muted small clamp">{m.description ?? a.title}</span>
              </a>
            )))}
          </div>
        </section>
      )}
    </Layout>
  );
}

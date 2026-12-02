// Запись по ссылке /r/<id> (Ин-03): узнаёт объект записи и открывает её карточку поверх списка объекта.
import { useEffect, useState } from 'react';
import { call, errorText } from '../api/client.ts';
import { navigate } from '../router.ts';
import { Layout } from '../shell/Layout.tsx';

export function RecordPage({ id }: { id: string }) {
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    call<{ object: string }>('GET', `/records/${id}`).then(
      (r) => navigate(`/o/${encodeURIComponent(r.object)}?rec=${id}`, { replace: true }),
      (e) => setErr(errorText(e)),
    );
  }, [id]);
  return <Layout crumbs={[{ title: 'Запись' }]}><div className="empty">{err ? 'Записи нет или она вам не видна' : 'Загрузка…'}</div></Layout>;
}

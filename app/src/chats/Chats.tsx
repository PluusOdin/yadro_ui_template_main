// Раздел «Чаты» (макет прототипа): список — в левом меню, переписка — в области содержимого, адрес /chats/<чат>.
// Рисует перенесённый код прототипа (legacy.ts) строками HTML; React держит только контейнеры и адрес.
import { useEffect, useLayoutEffect } from 'react';
import { navigate, useRoute } from '../router.ts';
import { Layout } from '../shell/Layout.tsx';
import { useApp } from '../state.tsx';
import { bindChats, chAfterPaint, chBy, chPaint, renderSide, S } from './legacy.ts';
import './chats.css';

const idOf = (path: string) => {
  const m = /^\/chats\/([a-z0-9_-]+)$/i.exec(path);
  return m ? (m[1] as string) : null;
};

/** Список чатов в левом меню (вкладка «Чаты»). */
export function ChatList({ onPick }: { onPick: () => void }) {
  const route = useRoute();
  useLayoutEffect(() => {
    S.chat = idOf(route.path);
    renderSide();
  }, [route.path]);
  return <div id="chside" className="chside" onClickCapture={(e) => { if ((e.target as HTMLElement).closest('[data-chat]')) onPick(); }} />;
}

/** Переписка: /chats — «Выберите чат», /chats/<id> — лента. */
export function ChatPage() {
  const app = useApp();
  const route = useRoute();
  const id = idOf(route.path);
  useEffect(() => {
    bindChats({ go: (x) => { void navigate(x ? `/chats/${x}` : '/chats'); }, toast: (t) => app.toast(t) });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    S.chat = id && chBy(id) ? id : null;
    chPaint(undefined);
    chAfterPaint(undefined);
    renderSide();
  }, [id]);
  const title = (id && chBy(id)?.name) || 'Чаты';
  return (
    <Layout crumbs={[{ title }]} fill bare>
      <div id="chview" className="chview" />
    </Layout>
  );
}

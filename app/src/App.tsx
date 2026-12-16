// Страницы шаблона по адресу (06-ui-shell.md, Ин-63): обязательные адреса /r/, /o/, /a/ и свои — «/» («Сотрудники»),
// /org/employees, /org/structure, /chats#<путь приложения чатов>.
// Незнакомый адрес — «нет такой страницы» с путём на главную.
import { Component, type ReactNode } from 'react';
import { AppScreen } from './apps/AppScreen.tsx';
import { ObjectPage } from './list/ObjectPage.tsx';
import { ChatPage } from './chats/Chats.tsx';
import { Employees, Structure } from './pages/Org.tsx';
import { RecordPage } from './record/RecordPage.tsx';
import { linkProps, useRoute } from './router.ts';
import { Layout } from './shell/Layout.tsx';

/** Граница ошибок страницы: ошибка не гасит весь шаблон — сообщение и путь на главную. */
class Guard extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(e: unknown) { return { error: e instanceof Error ? e.message : String(e) }; }
  render() {
    if (!this.state.error) return this.props.children;
    return <Missing title="Страница не открылась" text={this.state.error} />;
  }
}

function Missing({ title, text }: { title: string; text?: string }) {
  return (
    <Layout crumbs={[{ title }]}>
      <div className="box sec" role="alert">
        <b>{title}</b>
        {text && <span className="muted small">{text}</span>}
        <a {...linkProps('/')}>На главную</a>
      </div>
    </Layout>
  );
}

function Pages() {
  const { path, hash } = useRoute();
  // Главная — «Сотрудники», как в прототипе (первый раздел меню).
  // «/» и /org/employees — один экземпляр: переход между ними не грузит список заново (на телефоне «/» закрыта меню —
  // список грузится, когда страница станет видна).
  if (path === '/' || path === '/org/employees') return <Employees />;
  if (path === '/org/structure') return <Structure />;
  if (path === '/chats') return <ChatPage />;
  let m: RegExpMatchArray | null;
  if ((m = /^\/o\/([^/]+)$/.exec(path))) {
    let key: string;
    try { key = decodeURIComponent(m[1] as string); } catch { key = ''; }
    // Ключ — объект: при переходе к другому объекту состояние списка (вид, фильтры, выбор) начинается заново.
    return <ObjectPage key={key} objectKey={key} />;
  }
  if ((m = /^\/r\/([0-9a-f-]{36})$/i.exec(path))) return <RecordPage id={m[1] as string} />;
  if ((m = /^\/a\/([a-z][a-z0-9]{1,15})(?:\/(.*))?$/.exec(path))) {
    let file = '';
    try { file = decodeURIComponent(m[2] ?? ''); } catch { file = ''; }
    return <AppScreen key={`${m[1]}/${file}`} code={m[1] as string} file={file} hash={hash} />;
  }
  return <Missing title="Нет такой страницы" text={path} />;
}

export function App() {
  const { path } = useRoute();
  return <Guard key={path}><Pages /></Guard>;
}

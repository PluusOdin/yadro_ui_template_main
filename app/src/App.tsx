// Страницы шаблона по адресу (06-ui-shell.md, Ин-63): обязательные адреса /r/, /o/, /a/, главная «/»
// (автопереход к первому активному приложению или пустое состояние, если приложений нет) и /chats#<путь>.
import { LayoutGrid, MessageSquare, Puzzle } from 'lucide-react';
import { Component, useEffect, type MouseEvent, type ReactNode } from 'react';
import { AppScreen } from './apps/AppScreen.tsx';
import { ChatPage, chatsApp } from './chats/Chats.tsx';
import { ObjectPage } from './list/ObjectPage.tsx';
import { RecordPage } from './record/RecordPage.tsx';
import { linkProps, navigate, useRoute } from './router.ts';
import { Layout } from './shell/Layout.tsx';
import { screenPath, screensOf } from './shell/menu.ts';
import { useApp } from './state.tsx';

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
      <div className="y-empty m-empty-page" role="alert">
        <span className="y-empty__icon" aria-hidden="true"><LayoutGrid /></span>
        <div className="y-empty__title">{title}</div>
        {text && <p className="y-empty__text">{text}</p>}
        <a className="y-btn" {...linkProps('/')}>На главную</a>
      </div>
    </Layout>
  );
}

/** Главная «/»: если есть активное приложение с экранами — сразу открываем его первый экран; иначе — подсказка. */
function Home() {
  const { me, apps, appsLoaded } = useApp();
  const chats = chatsApp(apps);
  const withScreens = apps.filter((a) => a.status === 'active' && a.code !== 'main' && a.menu.length > 0 && a.code !== chats?.app.code);
  const firstEntry = withScreens.flatMap(a=>screensOf(a,apps).map(m=>[a,m] as const)).sort((x,y)=>(x[1].menuRank??Infinity)-(y[1].menuRank??Infinity))[0];
  const target = firstEntry?.[1] ? screenPath(firstEntry[0].code, firstEntry[1]) : null;
  const { path } = useRoute();

  useEffect(() => {
    if (!appsLoaded || !target) return;
    // На телефоне «/» показывает полноэкранное меню — не перекидываем, чтобы пользователь сам выбрал раздел. Прежние
    // адреса /org/… — на «/»: меню на весь экран открывается только там, иначе остался бы вечный индикатор загрузки.
    if (window.matchMedia('(max-width: 760px)').matches) {
      if (path !== '/') void navigate('/', { replace: true });
      return;
    }
    void navigate(target, { replace: true });
  }, [appsLoaded, target, path]);

  const openApps = (e: MouseEvent) => { e.preventDefault(); void navigate('/config_core/settings/apps'); };

  return (
    <Layout crumbs={[{ title: 'Главная' }]}>
      {!appsLoaded || target ? (
        <div className="center"><span className="y-spinner" role="status" aria-label="Загрузка" /></div>
      ) : (
        <div className="y-empty m-empty-page">
          <span className="y-empty__icon" aria-hidden="true"><Puzzle /></span>
          <div className="y-empty__title">Приложений пока нет</div>
          <p className="y-empty__text">
            {me.config
              ? 'Установите первое приложение в разделе «Настройки → Приложения», и его экраны появятся в меню слева.'
              : 'Когда администратор установит приложения, их разделы появятся в меню слева.'}
          </p>
          <div className="y-row">
            {me.config && <a className="y-btn y-btn--primary" href="/config_core/settings/apps" onClick={openApps}>Открыть приложения</a>}
            {chats && <a className="y-btn" {...linkProps('/chats')}><MessageSquare size={16} />Открыть чаты</a>}
          </div>
        </div>
      )}
    </Layout>
  );
}

function Pages() {
  const { path, hash } = useRoute();
  if (path === '/' || path === '/org' || path.startsWith('/org/')) return <Home />;
  if (path === '/chats') return <ChatPage />;
  let m: RegExpMatchArray | null;
  if ((m = /^\/o\/([^/]+)$/.exec(path))) {
    let key: string;
    try { key = decodeURIComponent(m[1] as string); } catch { key = ''; }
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

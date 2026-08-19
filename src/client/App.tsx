import { useEffect, useState } from 'react';
import IpaPage from './pages/IpaPage';
import ArticlesPage from './pages/ArticlesPage';
import ArticleReaderPage from './pages/ArticleReaderPage';
import PodcastsPage from './pages/PodcastsPage';
import PodcastReaderPage from './pages/PodcastReaderPage';
import VideosPage from './pages/VideosPage';
import VideoReaderPage from './pages/VideoReaderPage';
import SettingsPage from './pages/SettingsPage';
import NotesPage from './pages/NotesPage';
import ReviewPage from './pages/ReviewPage';
import DashboardPage from './pages/DashboardPage';
import { api } from './api';

function useHash(): string {
  const [hash, setHash] = useState(() => window.location.hash || '#/dashboard');
  useEffect(() => {
    const fn = () => setHash(window.location.hash || '#/dashboard');
    window.addEventListener('hashchange', fn);
    return () => window.removeEventListener('hashchange', fn);
  }, []);
  return hash.replace(/^#/, '');
}

export default function App() {
  const path = useHash();
  const [reviewCount, setReviewCount] = useState(0);

  // 启动时查询今日待复习词块数量（badge）
  useEffect(() => {
    api<{ count: number }>('/review/count')
      .then((r) => setReviewCount(r.count))
      .catch(() => {});
  }, []);

  const NAV = [
    { to: '/dashboard', label: '主页' },
    { to: '/ipa',       label: '音标' },
    { to: '/articles',  label: '文章' },
    { to: '/podcasts',  label: '播客' },
    { to: '/review',    label: '复习', badge: reviewCount },
    { to: '/notes',     label: '词块库' },
    { to: '/settings',  label: '设置' },
  ];

  let page: React.ReactNode;
  if      (path.startsWith('/articles/')) page = <ArticleReaderPage id={Number(path.split('/')[2])} />;
  else if (path.startsWith('/podcasts/')) page = <PodcastReaderPage id={Number(path.split('/')[2])} />;
  else if (path.startsWith('/videos/'))   page = <VideoReaderPage   id={Number(path.split('/')[2])} />;
  else if (path === '/articles')  page = <ArticlesPage />;
  else if (path === '/podcasts')  page = <PodcastsPage />;
  else if (path === '/videos')    page = <VideosPage />;
  else if (path === '/notes')     page = <NotesPage />;
  else if (path === '/settings')  page = <SettingsPage />;
  else if (path === '/review')    page = <ReviewPage />;
  else if (path === '/ipa')       page = <IpaPage />;
  else                            page = <DashboardPage />;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand" onClick={() => (window.location.hash = '/dashboard')}>
          地铁英语
        </div>
        <nav className="nav">
          {NAV.map((n) => (
            <a
              key={n.to}
              className={path === n.to || (n.to === '/dashboard' && path === '') ? 'nav-link active' : 'nav-link'}
              href={`#${n.to}`}
              style={{ position: 'relative' }}
            >
              {n.label}
              {n.badge && n.badge > 0 ? (
                <span className="nav-badge">{n.badge > 99 ? '99+' : n.badge}</span>
              ) : null}
            </a>
          ))}
        </nav>
      </header>
      <main className="content">{page}</main>
    </div>
  );
}

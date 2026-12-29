import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/be-vietnam-pro/800.css';
import './index.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { StrictMode, useEffect, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { client } from './lib/api';
import { useLocation } from './lib/router';
import { Actions } from './pages/actions';
import { Chats } from './pages/chats';
import { Comps } from './pages/comps';
import { Google } from './pages/google';
import { Patch } from './pages/patch';
import { Rivals } from './pages/rivals';
import { Status } from './pages/status';
import { Today } from './pages/today';
import { Videos } from './pages/videos';
import { Visitors } from './pages/visitors';
import { Body, Head, Link, PAGES, Shell } from './ui/shell';
import type { Views } from './lib/types';

const SCREENS: Record<keyof Views, ComponentType> = { today: Today, visitors: Visitors, actions: Actions, status: Status, comps: Comps, patch: Patch, rivals: Rivals, videos: Videos, google: Google, chats: Chats };

function Screen() {
  const { pathname } = useLocation();
  const page = PAGES.find((p) => p.path === pathname);
  useEffect(() => { document.title = `${page?.name ?? 'Không có trang này'} · Quản trị metatft.cc`; }, [page]);
  if (!page) return <><Head title="Không có trang này" answer="Địa chỉ này không dẫn tới đâu cả." /><Body><Link to="/" className="font-semibold text-gold">Về trang Hôm nay</Link></Body></>;
  const Page = SCREENS[page.view];
  return <Page key={page.path} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <MotionConfig reducedMotion="user">
        <Shell><Screen /></Shell>
      </MotionConfig>
    </QueryClientProvider>
  </StrictMode>
);

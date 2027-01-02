import { QueryClientProvider } from '@tanstack/react-query';
import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { PageLoading } from './components/page-loading';
import { queryClient } from './lib/query';
import { followSeo } from './lib/seo';
import { router } from './router';
import './styles/fonts';
import './styles/index.css';

// Thông báo tải sau (bundle chính < 300 kB, rules/frontend.md); trang gọi toast từ components/ui/toaster.
const Toaster = lazy(() => import('./components/ui/toaster').then((m) => ({ default: m.Toaster })));

followSeo(router);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={<PageLoading />}>
        <RouterProvider router={router} />
      </Suspense>
      <Suspense fallback={null}>
        <Toaster />
      </Suspense>
    </QueryClientProvider>
  </StrictMode>,
);

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Link, NavLink, Outlet, RouterProvider } from 'react-router';
import { DashboardPage } from './pages/DashboardPage';
import { NewProjectPage } from './pages/NewProjectPage';
import { ProjectPage } from './pages/ProjectPage';
import { ProjectsPage } from './pages/ProjectsPage';
import './styles.css';

function Layout() {
  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <span className="rounded-md bg-brand px-1.5 py-0.5 font-mono text-xs text-white">AIPCO</span>
            <span className="hidden text-sm sm:inline">AI Project Context Orchestrator</span>
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <NavLink to="/" end className={({ isActive }) => (isActive ? 'font-medium text-brand' : 'text-muted hover:text-ink')}>Dự án</NavLink>
            <NavLink to="/dashboard" className={({ isActive }) => (isActive ? 'font-medium text-brand' : 'text-muted hover:text-ink')}>Dashboard</NavLink>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8"><Outlet /></main>
    </div>
  );
}

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <ProjectsPage /> },
      { path: '/new', element: <NewProjectPage /> },
      { path: '/dashboard', element: <DashboardPage /> },
      { path: '/projects/:id', element: <ProjectPage /> },
      { path: '*', element: <p className="text-sm text-muted">Trang không tồn tại</p> },
    ],
  },
]);

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);

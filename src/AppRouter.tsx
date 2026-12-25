import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';

import { ScrollToTop } from './components/ScrollToTop';
import Index from './pages/Index';
import NotFound from './pages/NotFound';
import { UserPage } from './pages/UserPage';

const Edit = lazy(() => import('./pages/Edit'));

export function AppRouter() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Suspense fallback={<div className="ys-sky min-h-dvh" />}>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/edit" element={<Edit />} />
          <Route path="/:user" element={<UserPage />} />
          <Route path="/:user/:page" element={<UserPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
export default AppRouter;

import { lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';

const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })));
const WeaponsPage = lazy(() => import('./pages/WeaponsPage').then((m) => ({ default: m.WeaponsPage })));
const WeaponDetailPage = lazy(() => import('./pages/WeaponDetailPage').then((m) => ({ default: m.WeaponDetailPage })));
const BuildPage = lazy(() => import('./pages/BuildPage').then((m) => ({ default: m.BuildPage })));

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="weapons" element={<WeaponsPage />} />
        <Route path="detail" element={<WeaponDetailPage />} />
        <Route path="build" element={<BuildPage />} />
        <Route path="*" element={<HomePage />} />
      </Route>
    </Routes>
  );
}

import { lazy } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';

const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })));
const WeaponsPage = lazy(() => import('./pages/WeaponsPage').then((m) => ({ default: m.WeaponsPage })));
const WeaponDetailPage = lazy(() => import('./pages/WeaponDetailPage').then((m) => ({ default: m.WeaponDetailPage })));
const BuildPage = lazy(() => import('./pages/BuildPage').then((m) => ({ default: m.BuildPage })));
const RivenComparePage = lazy(() => import('./pages/RivenComparePage').then((m) => ({ default: m.RivenComparePage })));
const ModelInfoPage = lazy(() => import('./pages/ModelInfoPage').then((m) => ({ default: m.ModelInfoPage })));
const ChangelogPage = lazy(() => import('./pages/ChangelogPage').then((m) => ({ default: m.ChangelogPage })));

function LegacyRedirect({ to }: { to: string }) {
  const { search, hash } = useLocation();
  return <Navigate replace to={{ pathname: to, search, hash }} />;
}

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="weapons" element={<WeaponsPage />} />
        <Route path="detail" element={<WeaponDetailPage />} />
        <Route path="build" element={<BuildPage />} />
        <Route path="riven-compare" element={<RivenComparePage />} />
        <Route path="info" element={<ModelInfoPage />} />
        <Route path="changelog" element={<ChangelogPage />} />
        <Route path="weapons.html" element={<LegacyRedirect to="/weapons" />} />
        <Route path="detail.html" element={<LegacyRedirect to="/detail" />} />
        <Route path="build.html" element={<LegacyRedirect to="/build" />} />
        <Route path="index.html" element={<LegacyRedirect to="/" />} />
        <Route path="*" element={<HomePage />} />
      </Route>
    </Routes>
  );
}

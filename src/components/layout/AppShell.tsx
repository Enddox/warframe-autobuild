import { Component, Suspense, type ErrorInfo, type ReactNode } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Header } from './Header';
import { Footer } from './Footer';

export function PageFallback() {
  return (
    <div className="empty" role="status" aria-live="polite">
      <h2>Loading view…</h2>
      <p>The page is being prepared.</p>
    </div>
  );
}

interface BoundaryProps { children: ReactNode; }
interface BoundaryState { error: Error | null; }

export class PageBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null };
  static getDerivedStateFromError(error: Error): BoundaryState { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error('[page]', error, info); }
  render() {
    if (this.state.error) {
      return (
        <div className="empty" role="alert">
          <h2>This view could not be rendered</h2>
          <p>Reload the page to try again. If it keeps happening, check the browser console.</p>
          <button type="button" className="btn btn-sm" onClick={() => window.location.reload()}>Reload</button>
        </div>
      );
    }
    return this.props.children;
  }
}

export function AppShell() {
  const { pathname } = useLocation();
  return (
    <div className="app-shell flex min-h-screen flex-col">
      <a className="skip" href="#main">Skip to main content</a>
      <Header />
      <main id="main" tabIndex={-1}>
        <PageBoundary key={pathname}>
          <Suspense fallback={<PageFallback />}>
            <Outlet />
          </Suspense>
        </PageBoundary>
      </main>
      <Footer />
    </div>
  );
}

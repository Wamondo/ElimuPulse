
// Prevent stale cached chunk crashes after a new Firebase Hosting deployment
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', () => {
    const key = 'elimupulse_preload_reloaded';
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, '1');
      window.location.reload();
    }
  });
}

import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; errorDetail: string; stackDetail: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorDetail: '', stackDetail: '' };
  }
  static getDerivedStateFromError(error: unknown) {
    const detail =
      error instanceof Error
        ? `${error.name}: ${error.message}`
        : String(error || 'Unknown render error');
    const stack = error instanceof Error && error.stack ? error.stack : '';
    return { hasError: true, errorDetail: detail, stackDetail: stack };
  }
  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    console.error('RootErrorBoundary caught:', error, info?.componentStack);
    if (info?.componentStack) {
      this.setState((prev) => ({
        stackDetail: [prev.stackDetail, info.componentStack.trim()]
          .filter(Boolean)
          .join('\n\nComponent Stack:\n'),
      }));
    }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6 text-center">
          <div className="max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 mb-2">Session Reset Required</h2>
            <p className="text-xs text-slate-600 mb-2">
              Local browser state was cleared or interrupted. Reload to restore your workspace.
            </p>
            {this.state.errorDetail && (
              <pre className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5 mb-3 text-left whitespace-pre-wrap break-words">
                {this.state.errorDetail}
              </pre>
            )}
            {this.state.stackDetail && (
              <details className="mb-4 text-left">
                <summary className="text-[11px] font-medium text-slate-600 cursor-pointer">
                  Show stack trace
                </summary>
                <pre className="mt-1.5 max-h-40 overflow-auto text-[10px] text-slate-700 bg-slate-100 border border-slate-200 rounded-lg p-2 whitespace-pre-wrap break-words">
                  {this.state.stackDetail}
                </pre>
              </details>
            )}
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 cursor-pointer"
              >
                Reload ElimuPulse
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    localStorage.removeItem('elimupulse_staff_session');
                    localStorage.removeItem('academias_secure_v1_auth');
                    localStorage.removeItem('academias_secure_v1_user');
                    if ('serviceWorker' in navigator) {
                      const regs = await navigator.serviceWorker.getRegistrations();
                      await Promise.all(regs.map((r) => r.unregister()));
                    }
                  } catch { /* ignore */ }
                  window.location.reload();
                }}
                className="px-3.5 py-2 bg-slate-100 text-slate-800 border border-slate-300 text-xs font-semibold rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                Reset Login
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((regs) => {
    regs.forEach((r) => r.unregister());
  });
}

createRoot(document.getElementById('root')!).render(
  <RootErrorBoundary>
    <App />
  </RootErrorBoundary>
);

if ("serviceWorker" in navigator) {
  let refreshing = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!refreshing) {
      refreshing = true;
      window.location.reload();
    }
  });
}

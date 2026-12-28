import React, { useEffect, useState } from 'react';
import { Film, Compass, Download, Server } from 'lucide-react';
import LibraryView from './components/LibraryView.jsx';
import DiscoverView from './components/DiscoverView.jsx';
import DownloadsView from './components/DownloadsView.jsx';
import SystemView from './components/SystemView.jsx';
import VideoPlayerModal from './components/VideoPlayerModal.jsx';

const TABS = [
  { id: 'library', label: 'Biblioteca', icon: Film },
  { id: 'discover', label: 'Pedir', icon: Compass },
  { id: 'downloads', label: 'Downloads', icon: Download },
  { id: 'system', label: 'Sistema', icon: Server },
];

const THEME_META_COLOR = {
  neutral: '#111318',
  indigo: '#2D1269',
  cobalt: '#0D2F86',
  emerald: '#041C1C',
};

export default function App() {
  const [tab, setTab] = useState('library');
  const [theme, setTheme] = useState(() => localStorage.getItem('arr-stack-theme') || 'neutral');
  const [activeDownloads, setActiveDownloads] = useState(0);
  const [playing, setPlaying] = useState(null); // { item, jellyfinBaseUrl }
  const [toast, setToast] = useState(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('arr-stack-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', THEME_META_COLOR[theme] || '#111318');
  }, [theme]);

  const showToast = (message, kind = 'ok') => {
    setToast({ message, kind, id: Date.now() });
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      {/* Desktop / Mac Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-60 lg:flex-col lg:border-r lg:border-[var(--border)] lg:bg-[var(--sidebar)]">
        <div className="flex items-center gap-3 border-b border-[var(--border)] px-5 py-5">
          <img
            src="/icons/icon-192.png"
            alt="Arr Stack"
            className="h-10 w-10 rounded-xl border border-[var(--border-strong)] shadow-md"
          />
          <div className="min-w-0">
            <div className="font-display text-xl font-bold uppercase leading-none tracking-wider text-[var(--primary)]">
              Arr Stack
            </div>
            <div className="font-mono-tech mt-1 text-[10px] uppercase text-[var(--muted)]">
              Media Hub PWA
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5 p-3">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-[var(--primary)] text-[var(--primary-fg)] font-semibold shadow-sm'
                    : 'text-[var(--muted)] hover:bg-white/5 hover:text-[var(--text)]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <t.icon className="h-4 w-4" />
                  <span className="font-display uppercase tracking-wider">{t.label}</span>
                </span>
                {t.id === 'downloads' && activeDownloads > 0 && (
                  <span
                    className={`font-mono-tech rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      active
                        ? 'bg-[var(--primary-fg)] text-[var(--primary)]'
                        : 'bg-[var(--accent)] text-white'
                    }`}
                  >
                    {activeDownloads}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[var(--border)] px-5 py-3.5">
          <div className="font-mono-tech text-[11px] text-[var(--muted)]">
            Arr Stack · Unified PWA
          </div>
        </div>
      </aside>

      {/* Mobile / iPad Top Brand Bar */}
      <header className="pt-safe sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border)] bg-[var(--sidebar)]/90 px-4 py-3 backdrop-blur-md lg:hidden">
        <div className="flex items-center gap-2.5">
          <img
            src="/icons/icon-192.png"
            alt="Arr Stack"
            className="h-8 w-8 rounded-lg border border-[var(--border-strong)]"
          />
          <div>
            <span className="font-display text-xl font-bold uppercase tracking-wider text-[var(--primary)]">
              Arr Stack
            </span>
          </div>
        </div>

        {/* iPad inline tabs (>= md and < lg) */}
        <div className="hidden items-center gap-1 md:flex">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`font-display flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs uppercase tracking-wider transition ${
                  active
                    ? 'bg-[var(--primary)] text-[var(--primary-fg)] font-semibold'
                    : 'text-[var(--muted)] hover:bg-white/5 hover:text-[var(--text)]'
                }`}
              >
                <t.icon className="h-3.5 w-3.5" />
                {t.label}
                {t.id === 'downloads' && activeDownloads > 0 && (
                  <span className="font-mono-tech ml-0.5 rounded-full bg-[var(--accent)] px-1.5 text-[10px] text-white">
                    {activeDownloads}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-24 pt-5 sm:px-6 md:pb-8 lg:ml-60 lg:px-8 lg:py-7">
        {tab === 'library' && (
          <LibraryView
            onPlay={(item, jellyfinBaseUrl) => setPlaying({ item, jellyfinBaseUrl })}
            onToast={showToast}
          />
        )}
        {tab === 'discover' && <DiscoverView onToast={showToast} />}
        {tab === 'downloads' && (
          <DownloadsView onToast={showToast} onCountChange={setActiveDownloads} />
        )}
        {tab === 'system' && (
          <SystemView theme={theme} onThemeChange={setTheme} onToast={showToast} />
        )}
      </main>

      {/* iPhone Bottom Navigation Bar (< md) */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--sidebar)]/95 backdrop-blur-lg md:hidden">
        <div className="grid grid-cols-4 px-2 pt-1.5">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`relative flex flex-col items-center justify-center gap-1 rounded-lg py-1.5 transition ${
                  active ? 'text-[var(--primary)]' : 'text-[var(--muted)]'
                }`}
              >
                <div className="relative">
                  <t.icon className="h-5 w-5" />
                  {t.id === 'downloads' && activeDownloads > 0 && (
                    <span className="font-mono-tech absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[9px] font-bold text-white">
                      {activeDownloads}
                    </span>
                  )}
                </div>
                <span className="font-display text-[10px] font-medium uppercase tracking-wider">
                  {t.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Native iOS / iPadOS / macOS HLS Video Player Modal */}
      {playing && (
        <VideoPlayerModal
          item={playing.item}
          jellyfinBaseUrl={playing.jellyfinBaseUrl}
          onClose={() => setPlaying(null)}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 md:bottom-6">
          <div
            className={`font-mono-tech rounded-lg border px-4 py-2.5 text-xs font-medium shadow-xl backdrop-blur-md ${
              toast.kind === 'error'
                ? 'border-[var(--danger)] bg-black/90 text-[var(--danger)]'
                : 'border-[var(--primary)] bg-[var(--surface-elevated)]/95 text-[var(--primary)]'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
}

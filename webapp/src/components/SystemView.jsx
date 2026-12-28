import React, { useEffect, useState } from 'react';
import {
  Activity,
  HardDrive,
  ExternalLink,
  RefreshCw,
  Palette,
  CheckCircle2,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { apiGet, apiPost, formatBytes } from '../lib/api.js';

const THEMES = [
  {
    id: 'neutral',
    name: 'Neutral Dark',
    desc: 'Default clean dark slate palette',
    swatches: ['#0B0D12', '#3B82F6', '#F3F4F6'],
  },
  {
    id: 'indigo',
    name: 'Indigo',
    desc: 'Optional deep indigo + royal violet palette',
    swatches: ['#0B061E', '#7C3AED', '#EDE0FF'],
  },
  {
    id: 'cobalt',
    name: 'Cobalt',
    desc: 'Optional electric cobalt + warm cream palette',
    swatches: ['#061233', '#0053FD', '#FFE6CB'],
  },
  {
    id: 'emerald',
    name: 'Emerald',
    desc: 'Optional deep teal + emerald + cream palette',
    swatches: ['#041C1C', '#34D399', '#FFE6CB'],
  },
];

export default function SystemView({ theme, onThemeChange, onToast }) {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState('');

  const load = async () => {
    try {
      setLoading(true);
      const res = await apiGet('/api/health');
      setHealth(res);
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const runAction = async (endpoint, label) => {
    setBusyAction(endpoint);
    try {
      await apiPost(endpoint);
      onToast(label, 'ok');
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setBusyAction('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold uppercase tracking-wide text-[var(--primary)] sm:text-3xl">
            Sistema & Stack
          </h1>
          <p className="text-xs text-[var(--muted)]">
            Service health, storage usage, and optional color themes
          </p>
        </div>
        <button
          onClick={load}
          className="ui-btn-ghost flex h-9 w-9 items-center justify-center"
          title="Recarregar status"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Disks */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {[
          { label: 'Media Storage (MEDIA_ROOT)', disk: health?.disks?.external },
          { label: 'Host Root (/)', disk: health?.disks?.internal },
        ].map(({ label, disk }) => (
          <div key={label} className="ui-card p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <HardDrive className="h-4 w-4 text-[var(--primary)]" />
                <span>{label}</span>
              </div>
              {disk && (
                <span className="font-mono-tech text-xs text-[var(--primary)]">
                  {disk.usedPercent}%
                </span>
              )}
            </div>
            {disk ? (
              <>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-black/40">
                  <div
                    className="h-full bg-[var(--primary)]"
                    style={{ width: `${disk.usedPercent}%` }}
                  />
                </div>
                <div className="font-mono-tech mt-2 flex justify-between text-xs text-[var(--muted)]">
                  <span>Usado: {formatBytes(disk.usedBytes)}</span>
                  <span className="text-[var(--ok)]">Livre: {formatBytes(disk.availBytes)}</span>
                  <span>Total: {formatBytes(disk.totalBytes)}</span>
                </div>
              </>
            ) : (
              <div className="mt-2 text-xs text-[var(--muted)]">Carregando...</div>
            )}
          </div>
        ))}
      </div>

      {/* Quick Maintenance Actions */}
      <div className="ui-card p-4">
        <div className="font-display mb-3 flex items-center gap-2 text-xs uppercase tracking-widest text-[var(--muted)]">
          <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" /> Ações Rápidas
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            disabled={busyAction === '/api/actions/refresh-jellyfin'}
            onClick={() => runAction('/api/actions/refresh-jellyfin', 'Scan da biblioteca Jellyfin iniciado')}
            className="ui-btn-primary flex items-center gap-2 px-4 py-2 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busyAction === '/api/actions/refresh-jellyfin' ? 'animate-spin' : ''}`} />
            Escanear Jellyfin
          </button>
          <button
            disabled={busyAction === '/api/actions/refresh-imports'}
            onClick={() => runAction('/api/actions/refresh-imports', 'Verificação de imports Sonarr/Radarr disparada')}
            className="ui-btn-ghost flex items-center gap-2 px-4 py-2 text-xs font-medium"
          >
            <Activity className="h-3.5 w-3.5" />
            Forçar Imports (Sonarr + Radarr)
          </button>
        </div>
      </div>

      {/* 6 Services Grid */}
      <div className="space-y-2.5">
        <h2 className="font-display text-xs font-semibold uppercase tracking-widest text-[var(--muted)]">
          Services
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(health?.services || []).map((svc) => (
            <a
              key={svc.id}
              href={svc.external}
              target="_blank"
              rel="noreferrer"
              className="ui-card group flex items-center justify-between p-4 transition hover:border-[var(--border-strong)]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {svc.ok ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--ok)]" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0 text-[var(--danger)]" />
                  )}
                  <span className="font-display text-base font-semibold uppercase tracking-wide">
                    {svc.name}
                  </span>
                </div>
                <div className="font-mono-tech mt-1 text-[11px] text-[var(--muted)]">
                  {svc.role} · {svc.ok ? `${svc.latencyMs}ms` : 'offline'}
                </div>
              </div>
              <ExternalLink className="h-4 w-4 shrink-0 text-[var(--muted)] transition group-hover:text-[var(--primary)]" />
            </a>
          ))}
        </div>
      </div>

      {/* Optional Theme Picker */}
      <div className="space-y-2.5">
        <h2 className="font-display flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[var(--muted)]">
          <Palette className="h-3.5 w-3.5 text-[var(--primary)]" /> Optional Themes
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {THEMES.map((t) => {
            const active = theme === t.id;
            return (
              <button
                key={t.id}
                onClick={() => onThemeChange(t.id)}
                className={`ui-card p-4 text-left transition ${
                  active ? 'border-[var(--primary)] ring-1 ring-[var(--primary)]' : 'hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-semibold uppercase text-[var(--primary)]">
                    {t.name}
                  </span>
                  <div className="flex gap-1">
                    {t.swatches.map((hex) => (
                      <span
                        key={hex}
                        className="h-3.5 w-3.5 rounded-full border border-white/25"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-[var(--muted)]">{t.desc}</p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Play,
  Pause,
  ArrowUpToLine,
  Trash2,
  RefreshCw,
  HardDriveDownload,
} from 'lucide-react';
import { apiGet, apiPost, formatBytes, formatEta, formatSpeed } from '../lib/api.js';

function stateLabel(state) {
  const map = {
    downloading: { label: 'Baixando', cls: 'text-[var(--ok)]' },
    metaDL: { label: 'Metadados', cls: 'text-[var(--warn)]' },
    forcedDL: { label: 'Forçado', cls: 'text-[var(--ok)]' },
    queuedDL: { label: 'Na fila', cls: 'text-[var(--muted)]' },
    stalledDL: { label: 'Sem peers', cls: 'text-[var(--warn)]' },
    stoppedDL: { label: 'Pausado', cls: 'text-[var(--muted)]' },
    pausedDL: { label: 'Pausado', cls: 'text-[var(--muted)]' },
    uploading: { label: 'Semeando', cls: 'text-[var(--accent-bright)]' },
    stalledUP: { label: 'Concluído', cls: 'text-[var(--ok)]' },
    stoppedUP: { label: 'Concluído', cls: 'text-[var(--ok)]' },
    checkingDL: { label: 'Verificando', cls: 'text-[var(--warn)]' },
    checkingUP: { label: 'Verificando', cls: 'text-[var(--warn)]' },
  };
  return map[state] || { label: state, cls: 'text-[var(--muted)]' };
}

export default function DownloadsView({ onToast, onCountChange }) {
  const [data, setData] = useState(null);
  const [busyHash, setBusyHash] = useState('');

  const load = async () => {
    try {
      const res = await apiGet('/api/downloads');
      setData(res);
      const active = (res.torrents || []).filter((t) => t.progress < 1).length;
      onCountChange?.(active);
    } catch (err) {
      // silent on background poll
    }
  };

  useEffect(() => {
    load();
    const id = setInterval(load, 3000);
    return () => clearInterval(id);
  }, []);

  const act = async (action, hashes, label, deleteFiles = false) => {
    setBusyHash(typeof hashes === 'string' ? hashes : 'bulk');
    try {
      await apiPost('/api/downloads/action', { action, hashes, deleteFiles });
      onToast(label, 'ok');
      setTimeout(load, 400);
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setBusyHash('');
    }
  };

  const torrents = data?.torrents || [];
  const activeCount = torrents.filter((t) => t.progress < 1).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold uppercase tracking-wide text-[var(--primary)] sm:text-3xl">
            Downloads ao Vivo
          </h1>
          <p className="text-xs text-[var(--muted)]">
            qBittorrent em tempo real · atualização automática a cada 3s
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => act('start', 'all', 'Todos os torrents retomados')}
            className="ui-btn-ghost flex items-center gap-1.5 px-3 py-2 text-xs font-medium"
          >
            <Play className="h-3.5 w-3.5" />
            Retomar Todos
          </button>
          <button
            onClick={() => act('stop', 'all', 'Todos os torrents pausados')}
            className="ui-btn-ghost flex items-center gap-1.5 px-3 py-2 text-xs font-medium"
          >
            <Pause className="h-3.5 w-3.5" />
            Pausar Todos
          </button>
          <button
            onClick={load}
            className="ui-btn-ghost flex h-9 w-9 items-center justify-center"
            title="Atualizar agora"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Telemetry KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="ui-card p-3.5">
          <div className="font-display flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[var(--muted)]">
            <ArrowDown className="h-3.5 w-3.5 text-[var(--ok)]" /> Download
          </div>
          <div className="font-mono-tech mt-1 text-xl font-semibold text-[var(--primary)]">
            {formatSpeed(data?.transfer?.dlSpeed)}
          </div>
        </div>
        <div className="ui-card p-3.5">
          <div className="font-display flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[var(--muted)]">
            <ArrowUp className="h-3.5 w-3.5 text-[var(--accent-bright)]" /> Upload
          </div>
          <div className="font-mono-tech mt-1 text-xl font-semibold">
            {formatSpeed(data?.transfer?.upSpeed)}
          </div>
        </div>
        <div className="ui-card p-3.5">
          <div className="font-display text-[11px] uppercase tracking-wider text-[var(--muted)]">
            Em Andamento
          </div>
          <div className="font-mono-tech mt-1 text-xl font-semibold">
            {activeCount} <span className="text-xs text-[var(--muted)]">/ {torrents.length}</span>
          </div>
        </div>
        <div className="ui-card p-3.5">
          <div className="font-display text-[11px] uppercase tracking-wider text-[var(--muted)]">
            Fila Sonarr / Radarr
          </div>
          <div className="font-mono-tech mt-1 text-xl font-semibold">
            {data?.arrQueues?.sonarr ?? 0} <span className="text-xs text-[var(--muted)]">TV</span> ·{' '}
            {data?.arrQueues?.radarr ?? 0} <span className="text-xs text-[var(--muted)]">Filmes</span>
          </div>
        </div>
      </div>

      {/* Torrents List */}
      {torrents.length === 0 ? (
        <div className="ui-card flex flex-col items-center justify-center gap-2 p-10 text-center">
          <HardDriveDownload className="h-8 w-8 text-[var(--muted)]" />
          <div className="font-display text-lg uppercase text-[var(--primary)]">Fila vazia</div>
          <p className="text-xs text-[var(--muted)]">
            Nenhum torrent ativo no qBittorrent no momento.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {torrents.map((t) => {
            const pct = Math.min(100, Math.round((t.progress || 0) * 1000) / 10);
            const st = stateLabel(t.state);
            const isStopped = t.state.startsWith('stopped') || t.state.startsWith('paused');
            const isDone = t.progress >= 1;
            return (
              <div key={t.hash} className="ui-card p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {t.category && (
                        <span className="font-mono-tech rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--primary)]">
                          {t.category}
                        </span>
                      )}
                      <span className={`font-mono-tech text-xs font-medium ${st.cls}`}>
                        {st.label}
                      </span>
                      <span className="font-mono-tech text-xs text-[var(--muted)]">
                        {formatBytes(t.size)}
                      </span>
                    </div>
                    <h3 className="mt-1 break-words text-sm font-semibold leading-snug">{t.name}</h3>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex shrink-0 items-center gap-1.5">
                    {isStopped ? (
                      <button
                        disabled={busyHash === t.hash}
                        onClick={() => act('start', t.hash, 'Download retomado')}
                        className="ui-btn-ghost flex h-9 items-center gap-1 px-2.5 text-xs text-[var(--ok)]"
                        title="Retomar"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span className="sm:hidden">Retomar</span>
                      </button>
                    ) : (
                      <button
                        disabled={busyHash === t.hash}
                        onClick={() => act('stop', t.hash, 'Download pausado')}
                        className="ui-btn-ghost flex h-9 items-center gap-1 px-2.5 text-xs"
                        title="Pausar"
                      >
                        <Pause className="h-3.5 w-3.5" />
                        <span className="sm:hidden">Pausar</span>
                      </button>
                    )}

                    {!isDone && (
                      <button
                        disabled={busyHash === t.hash}
                        onClick={() => act('topPrio', t.hash, 'Movido para prioridade máxima')}
                        className="ui-btn-ghost flex h-9 items-center gap-1 px-2.5 text-xs text-[var(--primary)]"
                        title="Prioridade máxima"
                      >
                        <ArrowUpToLine className="h-3.5 w-3.5" />
                        <span className="sm:hidden">Priorizar</span>
                      </button>
                    )}

                    <button
                      disabled={busyHash === t.hash}
                      onClick={() => {
                        if (window.confirm(`Remover "${t.name}" do qBittorrent? (Os arquivos já importados no Jellyfin são mantidos)`)) {
                          act('delete', t.hash, 'Torrent removido', false);
                        }
                      }}
                      className="ui-btn-ghost flex h-9 w-9 items-center justify-center text-[var(--danger)]"
                      title="Remover torrent"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="mt-3">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-black/40">
                    <div
                      className={`h-full transition-all duration-500 ${
                        isDone ? 'bg-[var(--ok)]' : 'bg-[var(--primary)]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="font-mono-tech mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
                    <span>{pct.toFixed(1)}%</span>
                    <div className="flex items-center gap-3">
                      {!isDone && <span>↓ {formatSpeed(t.dlSpeed)}</span>}
                      {!isDone && <span>ETA {formatEta(t.eta)}</span>}
                      <span>Seeds: {t.seeds}</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

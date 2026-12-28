import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { X, ExternalLink, Maximize2, Loader2, Cast, Tv, Airplay } from 'lucide-react';
import { apiGet, apiPost, jfPoster } from '../lib/api.js';

export default function VideoPlayerModal({ item, jellyfinBaseUrl, onClose }) {
  const videoRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [castOpen, setCastOpen] = useState(false);
  const [castSessions, setCastSessions] = useState([]);
  const [castLoading, setCastLoading] = useState(false);
  const [castFeedback, setCastFeedback] = useState('');

  const hlsUrl = `/api/jellyfin/hls/${item.id}/master.m3u8`;
  const startSeconds = item.playbackPositionTicks
    ? Math.floor(item.playbackPositionTicks / 10000000)
    : 0;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let hls = null;
    setLoading(true);
    setError('');

    const onLoaded = () => {
      setLoading(false);
      if (startSeconds > 5 && startSeconds < (video.duration || Infinity) - 10) {
        try {
          video.currentTime = startSeconds;
        } catch {}
      }
      video.play().catch(() => {});
    };

    const onError = () => {
      setLoading(false);
      setError('Não foi possível iniciar o stream HLS. Tente abrir direto no Jellyfin.');
    };

    video.addEventListener('loadedmetadata', onLoaded);
    video.addEventListener('canplay', () => setLoading(false));
    video.addEventListener('error', onError);

    // Native HLS (iOS Safari / iPadOS AVPlayer / macOS Safari)
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = hlsUrl;
    } else if (Hls.isSupported()) {
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        maxBufferLength: 30,
      });
      hls.loadSource(hlsUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, onLoaded);
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) onError();
      });
    } else {
      setError('Seu navegador não suporta HLS.');
      setLoading(false);
    }

    // Sync playback progress back to Jellyfin every 10s
    const timer = setInterval(() => {
      if (video && !video.paused && video.currentTime > 2) {
        apiPost('/api/jellyfin/progress', {
          itemId: item.id,
          positionSeconds: video.currentTime,
          isPaused: false,
        }).catch(() => {});
      }
    }, 10000);

    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      clearInterval(timer);
      window.removeEventListener('keydown', onKey);
      if (video && video.currentTime > 2) {
        apiPost('/api/jellyfin/progress', {
          itemId: item.id,
          positionSeconds: video.currentTime,
          isPaused: true,
        }).catch(() => {});
      }
      if (hls) hls.destroy();
      video.removeAttribute('src');
      video.load();
    };
  }, [hlsUrl, item.id, onClose, startSeconds]);

  const enterNativeFullscreen = () => {
    const v = videoRef.current;
    if (!v) return;
    if (typeof v.webkitEnterFullscreen === 'function') {
      v.webkitEnterFullscreen();
    } else if (typeof v.requestFullscreen === 'function') {
      v.requestFullscreen().catch(() => {});
    }
  };

  const openCastMenu = async () => {
    setCastOpen((prev) => !prev);
    setCastFeedback('');
    setCastLoading(true);
    try {
      const res = await apiGet('/api/jellyfin/sessions');
      setCastSessions(res.sessions || []);
    } catch {
      setCastSessions([]);
    } finally {
      setCastLoading(false);
    }
  };

  const triggerAirPlay = () => {
    const v = videoRef.current;
    if (v && typeof v.webkitShowPlaybackTargetPicker === 'function') {
      v.webkitShowPlaybackTargetPicker();
      setCastOpen(false);
    } else {
      setCastFeedback('AirPlay disponível no Safari (iPhone, iPad e Mac).');
    }
  };

  const triggerBrowserCast = async () => {
    const v = videoRef.current;
    if (v && v.remote && typeof v.remote.prompt === 'function') {
      try {
        await v.remote.prompt();
        setCastOpen(false);
      } catch (err) {
        setCastFeedback('Nenhum Chromecast encontrado pelo navegador.');
      }
    } else {
      setCastFeedback('Chromecast direto requer Chrome/Edge ou app Jellyfin na TV.');
    }
  };

  const castToJellyfinDevice = async (sessionId, deviceName) => {
    try {
      const posTicks = videoRef.current ? Math.floor((videoRef.current.currentTime || 0) * 10000000) : 0;
      await apiPost('/api/jellyfin/cast', { sessionId, itemId: item.id, startPositionTicks: posTicks });
      videoRef.current?.pause();
      setCastFeedback(`Enviado para ${deviceName}!`);
      setTimeout(() => setCastOpen(false), 1200);
    } catch (err) {
      setCastFeedback(err.message || 'Erro ao enviar para a TV.');
    }
  };

  const subtitle =
    item.seriesName && item.seasonNumber != null
      ? `${item.seriesName} · T${String(item.seasonNumber).padStart(2, '0')}E${String(item.episodeNumber ?? 0).padStart(2, '0')}`
      : item.year || '';

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/95 backdrop-blur-md">
      {/* Top Bar */}
      <div className="pt-safe flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <div className="font-display truncate text-lg font-semibold uppercase text-[var(--primary)]">
            {item.name}
          </div>
          {subtitle && (
            <div className="font-mono-tech truncate text-xs text-[var(--muted)]">{subtitle}</div>
          )}
        </div>
        <div className="relative flex shrink-0 items-center gap-2">
          <button
            onClick={openCastMenu}
            className={`ui-btn-ghost flex items-center gap-1.5 px-3 py-2 text-xs font-medium ${
              castOpen ? 'border-[var(--primary)] text-[var(--primary)]' : ''
            }`}
            title="Transmitir (AirPlay / Chromecast / TV)"
          >
            <Cast className="h-4 w-4" />
            <span className="hidden sm:inline">Cast</span>
          </button>

          {castOpen && (
            <div className="ui-card-elevated absolute right-0 top-12 z-50 w-72 space-y-2 p-3 shadow-2xl">
              <div className="font-display text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">
                Transmitir para TV
              </div>

              <button
                onClick={triggerAirPlay}
                className="ui-btn-ghost flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs"
              >
                <Airplay className="h-4 w-4 text-[var(--primary)]" />
                <div>
                  <div className="font-medium">AirPlay (Apple TV / Smart TV)</div>
                  <div className="text-[10px] text-[var(--muted)]">Nativo iPhone, iPad e Mac Safari</div>
                </div>
              </button>

              <button
                onClick={triggerBrowserCast}
                className="ui-btn-ghost flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs"
              >
                <Cast className="h-4 w-4 text-[var(--accent-bright)]" />
                <div>
                  <div className="font-medium">Chromecast / TV (Navegador)</div>
                  <div className="text-[10px] text-[var(--muted)]">Remote Playback na rede local</div>
                </div>
              </button>

              <div className="border-t border-[var(--border)] pt-2">
                <div className="font-mono-tech mb-1.5 text-[10px] uppercase text-[var(--muted)]">
                  Dispositivos Jellyfin ativos
                </div>
                {castLoading ? (
                  <div className="flex items-center gap-2 py-1 text-xs text-[var(--muted)]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Procurando TVs...
                  </div>
                ) : castSessions.length === 0 ? (
                  <div className="text-[11px] text-[var(--muted)]">
                    Abra o app Jellyfin na TV/Google TV para aparecer aqui.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {castSessions.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => castToJellyfinDevice(s.id, s.deviceName)}
                        className="ui-btn-ghost flex w-full items-center gap-2 px-2.5 py-2 text-left text-xs"
                      >
                        <Tv className="h-4 w-4 shrink-0 text-[var(--ok)]" />
                        <div className="min-w-0">
                          <div className="truncate font-medium">{s.deviceName}</div>
                          <div className="truncate text-[10px] text-[var(--muted)]">{s.client}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {castFeedback && (
                <div className="font-mono-tech rounded bg-black/40 px-2.5 py-1.5 text-[11px] text-[var(--primary)]">
                  {castFeedback}
                </div>
              )}
            </div>
          )}

          <button
            onClick={enterNativeFullscreen}
            className="ui-btn-ghost flex items-center gap-1.5 px-3 py-2 text-xs font-medium"
            title="Tela cheia nativa (iOS / macOS)"
          >
            <Maximize2 className="h-4 w-4" />
            <span className="hidden sm:inline">Tela Cheia</span>
          </button>
          {jellyfinBaseUrl && (
            <a
              href={`${jellyfinBaseUrl}/web/index.html#!/details?id=${item.id}`}
              target="_blank"
              rel="noreferrer"
              className="ui-btn-ghost flex items-center gap-1.5 px-3 py-2 text-xs font-medium"
            >
              <ExternalLink className="h-4 w-4" />
              <span className="hidden sm:inline">Jellyfin</span>
            </a>
          )}
          <button
            onClick={onClose}
            className="ui-btn-ghost flex h-9 w-9 items-center justify-center"
            aria-label="Fechar player"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Native Video Stage */}
      <div className="relative flex flex-1 items-center justify-center p-2 sm:p-6">
        {loading && !error && (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/40">
            <Loader2 className="h-9 w-9 animate-spin text-[var(--primary)]" />
            <span className="font-mono-tech text-xs text-[var(--primary)]">
              Preparando stream HLS nativo...
            </span>
          </div>
        )}
        {error ? (
          <div className="ui-card max-w-md p-6 text-center">
            <p className="text-sm text-[var(--danger)]">{error}</p>
            {jellyfinBaseUrl && (
              <a
                href={`${jellyfinBaseUrl}/web/index.html#!/details?id=${item.id}`}
                target="_blank"
                rel="noreferrer"
                className="ui-btn-primary mt-4 inline-flex items-center gap-2 px-4 py-2.5 text-sm"
              >
                <ExternalLink className="h-4 w-4" />
                Abrir no Jellyfin
              </a>
            )}
          </div>
        ) : (
          <video
            ref={videoRef}
            controls
            playsInline
            autoPlay
            poster={item.hasBackdrop ? jfPoster(item.id, 'Backdrop', 1280) : undefined}
            x-webkit-airplay="allow"
            className="max-h-full w-full max-w-6xl rounded-lg bg-black shadow-2xl"
          />
        )}
      </div>
    </div>
  );
}

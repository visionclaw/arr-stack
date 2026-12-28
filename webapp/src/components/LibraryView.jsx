import React, { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Search,
  Film,
  Tv,
  Star,
  Clock,
  CheckCircle2,
  ExternalLink,
  X,
  RefreshCw,
  Loader2,
  Heart,
} from 'lucide-react';
import { apiGet, apiPost, jfPoster } from '../lib/api.js';

export default function LibraryView({ onPlay, onToast }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // all | Movie | Series
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeSeason, setActiveSeason] = useState(null);

  const load = async () => {
    try {
      setLoading(true);
      const res = await apiGet('/api/library');
      setData(res);
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openDetail = async (item) => {
    setSelectedId(item.id);
    setDetail(null);
    setDetailLoading(true);
    try {
      const res = await apiGet(`/api/library/item/${item.id}`);
      setDetail(res);
      if (res.seasons?.length) {
        setActiveSeason(res.seasons[0].seasonNumber);
      } else {
        setActiveSeason(null);
      }
    } catch (err) {
      onToast(err.message, 'error');
      setSelectedId(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const toggleFavorite = async (item, e) => {
    e?.stopPropagation();
    const next = !item.isFavorite;
    try {
      await apiPost('/api/jellyfin/favorite', { itemId: item.id, favorite: next });
      onToast(next ? 'Adicionado aos Favoritos do Jellyfin' : 'Removido dos Favoritos', 'ok');
      setDetail((prev) =>
        prev && prev.item.id === item.id
          ? { ...prev, item: { ...prev.item, isFavorite: next } }
          : prev
      );
      load();
    } catch (err) {
      onToast(err.message, 'error');
    }
  };

  const filteredItems = useMemo(() => {
    if (!data?.items) return [];
    const base = filter === 'favorites' ? data.favorites || [] : data.items;
    return base.filter((item) => {
      if (filter !== 'all' && filter !== 'favorites' && item.type !== filter) return false;
      if (query.trim() && !item.name.toLowerCase().includes(query.trim().toLowerCase())) return false;
      return true;
    });
  }, [data, filter, query]);

  const currentSeasonObj = detail?.seasons?.find((s) => s.seasonNumber === activeSeason);

  return (
    <div className="space-y-6">
      {/* Header + Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold uppercase tracking-wide text-[var(--primary)] sm:text-3xl">
            Biblioteca
          </h1>
          <p className="text-xs text-[var(--muted)]">
            Assista direto com o player nativo iOS/iPadOS/macOS via Jellyfin HLS
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrar biblioteca..."
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm text-[var(--text)] placeholder-[var(--muted)] outline-none focus:border-[var(--primary)]"
            />
          </div>
          <button
            onClick={load}
            className="ui-btn-ghost flex h-9 w-9 shrink-0 items-center justify-center"
            title="Recarregar biblioteca"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Continue Watching */}
      {data?.resume?.length > 0 && !query && (
        <section className="space-y-3">
          <h2 className="font-display text-sm font-semibold uppercase tracking-widest text-[var(--muted)]">
            Continuar Assistindo
          </h2>
          <div className="no-scrollbar flex gap-3 overflow-x-auto pb-2">
            {data.resume.map((item) => (
              <button
                key={item.id}
                onClick={() => onPlay(item, data.jellyfinExternalUrl)}
                className="ui-card group relative w-64 shrink-0 overflow-hidden text-left transition hover:border-[var(--border-strong)] sm:w-72"
              >
                <div className="relative aspect-video w-full bg-black/40">
                  <img
                    src={jfPoster(item.seriesId || item.id, item.hasBackdrop ? 'Backdrop' : 'Primary', 600)}
                    alt={item.name}
                    loading="lazy"
                    className="h-full w-full object-cover opacity-90 transition group-hover:scale-105"
                  />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-90 transition group-hover:bg-black/45">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--primary)] text-[var(--primary-fg)] shadow-lg">
                      <Play className="ml-0.5 h-5 w-5 fill-current" />
                    </span>
                  </div>
                  {item.playedPercentage > 0 && (
                    <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/60">
                      <div
                        className="h-full bg-[var(--primary)]"
                        style={{ width: `${Math.min(100, item.playedPercentage)}%` }}
                      />
                    </div>
                  )}
                </div>
                <div className="p-3">
                  <div className="truncate text-sm font-semibold">{item.seriesName || item.name}</div>
                  <div className="font-mono-tech mt-0.5 truncate text-xs text-[var(--muted)]">
                    {item.seriesName
                      ? `T${String(item.seasonNumber ?? 0).padStart(2, '0')}E${String(item.episodeNumber ?? 0).padStart(2, '0')} · ${item.name}`
                      : `${item.playedPercentage}% assistido`}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'all', label: 'Tudo' },
          { id: 'favorites', label: `Favoritos${data?.favorites?.length ? ` (${data.favorites.length})` : ''}`, icon: Heart },
          { id: 'Movie', label: 'Filmes', icon: Film },
          { id: 'Series', label: 'Séries', icon: Tv },
        ].map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`font-display flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium uppercase tracking-wider transition ${
                active
                  ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                  : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              {f.icon && <f.icon className="h-3.5 w-3.5" />}
              {f.label}
            </button>
          );
        })}
        <span className="font-mono-tech ml-auto text-xs text-[var(--muted)]">
          {filteredItems.length} {filteredItems.length === 1 ? 'item' : 'itens'}
        </span>
      </div>

      {/* Poster Grid */}
      {loading && !data ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="ui-card aspect-[2/3] animate-pulse opacity-60" />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="ui-card flex flex-col items-center justify-center gap-2 p-10 text-center">
          <Film className="h-8 w-8 text-[var(--muted)]" />
          <div className="font-display text-lg uppercase text-[var(--primary)]">
            Nenhum item encontrado
          </div>
          <p className="max-w-sm text-xs text-[var(--muted)]">
            Use a aba <strong>Pedir</strong> para adicionar filmes e séries. Assim que terminarem de baixar, aparecem aqui automaticamente.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {filteredItems.map((item) => (
            <button
              key={item.id}
              onClick={() => openDetail(item)}
              className="ui-card group flex flex-col overflow-hidden text-left transition hover:-translate-y-0.5 hover:border-[var(--border-strong)]"
            >
              <div className="relative aspect-[2/3] w-full overflow-hidden bg-black/30">
                {item.hasPrimary ? (
                  <img
                    src={jfPoster(item.id, 'Primary', 400)}
                    alt={item.name}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-[var(--muted)]">
                    {item.type === 'Series' ? <Tv className="h-10 w-10" /> : <Film className="h-10 w-10" />}
                  </div>
                )}
                <span className="font-mono-tech absolute left-2 top-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] uppercase text-[var(--primary)] backdrop-blur-sm">
                  {item.type === 'Series' ? 'Série' : 'Filme'}
                </span>
                {item.unplayedCount > 0 && item.type === 'Series' && (
                  <span className="font-mono-tech absolute right-2 top-2 rounded bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {item.unplayedCount}
                  </span>
                )}
                {item.isFavorite && (
                  <span className="absolute bottom-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-pink-400 backdrop-blur-sm">
                    <Heart className="h-3.5 w-3.5 fill-current" />
                  </span>
                )}
                {item.rating && (
                  <span className="font-mono-tech absolute bottom-2 left-2 flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] text-[var(--warn)] backdrop-blur-sm">
                    <Star className="h-3 w-3 fill-current" />
                    {item.rating}
                  </span>
                )}
              </div>
              <div className="p-2.5">
                <div className="line-clamp-1 text-sm font-semibold">{item.name}</div>
                <div className="font-mono-tech mt-0.5 text-[11px] text-[var(--muted)]">
                  {item.year || '—'}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Detail Modal / Bottom Sheet */}
      {selectedId && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setSelectedId(null)}
        >
          <div
            className="ui-card-elevated pb-safe max-h-[90dvh] w-full max-w-3xl overflow-y-auto rounded-t-2xl sm:rounded-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {detailLoading || !detail ? (
              <div className="flex h-64 items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-[var(--primary)]" />
              </div>
            ) : (
              <>
                {/* Backdrop Hero */}
                <div className="relative h-48 w-full overflow-hidden bg-black/50 sm:h-60">
                  {(detail.item.hasBackdrop || detail.item.hasPrimary) && (
                    <img
                      src={jfPoster(detail.item.id, detail.item.hasBackdrop ? 'Backdrop' : 'Primary', 1200)}
                      alt={detail.item.name}
                      className="h-full w-full object-cover opacity-55"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[var(--surface-elevated)] via-[var(--surface-elevated)]/40 to-transparent" />
                  <button
                    onClick={() => setSelectedId(null)}
                    className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm"
                  >
                    <X className="h-5 w-5" />
                  </button>
                  <div className="absolute bottom-4 left-4 right-4">
                    <h2 className="font-display text-2xl font-bold uppercase text-[var(--primary)] sm:text-3xl">
                      {detail.item.name}
                    </h2>
                    <div className="font-mono-tech mt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--muted)]">
                      {detail.item.year && <span>{detail.item.year}</span>}
                      {detail.item.rating && (
                        <span className="flex items-center gap-1 text-[var(--warn)]">
                          <Star className="h-3.5 w-3.5 fill-current" />
                          {detail.item.rating}
                        </span>
                      )}
                      {detail.item.runtimeMinutes && (
                        <span className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {detail.item.runtimeMinutes} min
                        </span>
                      )}
                      {detail.item.genres?.slice(0, 3).map((g) => (
                        <span key={g} className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[10px]">
                          {g}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Body */}
                <div className="space-y-5 p-4 sm:p-6">
                  {detail.item.overview && (
                    <p className="text-sm leading-relaxed text-[var(--text)]/90">
                      {detail.item.overview}
                    </p>
                  )}

                  {/* Favorite + Movie Play Actions */}
                  <div className="flex flex-wrap gap-2.5">
                    {detail.item.type === 'Movie' && (
                      <button
                        onClick={() => {
                          setSelectedId(null);
                          onPlay(detail.item, data?.jellyfinExternalUrl);
                        }}
                        className="ui-btn-primary flex items-center gap-2 px-5 py-2.5 text-sm"
                      >
                        <Play className="h-4 w-4 fill-current" />
                        Assistir Agora
                      </button>
                    )}
                    <button
                      onClick={(e) => toggleFavorite(detail.item, e)}
                      className={`ui-btn-ghost flex items-center gap-2 px-4 py-2.5 text-sm ${
                        detail.item.isFavorite ? 'border-pink-400/60 text-pink-300' : ''
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${detail.item.isFavorite ? 'fill-current' : ''}`} />
                      {detail.item.isFavorite ? 'Favorito' : 'Favoritar'}
                    </button>
                    <a
                      href={detail.jellyfinExternalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="ui-btn-ghost flex items-center gap-2 px-4 py-2.5 text-sm"
                    >
                      <ExternalLink className="h-4 w-4" />
                      Abrir no Jellyfin
                    </a>
                  </div>

                  {/* Series Seasons & Episodes */}
                  {detail.seasons?.length > 0 && (
                    <div className="space-y-3">
                      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
                        {detail.seasons.map((s) => (
                          <button
                            key={s.seasonNumber}
                            onClick={() => setActiveSeason(s.seasonNumber)}
                            className={`font-display shrink-0 rounded-lg px-3.5 py-1.5 text-xs uppercase tracking-wider ${
                              activeSeason === s.seasonNumber
                                ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                                : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]'
                            }`}
                          >
                            Temporada {s.seasonNumber}
                          </button>
                        ))}
                      </div>

                      <div className="space-y-2">
                        {currentSeasonObj?.episodes.map((ep) => (
                          <button
                            key={ep.id}
                            onClick={() => {
                              setSelectedId(null);
                              onPlay(ep, data?.jellyfinExternalUrl);
                            }}
                            className="ui-card group flex w-full items-center gap-3 p-2.5 text-left transition hover:border-[var(--border-strong)]"
                          >
                            <div className="relative flex h-14 w-24 shrink-0 items-center justify-center overflow-hidden rounded bg-black/50">
                              {ep.hasPrimary && (
                                <img
                                  src={jfPoster(ep.id, 'Primary', 300)}
                                  alt={ep.name}
                                  loading="lazy"
                                  className="h-full w-full object-cover opacity-80"
                                />
                              )}
                              <span className="absolute flex h-8 w-8 items-center justify-center rounded-full bg-[var(--primary)]/90 text-[var(--primary-fg)]">
                                <Play className="ml-0.5 h-4 w-4 fill-current" />
                              </span>
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-mono-tech text-xs text-[var(--primary)]">
                                  E{String(ep.episodeNumber ?? 0).padStart(2, '0')}
                                </span>
                                <span className="truncate text-sm font-medium">{ep.name}</span>
                                {ep.played && (
                                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--ok)]" />
                                )}
                              </div>
                              {ep.overview && (
                                <p className="mt-0.5 line-clamp-1 text-xs text-[var(--muted)]">
                                  {ep.overview}
                                </p>
                              )}
                            </div>
                            {ep.runtimeMinutes && (
                              <span className="font-mono-tech shrink-0 text-[11px] text-[var(--muted)]">
                                {ep.runtimeMinutes}m
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

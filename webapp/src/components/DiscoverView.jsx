import React, { useEffect, useState } from 'react';
import {
  Search,
  Star,
  Plus,
  Check,
  Clock,
  Film,
  Tv,
  X,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { apiGet, apiPost, tmdbPoster } from '../lib/api.js';

const QUALITY_PROFILES = [
  { id: 6, label: 'HD 720p/1080p (Recomendado)' },
  { id: 4, label: 'HD 1080p Apenas' },
  { id: 5, label: 'Ultra-HD 4K' },
];

function statusBadge(mediaInfo) {
  if (!mediaInfo) return null;
  // Seerr status: 2=PENDING, 3=PROCESSING, 4=PARTIALLY_AVAILABLE, 5=AVAILABLE
  if (mediaInfo.status === 5) return { text: 'Disponível', cls: 'bg-[var(--ok)]/90 text-black' };
  if (mediaInfo.status === 4) return { text: 'Parcial', cls: 'bg-[var(--warn)]/90 text-black' };
  if (mediaInfo.status === 2 || mediaInfo.status === 3)
    return { text: 'Solicitado', cls: 'bg-[var(--accent)] text-white' };
  return null;
}

export default function DiscoverView({ onToast }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [section, setSection] = useState('trending'); // trending | movies | tv
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [searching, setSearching] = useState(false);

  // Request Modal state
  const [modalItem, setModalItem] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedSeasons, setSelectedSeasons] = useState([]);
  const [profileId, setProfileId] = useState(6);
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const res = await apiGet('/api/discover');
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

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await apiGet(`/api/discover/search?q=${encodeURIComponent(q)}`);
        setSearchResults(res.results || []);
      } catch (err) {
        onToast(err.message, 'error');
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [query]);

  const openRequestModal = async (item) => {
    const mediaType = item.mediaType || (item.firstAirDate ? 'tv' : 'movie');
    setModalItem({ ...item, mediaType });
    setDetail(null);
    setProfileId(6);
    setSelectedSeasons([]);
    setDetailLoading(true);
    try {
      const res = await apiGet(`/api/discover/details/${mediaType}/${item.id}`);
      setDetail(res);
      if (mediaType === 'tv' && res.seasons) {
        const valid = res.seasons.filter((s) => s.seasonNumber > 0).map((s) => s.seasonNumber);
        setSelectedSeasons(valid);
      }
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const toggleSeason = (num) => {
    setSelectedSeasons((prev) =>
      prev.includes(num) ? prev.filter((x) => x !== num) : [...prev, num].sort((a, b) => a - b)
    );
  };

  const submitRequest = async () => {
    if (!modalItem) return;
    if (modalItem.mediaType === 'tv' && selectedSeasons.length === 0) {
      onToast('Selecione pelo menos 1 temporada', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apiPost('/api/discover/request', {
        mediaType: modalItem.mediaType,
        mediaId: modalItem.id,
        seasons: modalItem.mediaType === 'tv' ? selectedSeasons : undefined,
        profileId,
      });
      onToast(`Pedido enviado: ${modalItem.title || modalItem.name}`, 'ok');
      setModalItem(null);
      load();
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const list = searchResults !== null ? searchResults : data?.[section] || [];

  return (
    <div className="space-y-6">
      {/* Header + Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold uppercase tracking-wide text-[var(--primary)] sm:text-3xl">
            Descobrir & Pedir
          </h1>
          <p className="text-xs text-[var(--muted)]">
            Pesquise qualquer filme ou série — perfil HD 720p/1080p pré-selecionado
          </p>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar filme ou série no TMDB..."
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] py-2.5 pl-9 pr-9 text-sm text-[var(--text)] placeholder-[var(--muted)] outline-none focus:border-[var(--primary)]"
          />
          {searching && (
            <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[var(--primary)]" />
          )}
        </div>
      </div>

      {/* Section Tabs (hidden during search) */}
      {searchResults === null && (
        <div className="flex items-center gap-2">
          {[
            { id: 'trending', label: 'Em Alta', icon: Sparkles },
            { id: 'movies', label: 'Filmes', icon: Film },
            { id: 'tv', label: 'Séries', icon: Tv },
          ].map((tab) => {
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setSection(tab.id)}
                className={`font-display flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium uppercase tracking-wider transition ${
                  active
                    ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                    : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                <tab.icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Results Grid */}
      {loading && !data ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="ui-card aspect-[2/3] animate-pulse opacity-60" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <div className="ui-card p-10 text-center text-sm text-[var(--muted)]">
          Nenhum resultado encontrado.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {list.map((item) => {
            const title = item.title || item.name;
            const year = (item.releaseDate || item.firstAirDate || '').slice(0, 4);
            const mediaType = item.mediaType || (item.firstAirDate ? 'tv' : 'movie');
            const badge = statusBadge(item.mediaInfo);
            const poster = tmdbPoster(item.posterPath);
            return (
              <button
                key={`${mediaType}-${item.id}`}
                onClick={() => openRequestModal(item)}
                className="ui-card group flex flex-col overflow-hidden text-left transition hover:-translate-y-0.5 hover:border-[var(--border-strong)]"
              >
                <div className="relative aspect-[2/3] w-full overflow-hidden bg-black/30">
                  {poster ? (
                    <img
                      src={poster}
                      alt={title}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[var(--muted)]">
                      {mediaType === 'tv' ? <Tv className="h-10 w-10" /> : <Film className="h-10 w-10" />}
                    </div>
                  )}
                  <span className="font-mono-tech absolute left-2 top-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] uppercase text-[var(--primary)] backdrop-blur-sm">
                    {mediaType === 'tv' ? 'Série' : 'Filme'}
                  </span>
                  {badge && (
                    <span
                      className={`font-mono-tech absolute right-2 top-2 rounded px-1.5 py-0.5 text-[10px] font-semibold ${badge.cls}`}
                    >
                      {badge.text}
                    </span>
                  )}
                  {item.voteAverage > 0 && (
                    <span className="font-mono-tech absolute bottom-2 left-2 flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] text-[var(--warn)] backdrop-blur-sm">
                      <Star className="h-3 w-3 fill-current" />
                      {item.voteAverage.toFixed(1)}
                    </span>
                  )}
                </div>
                <div className="p-2.5">
                  <div className="line-clamp-1 text-sm font-semibold">{title}</div>
                  <div className="font-mono-tech mt-0.5 text-[11px] text-[var(--muted)]">{year || '—'}</div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Request Modal / Bottom Sheet */}
      {modalItem && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setModalItem(null)}
        >
          <div
            className="ui-card-elevated pb-safe max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl sm:rounded-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative h-40 w-full overflow-hidden bg-black/50 sm:h-48">
              {(modalItem.backdropPath || modalItem.posterPath) && (
                <img
                  src={tmdbPoster(modalItem.backdropPath || modalItem.posterPath, 'w780')}
                  alt={modalItem.title || modalItem.name}
                  className="h-full w-full object-cover opacity-50"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[var(--surface-elevated)] via-[var(--surface-elevated)]/40 to-transparent" />
              <button
                onClick={() => setModalItem(null)}
                className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white"
              >
                <X className="h-5 w-5" />
              </button>
              <div className="absolute bottom-3 left-4 right-4">
                <h2 className="font-display text-2xl font-bold uppercase text-[var(--primary)]">
                  {modalItem.title || modalItem.name}
                </h2>
                <div className="font-mono-tech mt-0.5 text-xs text-[var(--muted)]">
                  {modalItem.mediaType === 'tv' ? 'Série' : 'Filme'} ·{' '}
                  {(modalItem.releaseDate || modalItem.firstAirDate || '').slice(0, 4) || '—'}
                </div>
              </div>
            </div>

            <div className="space-y-4 p-4 sm:p-5">
              {modalItem.overview && (
                <p className="text-sm leading-relaxed text-[var(--text)]/90">{modalItem.overview}</p>
              )}

              {/* Quality Selector */}
              <div className="space-y-1.5">
                <label className="font-display block text-xs uppercase tracking-wider text-[var(--muted)]">
                  Perfil de Qualidade
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {QUALITY_PROFILES.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setProfileId(p.id)}
                      className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                        profileId === p.id
                          ? 'border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Season Picker for TV */}
              {modalItem.mediaType === 'tv' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xs uppercase tracking-wider text-[var(--muted)]">
                      Temporadas
                    </span>
                    {detail?.seasons && (
                      <button
                        onClick={() => {
                          const all = detail.seasons.filter((s) => s.seasonNumber > 0).map((s) => s.seasonNumber);
                          setSelectedSeasons(selectedSeasons.length === all.length ? [] : all);
                        }}
                        className="text-xs text-[var(--primary)] hover:underline"
                      >
                        Alternar todas
                      </button>
                    )}
                  </div>
                  {detailLoading ? (
                    <div className="flex items-center gap-2 py-2 text-xs text-[var(--muted)]">
                      <Loader2 className="h-4 w-4 animate-spin" /> Carregando temporadas...
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {(detail?.seasons || [])
                        .filter((s) => s.seasonNumber > 0)
                        .map((s) => {
                          const checked = selectedSeasons.includes(s.seasonNumber);
                          return (
                            <button
                              key={s.seasonNumber}
                              onClick={() => toggleSeason(s.seasonNumber)}
                              className={`font-mono-tech flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition ${
                                checked
                                  ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-fg)] font-semibold'
                                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]'
                              }`}
                            >
                              {checked && <Check className="h-3.5 w-3.5" />}
                              T{s.seasonNumber} ({s.episodeCount} ep)
                            </button>
                          );
                        })}
                    </div>
                  )}
                </div>
              )}

              {/* Submit Button */}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  onClick={() => setModalItem(null)}
                  className="ui-btn-ghost px-4 py-2.5 text-sm"
                >
                  Cancelar
                </button>
                <button
                  onClick={submitRequest}
                  disabled={submitting}
                  className="ui-btn-primary flex items-center gap-2 px-5 py-2.5 text-sm disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  Solicitar Download
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

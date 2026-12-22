import React, { useEffect, useState } from 'react';
import {
  ClipboardPaste,
  Download,
  Globe,
  History,
  Link as LinkIcon,
  Loader2,
  Search,
  X
} from 'lucide-react';
import type { SearchHistoryRecord, SearchResultItem } from '@shared/types';
import { FormatUtils, UrlDetector } from '@shared/utils';

interface HomeViewProps {
  searchHistory: SearchHistoryRecord[];
  onInspectUrl: (url: string) => void;
  onOpenInBrowser: (url: string) => void;
}

const SITE_SHORTCUTS = [
  { name: 'YouTube', url: 'https://www.youtube.com', dot: '#FF0033' },
  { name: 'YT Music', url: 'https://music.youtube.com', dot: '#FF3B5C' },
  { name: 'Spotify', url: 'https://open.spotify.com', dot: '#1DB954' },
  { name: 'Instagram', url: 'https://www.instagram.com', dot: '#E1306C' },
  { name: 'TikTok', url: 'https://www.tiktok.com', dot: '#25F4EE' },
  { name: 'SoundCloud', url: 'https://soundcloud.com', dot: '#FF6600' },
  { name: 'Vimeo', url: 'https://vimeo.com', dot: '#1AB7EA' }
];

export const HomeView: React.FC<HomeViewProps> = ({
  searchHistory,
  onInspectUrl,
  onOpenInBrowser
}) => {
  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [clipboardUrl, setClipboardUrl] = useState<string | null>(null);
  const [dismissedClipboard, setDismissedClipboard] = useState<string | null>(null);

  useEffect(() => {
    const checkClipboard = async () => {
      try {
        const text = await window.ysp.readClipboardText();
        const found = UrlDetector.extractFirstUrl(text);
        setClipboardUrl(found);
      } catch {
        // ignore clipboard read failure
      }
    };
    void checkClipboard();
    window.addEventListener('focus', checkClipboard);
    return () => window.removeEventListener('focus', checkClipboard);
  }, []);

  const performSearch = async (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setQuery(clean);
    setHasSearched(true);
    setIsSearching(true);
    setErrorMessage(null);

    try {
      await window.ysp.addSearchHistory(clean);
      const items = await window.ysp.searchYouTube(clean, 18);
      setResults(items);
      if (items.length === 0) setErrorMessage('Nenhum resultado encontrado.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Erro ao buscar vídeos.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = query.trim();
    if (!raw) return;
    const extracted = UrlDetector.extractFirstUrl(raw);
    if (extracted) {
      onInspectUrl(extracted);
      return;
    }
    void performSearch(raw);
  };

  const handlePaste = async () => {
    const text = await window.ysp.readClipboardText();
    if (!text.trim()) return;
    setQuery(text.trim());
    const found = UrlDetector.extractFirstUrl(text);
    if (found) onInspectUrl(found);
  };

  const isUrlInput = Boolean(UrlDetector.extractFirstUrl(query));

  return (
    <div className="h-full overflow-y-auto px-7 py-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-textPrimary">Explorar e Baixar</h1>
        <p className="text-sm text-textSecondary mt-0.5">
          Busque no YouTube ou cole um link de vídeo, música ou playlist inteira.
        </p>
      </div>

      {/* Unified Search / URL Input */}
      <form onSubmit={handleSubmit} className="relative max-w-3xl">
        <div className="flex items-center bg-surface1 border border-borderYsp focus-within:border-crimson rounded-2xl px-4 py-3 gap-3 transition-colors">
          {isUrlInput ? (
            <LinkIcon className="w-5 h-5 text-crimson shrink-0" />
          ) : (
            <Search className="w-5 h-5 text-crimson shrink-0" />
          )}
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setErrorMessage(null);
            }}
            placeholder="Buscar no YouTube ou colar link de vídeo/playlist..."
            className="flex-1 bg-transparent text-sm text-textPrimary placeholder:text-textMuted focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                setHasSearched(false);
                setErrorMessage(null);
              }}
              className="p-1.5 rounded-lg text-textSecondary hover:text-textPrimary hover:bg-surface2 transition-colors"
              title="Limpar"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePaste}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-textSecondary hover:text-textPrimary hover:bg-surface2 transition-colors"
              title="Colar link"
            >
              <ClipboardPaste className="w-4 h-4" />
              Colar
            </button>
          )}
          <button
            type="submit"
            className="px-4 py-1.5 rounded-xl bg-crimson hover:bg-crimson/90 text-white text-xs font-semibold transition-colors"
          >
            {isUrlInput ? 'Analisar' : 'Buscar'}
          </button>
        </div>
      </form>

      {/* Clipboard Quick-Detect Banner */}
      {clipboardUrl && clipboardUrl !== dismissedClipboard && (
        <div className="max-w-3xl flex items-center gap-3 rounded-2xl bg-crimsonContainer/90 border border-crimson/30 px-4 py-3">
          <LinkIcon className="w-5 h-5 text-crimson shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-textPrimary">
              {UrlDetector.classifyUrl(clipboardUrl) === 'PURE_PLAYLIST'
                ? 'Playlist detectada na área de transferência'
                : 'Link detectado na área de transferência'}
            </p>
            <p className="text-xs text-textSecondary truncate">{clipboardUrl}</p>
          </div>
          <button
            onClick={() => onInspectUrl(clipboardUrl)}
            className="px-3.5 py-1.5 rounded-xl bg-crimson text-white text-xs font-semibold hover:bg-crimson/90 transition-colors shrink-0"
          >
            Baixar / Stream
          </button>
          <button
            onClick={() => setDismissedClipboard(clipboardUrl)}
            className="p-1 text-textSecondary hover:text-textPrimary"
            title="Dispensar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Default Discovery State */}
      {!hasSearched && (
        <div className="space-y-6 max-w-4xl">
          {/* Platform Shortcuts */}
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-textPrimary">Sites rápidos no navegador</h2>
            <div className="flex flex-wrap gap-2.5">
              {SITE_SHORTCUTS.map((site) => (
                <button
                  key={site.name}
                  onClick={() => onOpenInBrowser(site.url)}
                  className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-surface1 border border-borderYsp hover:bg-surface2 hover:border-surface3 transition-colors"
                >
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: site.dot }} />
                  <span className="text-sm font-medium text-textPrimary">{site.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Recent Searches */}
          {searchHistory.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-textPrimary">Buscas recentes</h2>
              <div className="flex flex-wrap gap-2">
                {searchHistory.map((item) => (
                  <div
                    key={item.query}
                    className="flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-full bg-surface1 border border-borderYsp hover:bg-surface2 transition-colors"
                  >
                    <button
                      onClick={() => void performSearch(item.query)}
                      className="flex items-center gap-1.5 text-xs text-textPrimary"
                    >
                      <History className="w-3.5 h-3.5 text-textMuted" />
                      <span className="max-w-[200px] truncate">{item.query}</span>
                    </button>
                    <button
                      onClick={() => void window.ysp.removeSearchHistory(item.query)}
                      className="p-0.5 text-textMuted hover:text-textPrimary"
                      title="Remover"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Info Card */}
          <div className="flex items-start gap-4 p-5 rounded-2xl bg-surface1 border border-borderYsp">
            <div className="p-2.5 rounded-xl bg-amberContainer text-amberYsp shrink-0">
              <Globe className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-textPrimary">
                Mais de 1.000 sites + Playlists inteiras do YouTube
              </h3>
              <p className="text-xs leading-relaxed text-textSecondary">
                Pesquise acima, cole qualquer link de vídeo ou playlist, ou navegue pela aba{' '}
                <strong className="text-textPrimary">Navegador</strong> para assistir via streaming ou salvar em MP4, MP3, M4A e OPUS com capa embutida.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Loading */}
      {isSearching && (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          <Loader2 className="w-8 h-8 text-crimson animate-spin" />
          <p className="text-sm text-textSecondary">Buscando resultados no YouTube...</p>
        </div>
      )}

      {/* Error */}
      {errorMessage && (
        <div className="max-w-3xl p-4 rounded-xl bg-surface2 border border-crimson/30 text-sm text-crimson">
          {errorMessage}
        </div>
      )}

      {/* Search Results */}
      {!isSearching && results.length > 0 && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 pb-8">
          {results.map((item) => {
            const views = FormatUtils.formatViewCount(item.viewCount);
            return (
              <div
                key={item.id}
                onClick={() => onInspectUrl(item.webpageUrl)}
                className="group flex items-center gap-3.5 p-2.5 rounded-2xl bg-surface1 border border-transparent hover:border-borderYsp hover:bg-surface2/80 cursor-pointer transition-all"
              >
                <div className="relative w-36 h-20 rounded-xl overflow-hidden bg-surface3 shrink-0">
                  {item.thumbnailUrl && (
                    <img
                      src={item.thumbnailUrl}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  )}
                  {item.durationSec > 0 && (
                    <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-[11px] font-medium text-white tabular-nums">
                      {FormatUtils.formatDurationSeconds(item.durationSec)}
                    </span>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <p className="text-sm font-semibold text-textPrimary line-clamp-2 leading-snug">
                    {item.title}
                  </p>
                  <p className="text-xs text-textSecondary truncate">
                    {views ? `${item.uploader} · ${views}` : item.uploader}
                  </p>
                </div>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onInspectUrl(item.webpageUrl);
                  }}
                  className="p-2.5 rounded-xl bg-crimson hover:bg-crimson/90 text-white shrink-0 transition-colors"
                  title="Baixar ou Reproduzir"
                >
                  <Download className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

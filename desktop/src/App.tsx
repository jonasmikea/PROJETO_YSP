import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Globe,
  Home,
  Library,
  Minus,
  Settings,
  Square,
  X
} from 'lucide-react';
import type {
  AppUpdateState,
  EngineDiagnostics,
  ExtractedMediaInfo,
  ExtractedPlaylistInfo,
  FormatOption,
  PlayableItem,
  PlaylistEntryItem,
  YspDbSnapshot
} from '@shared/types';
import { UrlDetector } from '@shared/utils';
import { HomeView } from './components/HomeView';
import { BrowserView } from './components/BrowserView';
import { DownloadsView } from './components/DownloadsView';
import { LibraryView } from './components/LibraryView';
import { SettingsView } from './components/SettingsView';
import { DownloadModal, type DownloadModalState } from './components/DownloadModal';
import { MediaPlayer, type ActivePlayback } from './components/MediaPlayer';
import { UpdateBanner } from './components/UpdateBanner';

type NavTab = 'home' | 'browser' | 'downloads' | 'library' | 'settings';

export const App: React.FC = () => {
  const [db, setDb] = useState<YspDbSnapshot | null>(null);
  const [diag, setDiag] = useState<EngineDiagnostics | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [browserUrl, setBrowserUrl] = useState('https://www.youtube.com');
  const [modalState, setModalState] = useState<DownloadModalState>({ kind: 'hidden' });
  const [playback, setPlayback] = useState<ActivePlayback | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [updateState, setUpdateState] = useState<AppUpdateState | null>(null);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    void window.ysp.getSnapshot().then(setDb);
    void window.ysp.getDiagnostics().then(setDiag);
    void window.ysp.getUpdateState().then(setUpdateState);
    const unsubDb = window.ysp.onStateUpdated(setDb);
    const unsubUpdate = window.ysp.onUpdateStateChanged((next) => {
      setUpdateState(next);
      if (next.status === 'available' || next.status === 'downloaded') {
        setUpdateBannerDismissed(false);
      }
    });
    return () => {
      unsubDb();
      unsubUpdate();
    };
  }, []);

  const handleInstallUpdate = async () => {
    const res = await window.ysp.installUpdate();
    notify(res.message);
  };

  const activeDownloadsCount = useMemo(
    () =>
      db?.downloads.filter((d) => d.status === 'QUEUED' || d.status === 'RUNNING').length ?? 0,
    [db?.downloads]
  );

  const inspectSingle = async (url: string) => {
    setModalState({ kind: 'loading', url, isPlaylist: false });
    try {
      const info = await window.ysp.extractMediaInfo(url);
      setModalState({ kind: 'ready', info });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao extrair mídia.';
      if (/spotify.*playlist ou álbum/i.test(msg)) {
        void inspectPlaylist(url);
        return;
      }
      setModalState({
        kind: 'error',
        url,
        message: msg,
        isPlaylist: false
      });
    }
  };

  const inspectPlaylist = async (url: string) => {
    setModalState({ kind: 'loading', url, isPlaylist: true });
    try {
      const playlist = await window.ysp.extractPlaylistInfo(url);
      setModalState({ kind: 'playlist', playlist });
    } catch (err) {
      setModalState({
        kind: 'error',
        url,
        message: err instanceof Error ? err.message : 'Falha ao ler playlist.',
        isPlaylist: true
      });
    }
  };

  const inspectUrl = (rawUrl: string) => {
    const clean = rawUrl.trim();
    if (!clean) return;
    const kind = UrlDetector.classifyUrl(clean);
    if (kind === 'PURE_PLAYLIST') {
      void inspectPlaylist(clean);
    } else if (kind === 'VIDEO_IN_PLAYLIST') {
      setModalState({
        kind: 'hybrid',
        videoUrl: clean,
        playlistUrl: UrlDetector.toCanonicalPlaylistUrl(clean)
      });
    } else {
      void inspectSingle(clean);
    }
  };

  const handleDownloadSingle = async (info: ExtractedMediaInfo, option: FormatOption) => {
    await window.ysp.enqueueDownload(info, option);
    setModalState({ kind: 'hidden' });
    notify(`Download iniciado: ${info.title} (${option.label})`);
  };

  const handleDownloadPlaylist = async (params: {
    playlist: ExtractedPlaylistInfo;
    selectedEntries: PlaylistEntryItem[];
    option: FormatOption;
    createLibraryPlaylist: boolean;
    skipDuplicates: boolean;
    useSubfolder: boolean;
  }) => {
    const summary = await window.ysp.enqueuePlaylist(params);
    setModalState({ kind: 'hidden' });
    const parts: string[] = [];
    if (summary.enqueuedCount > 0) {
      parts.push(`${summary.enqueuedCount} itens na fila (${params.option.label})`);
    } else {
      parts.push('Todos os itens já estavam na Biblioteca');
    }
    if (summary.skippedDuplicates > 0) parts.push(`${summary.skippedDuplicates} já baixados`);
    if (summary.libraryPlaylistName) parts.push(`Playlist "${summary.libraryPlaylistName}" pronta`);
    notify(parts.join(' · '));
    setActiveTab('downloads');
  };

  const handleStreamSingle = (info: ExtractedMediaInfo, audioOnly: boolean) => {
    const hasVideo = Boolean(info.directVideoStreamUrl);
    const hasAudio = Boolean(info.directAudioStreamUrl);

    if (!hasVideo && !hasAudio) {
      notify('Stream direto indisponível para este link. Tente baixar.');
      return;
    }

    const useSeparateAudio = hasVideo && !info.directVideoHasAudio && hasAudio;
    const item: PlayableItem = {
      id: `stream_${info.sourceUrl}`,
      title: info.title,
      artist: info.uploader,
      uri: hasVideo ? info.directVideoStreamUrl! : info.directAudioStreamUrl!,
      audioUri: info.directAudioStreamUrl,
      separateAudioTrack: useSeparateAudio,
      thumbnailUrl: info.thumbnailUrl,
      mediaType: hasVideo ? 'VIDEO' : 'AUDIO',
      durationMs: info.durationSec * 1000,
      isStream: true,
      sourceUrl: info.sourceUrl
    };
    setModalState({ kind: 'hidden' });
    setPlayback({
      queue: [item],
      currentIndex: 0,
      audioOnlyMode: audioOnly || !hasVideo,
      isFullOpen: true,
      startPositionMs: 0
    });
  };

  const handlePlayItem = (
    item: PlayableItem,
    queue: PlayableItem[] = [item],
    startMs?: number,
    forceAudioOnly?: boolean
  ) => {
    const list = queue.length > 0 && queue.some((q) => q.id === item.id) ? queue : [item];
    const index = Math.max(0, list.findIndex((q) => q.id === item.id));
    setPlayback({
      queue: list,
      currentIndex: index,
      audioOnlyMode: forceAudioOnly ?? item.mediaType === 'AUDIO',
      isFullOpen: true,
      startPositionMs: startMs
    });
  };

  const navItems: Array<{ id: NavTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'home', label: 'Início', icon: <Home className="w-4 h-4" /> },
    { id: 'browser', label: 'Navegador', icon: <Globe className="w-4 h-4" /> },
    { id: 'downloads', label: 'Downloads', icon: <Download className="w-4 h-4" />, badge: activeDownloadsCount },
    { id: 'library', label: 'Biblioteca', icon: <Library className="w-4 h-4" /> }
  ];

  return (
    <div className="h-screen w-screen flex flex-col bg-obsidian text-textPrimary select-none overflow-hidden">
      {/* Custom Frameless Titlebar */}
      <header className="h-9 flex items-center justify-between px-3 bg-obsidian border-b border-borderYsp/70 app-drag shrink-0">
        <div className="flex items-center gap-2">
          <svg
            width="20"
            height="20"
            viewBox="0 0 108 108"
            fill="none"
            className="shrink-0"
            aria-hidden="true"
          >
            <rect width="108" height="108" rx="24" fill="#15151A" stroke="#2D2D3B" strokeWidth="4" />
            <circle cx="54" cy="54" r="36" fill="#FF3B5C" fillOpacity="0.18" />
            <path d="M43 33L74 51L43 69Z" fill="#FF3B5C" />
            <rect x="35" y="75" width="38" height="6" rx="3" fill="#F5F5F7" />
          </svg>
          <span className="text-xs font-extrabold tracking-wide text-textPrimary">YSP</span>
          <span className="text-[11px] text-textMuted">You Save Play · Desktop</span>
        </div>

        <div className="flex items-center app-no-drag">
          <button
            onClick={() => window.ysp.windowMinimize()}
            className="w-9 h-7 flex items-center justify-center text-textSecondary hover:bg-surface2 hover:text-textPrimary transition-colors rounded"
            title="Minimizar"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => window.ysp.windowToggleMaximize()}
            className="w-9 h-7 flex items-center justify-center text-textSecondary hover:bg-surface2 hover:text-textPrimary transition-colors rounded"
            title="Maximizar"
          >
            <Square className="w-3 h-3" />
          </button>
          <button
            onClick={() => window.ysp.windowClose()}
            className="w-9 h-7 flex items-center justify-center text-textSecondary hover:bg-crimson hover:text-white transition-colors rounded"
            title="Fechar"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Auto-Update Banner */}
      {updateState && !updateBannerDismissed && (
        <UpdateBanner
          state={updateState}
          onDownload={() => void window.ysp.downloadUpdate()}
          onCancel={() => void window.ysp.cancelUpdateDownload()}
          onInstall={() => void handleInstallUpdate()}
          onDismiss={() => setUpdateBannerDismissed(true)}
        />
      )}

      {/* Main Split: Sidebar + Content Viewport */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Navigation Sidebar (mirrors Android 4 tabs + Settings + Engine status) */}
        <aside className="w-56 bg-surface1 border-r border-borderYsp flex flex-col justify-between p-3 shrink-0">
          <nav className="space-y-1">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-crimsonContainer text-crimson'
                      : 'text-textSecondary hover:text-textPrimary hover:bg-surface2'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    {item.icon}
                    {item.label}
                  </span>
                  {item.badge ? (
                    <span className="px-2 py-0.5 rounded-full bg-crimson text-white text-[11px] font-bold tabular-nums">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          <div className="space-y-2 pt-3 border-t border-borderYsp">
            <button
              onClick={() => setActiveTab('settings')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                activeTab === 'settings'
                  ? 'bg-crimsonContainer text-crimson'
                  : 'text-textSecondary hover:text-textPrimary hover:bg-surface2'
              }`}
            >
              <span className="flex items-center gap-3">
                <Settings className="w-4 h-4" />
                Configurações
              </span>
              {(updateState?.status === 'available' || updateState?.status === 'downloaded') && (
                <span
                  className="w-2.5 h-2.5 rounded-full bg-crimson"
                  title="Nova atualização disponível"
                />
              )}
            </button>

            {diag && (
              <div className="px-3 py-2 rounded-xl bg-obsidian/80 border border-borderYsp/70 text-[11px]">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      diag.resolvedBinary ? 'bg-emeraldYsp' : 'bg-amberYsp'
                    }`}
                  />
                  <span className="font-semibold text-textPrimary truncate">{diag.activeEngine}</span>
                </div>
                <p className="text-textMuted truncate mt-0.5 tabular-nums">{diag.version}</p>
              </div>
            )}
          </div>
        </aside>

        {/* Active View */}
        <main className="flex-1 min-w-0 min-h-0 relative overflow-hidden">
          {db && activeTab === 'home' && (
            <HomeView
              searchHistory={db.searchHistory}
              onInspectUrl={inspectUrl}
              onOpenInBrowser={(url) => {
                setBrowserUrl(url);
                setActiveTab('browser');
              }}
            />
          )}

          {/* Keep Browser mounted when visited so user doesn't lose page state? Mount lazily once visited */}
          <div className={activeTab === 'browser' ? 'h-full w-full' : 'hidden'}>
            <BrowserView initialUrl={browserUrl} onInspectUrl={inspectUrl} />
          </div>

          {db && activeTab === 'downloads' && (
            <DownloadsView
              downloads={db.downloads}
              onPlayItem={(item) => handlePlayItem(item)}
            />
          )}

          {db && activeTab === 'library' && (
            <LibraryView
              mediaItems={db.mediaItems}
              playlists={db.playlists}
              history={db.history}
              onPlayMedia={handlePlayItem}
              onReinspectStreamUrl={inspectUrl}
              onNotify={notify}
            />
          )}

          {db && activeTab === 'settings' && (
            <SettingsView
              settings={db.settings}
              updateState={updateState}
              onDiagnosticsChanged={setDiag}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Persistent Media Player (Mini-Player + Full Player Overlay) */}
      <MediaPlayer
        playback={playback}
        onUpdatePlayback={setPlayback}
        onRequestDownload={inspectUrl}
        onNotify={notify}
      />

      {/* Unified Single / Hybrid / Playlist Download Modal */}
      <DownloadModal
        state={modalState}
        onDismiss={() => setModalState({ kind: 'hidden' })}
        onChooseSingle={(u) => void inspectSingle(u)}
        onChoosePlaylist={(u) => void inspectPlaylist(u)}
        onDownloadSingle={(info, opt) => void handleDownloadSingle(info, opt)}
        onStreamSingle={handleStreamSingle}
        onDownloadPlaylist={(params) => void handleDownloadPlaylist(params)}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 right-5 z-50 px-4 py-2.5 rounded-xl bg-surface2 border border-crimson/40 shadow-2xl text-xs font-medium text-textPrimary">
          {toast}
        </div>
      )}
    </div>
  );
};

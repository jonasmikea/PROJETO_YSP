import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Headphones,
  ListVideo,
  Loader2,
  Music,
  Play,
  RefreshCw,
  Search,
  Video,
  X
} from 'lucide-react';
import type {
  ExtractedMediaInfo,
  ExtractedPlaylistInfo,
  FormatOption,
  PlaylistEntryItem
} from '@shared/types';
import { FormatMapper, FormatUtils } from '@shared/utils';

export type DownloadModalState =
  | { kind: 'hidden' }
  | { kind: 'hybrid'; videoUrl: string; playlistUrl: string }
  | { kind: 'loading'; url: string; isPlaylist: boolean }
  | { kind: 'error'; url: string; message: string; isPlaylist: boolean }
  | { kind: 'ready'; info: ExtractedMediaInfo }
  | { kind: 'playlist'; playlist: ExtractedPlaylistInfo };

interface DownloadModalProps {
  state: DownloadModalState;
  onDismiss: () => void;
  onChooseSingle: (url: string) => void;
  onChoosePlaylist: (url: string) => void;
  onDownloadSingle: (info: ExtractedMediaInfo, option: FormatOption) => void;
  onStreamSingle: (info: ExtractedMediaInfo, audioOnly: boolean) => void;
  onDownloadPlaylist: (params: {
    playlist: ExtractedPlaylistInfo;
    selectedEntries: PlaylistEntryItem[];
    option: FormatOption;
    createLibraryPlaylist: boolean;
    skipDuplicates: boolean;
    useSubfolder: boolean;
  }) => void;
}

export const DownloadModal: React.FC<DownloadModalProps> = ({
  state,
  onDismiss,
  onChooseSingle,
  onChoosePlaylist,
  onDownloadSingle,
  onStreamSingle,
  onDownloadPlaylist
}) => {
  if (state.kind === 'hidden') return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onDismiss}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-surface1 border border-borderYsp shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Close Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-borderYsp">
          <span className="text-sm font-semibold text-textPrimary">
            {state.kind === 'playlist' || (state.kind === 'loading' && state.isPlaylist)
              ? 'Download de Playlist'
              : state.kind === 'hybrid'
                ? 'Link de Playlist Detectado'
                : 'Opções de Mídia'}
          </span>
          <button
            onClick={onDismiss}
            className="p-1.5 rounded-lg text-textSecondary hover:text-textPrimary hover:bg-surface2 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {state.kind === 'hybrid' && (
            <div className="space-y-4">
              <p className="text-sm text-textSecondary">
                Este vídeo faz parte de uma playlist do YouTube. Escolha o que deseja abrir:
              </p>
              <button
                onClick={() => onChoosePlaylist(state.playlistUrl)}
                className="w-full flex items-center gap-4 p-4 rounded-2xl bg-crimsonContainer border border-crimson/35 hover:border-crimson text-left transition-colors"
              >
                <ListVideo className="w-7 h-7 text-crimson shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-textPrimary">Baixar playlist inteira</p>
                  <p className="text-xs text-textSecondary mt-0.5">
                    Escolha faixas, formato único e sincronize automaticamente na Biblioteca
                  </p>
                </div>
              </button>
              <button
                onClick={() => onChooseSingle(state.videoUrl)}
                className="w-full flex items-center gap-4 p-4 rounded-2xl bg-surface2 border border-borderYsp hover:border-textMuted text-left transition-colors"
              >
                <Play className="w-7 h-7 text-textPrimary shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-textPrimary">Apenas este vídeo</p>
                  <p className="text-xs text-textSecondary mt-0.5">
                    Baixar ou assistir via streaming apenas o item atual
                  </p>
                </div>
              </button>
            </div>
          )}

          {state.kind === 'loading' && (
            <div className="flex flex-col items-center justify-center py-12 gap-3 text-center">
              <Loader2 className="w-9 h-9 text-crimson animate-spin" />
              <p className="text-sm font-semibold text-textPrimary">
                {state.isPlaylist ? 'Carregando faixas da playlist...' : 'Analisando formatos disponíveis...'}
              </p>
              <p className="text-xs text-textSecondary max-w-md truncate">{state.url}</p>
            </div>
          )}

          {state.kind === 'error' && (
            <div className="flex flex-col items-center justify-center py-8 gap-3 text-center">
              <AlertCircle className="w-10 h-10 text-crimson" />
              <p className="text-base font-semibold text-textPrimary">
                {state.isPlaylist ? 'Falha ao ler a playlist' : 'Falha ao analisar link'}
              </p>
              <p className="text-xs text-textSecondary bg-surface2 rounded-xl p-3 max-w-lg whitespace-pre-wrap break-words">
                {state.message}
              </p>
              <button
                onClick={() =>
                  state.isPlaylist ? onChoosePlaylist(state.url) : onChooseSingle(state.url)
                }
                className="mt-2 flex items-center gap-2 px-4 py-2 rounded-xl bg-crimson hover:bg-crimson/90 text-white text-xs font-semibold"
              >
                <RefreshCw className="w-4 h-4" />
                Tentar novamente
              </button>
            </div>
          )}

          {state.kind === 'ready' && (
            <SingleMediaBody
              info={state.info}
              onDownload={onDownloadSingle}
              onStream={onStreamSingle}
            />
          )}

          {state.kind === 'playlist' && (
            <PlaylistBody playlist={state.playlist} onStart={onDownloadPlaylist} />
          )}
        </div>
      </div>
    </div>
  );
};

const SingleMediaBody: React.FC<{
  info: ExtractedMediaInfo;
  onDownload: (info: ExtractedMediaInfo, option: FormatOption) => void;
  onStream: (info: ExtractedMediaInfo, audioOnly: boolean) => void;
}> = ({ info, onDownload, onStream }) => {
  const [tab, setTab] = useState<'VIDEO' | 'AUDIO'>('VIDEO');
  const options = tab === 'VIDEO' ? info.videoOptions : info.audioOptions;

  return (
    <div className="space-y-4">
      {/* Header Preview */}
      <div className="flex items-center gap-4">
        <div className="relative w-36 h-20 rounded-xl overflow-hidden bg-surface3 shrink-0">
          {info.thumbnailUrl && (
            <img src={info.thumbnailUrl} alt={info.title} className="w-full h-full object-cover" />
          )}
          {info.durationSec > 0 && (
            <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 text-[11px] font-medium text-white tabular-nums">
              {FormatUtils.formatDurationSeconds(info.durationSec)}
            </span>
          )}
        </div>
        <div className="flex-1 min-w-0 space-y-1">
          <h3 className="text-base font-semibold text-textPrimary line-clamp-2">{info.title}</h3>
          <p className="text-xs text-textSecondary truncate">
            {info.uploader} · {info.extractor}
          </p>
        </div>
      </div>

      {/* Instant Stream Actions */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          onClick={() => onStream(info, false)}
          className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-surface2 hover:bg-surface3 text-textPrimary text-xs font-semibold transition-colors"
        >
          <Play className="w-4 h-4 text-crimson" />
          Assistir agora (Stream)
        </button>
        <button
          onClick={() => onStream(info, true)}
          className="flex items-center justify-center gap-2 py-2.5 rounded-xl border border-borderYsp hover:bg-surface2 text-textPrimary text-xs font-semibold transition-colors"
        >
          <Headphones className="w-4 h-4 text-amberYsp" />
          Ouvir áudio (Stream)
        </button>
      </div>

      {/* Format Tabs */}
      <div className="grid grid-cols-2 p-1 rounded-xl bg-obsidian border border-borderYsp">
        <button
          onClick={() => setTab('VIDEO')}
          className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold transition-colors ${
            tab === 'VIDEO' ? 'bg-crimsonContainer text-crimson' : 'text-textSecondary hover:text-textPrimary'
          }`}
        >
          <Video className="w-4 h-4" />
          Vídeo
        </button>
        <button
          onClick={() => setTab('AUDIO')}
          className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold transition-colors ${
            tab === 'AUDIO' ? 'bg-amberContainer text-amberYsp' : 'text-textSecondary hover:text-textPrimary'
          }`}
        >
          <Music className="w-4 h-4" />
          Somente Áudio
        </button>
      </div>

      {/* Format Options */}
      <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
        {options.map((opt) => (
          <button
            key={opt.id}
            onClick={() => onDownload(info, opt)}
            className="w-full flex items-center gap-3 px-3.5 py-3 rounded-xl bg-surface2 border border-borderYsp hover:border-crimson/60 hover:bg-surface3/60 transition-colors text-left"
          >
            <span
              className={`px-2.5 py-1 rounded-lg text-xs font-bold uppercase ${
                opt.mediaType === 'AUDIO'
                  ? 'bg-amberContainer text-amberYsp'
                  : 'bg-crimsonContainer text-crimson'
              }`}
            >
              {opt.container}
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-textPrimary">{opt.label}</p>
              <p className="text-xs text-textSecondary">{opt.subLabel}</p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className="text-xs text-textSecondary tabular-nums">
                {FormatUtils.formatFileSize(opt.estimatedSizeBytes)}
              </span>
              <Download className="w-4 h-4 text-crimson" />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

const PlaylistBody: React.FC<{
  playlist: ExtractedPlaylistInfo;
  onStart: DownloadModalProps['onDownloadPlaylist'];
}> = ({ playlist, onStart }) => {
  const audioOptions = useMemo(() => FormatMapper.buildAudioOptions(0), []);
  const videoOptions = useMemo(() => FormatMapper.buildBatchVideoOptions(), []);

  const [tab, setTab] = useState<'AUDIO' | 'VIDEO'>('AUDIO');
  const [selectedAudio, setSelectedAudio] = useState<FormatOption>(audioOptions[1]); // MP3 192k
  const [selectedVideo, setSelectedVideo] = useState<FormatOption>(
    videoOptions.find((v) => v.height === 720) ?? videoOptions[0]
  );

  const [createLibraryPlaylist, setCreateLibraryPlaylist] = useState(true);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [useSubfolder, setUseSubfolder] = useState(true);
  const [filter, setFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(playlist.entries.map((e) => e.id))
  );

  const activeOption = tab === 'AUDIO' ? selectedAudio : selectedVideo;
  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return playlist.entries;
    return playlist.entries.filter(
      (e) => e.title.toLowerCase().includes(q) || e.uploader.toLowerCase().includes(q)
    );
  }, [playlist.entries, filter]);

  const selectedEntries = useMemo(
    () => playlist.entries.filter((e) => selectedIds.has(e.id)),
    [playlist.entries, selectedIds]
  );

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allSelected = selectedIds.size === playlist.entries.length;

  return (
    <div className="space-y-4">
      {/* Playlist Header */}
      <div className="flex items-center gap-3.5">
        <div className="relative w-28 h-16 rounded-xl overflow-hidden bg-surface3 shrink-0">
          {playlist.thumbnailUrl && (
            <img src={playlist.thumbnailUrl} alt={playlist.title} className="w-full h-full object-cover" />
          )}
          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 text-[11px] font-semibold text-white tabular-nums">
            {playlist.entries.length}
          </span>
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-base font-semibold text-textPrimary line-clamp-2">{playlist.title}</h3>
          <p className="text-xs text-textSecondary">
            {playlist.uploader} · {playlist.entries.length} faixas disponíveis
          </p>
        </div>
      </div>

      {/* Format Type + Quality Chips */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 p-1 rounded-xl bg-obsidian border border-borderYsp">
          <button
            onClick={() => setTab('AUDIO')}
            className={`flex items-center justify-center gap-2 py-1.5 rounded-lg text-xs font-semibold ${
              tab === 'AUDIO' ? 'bg-amberContainer text-amberYsp' : 'text-textSecondary'
            }`}
          >
            <Music className="w-4 h-4" />
            Somente Áudio
          </button>
          <button
            onClick={() => setTab('VIDEO')}
            className={`flex items-center justify-center gap-2 py-1.5 rounded-lg text-xs font-semibold ${
              tab === 'VIDEO' ? 'bg-crimsonContainer text-crimson' : 'text-textSecondary'
            }`}
          >
            <Video className="w-4 h-4" />
            Vídeo
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {(tab === 'AUDIO' ? audioOptions : videoOptions).map((opt) => {
            const active = opt.id === activeOption.id;
            return (
              <button
                key={opt.id}
                onClick={() => (tab === 'AUDIO' ? setSelectedAudio(opt) : setSelectedVideo(opt))}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-crimsonContainer border-crimson text-white'
                    : 'bg-surface2 border-borderYsp text-textSecondary hover:text-textPrimary'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Smart Playlist Options */}
        <div className="flex flex-wrap gap-2">
          {[
            { label: 'Salvar na Biblioteca', value: createLibraryPlaylist, toggle: () => setCreateLibraryPlaylist((v) => !v) },
            { label: 'Pular duplicados', value: skipDuplicates, toggle: () => setSkipDuplicates((v) => !v) },
            { label: 'Criar subpasta', value: useSubfolder, toggle: () => setUseSubfolder((v) => !v) }
          ].map((chip) => (
            <button
              key={chip.label}
              onClick={chip.toggle}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                chip.value
                  ? 'bg-emeraldContainer border-emeraldYsp/40 text-emeraldYsp'
                  : 'bg-surface2 border-borderYsp text-textSecondary'
              }`}
            >
              {chip.value && <Check className="w-3.5 h-3.5" />}
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filter & Select All */}
      <div className="flex items-center gap-3">
        <div className="flex-1 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-surface2 border border-borderYsp">
          <Search className="w-3.5 h-3.5 text-textMuted" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filtrar faixas..."
            className="flex-1 bg-transparent text-xs text-textPrimary placeholder:text-textMuted focus:outline-none"
          />
        </div>
        <span className="text-xs text-textSecondary tabular-nums shrink-0">
          {selectedEntries.length}/{playlist.entries.length}
        </span>
        <button
          onClick={() =>
            setSelectedIds(allSelected ? new Set() : new Set(playlist.entries.map((e) => e.id)))
          }
          className="text-xs font-semibold text-crimson hover:underline shrink-0"
        >
          {allSelected ? 'Desmarcar' : 'Selecionar tudo'}
        </button>
      </div>

      {/* Checklist */}
      <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
        {filtered.map((entry) => {
          const checked = selectedIds.has(entry.id);
          return (
            <div
              key={entry.id}
              onClick={() => toggleId(entry.id)}
              className={`flex items-center gap-3 p-2 rounded-xl cursor-pointer transition-colors ${
                checked ? 'bg-surface2' : 'bg-obsidian/60 opacity-65'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggleId(entry.id)}
                onClick={(e) => e.stopPropagation()}
                className="accent-[#FF3B5C] w-4 h-4 rounded"
              />
              <div className="w-16 h-9 rounded-md overflow-hidden bg-surface3 shrink-0">
                {entry.thumbnailUrl && (
                  <img src={entry.thumbnailUrl} alt={entry.title} className="w-full h-full object-cover" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-textPrimary truncate">
                  {entry.index}. {entry.title}
                </p>
                <p className="text-[11px] text-textSecondary truncate">
                  {entry.uploader}
                  {entry.durationSec > 0 ? ` · ${FormatUtils.formatDurationSeconds(entry.durationSec)}` : ''}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Primary Batch CTA */}
      <button
        disabled={selectedEntries.length === 0}
        onClick={() =>
          onStart({
            playlist,
            selectedEntries,
            option: activeOption,
            createLibraryPlaylist,
            skipDuplicates,
            useSubfolder
          })
        }
        className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-crimson hover:bg-crimson/90 disabled:opacity-40 text-white text-sm font-bold transition-colors"
      >
        <Download className="w-4 h-4" />
        Baixar {selectedEntries.length} itens ({activeOption.label})
      </button>
    </div>
  );
};

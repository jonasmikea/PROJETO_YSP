import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  FolderOpen,
  FolderPlus,
  Headphones,
  History,
  ListMusic,
  ListPlus,
  Music,
  Play,
  Plus,
  Trash2,
  Video
} from 'lucide-react';
import type {
  MediaItemRecord,
  PlayableItem,
  PlaybackHistoryRecord,
  PlaylistRecord
} from '@shared/types';
import { FormatUtils } from '@shared/utils';

interface LibraryViewProps {
  mediaItems: MediaItemRecord[];
  playlists: PlaylistRecord[];
  history: PlaybackHistoryRecord[];
  onPlayMedia: (item: PlayableItem, queue: PlayableItem[], startMs?: number, forceAudioOnly?: boolean) => void;
  onReinspectStreamUrl: (url: string) => void;
  onNotify: (msg: string) => void;
}

type LibraryTab = 'videos' | 'audios' | 'playlists' | 'history';

export const LibraryView: React.FC<LibraryViewProps> = ({
  mediaItems,
  playlists,
  history,
  onPlayMedia,
  onReinspectStreamUrl,
  onNotify
}) => {
  const [tab, setTab] = useState<LibraryTab>('videos');
  const [expandedPlaylistId, setExpandedPlaylistId] = useState<string | null>(null);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [pickerMedia, setPickerMedia] = useState<MediaItemRecord | null>(null);

  const videos = useMemo(() => mediaItems.filter((m) => m.mediaType === 'VIDEO'), [mediaItems]);
  const audios = useMemo(() => mediaItems.filter((m) => m.mediaType === 'AUDIO'), [mediaItems]);
  const mediaById = useMemo(() => new Map(mediaItems.map((m) => [m.id, m])), [mediaItems]);

  const toPlayable = (m: MediaItemRecord): PlayableItem => ({
    id: m.id,
    title: m.title,
    artist: m.artist,
    uri: window.ysp.toLocalMediaUrl(m.filePath),
    filePath: m.filePath,
    thumbnailUrl: m.thumbnailUrl,
    mediaType: m.mediaType,
    durationMs: m.durationMs,
    isStream: false,
    sourceUrl: m.sourceUrl
  });

  const handleImportFiles = async () => {
    const count = await window.ysp.importLocalFiles();
    if (count > 0) onNotify(`${count} arquivo(s) importado(s) para a Biblioteca`);
  };

  const expandedPlaylist = playlists.find((p) => p.id === expandedPlaylistId) ?? null;

  return (
    <div className="h-full flex flex-col bg-obsidian">
      {/* Header */}
      <div className="flex items-center justify-between px-7 pt-6 pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-textPrimary">Biblioteca</h1>
        <div className="flex items-center gap-2.5">
          <button
            onClick={handleImportFiles}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface2 hover:bg-surface3 text-xs font-semibold text-textPrimary transition-colors"
          >
            <FolderPlus className="w-4 h-4 text-crimson" />
            Importar do PC
          </button>
          {tab === 'playlists' && (
            <button
              onClick={() => setCreateDialogOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-crimson hover:bg-crimson/90 text-xs font-semibold text-white transition-colors"
            >
              <Plus className="w-4 h-4" />
              Nova playlist
            </button>
          )}
          {tab === 'history' && history.length > 0 && (
            <button
              onClick={() => void window.ysp.clearHistory()}
              className="text-xs font-semibold text-textSecondary hover:text-textPrimary px-2"
            >
              Limpar histórico
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-6 px-7 border-b border-borderYsp">
        {[
          { id: 'videos' as const, label: `Vídeos (${videos.length})` },
          { id: 'audios' as const, label: `Áudios (${audios.length})` },
          { id: 'playlists' as const, label: `Playlists (${playlists.length})` },
          { id: 'history' as const, label: `Histórico (${history.length})` }
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setTab(t.id);
              setExpandedPlaylistId(null);
            }}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors ${
              tab === t.id
                ? 'border-crimson text-crimson'
                : 'border-transparent text-textSecondary hover:text-textPrimary'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-7 py-5">
        {tab === 'videos' && (
          <MediaGrid
            items={videos}
            emptyIcon={<Video className="w-11 h-11 text-textMuted" />}
            emptyTitle="Nenhum vídeo salvo"
            emptySubtitle="Os vídeos baixados ou importados aparecem organizados aqui."
            onPlay={(m) => onPlayMedia(toPlayable(m), videos.map(toPlayable), undefined, false)}
            onPlayAudio={(m) => onPlayMedia(toPlayable(m), videos.map(toPlayable), undefined, true)}
            onAddToPlaylist={(m) => setPickerMedia(m)}
            onDelete={(m) => void window.ysp.deleteMedia(m.id, true)}
          />
        )}

        {tab === 'audios' && (
          <MediaGrid
            items={audios}
            emptyIcon={<Music className="w-11 h-11 text-textMuted" />}
            emptyTitle="Nenhum áudio salvo"
            emptySubtitle="Músicas e podcasts baixados em MP3, M4A ou OPUS ficam prontos para tocar offline."
            onPlay={(m) => onPlayMedia(toPlayable(m), audios.map(toPlayable), undefined, true)}
            onAddToPlaylist={(m) => setPickerMedia(m)}
            onDelete={(m) => void window.ysp.deleteMedia(m.id, true)}
          />
        )}

        {tab === 'playlists' && (
          expandedPlaylist ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setExpandedPlaylistId(null)}
                    className="p-2 rounded-xl bg-surface2 hover:bg-surface3 text-textPrimary"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div>
                    <h2 className="text-lg font-bold text-textPrimary">{expandedPlaylist.name}</h2>
                    <p className="text-xs text-textSecondary">
                      {expandedPlaylist.itemIds.filter((id) => mediaById.has(id)).length} itens
                    </p>
                  </div>
                </div>
                {expandedPlaylist.itemIds.some((id) => mediaById.has(id)) && (
                  <button
                    onClick={() => {
                      const items = expandedPlaylist.itemIds
                        .map((id) => mediaById.get(id))
                        .filter((x): x is MediaItemRecord => Boolean(x))
                        .map(toPlayable);
                      if (items.length > 0) {
                        onPlayMedia(items[0], items, 0, items[0].mediaType === 'AUDIO');
                      }
                    }}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-crimson hover:bg-crimson/90 text-white text-xs font-semibold"
                  >
                    <Play className="w-4 h-4" />
                    Tocar tudo
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {expandedPlaylist.itemIds
                  .map((id) => mediaById.get(id))
                  .filter((x): x is MediaItemRecord => Boolean(x))
                  .map((media, idx, arr) => (
                    <div
                      key={media.id}
                      onClick={() => {
                        const queue = arr.map(toPlayable);
                        onPlayMedia(queue[idx], queue, 0, media.mediaType === 'AUDIO');
                      }}
                      className="flex items-center gap-3 p-3 rounded-xl bg-surface1 hover:bg-surface2 cursor-pointer transition-colors"
                    >
                      <span className="w-6 text-center text-xs text-textMuted tabular-nums">{idx + 1}</span>
                      <div className="w-12 h-10 rounded-lg overflow-hidden bg-surface3 shrink-0 flex items-center justify-center">
                        {media.thumbnailUrl ? (
                          <img src={media.thumbnailUrl} alt={media.title} className="w-full h-full object-cover" />
                        ) : (
                          <Music className="w-4 h-4 text-textSecondary" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-textPrimary truncate">{media.title}</p>
                        <p className="text-xs text-textSecondary truncate">{media.artist}</p>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          void window.ysp.removeItemFromPlaylist(expandedPlaylist.id, media.id);
                        }}
                        className="p-2 text-textMuted hover:text-crimson"
                        title="Remover da playlist"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          ) : playlists.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-24 text-center gap-3">
              <ListMusic className="w-11 h-11 text-textMuted" />
              <p className="text-base font-semibold text-textSecondary">Nenhuma playlist criada</p>
              <button
                onClick={() => setCreateDialogOpen(true)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-surface2 hover:bg-surface3 text-xs font-semibold text-textPrimary"
              >
                <Plus className="w-4 h-4 text-crimson" />
                Criar primeira playlist
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {playlists.map((pl) => {
                const resolved = pl.itemIds
                  .map((id) => mediaById.get(id))
                  .filter((x): x is MediaItemRecord => Boolean(x));
                return (
                  <div
                    key={pl.id}
                    onClick={() => setExpandedPlaylistId(pl.id)}
                    className="flex items-center gap-3.5 p-4 rounded-2xl bg-surface1 border border-borderYsp/70 hover:bg-surface2 cursor-pointer transition-colors"
                  >
                    <div className="w-12 h-12 rounded-xl bg-crimsonContainer text-crimson flex items-center justify-center shrink-0">
                      <ListMusic className="w-6 h-6" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-textPrimary truncate">{pl.name}</p>
                      <p className="text-xs text-textSecondary">{resolved.length} mídias</p>
                    </div>
                    {resolved.length > 0 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          const queue = resolved.map(toPlayable);
                          onPlayMedia(queue[0], queue, 0, queue[0].mediaType === 'AUDIO');
                        }}
                        className="p-2 rounded-lg text-crimson hover:bg-surface3"
                        title="Tocar tudo"
                      >
                        <Play className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void window.ysp.deletePlaylist(pl.id);
                      }}
                      className="p-2 rounded-lg text-textMuted hover:text-crimson hover:bg-surface3"
                      title="Excluir playlist"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )
        )}

        {tab === 'history' && (
          history.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-24 text-center gap-2">
              <History className="w-11 h-11 text-textMuted" />
              <p className="text-base font-semibold text-textSecondary">Histórico vazio</p>
              <p className="text-xs text-textMuted max-w-sm">
                Vídeos e músicas reproduzidos aparecem aqui para você continuar exatamente de onde parou.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-w-4xl">
              {history.map((entry) => {
                const progress =
                  entry.durationMs > 0 ? Math.min(1, Math.max(0, entry.resumePositionMs / entry.durationMs)) : 0;
                return (
                  <div
                    key={entry.mediaId}
                    onClick={() => {
                      if (entry.isStream && entry.sourceUrl) {
                        onReinspectStreamUrl(entry.sourceUrl);
                        return;
                      }
                      const uri = entry.filePath
                        ? window.ysp.toLocalMediaUrl(entry.filePath)
                        : entry.uri;
                      onPlayMedia(
                        {
                          id: entry.mediaId,
                          title: entry.title,
                          artist: entry.artist,
                          uri,
                          filePath: entry.filePath,
                          thumbnailUrl: entry.thumbnailUrl,
                          mediaType: entry.mediaType,
                          durationMs: entry.durationMs,
                          isStream: entry.isStream,
                          sourceUrl: entry.sourceUrl
                        },
                        [],
                        entry.resumePositionMs,
                        entry.mediaType === 'AUDIO'
                      );
                    }}
                    className="p-3 rounded-2xl bg-surface1 border border-borderYsp/70 hover:bg-surface2 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="w-24 h-14 rounded-lg overflow-hidden bg-surface3 shrink-0 flex items-center justify-center">
                        {entry.thumbnailUrl ? (
                          <img src={entry.thumbnailUrl} alt={entry.title} className="w-full h-full object-cover" />
                        ) : (
                          <Play className="w-5 h-5 text-textSecondary" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-textPrimary truncate">{entry.title}</p>
                        <p className="text-xs text-textSecondary truncate tabular-nums">
                          {entry.artist}
                          {entry.isStream ? ' · Stream' : ''}
                          {' · '}
                          {FormatUtils.formatDurationMs(entry.resumePositionMs)}
                        </p>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          void window.ysp.removeHistory(entry.mediaId);
                        }}
                        className="p-2 text-textMuted hover:text-crimson"
                        title="Remover"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    {progress > 0.02 && (
                      <div className="mt-2.5 h-1 rounded-full bg-surface3 overflow-hidden">
                        <div className="h-full bg-crimson" style={{ width: `${Math.round(progress * 100)}%` }} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )
        )}
      </div>

      {/* Create Playlist Dialog */}
      {createDialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setCreateDialogOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-surface2 border border-borderYsp p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-textPrimary">Nova Playlist</h3>
            <input
              type="text"
              autoFocus
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="Ex: Treino, Favoritas, Trabalho"
              className="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-borderYsp focus:border-crimson text-sm text-textPrimary focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setCreateDialogOpen(false)}
                className="px-3.5 py-2 rounded-xl text-xs text-textSecondary hover:bg-surface3"
              >
                Cancelar
              </button>
              <button
                disabled={!newPlaylistName.trim()}
                onClick={() => {
                  void window.ysp.createPlaylist(newPlaylistName.trim());
                  setNewPlaylistName('');
                  setCreateDialogOpen(false);
                }}
                className="px-4 py-2 rounded-xl bg-crimson text-white text-xs font-semibold disabled:opacity-40"
              >
                Criar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add to Playlist Picker */}
      {pickerMedia && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setPickerMedia(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-surface2 border border-borderYsp p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-textPrimary">Adicionar à playlist</h3>
            {playlists.length === 0 ? (
              <p className="text-xs text-textSecondary">Crie uma playlist primeiro para organizar suas mídias.</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {playlists.map((pl) => (
                  <button
                    key={pl.id}
                    onClick={() => {
                      void window.ysp.addItemToPlaylist(pl.id, pickerMedia.id);
                      onNotify(`Adicionado em "${pl.name}"`);
                      setPickerMedia(null);
                    }}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-surface3/60 hover:bg-surface3 text-sm text-textPrimary"
                  >
                    <span className="truncate">{pl.name}</span>
                    <span className="text-xs text-textSecondary">{pl.itemIds.length}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setPickerMedia(null)}
                className="px-3 py-1.5 rounded-lg text-xs text-textSecondary hover:bg-surface3"
              >
                Fechar
              </button>
              <button
                onClick={() => {
                  setPickerMedia(null);
                  setCreateDialogOpen(true);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-crimson text-white text-xs font-semibold"
              >
                Nova playlist
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const MediaGrid: React.FC<{
  items: MediaItemRecord[];
  emptyIcon: React.ReactNode;
  emptyTitle: string;
  emptySubtitle: string;
  onPlay: (m: MediaItemRecord) => void;
  onPlayAudio?: (m: MediaItemRecord) => void;
  onAddToPlaylist: (m: MediaItemRecord) => void;
  onDelete: (m: MediaItemRecord) => void;
}> = ({ items, emptyIcon, emptyTitle, emptySubtitle, onPlay, onPlayAudio, onAddToPlaylist, onDelete }) => {
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center gap-2">
        {emptyIcon}
        <p className="text-base font-semibold text-textSecondary">{emptyTitle}</p>
        <p className="text-xs text-textMuted max-w-sm">{emptySubtitle}</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 pb-8">
      {items.map((media) => (
        <div
          key={media.id}
          onClick={() => onPlay(media)}
          className="group flex items-center gap-3.5 p-3 rounded-2xl bg-surface1 border border-borderYsp/70 hover:bg-surface2 cursor-pointer transition-colors"
        >
          <div
            className={`relative rounded-xl overflow-hidden bg-surface3 shrink-0 flex items-center justify-center ${
              media.mediaType === 'VIDEO' ? 'w-28 h-16' : 'w-14 h-14'
            }`}
          >
            {media.thumbnailUrl ? (
              <img src={media.thumbnailUrl} alt={media.title} className="w-full h-full object-cover" />
            ) : media.mediaType === 'AUDIO' ? (
              <Headphones className="w-6 h-6 text-amberYsp" />
            ) : (
              <Play className="w-6 h-6 text-crimson" />
            )}
            {media.durationMs > 0 && (
              <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/80 text-[10px] font-medium text-white tabular-nums">
                {FormatUtils.formatDurationMs(media.durationMs)}
              </span>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-1">
            <p className="text-sm font-semibold text-textPrimary truncate">{media.title}</p>
            <p className="text-xs text-textSecondary truncate tabular-nums">
              {media.artist} · {media.container.toUpperCase()} · {FormatUtils.formatFileSize(media.fileSizeBytes)}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
            {onPlayAudio && (
              <button
                onClick={() => onPlayAudio(media)}
                className="p-2 rounded-lg text-textSecondary hover:text-amberYsp hover:bg-surface3"
                title="Ouvir em segundo plano"
              >
                <Headphones className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={() => onAddToPlaylist(media)}
              className="p-2 rounded-lg text-textSecondary hover:text-textPrimary hover:bg-surface3"
              title="Adicionar à playlist"
            >
              <ListPlus className="w-4 h-4" />
            </button>
            <button
              onClick={() => void window.ysp.openInExplorer(media.filePath)}
              className="p-2 rounded-lg text-textSecondary hover:text-textPrimary hover:bg-surface3"
              title="Abrir no Explorer"
            >
              <FolderOpen className="w-4 h-4" />
            </button>
            <button
              onClick={() => onDelete(media)}
              className="p-2 rounded-lg text-textMuted hover:text-crimson hover:bg-surface3"
              title="Excluir arquivo"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};

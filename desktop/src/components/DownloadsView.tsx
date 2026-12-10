import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FolderOpen,
  Play,
  RefreshCw,
  Trash2,
  X,
  XCircle
} from 'lucide-react';
import type { DownloadRecord, PlayableItem } from '@shared/types';
import { FormatUtils } from '@shared/utils';

interface DownloadsViewProps {
  downloads: DownloadRecord[];
  onPlayItem: (item: PlayableItem) => void;
}

export const DownloadsView: React.FC<DownloadsViewProps> = ({ downloads, onPlayItem }) => {
  const [tab, setTab] = useState<'active' | 'completed'>('active');
  const [errorModalItem, setErrorModalItem] = useState<DownloadRecord | null>(null);

  const active = useMemo(
    () => downloads.filter((d) => d.status !== 'COMPLETED'),
    [downloads]
  );
  const completed = useMemo(
    () => downloads.filter((d) => d.status === 'COMPLETED'),
    [downloads]
  );

  const runningOrQueued = active.filter((d) => d.status === 'QUEUED' || d.status === 'RUNNING').length;
  const failedOrCanceled = active.filter((d) => d.status === 'FAILED' || d.status === 'CANCELED').length;

  const list = tab === 'active' ? active : completed;

  const playCompleted = (d: DownloadRecord) => {
    if (!d.outputFilePath) return;
    onPlayItem({
      id: d.id,
      title: d.title,
      artist: d.uploader,
      uri: window.ysp.toLocalMediaUrl(d.outputFilePath),
      filePath: d.outputFilePath,
      thumbnailUrl: d.thumbnailUrl,
      mediaType: d.mediaType,
      durationMs: d.durationSec * 1000,
      isStream: false,
      sourceUrl: d.sourceUrl
    });
  };

  return (
    <div className="h-full flex flex-col bg-obsidian">
      {/* Header */}
      <div className="flex items-center justify-between px-7 pt-6 pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-textPrimary">Downloads</h1>
        {tab === 'completed' && completed.length > 0 && (
          <button
            onClick={() => void window.ysp.clearCompletedDownloads()}
            className="text-xs font-semibold text-textSecondary hover:text-textPrimary transition-colors"
          >
            Limpar lista
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-6 px-7 border-b border-borderYsp">
        <button
          onClick={() => setTab('active')}
          className={`pb-3 text-sm font-semibold border-b-2 transition-colors ${
            tab === 'active'
              ? 'border-crimson text-crimson'
              : 'border-transparent text-textSecondary hover:text-textPrimary'
          }`}
        >
          Em andamento ({active.length})
        </button>
        <button
          onClick={() => setTab('completed')}
          className={`pb-3 text-sm font-semibold border-b-2 transition-colors ${
            tab === 'completed'
              ? 'border-crimson text-crimson'
              : 'border-transparent text-textSecondary hover:text-textPrimary'
          }`}
        >
          Concluídos ({completed.length})
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-7 py-5 space-y-3">
        {tab === 'active' && active.length > 1 && (
          <div className="flex items-center justify-between px-4 py-2.5 rounded-2xl bg-surface2 border border-borderYsp">
            <span className="text-xs font-medium text-textSecondary tabular-nums">
              {[
                runningOrQueued > 0 ? `${runningOrQueued} na fila` : null,
                failedOrCanceled > 0 ? `${failedOrCanceled} com erro` : null
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
            <div className="flex items-center gap-3">
              {failedOrCanceled > 0 && (
                <button
                  onClick={() => void window.ysp.retryAllFailed()}
                  className="text-xs font-semibold text-crimson hover:underline"
                >
                  Tentar falhas
                </button>
              )}
              {runningOrQueued > 0 && (
                <button
                  onClick={() => void window.ysp.cancelAllActive()}
                  className="text-xs font-semibold text-textSecondary hover:text-crimson"
                >
                  Cancelar tudo
                </button>
              )}
            </div>
          </div>
        )}

        {list.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center gap-2">
            <Download className="w-11 h-11 text-textMuted" />
            <p className="text-base font-semibold text-textSecondary">
              {tab === 'active' ? 'Nenhum download em andamento' : 'Nenhum download concluído ainda'}
            </p>
            <p className="text-xs text-textMuted max-w-sm">
              Busque na aba Início ou use o Navegador para salvar vídeos, músicas ou playlists inteiras.
            </p>
          </div>
        ) : (
          list.map((item) => {
            const isAudio = item.mediaType === 'AUDIO';
            const isRunning = item.status === 'RUNNING' || item.status === 'QUEUED';
            const isFailed = item.status === 'FAILED' || item.status === 'CANCELED';

            return (
              <div
                key={item.id}
                onClick={() => item.status === 'COMPLETED' && playCompleted(item)}
                className={`p-3.5 rounded-2xl bg-surface1 border border-borderYsp/70 transition-colors ${
                  item.status === 'COMPLETED' ? 'hover:bg-surface2/70 cursor-pointer' : ''
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-24 h-14 rounded-xl overflow-hidden bg-surface3 shrink-0">
                    {item.thumbnailUrl && (
                      <img src={item.thumbnailUrl} alt={item.title} className="w-full h-full object-cover" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <p className="text-sm font-semibold text-textPrimary truncate">{item.title}</p>
                    <div className="flex items-center flex-wrap gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          isAudio
                            ? 'bg-amberContainer text-amberYsp'
                            : 'bg-crimsonContainer text-crimson'
                        }`}
                      >
                        {item.formatLabel}
                      </span>
                      {item.fileSizeBytes > 0 && (
                        <span className="text-xs text-textSecondary tabular-nums">
                          {FormatUtils.formatFileSize(item.fileSizeBytes)}
                        </span>
                      )}
                      {item.playlistName && (
                        <span className="text-xs text-textMuted truncate max-w-[240px]">
                          · {item.playlistName}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    {isRunning && (
                      <button
                        onClick={() => void window.ysp.cancelDownload(item.id)}
                        className="p-2 rounded-lg text-textSecondary hover:text-crimson hover:bg-surface2"
                        title="Cancelar"
                      >
                        <XCircle className="w-5 h-5" />
                      </button>
                    )}
                    {isFailed && (
                      <>
                        <button
                          onClick={() => void window.ysp.retryDownload(item.id)}
                          className="p-2 rounded-lg text-crimson hover:bg-surface2"
                          title="Tentar novamente"
                        >
                          <RefreshCw className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => void window.ysp.removeDownload(item.id)}
                          className="p-2 rounded-lg text-textSecondary hover:text-textPrimary hover:bg-surface2"
                          title="Remover"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                    {item.status === 'COMPLETED' && (
                      <>
                        <button
                          onClick={() => playCompleted(item)}
                          className="p-2 rounded-lg text-crimson hover:bg-surface2"
                          title="Reproduzir"
                        >
                          <Play className="w-4 h-4" />
                        </button>
                        {item.outputFilePath && (
                          <button
                            onClick={() => void window.ysp.openInExplorer(item.outputFilePath!)}
                            className="p-2 rounded-lg text-textSecondary hover:text-textPrimary hover:bg-surface2"
                            title="Abrir na pasta"
                          >
                            <FolderOpen className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => void window.ysp.removeDownload(item.id)}
                          className="p-2 rounded-lg text-textMuted hover:text-textPrimary hover:bg-surface2"
                          title="Remover registro"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {isRunning && (
                  <div className="mt-3 space-y-1.5">
                    <div className="h-1.5 w-full rounded-full bg-surface3 overflow-hidden">
                      <div
                        className={`h-full bg-crimson rounded-full transition-all duration-300 ${
                          item.progress <= 0 ? 'w-1/4 animate-pulse' : ''
                        }`}
                        style={item.progress > 0 ? { width: `${Math.round(item.progress * 100)}%` } : undefined}
                      />
                    </div>
                    <p className="text-xs text-textSecondary tabular-nums">
                      {item.statusLine || 'Processando...'}
                    </p>
                  </div>
                )}

                {isFailed && (
                  <button
                    onClick={() => setErrorModalItem(item)}
                    className="mt-2.5 text-left text-xs text-crimson hover:underline line-clamp-2"
                  >
                    {item.errorMessage || 'Download interrompido'}
                  </button>
                )}

                {item.status === 'COMPLETED' && (
                  <div className="mt-2.5 flex items-center gap-1.5 text-xs text-emeraldYsp">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Salvo na biblioteca · Clique para reproduzir</span>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Full Error Details Dialog */}
      {errorModalItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setErrorModalItem(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-surface2 border border-borderYsp p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-textPrimary">Detalhes do erro</h3>
              <button onClick={() => setErrorModalItem(null)} className="text-textSecondary hover:text-textPrimary">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-textPrimary bg-obsidian p-3 rounded-xl whitespace-pre-wrap break-words max-h-60 overflow-y-auto">
              {errorModalItem.errorMessage || 'Erro desconhecido.'}
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setErrorModalItem(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-medium text-textSecondary hover:bg-surface3"
              >
                Fechar
              </button>
              <button
                onClick={() => {
                  const id = errorModalItem.id;
                  setErrorModalItem(null);
                  void window.ysp.retryDownload(id);
                }}
                className="px-4 py-2 rounded-xl bg-crimson text-white text-xs font-semibold hover:bg-crimson/90"
              >
                Tentar novamente
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

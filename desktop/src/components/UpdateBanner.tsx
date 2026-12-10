import React from 'react';
import { Download, RefreshCw, Sparkles, X } from 'lucide-react';
import type { AppUpdateState } from '@shared/types';
import { FormatUtils } from '@shared/utils';

interface UpdateBannerProps {
  state: AppUpdateState;
  onDownload: () => void;
  onCancel: () => void;
  onInstall: () => void;
  onDismiss: () => void;
}

export const UpdateBanner: React.FC<UpdateBannerProps> = ({
  state,
  onDownload,
  onCancel,
  onInstall,
  onDismiss
}) => {
  if (!state.info) return null;
  if (
    state.status !== 'available' &&
    state.status !== 'downloading' &&
    state.status !== 'downloaded'
  ) {
    return null;
  }

  const pct = Math.round(state.progress * 100);

  return (
    <div className="px-4 py-2 bg-crimsonContainer/75 border-b border-crimson/50 flex items-center justify-between gap-4 shrink-0">
      <div className="flex items-center gap-2.5 min-w-0">
        <Sparkles className="w-4 h-4 text-crimson shrink-0" />
        <div className="min-w-0">
          <p className="text-xs font-semibold text-textPrimary truncate">
            {state.status === 'downloaded'
              ? `Atualização v${state.info.latestVersion} pronta para instalar`
              : state.status === 'downloading'
                ? `Baixando YSP v${state.info.latestVersion}... ${pct}% (${FormatUtils.formatFileSize(
                    state.downloadedBytes
                  )} / ${FormatUtils.formatFileSize(state.totalBytes)})`
                : `Nova versão disponível: YSP v${state.info.latestVersion} (${FormatUtils.formatFileSize(
                    state.info.fileSizeBytes
                  )})`}
          </p>
          {state.status === 'downloading' && (
            <div className="w-64 max-w-full h-1.5 rounded-full bg-obsidian/70 overflow-hidden mt-1">
              <div
                className="h-full bg-crimson transition-all duration-150"
                style={{ width: `${Math.max(4, pct)}%` }}
              />
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {state.status === 'available' && (
          <>
            <button
              onClick={onDownload}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-crimson hover:bg-crimson/90 text-white text-xs font-semibold transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Atualizar agora
            </button>
            <button
              onClick={onDismiss}
              className="p-1.5 rounded-lg text-textSecondary hover:text-textPrimary hover:bg-surface2/70 transition-colors"
              title="Lembrar depois"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </>
        )}

        {state.status === 'downloading' && (
          <button
            onClick={onCancel}
            className="px-3 py-1.5 rounded-lg bg-surface2 hover:bg-surface3 text-textPrimary text-xs font-semibold transition-colors"
          >
            Cancelar
          </button>
        )}

        {state.status === 'downloaded' && (
          <button
            onClick={onInstall}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emeraldYsp hover:bg-emeraldYsp/90 text-obsidian text-xs font-bold transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Instalar e reiniciar
          </button>
        )}
      </div>
    </div>
  );
};

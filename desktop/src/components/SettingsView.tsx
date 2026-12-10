import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  Loader2,
  RefreshCw,
  Sparkles,
  Terminal
} from 'lucide-react';
import type { AppSettings, AppUpdateState, EngineDiagnostics, EngineKind } from '@shared/types';
import { FormatUtils } from '@shared/utils';

interface SettingsViewProps {
  settings: AppSettings;
  updateState: AppUpdateState | null;
  onDiagnosticsChanged: (diag: EngineDiagnostics) => void;
  onNotify: (msg: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  updateState,
  onDiagnosticsChanged,
  onNotify
}) => {
  const [diag, setDiag] = useState<EngineDiagnostics | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadDiagnostics = async () => {
    const info = await window.ysp.getDiagnostics();
    setDiag(info);
    onDiagnosticsChanged(info);
  };

  useEffect(() => {
    void loadDiagnostics();
  }, [settings.engine, settings.customEnginePath, settings.ffmpegPath]);

  const handleEngineSwitch = async (engine: EngineKind) => {
    setStatusMessage(null);
    await window.ysp.updateSettings({ engine, customEnginePath: '' });
  };

  const handleUpdateBinary = async () => {
    setIsUpdating(true);
    setStatusMessage('Verificando atualização do motor...');
    try {
      const res = await window.ysp.updateEngine();
      setStatusMessage(res.message);
      await loadDiagnostics();
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-7 py-6 space-y-5 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-textPrimary">Configurações</h1>
        <p className="text-sm text-textSecondary mt-0.5">
          Atualização do app, motor de download (`yt-dlp` / `youtube-dl`), pastas locais e concorrência.
        </p>
      </div>

      {/* App Auto-Update Section */}
      <section className="p-5 rounded-2xl bg-surface1 border border-borderYsp space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-base font-semibold text-textPrimary flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-crimson" />
              Atualização do Aplicativo (YSP)
            </h2>
            <p className="text-xs text-textSecondary mt-0.5 tabular-nums">
              Versão instalada: <strong className="text-textPrimary">v{updateState?.currentVersion ?? '1.0.0'}</strong>
              {' · '}
              {updateState?.isPortable ? 'Modo Portátil' : 'Instalador Windows'}
            </p>
          </div>

          <button
            disabled={updateState?.status === 'checking' || updateState?.status === 'downloading'}
            onClick={() => void window.ysp.checkForUpdates()}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface2 hover:bg-surface3 disabled:opacity-50 text-textPrimary text-xs font-semibold transition-colors"
          >
            {updateState?.status === 'checking' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            Verificar atualizações
          </button>
        </div>

        {updateState?.info && (
          <div className="p-3.5 rounded-xl bg-obsidian border border-crimson/50 space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <p className="text-sm font-bold text-textPrimary">
                  Nova versão disponível: v{updateState.info.latestVersion}
                </p>
                <p className="text-xs text-textSecondary tabular-nums">
                  {updateState.info.fileName}
                  {updateState.info.fileSizeBytes > 0
                    ? ` · ${FormatUtils.formatFileSize(updateState.info.fileSizeBytes)}`
                    : ''}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {updateState.status === 'available' && (
                  <button
                    onClick={() => void window.ysp.downloadUpdate()}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-crimson hover:bg-crimson/90 text-white text-xs font-semibold transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    Baixar atualização
                  </button>
                )}

                {updateState.status === 'downloading' && (
                  <button
                    onClick={() => void window.ysp.cancelUpdateDownload()}
                    className="px-3.5 py-2 rounded-xl bg-surface2 hover:bg-surface3 text-textPrimary text-xs font-semibold"
                  >
                    Cancelar
                  </button>
                )}

                {updateState.status === 'downloaded' && (
                  <button
                    onClick={async () => {
                      const res = await window.ysp.installUpdate();
                      onNotify(res.message);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emeraldYsp hover:bg-emeraldYsp/90 text-obsidian text-xs font-bold transition-colors"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Instalar e reiniciar
                  </button>
                )}

                <button
                  onClick={() => void window.ysp.openUpdateReleasePage()}
                  className="p-2 rounded-xl bg-surface2 hover:bg-surface3 text-textSecondary hover:text-textPrimary"
                  title="Ver release no GitHub"
                >
                  <ExternalLink className="w-4 h-4" />
                </button>
              </div>
            </div>

            {updateState.status === 'downloading' && (
              <div className="space-y-1">
                <div className="w-full h-2 rounded-full bg-surface2 overflow-hidden">
                  <div
                    className="h-full bg-crimson transition-all duration-150"
                    style={{ width: `${Math.max(3, Math.round(updateState.progress * 100))}%` }}
                  />
                </div>
                <p className="text-[11px] text-textSecondary tabular-nums">
                  {Math.round(updateState.progress * 100)}% ·{' '}
                  {FormatUtils.formatFileSize(updateState.downloadedBytes)} /{' '}
                  {FormatUtils.formatFileSize(updateState.totalBytes)}
                </p>
              </div>
            )}

            {updateState.info.notes && (
              <p className="text-xs text-textSecondary whitespace-pre-line border-t border-borderYsp pt-2.5">
                {updateState.info.notes}
              </p>
            )}
          </div>
        )}

        {updateState?.message && !updateState.info && (
          <p
            className={`text-xs font-medium ${
              updateState.status === 'error'
                ? 'text-amberYsp'
                : updateState.status === 'up-to-date'
                  ? 'text-emeraldYsp'
                  : 'text-textSecondary'
            }`}
          >
            {updateState.message}
          </p>
        )}
      </section>

      {/* Engine Section (Dual yt-dlp + youtube-dl) */}
      <section className="p-5 rounded-2xl bg-surface1 border border-borderYsp space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-textPrimary">Motor de Download</h2>
            <p className="text-xs text-textSecondary mt-0.5">
              Alterne entre o fork moderno <strong className="text-textPrimary">yt-dlp</strong> e o clássico{' '}
              <strong className="text-textPrimary">youtube-dl (ytdl-org)</strong>.
            </p>
          </div>
          <button
            disabled={isUpdating}
            onClick={handleUpdateBinary}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-crimson hover:bg-crimson/90 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
          >
            {isUpdating ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            Atualizar (-U)
          </button>
        </div>

        {/* Engine Toggle Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(['yt-dlp', 'youtube-dl'] as EngineKind[]).map((kind) => {
            const active = settings.engine === kind;
            const available = kind === 'yt-dlp' ? diag?.ytDlpAvailable : diag?.youtubeDlAvailable;
            return (
              <button
                key={kind}
                onClick={() => void handleEngineSwitch(kind)}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  active
                    ? 'bg-crimsonContainer/70 border-crimson'
                    : 'bg-surface2 border-borderYsp hover:border-textMuted'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-textPrimary">{kind}</span>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                      available
                        ? 'bg-emeraldContainer text-emeraldYsp'
                        : 'bg-surface3 text-textSecondary'
                    }`}
                  >
                    {available ? 'Detectado' : 'Não encontrado'}
                  </span>
                </div>
                <p className="text-xs text-textSecondary mt-1">
                  {kind === 'yt-dlp'
                    ? 'Recomendado · Atualizado, alta velocidade e suporte completo a playlists do YouTube.'
                    : 'Motor clássico ytdl-org/youtube-dl (pode apresentar lentidão ou erro 403 no YouTube).'}
                </p>
              </button>
            );
          })}
        </div>

        {/* Diagnostics Summary */}
        {diag && (
          <div className="p-3.5 rounded-xl bg-obsidian border border-borderYsp space-y-2 text-xs">
            <div className="flex items-center gap-2 text-textPrimary">
              <Terminal className="w-4 h-4 text-crimson" />
              <span className="font-semibold">
                Ativo: {diag.activeEngine} ({diag.version})
              </span>
            </div>
            <p className="text-textSecondary truncate">
              Executável: {diag.resolvedBinary || 'Nenhum encontrado no PATH'}
            </p>
            <div className="flex items-center gap-2">
              {diag.ffmpegAvailable ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emeraldYsp" />
                  <span className="text-emeraldYsp truncate">FFmpeg OK ({diag.ffmpegPath})</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 text-amberYsp" />
                  <span className="text-amberYsp">
                    FFmpeg não encontrado — necessário para conversão MP3 e merge de vídeo 1080p+
                  </span>
                </>
              )}
            </div>
          </div>
        )}

        {statusMessage && (
          <p className="text-xs font-medium text-crimson">{statusMessage}</p>
        )}

        {/* Custom Binary Path */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={settings.customEnginePath}
            onChange={(e) => void window.ysp.updateSettings({ customEnginePath: e.target.value })}
            placeholder="Caminho personalizado opcional (ex: C:\tools\youtube-dl.exe)"
            className="flex-1 px-3.5 py-2 rounded-xl bg-obsidian border border-borderYsp text-xs text-textPrimary placeholder:text-textMuted focus:border-crimson focus:outline-none"
          />
          <button
            onClick={async () => {
              const picked = await window.ysp.pickExecutable();
              if (picked) await window.ysp.updateSettings({ customEnginePath: picked });
            }}
            className="px-3.5 py-2 rounded-xl bg-surface2 hover:bg-surface3 text-xs font-semibold text-textPrimary"
          >
            Procurar .exe
          </button>
        </div>
      </section>

      {/* Output Directories */}
      <section className="p-5 rounded-2xl bg-surface1 border border-borderYsp space-y-4">
        <h2 className="text-base font-semibold text-textPrimary">Pastas de Armazenamento</h2>

        {[
          { label: 'Pasta de Vídeos', key: 'videoOutputDir' as const, value: settings.videoOutputDir },
          { label: 'Pasta de Áudios', key: 'audioOutputDir' as const, value: settings.audioOutputDir }
        ].map((row) => (
          <div key={row.key} className="space-y-1.5">
            <label className="text-xs font-medium text-textSecondary">{row.label}</label>
            <div className="flex items-center gap-2">
              <div className="flex-1 px-3.5 py-2 rounded-xl bg-obsidian border border-borderYsp text-xs text-textPrimary truncate">
                {row.value}
              </div>
              <button
                onClick={async () => {
                  const dir = await window.ysp.pickDirectory(row.value);
                  if (dir) await window.ysp.updateSettings({ [row.key]: dir });
                }}
                className="px-3.5 py-2 rounded-xl bg-surface2 hover:bg-surface3 text-xs font-semibold text-textPrimary"
              >
                Alterar
              </button>
              <button
                onClick={() => void window.ysp.openInExplorer(row.value)}
                className="p-2 rounded-xl bg-surface2 hover:bg-surface3 text-textSecondary hover:text-textPrimary"
                title="Abrir no Explorer"
              >
                <FolderOpen className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </section>

      {/* Preferences & Playlist Concurrency */}
      <section className="p-5 rounded-2xl bg-surface1 border border-borderYsp space-y-4">
        <h2 className="text-base font-semibold text-textPrimary">Preferências de Download & Playlists</h2>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-textPrimary">Embutir capa e metadados</p>
            <p className="text-xs text-textSecondary">
              Adiciona título, artista e thumbnail no arquivo MP3, M4A ou MP4.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.embedMetadataAndThumbnail}
            onChange={(e) =>
              void window.ysp.updateSettings({ embedMetadataAndThumbnail: e.target.checked })
            }
            className="accent-[#FF3B5C] w-5 h-5"
          />
        </label>

        <div className="space-y-2 pt-2 border-t border-borderYsp">
          <p className="text-sm font-medium text-textPrimary">Downloads simultâneos em lote / playlist</p>
          <div className="flex gap-2">
            {[
              { count: 1, label: '1 · Sequencial (Seguro)' },
              { count: 2, label: '2 · Balanceado' },
              { count: 3, label: '3 · Rápido' }
            ].map((opt) => (
              <button
                key={opt.count}
                onClick={() => void window.ysp.updateSettings({ playlistMaxConcurrent: opt.count })}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                  settings.playlistMaxConcurrent === opt.count
                    ? 'bg-crimsonContainer border-crimson text-white'
                    : 'bg-surface2 border-borderYsp text-textSecondary hover:text-textPrimary'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* SAC / Bug Report & Suggestions */}
      <section className="p-5 rounded-2xl bg-surface1 border border-borderYsp space-y-3">
        <div>
          <h2 className="text-base font-semibold text-textPrimary">SAC — Sugestões &amp; Relatar Bug</h2>
          <p className="text-xs text-textSecondary mt-0.5">
            Encontrou um erro ou quer sugerir um recurso novo? O formulário já abre preenchido com sua versão (v
            {updateState?.currentVersion ?? '1.1.3'}).
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => {
              const v = encodeURIComponent(updateState?.currentVersion ?? '1.1.3');
              void window.ysp.openExternalUrl(
                `https://jonasmikea.github.io/Projetos_DEV_JM/sac.html?app=ysp-desktop&platform=Windows&v=${v}&kind=bug`
              );
            }}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-crimson hover:bg-crimson/90 text-white text-xs font-semibold transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Relatar Bug / Erro
          </button>
          <button
            onClick={() => {
              const v = encodeURIComponent(updateState?.currentVersion ?? '1.1.3');
              void window.ysp.openExternalUrl(
                `https://jonasmikea.github.io/Projetos_DEV_JM/sac.html?app=ysp-desktop&platform=Windows&v=${v}&kind=sugestao`
              );
            }}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface2 hover:bg-surface3 text-textPrimary text-xs font-semibold transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Enviar Sugestão
          </button>
        </div>
      </section>
    </div>
  );
};

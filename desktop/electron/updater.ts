import { app, shell } from 'electron';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { AppUpdateState } from '../shared/types';
import {
  type GitHubReleaseRecord,
  formatSemver,
  selectDesktopRelease
} from '../shared/updaterUtils';

const RELEASES_API_URL =
  'https://api.github.com/repos/jonasmikea/Projetos_DEV_JM/releases?per_page=25';
const SUPABASE_DOWNLOAD_EVENTS_URL =
  'https://djwjcqxacljopphowbfk.supabase.co/rest/v1/download_events';
const SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_mSvpSyjMSJF6qYm6iEWM1A_oNTC-exP';

type UpdateListener = (state: AppUpdateState) => void;

export class AppUpdater {
  private state: AppUpdateState;
  private listeners = new Set<UpdateListener>();
  private downloadAbort: AbortController | null = null;

  constructor() {
    const isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_DIR);
    this.state = {
      status: 'idle',
      currentVersion: formatSemver(app.getVersion()),
      isPortable,
      progress: 0,
      downloadedBytes: 0,
      totalBytes: 0
    };
  }

  getState(): AppUpdateState {
    return { ...this.state };
  }

  subscribe(listener: UpdateListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private setState(patch: Partial<AppUpdateState>): AppUpdateState {
    this.state = { ...this.state, ...patch };
    const snapshot = this.getState();
    for (const cb of this.listeners) {
      cb(snapshot);
    }
    return snapshot;
  }

  async checkForUpdates(silent = false): Promise<AppUpdateState> {
    if (this.state.status === 'checking' || this.state.status === 'downloading') {
      return this.getState();
    }

    if (!silent) {
      this.setState({
        status: 'checking',
        message: 'Verificando novas versões no GitHub...'
      });
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12_000);
      const response = await fetch(RELEASES_API_URL, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': `YSP-Desktop/${this.state.currentVersion}`
        },
        signal: controller.signal
      });
      clearTimeout(timeout);

      if (!response.ok) {
        throw new Error(`GitHub respondeu com HTTP ${response.status}`);
      }

      const releases = (await response.json()) as GitHubReleaseRecord[];
      const updateInfo = selectDesktopRelease(
        Array.isArray(releases) ? releases : [],
        this.state.currentVersion,
        this.state.isPortable
      );

      if (!updateInfo) {
        return this.setState({
          status: 'up-to-date',
          info: undefined,
          progress: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          downloadedFilePath: undefined,
          checkedAt: Date.now(),
          message: `Você já está na versão mais recente (v${this.state.currentVersion}).`
        });
      }

      return this.setState({
        status: 'available',
        info: updateInfo,
        progress: 0,
        downloadedBytes: 0,
        totalBytes: updateInfo.fileSizeBytes,
        downloadedFilePath: undefined,
        checkedAt: Date.now(),
        message: `Nova versão v${updateInfo.latestVersion} disponível!`
      });
    } catch (err) {
      if (silent) {
        return this.getState();
      }
      const msg =
        err instanceof Error && err.name === 'AbortError'
          ? 'Tempo esgotado ao verificar atualizações. Verifique sua conexão.'
          : err instanceof Error
            ? `Não foi possível verificar atualizações (${err.message}).`
            : 'Falha ao verificar atualizações.';
      return this.setState({
        status: 'error',
        checkedAt: Date.now(),
        message: msg
      });
    }
  }

  async downloadUpdate(): Promise<AppUpdateState> {
    const info = this.state.info;
    if (!info) {
      return this.setState({
        status: 'error',
        message: 'Nenhuma atualização disponível para baixar.'
      });
    }
    if (this.state.status === 'downloading') {
      return this.getState();
    }

    const updatesDir = path.join(app.getPath('temp'), 'ysp-updates');
    fs.mkdirSync(updatesDir, { recursive: true });
    const safeFileName = path.basename(info.fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
    const targetPath = path.join(updatesDir, safeFileName);
    const partPath = `${targetPath}.part`;

    this.downloadAbort = new AbortController();
    void this.recordDownloadEvent(info);
    this.setState({
      status: 'downloading',
      progress: 0,
      downloadedBytes: 0,
      totalBytes: info.fileSizeBytes,
      downloadedFilePath: undefined,
      message: `Baixando ${info.fileName}...`
    });

    let writeStream: fs.WriteStream | null = null;
    try {
      const response = await fetch(info.downloadUrl, {
        headers: {
          'User-Agent': `YSP-Desktop/${this.state.currentVersion}`
        },
        redirect: 'follow',
        signal: this.downloadAbort.signal
      });

      if (!response.ok || !response.body) {
        throw new Error(`HTTP ${response.status} ao baixar atualização`);
      }

      const contentLen = Number(response.headers.get('content-length') || 0);
      const totalBytes = contentLen > 0 ? contentLen : info.fileSizeBytes;

      writeStream = fs.createWriteStream(partPath);
      const reader = response.body.getReader();
      let downloaded = 0;
      let lastEmit = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          downloaded += value.byteLength;
          if (!writeStream.write(Buffer.from(value))) {
            await new Promise<void>((resolve) => writeStream!.once('drain', resolve));
          }
          const now = Date.now();
          if (now - lastEmit >= 120) {
            lastEmit = now;
            this.setState({
              status: 'downloading',
              downloadedBytes: downloaded,
              totalBytes,
              progress: totalBytes > 0 ? Math.min(0.99, downloaded / totalBytes) : 0
            });
          }
        }
      }

      await new Promise<void>((resolve, reject) => {
        writeStream!.end(() => resolve());
        writeStream!.on('error', reject);
      });
      writeStream = null;

      if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
      fs.renameSync(partPath, targetPath);

      this.downloadAbort = null;
      return this.setState({
        status: 'downloaded',
        progress: 1,
        downloadedBytes: downloaded,
        totalBytes: totalBytes || downloaded,
        downloadedFilePath: targetPath,
        message: `v${info.latestVersion} pronta para instalar!`
      });
    } catch (err) {
      if (writeStream) {
        writeStream.destroy();
      }
      if (fs.existsSync(partPath)) {
        try {
          fs.unlinkSync(partPath);
        } catch {
          // ignore cleanup failure
        }
      }
      const aborted = err instanceof Error && err.name === 'AbortError';
      this.downloadAbort = null;
      if (aborted) {
        return this.setState({
          status: 'available',
          progress: 0,
          downloadedBytes: 0,
          message: 'Download cancelado.'
        });
      }
      return this.setState({
        status: 'error',
        progress: 0,
        message:
          err instanceof Error
            ? `Erro ao baixar atualização: ${err.message}`
            : 'Erro ao baixar atualização.'
      });
    }
  }

  cancelDownload(): AppUpdateState {
    if (this.downloadAbort) {
      this.downloadAbort.abort();
      this.downloadAbort = null;
    }
    return this.getState();
  }

  installDownloadedUpdate(): { ok: boolean; message: string } {
    const filePath = this.state.downloadedFilePath;
    if (!filePath || !fs.existsSync(filePath)) {
      return {
        ok: false,
        message: 'Arquivo de atualização não encontrado. Baixe novamente.'
      };
    }

    try {
      if (this.state.isPortable) {
        shell.showItemInFolder(filePath);
      }
      const child = spawn(filePath, [], {
        detached: true,
        stdio: 'ignore'
      });
      child.unref();

      setTimeout(() => {
        app.quit();
      }, 300);

      return {
        ok: true,
        message: this.state.isPortable
          ? 'Nova versão portátil iniciada! Encerrando versão anterior...'
          : 'Instalador iniciado! Encerrando o YSP para concluir a atualização...'
      };
    } catch (err) {
      return {
        ok: false,
        message:
          err instanceof Error
            ? `Não foi possível iniciar o instalador: ${err.message}`
            : 'Não foi possível iniciar o instalador.'
      };
    }
  }

  private async recordDownloadEvent(info: NonNullable<AppUpdateState['info']>): Promise<void> {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5_000);
      await fetch(SUPABASE_DOWNLOAD_EVENTS_URL, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal'
        },
        body: JSON.stringify({
          project_slug: 'ysp-desktop',
          platform: info.isPortable ? 'Windows (Portátil)' : 'Windows (Instalador)',
          app_version: info.latestVersion,
          file_name: info.fileName,
          source: 'auto-updater-pc'
        }),
        signal: controller.signal
      });
      clearTimeout(timer);
    } catch {
      // Telemetry must never interrupt an update download
    }
  }

  openReleasePage(): void {
    const url =
      this.state.info?.releasePageUrl ||
      'https://github.com/jonasmikea/Projetos_DEV_JM/releases';
    void shell.openExternal(url);
  }
}

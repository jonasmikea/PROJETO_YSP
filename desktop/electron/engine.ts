import { spawn, execFile, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppSettings,
  EngineDiagnostics,
  EngineKind,
  ExtractedMediaInfo,
  ExtractedPlaylistInfo,
  FormatOption,
  PlaylistEntryItem,
  SearchResultItem
} from '../shared/types';
import {
  FormatMapper,
  UrlDetector,
  extractCleanError,
  type RawFormatInfo
} from '../shared/utils';
import { SpotifyResolver } from './spotifyResolver';

interface ExecResult {
  stdout: string;
  stderr: string;
  code: number;
}

const PROGRESS_REGEX = /\[download\]\s+(\d+(?:\.\d+)?)%(?:.*?ETA\s+([0-9:]+|Unknown))?/i;

export class MediaDownloadEngine {
  private readonly activeProcesses = new Map<string, ChildProcessWithoutNullStreams>();
  private readonly userDataDir?: string;

  constructor(userDataDir?: string) {
    this.userDataDir = userDataDir;
  }

  getManagedBinDir(): string | null {
    if (!this.userDataDir) return null;
    return path.join(this.userDataDir, 'bin');
  }

  resolveBundledBinary(fileName: string): string | null {
    const candidates: string[] = [];
    const managedDir = this.getManagedBinDir();
    if (managedDir) candidates.push(path.join(managedDir, fileName));
    if (process.resourcesPath) candidates.push(path.join(process.resourcesPath, 'bin', fileName));
    candidates.push(path.join(__dirname, '..', '..', 'bin', fileName));
    candidates.push(path.join(process.cwd(), 'bin', fileName));

    for (const candidate of candidates) {
      if (candidate && fs.existsSync(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  async resolveFfmpegPath(settings: AppSettings): Promise<string | null> {
    if (settings.ffmpegPath.trim() && fs.existsSync(settings.ffmpegPath.trim())) {
      return settings.ffmpegPath.trim();
    }
    const bundled = this.resolveBundledBinary(process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
    if (bundled) return bundled;
    return this.which('ffmpeg');
  }

  private runCommand(binary: string, args: string[], timeoutMs = 90_000): Promise<ExecResult> {
    return new Promise((resolve, reject) => {
      const child = spawn(binary, args, {
        windowsHide: true,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' }
      });

      let stdout = '';
      let stderr = '';
      let timedOut = false;

      const timer = setTimeout(() => {
        timedOut = true;
        this.killProcessTree(child);
      }, timeoutMs);

      child.stdout.on('data', (chunk) => {
        stdout += chunk.toString('utf-8');
      });
      child.stderr.on('data', (chunk) => {
        stderr += chunk.toString('utf-8');
      });
      child.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        if (timedOut) {
          reject(new Error('Tempo limite excedido ao executar o motor de download.'));
        } else {
          resolve({ stdout, stderr, code: code ?? 1 });
        }
      });
    });
  }

  private async probeBinary(command: string): Promise<{ available: boolean; version: string; path: string }> {
    const resolved = await this.which(command);
    if (!resolved) return { available: false, version: 'Não instalado', path: '' };
    const isFfmpeg = /ffmpeg/i.test(path.basename(resolved));
    try {
      const res = await this.runCommand(resolved, [isFfmpeg ? '-version' : '--version'], 10_000);
      const ver = res.stdout.trim().split(/\r?\n/)[0] || res.stderr.trim().split(/\r?\n/)[0] || 'Disponível';
      return { available: res.code === 0, version: ver, path: resolved };
    } catch {
      return { available: false, version: 'Indisponível', path: resolved };
    }
  }

  private which(bin: string): Promise<string | null> {
    if (!bin) return Promise.resolve(null);
    if (fs.existsSync(bin)) return Promise.resolve(bin);
    const lower = bin.toLowerCase();
    if (lower === 'yt-dlp' || lower === 'yt-dlp.exe') {
      const bundled = this.resolveBundledBinary(process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
      if (bundled) return Promise.resolve(bundled);
    }
    if (lower === 'ffmpeg' || lower === 'ffmpeg.exe') {
      const bundled = this.resolveBundledBinary(process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
      if (bundled) return Promise.resolve(bundled);
    }
    return new Promise((resolve) => {
      const cmd = process.platform === 'win32' ? 'where.exe' : 'which';
      execFile(cmd, [bin], { windowsHide: true }, (err, stdout) => {
        if (err || !stdout.trim()) return resolve(null);
        const first = stdout.trim().split(/\r?\n/)[0]?.trim();
        resolve(first || null);
      });
    });
  }

  async resolveEngineBinary(settings: AppSettings): Promise<{ binary: string; engine: EngineKind }> {
    if (settings.customEnginePath.trim() && fs.existsSync(settings.customEnginePath.trim())) {
      const lower = path.basename(settings.customEnginePath.trim()).toLowerCase();
      const inferred: EngineKind = lower.includes('youtube-dl') && !lower.includes('yt-dlp') ? 'youtube-dl' : settings.engine;
      return { binary: settings.customEnginePath.trim(), engine: inferred };
    }

    const preferred = await this.which(settings.engine);
    if (preferred) return { binary: preferred, engine: settings.engine };

    // Fallback to the alternate engine if installed
    const fallbackKind: EngineKind = settings.engine === 'yt-dlp' ? 'youtube-dl' : 'yt-dlp';
    const fallback = await this.which(fallbackKind);
    if (fallback) return { binary: fallback, engine: fallbackKind };

    throw new Error(
      `Motor ${settings.engine} não encontrado no PATH. Instale yt-dlp ou youtube-dl ou informe o caminho do executável nas Configurações.`
    );
  }

  async getDiagnostics(settings: AppSettings): Promise<EngineDiagnostics> {
    const [ytDlp, youtubeDl, ffmpeg] = await Promise.all([
      this.probeBinary('yt-dlp'),
      this.probeBinary('youtube-dl'),
      this.probeBinary(settings.ffmpegPath.trim() || 'ffmpeg')
    ]);

    let resolvedBinary = '';
    let version = 'Não encontrado';
    let activeEngine = settings.engine;

    if (settings.customEnginePath.trim() && fs.existsSync(settings.customEnginePath.trim())) {
      const custom = await this.probeBinary(settings.customEnginePath.trim());
      resolvedBinary = custom.path;
      version = custom.version;
    } else if (settings.engine === 'yt-dlp' && ytDlp.available) {
      resolvedBinary = ytDlp.path;
      version = ytDlp.version;
    } else if (settings.engine === 'youtube-dl' && youtubeDl.available) {
      resolvedBinary = youtubeDl.path;
      version = youtubeDl.version;
    } else if (ytDlp.available) {
      activeEngine = 'yt-dlp';
      resolvedBinary = ytDlp.path;
      version = ytDlp.version;
    } else if (youtubeDl.available) {
      activeEngine = 'youtube-dl';
      resolvedBinary = youtubeDl.path;
      version = youtubeDl.version;
    }

    return {
      activeEngine,
      resolvedBinary,
      version,
      ytDlpAvailable: ytDlp.available,
      youtubeDlAvailable: youtubeDl.available,
      ffmpegAvailable: ffmpeg.available,
      ffmpegPath: ffmpeg.path
    };
  }

  static isPipManagedOutput(output: string): boolean {
    return /installed\s+yt-dlp\s+with\s+pip|wheel\s+from\s+pypi|use\s+that\s+to\s+update/i.test(output);
  }

  static shouldRetryWithImpersonate(url: string, errorText: string): boolean {
    const isStrictSite = /(?:tiktok\.com|instagram\.com|x\.com|twitter\.com)/i.test(url);
    const isWebpageOrAntiBot =
      /unexpected\s+response\s+from\s+webpage|impersonat|http\s+error\s+403|unable\s+to\s+extract\s+webpage/i.test(
        errorText
      );
    return isStrictSite && isWebpageOrAntiBot;
  }

  async updateEngine(settings: AppSettings): Promise<{ ok: boolean; message: string }> {
    try {
      const resolved = await this.resolveEngineBinary(settings);
      let binary = resolved.binary;
      const engine = resolved.engine;

      // If bundled inside read-only resourcesPath, copy to writable userData/bin before self-updating
      const managedDir = this.getManagedBinDir();
      if (
        engine === 'yt-dlp' &&
        managedDir &&
        process.resourcesPath &&
        path.resolve(binary).toLowerCase().startsWith(path.resolve(process.resourcesPath).toLowerCase())
      ) {
        fs.mkdirSync(managedDir, { recursive: true });
        const writableCopy = path.join(managedDir, path.basename(binary));
        fs.copyFileSync(binary, writableCopy);
        binary = writableCopy;
      }

      const res = await this.runCommand(binary, ['-U'], 120_000);
      const output = (res.stdout + '\n' + res.stderr).trim();

      if (engine === 'yt-dlp' && MediaDownloadEngine.isPipManagedOutput(output)) {
        const pythonCandidates = process.platform === 'win32' ? ['python', 'py', 'python3'] : ['python3', 'python'];
        for (const py of pythonCandidates) {
          const pyPath = await this.which(py);
          if (!pyPath) continue;
          const pipRes = await this.runCommand(
            pyPath,
            ['-m', 'pip', 'install', '-U', 'yt-dlp[default,curl-cffi]'],
            180_000
          );
          if (pipRes.code === 0) {
            const ver = await this.probeBinary(binary);
            return {
              ok: true,
              message: `yt-dlp atualizado via pip com suporte curl_cffi (${ver.version}).`
            };
          }
        }
      }

      if (res.code === 0) {
        const lastLine = output.split(/\r?\n/).filter(Boolean).slice(-1)[0] || `${engine} atualizado.`;
        return { ok: true, message: lastLine };
      }
      return { ok: false, message: extractCleanError(output) };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Falha ao atualizar motor.' };
    }
  }

  static assertHttpUrl(rawUrl: string): string {
    if (typeof rawUrl !== 'string') {
      throw new Error('URL inválida: apenas protocolos HTTP e HTTPS são permitidos.');
    }
    const trimmed = rawUrl.trim();
    if (!/^https?:\/\//i.test(trimmed) || /[\r\n\0]/.test(trimmed)) {
      throw new Error('URL inválida: apenas protocolos HTTP e HTTPS são permitidos.');
    }
    return trimmed;
  }

  async searchYouTube(query: string, settings: AppSettings, limit = 15): Promise<SearchResultItem[]> {
    const cleanQuery = typeof query === 'string' ? query.replace(/[\r\n\0]/g, ' ').trim() : '';
    if (!cleanQuery) return [];
    const { binary } = await this.resolveEngineBinary(settings);
    const res = await this.runCommand(
      binary,
      ['--flat-playlist', '--dump-json', '--no-warnings', '--skip-download', '--', `ytsearch${limit}:${cleanQuery}`],
      60_000
    );
    if (res.code !== 0 && !res.stdout.trim()) {
      throw new Error(extractCleanError(res.stderr));
    }
    return this.parseSearchJsonLines(res.stdout);
  }

  async resolveSpotifyTrackToYouTubeUrl(
    title: string,
    artist: string,
    durationSec: number,
    settings: AppSettings
  ): Promise<string> {
    const topicQuery = SpotifyResolver.buildTopicSearchQuery(title, artist);
    const topicCandidates = await this.searchYouTube(topicQuery, settings, 6).catch(() => []);
    const bestTopic = SpotifyResolver.pickBestYouTubeMatch(topicCandidates, title, artist, durationSec);
    const bestTopicScore = bestTopic
      ? SpotifyResolver.scoreYouTubeCandidate({
          candidateTitle: bestTopic.title,
          candidateChannel: bestTopic.uploader,
          candidateDurationSec: bestTopic.durationSec,
          spotifyTitle: title,
          spotifyArtist: artist,
          spotifyDurationSec: durationSec
        })
      : Number.NEGATIVE_INFINITY;

    if (bestTopic && bestTopicScore >= 40) {
      return bestTopic.webpageUrl;
    }

    const audioQuery = SpotifyResolver.buildAudioSearchQuery(title, artist);
    const audioCandidates = await this.searchYouTube(audioQuery, settings, 6).catch(() => []);
    const seen = new Set<string>();
    const combined: SearchResultItem[] = [];
    for (const c of [...topicCandidates, ...audioCandidates]) {
      if (!seen.has(c.id)) {
        seen.add(c.id);
        combined.push(c);
      }
    }

    const bestOverall = SpotifyResolver.pickBestYouTubeMatch(combined, title, artist, durationSec);
    if (!bestOverall) {
      throw new Error(SpotifyResolver.unavailableTrackMessage(title, artist));
    }
    return bestOverall.webpageUrl;
  }

  async extractMediaInfo(url: string, settings: AppSettings): Promise<ExtractedMediaInfo> {
    const safeUrl = MediaDownloadEngine.assertHttpUrl(url);
    if (SpotifyResolver.isSpotifyUrl(safeUrl)) {
      const track = await SpotifyResolver.fetchTrackMetadata(safeUrl);
      const matchedUrl = await this.resolveSpotifyTrackToYouTubeUrl(
        track.title,
        track.artist,
        track.durationSec,
        settings
      );
      const ytInfo = await this.extractMediaInfoInternal(matchedUrl, settings);
      return {
        ...ytInfo,
        sourceUrl: matchedUrl,
        title: track.title,
        uploader: track.artist,
        durationSec: track.durationSec > 0 ? track.durationSec : ytInfo.durationSec,
        thumbnailUrl: track.coverUrl || ytInfo.thumbnailUrl,
        extractor: 'Spotify → YouTube Music'
      };
    }
    return this.extractMediaInfoInternal(safeUrl, settings);
  }

  private async extractMediaInfoInternal(url: string, settings: AppSettings): Promise<ExtractedMediaInfo> {
    const safeUrl = MediaDownloadEngine.assertHttpUrl(url);
    const { binary, engine } = await this.resolveEngineBinary(settings);
    const baseArgs = ['--no-playlist', '--dump-single-json', '--no-warnings', '--skip-download'];
    let res = await this.runCommand(binary, [...baseArgs, '--', safeUrl], 60_000);

    if ((res.code !== 0 || !res.stdout.trim()) && engine === 'yt-dlp') {
      const firstErr = res.stderr || res.stdout;
      if (MediaDownloadEngine.shouldRetryWithImpersonate(safeUrl, firstErr)) {
        const retryRes = await this.runCommand(
          binary,
          [...baseArgs, '--impersonate', 'chrome', '--', safeUrl],
          60_000
        );
        if (retryRes.code === 0 && retryRes.stdout.trim()) {
          res = retryRes;
        }
      }
    }

    if (res.code !== 0 || !res.stdout.trim()) {
      const rawErr = extractCleanError(res.stderr || res.stdout);
      if (MediaDownloadEngine.shouldRetryWithImpersonate(url, rawErr)) {
        throw new Error(
          `${rawErr} — Dica: abra Configurações e clique em "Atualizar (-U)" para atualizar o yt-dlp e o suporte curl_cffi.`
        );
      }
      throw new Error(rawErr);
    }

    const jsonLine = res.stdout
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.startsWith('{') && l.endsWith('}'));
    if (!jsonLine) throw new Error('Resposta JSON inválida do extrator.');

    const info = JSON.parse(jsonLine) as Record<string, any>;
    const rawFormats: RawFormatInfo[] = Array.isArray(info.formats)
      ? info.formats.map((f: any) => ({
          formatId: f.format_id,
          ext: f.ext,
          protocol: f.protocol,
          width: typeof f.width === 'number' ? f.width : undefined,
          height: typeof f.height === 'number' ? f.height : undefined,
          fps: typeof f.fps === 'number' ? f.fps : undefined,
          vcodec: f.vcodec,
          acodec: f.acodec,
          abr: typeof f.abr === 'number' ? f.abr : undefined,
          fileSizeBytes:
            typeof f.filesize === 'number' && f.filesize > 0
              ? f.filesize
              : typeof f.filesize_approx === 'number' && f.filesize_approx > 0
                ? f.filesize_approx
                : undefined,
          url: f.url
        }))
      : [];

    const durationSec = typeof info.duration === 'number' ? Math.max(0, Math.floor(info.duration)) : 0;
    const thumbnailUrl = this.pickThumbnail(info);
    const bestVideo = FormatMapper.pickBestDirectVideoStream(rawFormats, info.url);
    const bestAudioUrl = FormatMapper.pickBestDirectAudioStreamUrl(rawFormats, info.url);

    return {
      sourceUrl: url,
      title: info.title || 'Mídia sem título',
      uploader: info.uploader || info.channel || info.extractor || 'Web',
      durationSec,
      thumbnailUrl,
      extractor: info.extractor || 'generic',
      directVideoStreamUrl: bestVideo.url,
      directVideoHasAudio: bestVideo.hasAudio,
      directAudioStreamUrl: bestAudioUrl,
      videoOptions: FormatMapper.buildVideoOptions(rawFormats),
      audioOptions: FormatMapper.buildAudioOptions(durationSec)
    };
  }

  async extractPlaylistInfo(url: string, settings: AppSettings): Promise<ExtractedPlaylistInfo> {
    const safeUrl = MediaDownloadEngine.assertHttpUrl(url);
    if (SpotifyResolver.isSpotifyUrl(safeUrl)) {
      const collection = await SpotifyResolver.fetchCollectionMetadata(safeUrl);
      return SpotifyResolver.toExtractedPlaylistInfo(collection);
    }
    const { binary } = await this.resolveEngineBinary(settings);
    const canonical = MediaDownloadEngine.assertHttpUrl(UrlDetector.toCanonicalPlaylistUrl(safeUrl));
    const res = await this.runCommand(
      binary,
      ['--flat-playlist', '--dump-single-json', '--no-warnings', '--skip-download', '--ignore-errors', '--', canonical],
      90_000
    );
    if (res.code !== 0 && !res.stdout.trim()) {
      throw new Error(extractCleanError(res.stderr));
    }
    const parsed = this.parsePlaylistJson(canonical, res.stdout);
    if (!parsed) throw new Error('Não foi possível ler os itens desta playlist.');
    return parsed;
  }

  buildDownloadArgs(params: {
    engine: EngineKind;
    sourceUrl: string;
    option: FormatOption;
    outputTemplate: string;
    embedMetadata: boolean;
    includeThumbnail: boolean;
    ffmpegPath?: string;
  }): string[] {
    const args: string[] = [
      '--no-playlist',
      '--no-warnings',
      '--no-mtime',
      '--no-part',
      '--newline',
      '--retries',
      '3',
      '--fragment-retries',
      '3',
      '-f',
      params.option.formatSelector,
      '-o',
      params.outputTemplate
    ];

    if (params.engine === 'yt-dlp') {
      args.push('--force-overwrites', '--extractor-retries', '3');
    }

    if (params.ffmpegPath?.trim()) {
      args.push('--ffmpeg-location', params.ffmpegPath.trim());
    }

    if (params.option.mediaType === 'AUDIO') {
      args.push(
        '-x',
        '--audio-format',
        params.option.audioFormat || 'mp3',
        '--audio-quality',
        params.option.audioQuality || '192K'
      );
    } else {
      args.push('--merge-output-format', params.option.container || 'mp4');
    }

    if (params.embedMetadata) {
      args.push('--add-metadata');
    }
    if (params.includeThumbnail && params.option.container !== 'wav') {
      args.push('--embed-thumbnail');
      if (params.engine === 'yt-dlp') {
        args.push('--convert-thumbnails', 'jpg');
      }
    }

    const safeUrl = MediaDownloadEngine.assertHttpUrl(params.sourceUrl);
    args.push('--', safeUrl);
    return args;
  }

  async executeDownload(params: {
    downloadId: string;
    sourceUrl: string;
    titleHint?: string;
    artistHint?: string;
    durationSecHint?: number;
    option: FormatOption;
    outputDir: string;
    safeBaseName: string;
    settings: AppSettings;
    onProgress: (progress: number, etaText: string, statusLine: string) => void;
  }): Promise<{ filePath: string; fileSizeBytes: number; extension: string }> {
    const { binary, engine } = await this.resolveEngineBinary(params.settings);
    const resolvedFfmpeg = await this.resolveFfmpegPath(params.settings);
    const workDir = path.join(params.outputDir, `.ysp_tmp_${params.downloadId.slice(0, 8)}`);
    fs.mkdirSync(workDir, { recursive: true });

    let effectiveSourceUrl = params.sourceUrl;
    if (SpotifyResolver.isSpotifyUrl(effectiveSourceUrl)) {
      params.onProgress(0.02, '', 'Buscando áudio oficial (Spotify → YT Music)...');
      if (params.titleHint?.trim() && params.artistHint?.trim()) {
        effectiveSourceUrl = await this.resolveSpotifyTrackToYouTubeUrl(
          params.titleHint.trim(),
          params.artistHint.trim(),
          params.durationSecHint ?? 0,
          params.settings
        );
      } else {
        const trackMeta = await SpotifyResolver.fetchTrackMetadata(effectiveSourceUrl);
        effectiveSourceUrl = await this.resolveSpotifyTrackToYouTubeUrl(
          trackMeta.title,
          trackMeta.artist,
          trackMeta.durationSec,
          params.settings
        );
      }
    }

    const runAttempt = (includeThumbnail: boolean): Promise<void> =>
      new Promise((resolve, reject) => {
        const outputTemplate = path.join(workDir, `${params.safeBaseName}.%(ext)s`);
        const args = this.buildDownloadArgs({
          engine,
          sourceUrl: effectiveSourceUrl,
          option: params.option,
          outputTemplate,
          embedMetadata: params.settings.embedMetadataAndThumbnail,
          includeThumbnail,
          ffmpegPath: resolvedFfmpeg || params.settings.ffmpegPath
        });

        const child = spawn(binary, args, {
          windowsHide: true,
          env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' }
        });
        this.activeProcesses.set(params.downloadId, child);

        let stderrBuf = '';
        let lastEmit = 0;

        const handleLine = (line: string) => {
          const trimmed = line.trim();
          if (!trimmed) return;

          if (/\[ExtractAudio\]|\[Merger\]|\[EmbedThumbnail\]|ffmpeg/i.test(trimmed)) {
            params.onProgress(0.96, '', 'Processando mídia (FFmpeg)...');
            return;
          }

          const match = trimmed.match(PROGRESS_REGEX);
          if (match) {
            const now = Date.now();
            const pct = Math.min(100, Math.max(0, parseFloat(match[1])));
            const eta = match[2] && match[2] !== 'Unknown' ? match[2] : '';
            if (now - lastEmit >= 250 || pct >= 99.5) {
              lastEmit = now;
              const statusLine = eta ? `${Math.round(pct)}% · Restam ${eta}` : `${Math.round(pct)}% baixado`;
              params.onProgress(pct / 100, eta, statusLine);
            }
          }
        };

        let stdoutPending = '';
        child.stdout.on('data', (chunk) => {
          stdoutPending += chunk.toString('utf-8');
          const lines = stdoutPending.split(/\r?\n/);
          stdoutPending = lines.pop() ?? '';
          lines.forEach(handleLine);
        });

        child.stderr.on('data', (chunk) => {
          const text = chunk.toString('utf-8');
          stderrBuf += text;
          text.split(/\r?\n/).forEach(handleLine);
        });

        child.on('error', (err) => {
          this.activeProcesses.delete(params.downloadId);
          reject(err);
        });

        child.on('close', (code) => {
          this.activeProcesses.delete(params.downloadId);
          if (stdoutPending) handleLine(stdoutPending);
          if (code === 0) resolve();
          else reject(new Error(extractCleanError(stderrBuf) || `Processo encerrado com código ${code}`));
        });
      });

    try {
      try {
        await runAttempt(params.settings.embedMetadataAndThumbnail);
      } catch (firstErr) {
        const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
        const isPostProc = /Postprocessing|thumbnail|mutagen|AtomicParsley/i.test(msg);
        if (isPostProc && params.settings.embedMetadataAndThumbnail) {
          params.onProgress(0.9, '', 'Finalizando sem capa embutida...');
          this.clearDirContents(workDir);
          await runAttempt(false);
        } else {
          throw firstErr;
        }
      }

      const files = fs
        .readdirSync(workDir)
        .map((name) => path.join(workDir, name))
        .filter((full) => fs.statSync(full).isFile())
        .filter((full) => !/\.(part|ytdl|jpg|jpeg|png|webp|info|json)$/i.test(full))
        .sort((a, b) => fs.statSync(b).size - fs.statSync(a).size);

      const produced = files[0];
      if (!produced) {
        throw new Error('Arquivo final não encontrado após o download.');
      }

      const ext = path.extname(produced).replace('.', '').toLowerCase() || params.option.container;
      fs.mkdirSync(params.outputDir, { recursive: true });
      const finalPath = this.uniqueDestinationPath(params.outputDir, `${params.safeBaseName}.${ext}`);
      fs.renameSync(produced, finalPath);
      const stat = fs.statSync(finalPath);
      return { filePath: finalPath, fileSizeBytes: stat.size, extension: ext };
    } finally {
      try {
        fs.rmSync(workDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }
  }

  cancelProcess(downloadId: string): boolean {
    const child = this.activeProcesses.get(downloadId);
    if (!child) return false;
    this.killProcessTree(child);
    this.activeProcesses.delete(downloadId);
    return true;
  }

  private killProcessTree(child: ChildProcessWithoutNullStreams): void {
    try {
      if (process.platform === 'win32' && child.pid) {
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
      } else {
        child.kill('SIGKILL');
      }
    } catch {
      // ignore
    }
  }

  private clearDirContents(dir: string): void {
    try {
      for (const name of fs.readdirSync(dir)) {
        fs.rmSync(path.join(dir, name), { recursive: true, force: true });
      }
    } catch {
      // ignore
    }
  }

  private uniqueDestinationPath(dir: string, filename: string): string {
    const ext = path.extname(filename);
    const base = path.basename(filename, ext);
    let candidate = path.join(dir, filename);
    let counter = 1;
    while (fs.existsSync(candidate)) {
      candidate = path.join(dir, `${base} (${counter})${ext}`);
      counter++;
    }
    return candidate;
  }

  parseSearchJsonLines(rawOutput: string): SearchResultItem[] {
    const results: SearchResultItem[] = [];
    for (const line of rawOutput.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) continue;
      try {
        const obj = JSON.parse(trimmed) as Record<string, any>;
        const id = obj.id;
        if (!id) continue;
        results.push({
          id: String(id),
          title: obj.title || 'Sem título',
          uploader: obj.channel || obj.uploader || 'YouTube',
          durationSec: typeof obj.duration === 'number' ? Math.max(0, Math.floor(obj.duration)) : 0,
          thumbnailUrl: this.pickThumbnail(obj, String(id)),
          webpageUrl:
            obj.webpage_url ||
            (typeof obj.url === 'string' && obj.url.startsWith('http')
              ? obj.url
              : `https://www.youtube.com/watch?v=${id}`),
          viewCount: typeof obj.view_count === 'number' ? obj.view_count : undefined
        });
      } catch {
        // skip malformed line
      }
    }
    return results;
  }

  parsePlaylistJson(sourceUrl: string, rawJson: string): ExtractedPlaylistInfo | null {
    const jsonLine = rawJson
      .split(/\r?\n/)
      .map((l) => l.trim())
      .reverse()
      .find((l) => l.startsWith('{') && l.endsWith('}'));
    if (!jsonLine) return null;

    try {
      const root = JSON.parse(jsonLine) as Record<string, any>;
      if (!Array.isArray(root.entries)) return null;

      const playlistTitle = root.title || 'Playlist do YouTube';
      const playlistUploader = root.uploader || root.channel || 'YouTube';
      const entries: PlaylistEntryItem[] = [];

      root.entries.forEach((obj: any, idx: number) => {
        if (!obj || !obj.id || !obj.title) return;
        if (/^\[(Deleted|Private) video\]$/i.test(String(obj.title))) return;
        const id = String(obj.id);
        entries.push({
          id,
          index: idx + 1,
          title: String(obj.title),
          uploader: obj.channel || obj.uploader || playlistUploader,
          durationSec: typeof obj.duration === 'number' ? Math.max(0, Math.floor(obj.duration)) : 0,
          thumbnailUrl: this.pickThumbnail(obj, id),
          webpageUrl:
            obj.webpage_url ||
            (typeof obj.url === 'string' && obj.url.startsWith('http')
              ? obj.url
              : `https://www.youtube.com/watch?v=${id}`)
        });
      });

      if (entries.length === 0) return null;
      return {
        sourceUrl,
        title: playlistTitle,
        uploader: playlistUploader,
        thumbnailUrl: this.pickThumbnail(root) ?? entries[0]?.thumbnailUrl,
        entries
      };
    } catch {
      return null;
    }
  }

  private pickThumbnail(obj: Record<string, any>, fallbackVideoId?: string): string | undefined {
    if (typeof obj.thumbnail === 'string' && obj.thumbnail) return obj.thumbnail;
    if (Array.isArray(obj.thumbnails) && obj.thumbnails.length > 0) {
      const last = obj.thumbnails[obj.thumbnails.length - 1];
      if (typeof last?.url === 'string' && last.url) return last.url;
    }
    return fallbackVideoId ? `https://i.ytimg.com/vi/${fallbackVideoId}/hqdefault.jpg` : undefined;
  }
}

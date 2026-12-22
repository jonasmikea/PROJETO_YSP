import crypto from 'node:crypto';
import path from 'node:path';
import type {
  DownloadRecord,
  ExtractedMediaInfo,
  ExtractedPlaylistInfo,
  FormatOption,
  PlaylistEnqueueSummary,
  PlaylistEntryItem
} from '../shared/types';
import { FormatUtils } from '../shared/utils';
import type { MediaDownloadEngine } from './engine';
import type { YspStore } from './store';

export class DownloadManager {
  private readonly pendingQueue: string[] = [];
  private readonly runningIds = new Set<string>();
  private readonly canceledIds = new Set<string>();

  constructor(
    private readonly store: YspStore,
    private readonly engine: MediaDownloadEngine
  ) {}

  enqueueSingle(info: ExtractedMediaInfo, option: FormatOption): string {
    const id = crypto.randomUUID();
    const now = Date.now();
    const record: DownloadRecord = {
      id,
      sourceUrl: info.sourceUrl,
      title: info.title,
      uploader: info.uploader,
      thumbnailUrl: info.thumbnailUrl,
      mediaType: option.mediaType,
      formatLabel: option.label,
      formatSelector: option.formatSelector,
      container: option.container,
      audioFormat: option.audioFormat,
      audioQuality: option.audioQuality,
      status: 'QUEUED',
      progress: 0,
      etaText: '',
      statusLine: 'Na fila...',
      fileSizeBytes: 0,
      durationSec: info.durationSec,
      playlistPosition: 0,
      createdAt: now,
      updatedAt: now
    };
    this.store.upsertDownload(record);
    this.pendingQueue.push(id);
    this.pumpQueue();
    return id;
  }

  enqueuePlaylist(params: {
    playlist: ExtractedPlaylistInfo;
    selectedEntries: PlaylistEntryItem[];
    option: FormatOption;
    createLibraryPlaylist: boolean;
    skipDuplicates: boolean;
    useSubfolder: boolean;
  }): PlaylistEnqueueSummary {
    const { playlist, selectedEntries, option, createLibraryPlaylist, skipDuplicates, useSubfolder } = params;
    if (selectedEntries.length === 0) {
      return { enqueuedCount: 0, skippedDuplicates: 0 };
    }

    const targetPlaylist = createLibraryPlaylist ? this.store.findOrCreatePlaylist(playlist.title) : undefined;
    const batchId = crypto.randomUUID();
    const now = Date.now();
    const toEnqueue: DownloadRecord[] = [];
    let skippedDuplicates = 0;

    for (const entry of selectedEntries) {
      if (skipDuplicates) {
        const existing = this.store.findMediaBySourceUrlAndType(entry.webpageUrl, option.mediaType);
        if (existing) {
          if (targetPlaylist) {
            this.store.addItemToPlaylist(targetPlaylist.id, existing.id);
          }
          skippedDuplicates++;
          continue;
        }
      }

      toEnqueue.push({
        id: crypto.randomUUID(),
        sourceUrl: entry.webpageUrl,
        title: entry.title,
        uploader: entry.uploader,
        thumbnailUrl: entry.thumbnailUrl,
        mediaType: option.mediaType,
        formatLabel: option.label,
        formatSelector: option.formatSelector,
        container: option.container,
        audioFormat: option.audioFormat,
        audioQuality: option.audioQuality,
        status: 'QUEUED',
        progress: 0,
        etaText: '',
        statusLine: 'Na fila da playlist...',
        fileSizeBytes: 0,
        durationSec: entry.durationSec,
        playlistBatchId: batchId,
        playlistName: useSubfolder ? playlist.title : undefined,
        targetPlaylistId: targetPlaylist?.id,
        playlistPosition: entry.index,
        createdAt: now,
        updatedAt: now
      });
    }

    if (toEnqueue.length > 0) {
      this.store.upsertDownloads(toEnqueue);
      for (const rec of toEnqueue) {
        this.pendingQueue.push(rec.id);
      }
      this.pumpQueue();
    }

    return {
      enqueuedCount: toEnqueue.length,
      skippedDuplicates,
      libraryPlaylistName: targetPlaylist?.name
    };
  }

  retry(downloadId: string): void {
    const existing = this.store.getDownload(downloadId);
    if (!existing) return;
    this.canceledIds.delete(downloadId);
    this.store.upsertDownload({
      ...existing,
      status: 'QUEUED',
      progress: 0,
      etaText: '',
      statusLine: 'Na fila...',
      errorMessage: undefined,
      updatedAt: Date.now()
    });
    if (!this.pendingQueue.includes(downloadId) && !this.runningIds.has(downloadId)) {
      this.pendingQueue.push(downloadId);
    }
    this.pumpQueue();
  }

  retryAllFailed(): number {
    const snap = this.store.getSnapshot();
    const failed = snap.downloads.filter((d) => d.status === 'FAILED' || d.status === 'CANCELED');
    for (const item of failed) {
      this.retry(item.id);
    }
    return failed.length;
  }

  cancel(downloadId: string): void {
    this.canceledIds.add(downloadId);
    const idx = this.pendingQueue.indexOf(downloadId);
    if (idx >= 0) this.pendingQueue.splice(idx, 1);
    this.engine.cancelProcess(downloadId);
    this.store.updateDownloadCompletion(downloadId, 'CANCELED', undefined, 0, 0, 'Cancelado pelo usuário');
  }

  cancelAllActive(): number {
    const snap = this.store.getSnapshot();
    const active = snap.downloads.filter((d) => d.status === 'QUEUED' || d.status === 'RUNNING');
    this.pendingQueue.length = 0;
    for (const item of active) {
      this.canceledIds.add(item.id);
      this.engine.cancelProcess(item.id);
      this.store.updateDownloadCompletion(item.id, 'CANCELED', undefined, 0, 0, 'Cancelado em lote');
    }
    return active.length;
  }

  removeRecord(downloadId: string): void {
    this.cancel(downloadId);
    this.store.removeDownload(downloadId);
  }

  private pumpQueue(): void {
    const maxConcurrent = Math.max(1, Math.min(3, this.store.getSettings().playlistMaxConcurrent));
    while (this.runningIds.size < maxConcurrent && this.pendingQueue.length > 0) {
      const nextId = this.pendingQueue.shift();
      if (!nextId || this.canceledIds.has(nextId)) continue;
      this.runningIds.add(nextId);
      void this.processOne(nextId).finally(() => {
        this.runningIds.delete(nextId);
        this.pumpQueue();
      });
    }
  }

  private async processOne(downloadId: string): Promise<void> {
    const task = this.store.getDownload(downloadId);
    if (!task || task.status === 'CANCELED' || this.canceledIds.has(downloadId)) return;

    const settings = this.store.getSettings();
    const baseDir = task.mediaType === 'AUDIO' ? settings.audioOutputDir : settings.videoOutputDir;
    const outputDir = task.playlistName
      ? path.join(baseDir, FormatUtils.sanitizeFilename(task.playlistName, 50))
      : baseDir;

    const safeBaseName = FormatUtils.sanitizeFilename(task.title, 80);
    const option: FormatOption = {
      id: task.id,
      label: task.formatLabel,
      subLabel: '',
      container: task.container,
      mediaType: task.mediaType,
      formatSelector: task.formatSelector,
      audioFormat: task.audioFormat,
      audioQuality: task.audioQuality
    };

    this.store.updateDownloadProgress(downloadId, 0, '', `Iniciando ${settings.engine}...`, 'RUNNING');

    try {
      const saved = await this.engine.executeDownload({
        downloadId,
        sourceUrl: task.sourceUrl,
        titleHint: task.title,
        artistHint: task.uploader,
        durationSecHint: task.durationSec,
        option,
        outputDir,
        safeBaseName,
        settings,
        onProgress: (progress, etaText, statusLine) => {
          if (this.canceledIds.has(downloadId)) return;
          this.store.updateDownloadProgress(downloadId, progress, etaText, statusLine, 'RUNNING');
        }
      });

      if (this.canceledIds.has(downloadId)) return;

      const mediaId = crypto.randomUUID();
      this.store.upsertMediaItem({
        id: mediaId,
        title: task.title,
        artist: task.uploader,
        filePath: saved.filePath,
        thumbnailUrl: task.thumbnailUrl,
        mediaType: task.mediaType,
        durationMs: task.durationSec * 1000,
        fileSizeBytes: saved.fileSizeBytes,
        container: saved.extension,
        sourceUrl: task.sourceUrl,
        addedAt: Date.now()
      });

      if (task.targetPlaylistId) {
        this.store.addItemToPlaylist(task.targetPlaylistId, mediaId);
      }

      this.store.updateDownloadCompletion(
        downloadId,
        'COMPLETED',
        saved.filePath,
        saved.fileSizeBytes,
        1
      );
    } catch (err) {
      if (this.canceledIds.has(downloadId)) return;
      const message = err instanceof Error ? err.message : 'Erro desconhecido no download';
      this.store.updateDownloadCompletion(downloadId, 'FAILED', undefined, 0, 0, message);
    }
  }
}

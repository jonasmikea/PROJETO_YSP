import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import type {
  AppSettings,
  DownloadRecord,
  DownloadStatus,
  MediaItemRecord,
  MediaType,
  PlaybackHistoryRecord,
  PlaylistRecord,
  YspDbSnapshot
} from '../shared/types';

export class YspStore {
  private readonly dbPath: string;
  private readonly trashFile?: (filePath: string) => Promise<void>;
  private data: YspDbSnapshot;
  private listeners: Array<(snapshot: YspDbSnapshot) => void> = [];

  constructor(userDataDir: string, trashFile?: (filePath: string) => Promise<void>) {
    this.dbPath = path.join(userDataDir, 'ysp-db.json');
    this.trashFile = trashFile;
    this.data = this.load();
  }

  private defaultSettings(): AppSettings {
    const home = os.homedir();
    return {
      engine: 'yt-dlp',
      customEnginePath: '',
      ffmpegPath: '',
      videoOutputDir: path.join(home, 'Videos', 'YSP'),
      audioOutputDir: path.join(home, 'Music', 'YSP'),
      defaultVideoQuality: '1080',
      defaultAudioFormat: 'mp3',
      embedMetadataAndThumbnail: true,
      playlistMaxConcurrent: 2
    };
  }

  private load(): YspDbSnapshot {
    const defaults: YspDbSnapshot = {
      downloads: [],
      mediaItems: [],
      playlists: [],
      history: [],
      searchHistory: [],
      settings: this.defaultSettings()
    };

    try {
      if (fs.existsSync(this.dbPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.dbPath, 'utf-8')) as Partial<YspDbSnapshot>;
        const merged: YspDbSnapshot = {
          downloads: Array.isArray(parsed.downloads) ? parsed.downloads : [],
          mediaItems: Array.isArray(parsed.mediaItems) ? parsed.mediaItems : [],
          playlists: Array.isArray(parsed.playlists) ? parsed.playlists : [],
          history: Array.isArray(parsed.history) ? parsed.history : [],
          searchHistory: Array.isArray(parsed.searchHistory) ? parsed.searchHistory : [],
          settings: { ...defaults.settings, ...(parsed.settings ?? {}) }
        };
        // Any download that was mid-flight before app closed becomes CANCELED/interrupted cleanly
        merged.downloads = merged.downloads.map((d) =>
          d.status === 'RUNNING' || d.status === 'QUEUED'
            ? { ...d, status: 'CANCELED', statusLine: 'Interrompido ao fechar o app', errorMessage: 'Interrompido ao fechar o app' }
            : d
        );
        return merged;
      }
    } catch {
      // Fallback to clean defaults if corrupted
    }
    return defaults;
  }

  private save(): void {
    try {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
      const tmp = `${this.dbPath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf-8');
      fs.renameSync(tmp, this.dbPath);
    } catch (err) {
      console.error('[YspStore] Failed saving database:', err);
    }
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  subscribe(listener: (snapshot: YspDbSnapshot) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  getSnapshot(): YspDbSnapshot {
    return {
      downloads: [...this.data.downloads],
      mediaItems: [...this.data.mediaItems],
      playlists: this.data.playlists.map((p) => ({ ...p, itemIds: [...p.itemIds] })),
      history: [...this.data.history],
      searchHistory: [...this.data.searchHistory],
      settings: { ...this.data.settings }
    };
  }

  getSettings(): AppSettings {
    return { ...this.data.settings };
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    this.data.settings = {
      ...this.data.settings,
      ...patch,
      playlistMaxConcurrent: Math.min(3, Math.max(1, patch.playlistMaxConcurrent ?? this.data.settings.playlistMaxConcurrent))
    };
    this.save();
    return this.getSettings();
  }

  // Downloads
  upsertDownload(record: DownloadRecord): void {
    const idx = this.data.downloads.findIndex((d) => d.id === record.id);
    if (idx >= 0) {
      this.data.downloads[idx] = record;
    } else {
      this.data.downloads.unshift(record);
    }
    this.save();
  }

  upsertDownloads(records: DownloadRecord[]): void {
    for (const rec of records.slice().reverse()) {
      const idx = this.data.downloads.findIndex((d) => d.id === rec.id);
      if (idx >= 0) this.data.downloads[idx] = rec;
      else this.data.downloads.unshift(rec);
    }
    this.save();
  }

  getDownload(id: string): DownloadRecord | undefined {
    return this.data.downloads.find((d) => d.id === id);
  }

  updateDownloadProgress(id: string, progress: number, etaText: string, statusLine: string, status: DownloadStatus): void {
    const item = this.data.downloads.find((d) => d.id === id);
    if (!item) return;
    item.progress = progress;
    item.etaText = etaText;
    item.statusLine = statusLine;
    item.status = status;
    item.updatedAt = Date.now();
    this.save();
  }

  updateDownloadCompletion(
    id: string,
    status: DownloadStatus,
    outputFilePath?: string,
    fileSizeBytes = 0,
    progress = 0,
    errorMessage?: string
  ): void {
    const item = this.data.downloads.find((d) => d.id === id);
    if (!item) return;
    item.status = status;
    item.outputFilePath = outputFilePath;
    item.fileSizeBytes = fileSizeBytes;
    item.progress = progress;
    item.errorMessage = errorMessage;
    item.statusLine = status === 'COMPLETED' ? 'Concluído' : errorMessage ?? status;
    item.updatedAt = Date.now();
    this.save();
  }

  removeDownload(id: string): void {
    this.data.downloads = this.data.downloads.filter((d) => d.id !== id);
    this.save();
  }

  clearCompletedDownloads(): void {
    this.data.downloads = this.data.downloads.filter((d) => d.status !== 'COMPLETED');
    this.save();
  }

  // Media Library
  upsertMediaItem(item: MediaItemRecord): void {
    const idx = this.data.mediaItems.findIndex((m) => m.id === item.id);
    if (idx >= 0) this.data.mediaItems[idx] = item;
    else this.data.mediaItems.unshift(item);
    this.save();
  }

  findMediaBySourceUrlAndType(sourceUrl: string, mediaType: MediaType): MediaItemRecord | undefined {
    return this.data.mediaItems.find((m) => m.sourceUrl === sourceUrl && m.mediaType === mediaType);
  }

  async deleteMediaItem(id: string, deleteFile = true): Promise<void> {
    const existing = this.data.mediaItems.find((m) => m.id === id);
    if (existing && deleteFile && existing.filePath && fs.existsSync(existing.filePath)) {
      try {
        if (this.trashFile) {
          await this.trashFile(existing.filePath);
        } else {
          fs.unlinkSync(existing.filePath);
        }
      } catch {
        // Ignore locked file or unavailable Recycle Bin
      }
    }
    this.data.mediaItems = this.data.mediaItems.filter((m) => m.id !== id);
    for (const pl of this.data.playlists) {
      pl.itemIds = pl.itemIds.filter((mid) => mid !== id);
    }
    this.save();
  }

  // Playlists
  findOrCreatePlaylist(name: string): PlaylistRecord {
    const clean = name.trim() || 'Playlist YSP';
    const existing = this.data.playlists.find((p) => p.name.toLowerCase() === clean.toLowerCase());
    if (existing) return existing;
    const created: PlaylistRecord = {
      id: crypto.randomUUID(),
      name: clean,
      itemIds: [],
      createdAt: Date.now()
    };
    this.data.playlists.unshift(created);
    this.save();
    return created;
  }

  deletePlaylist(playlistId: string): void {
    this.data.playlists = this.data.playlists.filter((p) => p.id !== playlistId);
    this.save();
  }

  addItemToPlaylist(playlistId: string, mediaId: string): void {
    const pl = this.data.playlists.find((p) => p.id === playlistId);
    if (!pl) return;
    if (!pl.itemIds.includes(mediaId)) {
      pl.itemIds.push(mediaId);
      this.save();
    }
  }

  removeItemFromPlaylist(playlistId: string, mediaId: string): void {
    const pl = this.data.playlists.find((p) => p.id === playlistId);
    if (!pl) return;
    pl.itemIds = pl.itemIds.filter((id) => id !== mediaId);
    this.save();
  }

  // Playback History
  upsertHistory(entry: PlaybackHistoryRecord): void {
    this.data.history = [
      entry,
      ...this.data.history.filter((h) => h.mediaId !== entry.mediaId)
    ].slice(0, 100);
    this.save();
  }

  removeHistory(mediaId: string): void {
    this.data.history = this.data.history.filter((h) => h.mediaId !== mediaId);
    this.save();
  }

  clearHistory(): void {
    this.data.history = [];
    this.save();
  }

  // Search History
  addSearchHistory(query: string): void {
    const clean = query.trim();
    if (!clean) return;
    this.data.searchHistory = [
      { query: clean, timestamp: Date.now() },
      ...this.data.searchHistory.filter((s) => s.query.toLowerCase() !== clean.toLowerCase())
    ].slice(0, 15);
    this.save();
  }

  removeSearchHistory(query: string): void {
    this.data.searchHistory = this.data.searchHistory.filter((s) => s.query !== query);
    this.save();
  }
}

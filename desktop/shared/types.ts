export type MediaType = 'VIDEO' | 'AUDIO';

export type DownloadStatus = 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELED';

export type LinkKind = 'SINGLE_MEDIA' | 'PURE_PLAYLIST' | 'VIDEO_IN_PLAYLIST';

export type EngineKind = 'yt-dlp' | 'youtube-dl';

export interface FormatOption {
  id: string;
  label: string;
  subLabel: string;
  container: string;
  mediaType: MediaType;
  formatSelector: string;
  audioFormat?: string;
  audioQuality?: string;
  height?: number;
  estimatedSizeBytes?: number;
}

export interface ExtractedMediaInfo {
  sourceUrl: string;
  title: string;
  uploader: string;
  durationSec: number;
  thumbnailUrl?: string;
  extractor: string;
  directVideoStreamUrl?: string;
  directVideoHasAudio?: boolean;
  directAudioStreamUrl?: string;
  videoOptions: FormatOption[];
  audioOptions: FormatOption[];
}

export interface PlaylistEntryItem {
  id: string;
  index: number;
  title: string;
  uploader: string;
  durationSec: number;
  thumbnailUrl?: string;
  webpageUrl: string;
}

export interface ExtractedPlaylistInfo {
  sourceUrl: string;
  title: string;
  uploader: string;
  thumbnailUrl?: string;
  entries: PlaylistEntryItem[];
}

export interface SearchResultItem {
  id: string;
  title: string;
  uploader: string;
  durationSec: number;
  thumbnailUrl?: string;
  webpageUrl: string;
  viewCount?: number;
}

export interface PlayableItem {
  id: string;
  title: string;
  artist: string;
  uri: string;
  audioUri?: string;
  separateAudioTrack?: boolean;
  filePath?: string;
  thumbnailUrl?: string;
  mediaType: MediaType;
  durationMs: number;
  isStream: boolean;
  sourceUrl?: string;
}

export interface DownloadRecord {
  id: string;
  sourceUrl: string;
  title: string;
  uploader: string;
  thumbnailUrl?: string;
  mediaType: MediaType;
  formatLabel: string;
  formatSelector: string;
  container: string;
  audioFormat?: string;
  audioQuality?: string;
  status: DownloadStatus;
  progress: number; // 0..1
  etaText: string;
  statusLine: string;
  outputFilePath?: string;
  fileSizeBytes: number;
  durationSec: number;
  errorMessage?: string;
  playlistBatchId?: string;
  playlistName?: string;
  targetPlaylistId?: string;
  playlistPosition: number;
  createdAt: number;
  updatedAt: number;
}

export interface MediaItemRecord {
  id: string;
  title: string;
  artist: string;
  filePath: string;
  thumbnailUrl?: string;
  mediaType: MediaType;
  durationMs: number;
  fileSizeBytes: number;
  container: string;
  sourceUrl?: string;
  addedAt: number;
}

export interface PlaylistRecord {
  id: string;
  name: string;
  itemIds: string[];
  createdAt: number;
}

export interface PlaybackHistoryRecord {
  mediaId: string;
  title: string;
  artist: string;
  uri: string;
  filePath?: string;
  thumbnailUrl?: string;
  mediaType: MediaType;
  isStream: boolean;
  sourceUrl?: string;
  resumePositionMs: number;
  durationMs: number;
  lastPlayedAt: number;
}

export interface SearchHistoryRecord {
  query: string;
  timestamp: number;
}

export interface AppSettings {
  engine: EngineKind;
  customEnginePath: string;
  ffmpegPath: string;
  videoOutputDir: string;
  audioOutputDir: string;
  defaultVideoQuality: string;
  defaultAudioFormat: string;
  embedMetadataAndThumbnail: boolean;
  playlistMaxConcurrent: number;
}

export interface EngineDiagnostics {
  activeEngine: EngineKind;
  resolvedBinary: string;
  version: string;
  ytDlpAvailable: boolean;
  youtubeDlAvailable: boolean;
  ffmpegAvailable: boolean;
  ffmpegPath: string;
}

export interface PlaylistEnqueueSummary {
  enqueuedCount: number;
  skippedDuplicates: number;
  libraryPlaylistName?: string;
}

export interface YspDbSnapshot {
  downloads: DownloadRecord[];
  mediaItems: MediaItemRecord[];
  playlists: PlaylistRecord[];
  history: PlaybackHistoryRecord[];
  searchHistory: SearchHistoryRecord[];
  settings: AppSettings;
}

export type AppUpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'up-to-date'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface AppUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  tagName: string;
  releaseName: string;
  notes: string;
  downloadUrl: string;
  fileName: string;
  fileSizeBytes: number;
  sha256Digest?: string;
  isPortable: boolean;
  publishedAt: string;
  releasePageUrl: string;
}

export interface AppUpdateState {
  status: AppUpdateStatus;
  currentVersion: string;
  isPortable: boolean;
  info?: AppUpdateInfo;
  progress: number; // 0..1
  downloadedBytes: number;
  totalBytes: number;
  downloadedFilePath?: string;
  message?: string;
  checkedAt?: number;
}

import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  AppUpdateState,
  EngineDiagnostics,
  ExtractedMediaInfo,
  ExtractedPlaylistInfo,
  FormatOption,
  PlaybackHistoryRecord,
  PlaylistEnqueueSummary,
  PlaylistEntryItem,
  SearchResultItem,
  YspDbSnapshot
} from '../shared/types';

export interface YspBridgeApi {
  getSnapshot: () => Promise<YspDbSnapshot>;
  onStateUpdated: (cb: (snapshot: YspDbSnapshot) => void) => () => void;

  // Engine & Extraction
  getDiagnostics: () => Promise<EngineDiagnostics>;
  updateEngine: () => Promise<{ ok: boolean; message: string }>;
  searchYouTube: (query: string, limit?: number) => Promise<SearchResultItem[]>;
  extractMediaInfo: (url: string) => Promise<ExtractedMediaInfo>;
  extractPlaylistInfo: (url: string) => Promise<ExtractedPlaylistInfo>;

  // Downloads
  enqueueDownload: (info: ExtractedMediaInfo, option: FormatOption) => Promise<string>;
  enqueuePlaylist: (params: {
    playlist: ExtractedPlaylistInfo;
    selectedEntries: PlaylistEntryItem[];
    option: FormatOption;
    createLibraryPlaylist: boolean;
    skipDuplicates: boolean;
    useSubfolder: boolean;
  }) => Promise<PlaylistEnqueueSummary>;
  cancelDownload: (id: string) => Promise<void>;
  retryDownload: (id: string) => Promise<void>;
  retryAllFailed: () => Promise<number>;
  cancelAllActive: () => Promise<number>;
  removeDownload: (id: string) => Promise<void>;
  clearCompletedDownloads: () => Promise<void>;

  // Library, Playlists & History
  deleteMedia: (id: string, deleteFile: boolean) => Promise<void>;
  importLocalFiles: () => Promise<number>;
  createPlaylist: (name: string) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  addItemToPlaylist: (playlistId: string, mediaId: string) => Promise<void>;
  removeItemFromPlaylist: (playlistId: string, mediaId: string) => Promise<void>;
  upsertHistory: (entry: PlaybackHistoryRecord) => Promise<void>;
  removeHistory: (mediaId: string) => Promise<void>;
  clearHistory: () => Promise<void>;
  addSearchHistory: (query: string) => Promise<void>;
  removeSearchHistory: (query: string) => Promise<void>;

  // Settings & OS helpers
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  pickDirectory: (defaultPath?: string) => Promise<string | null>;
  pickExecutable: () => Promise<string | null>;
  openInExplorer: (filePath: string) => Promise<void>;
  readClipboardText: () => Promise<string>;
  toLocalMediaUrl: (filePath: string) => string;

  // App Auto-Updater
  getUpdateState: () => Promise<AppUpdateState>;
  onUpdateStateChanged: (cb: (state: AppUpdateState) => void) => () => void;
  checkForUpdates: () => Promise<AppUpdateState>;
  downloadUpdate: () => Promise<AppUpdateState>;
  cancelUpdateDownload: () => Promise<AppUpdateState>;
  installUpdate: () => Promise<{ ok: boolean; message: string }>;
  openUpdateReleasePage: () => Promise<void>;
  openExternalUrl: (url: string) => Promise<void>;

  // Custom Window Controls
  windowMinimize: () => void;
  windowToggleMaximize: () => void;
  windowClose: () => void;
}

const api: YspBridgeApi = {
  getSnapshot: () => ipcRenderer.invoke('ysp:getSnapshot'),
  onStateUpdated: (cb) => {
    const listener = (_event: Electron.IpcRendererEvent, snap: YspDbSnapshot) => cb(snap);
    ipcRenderer.on('ysp:stateUpdated', listener);
    return () => ipcRenderer.removeListener('ysp:stateUpdated', listener);
  },

  getDiagnostics: () => ipcRenderer.invoke('ysp:getDiagnostics'),
  updateEngine: () => ipcRenderer.invoke('ysp:updateEngine'),
  searchYouTube: (query, limit) => ipcRenderer.invoke('ysp:searchYouTube', query, limit),
  extractMediaInfo: (url) => ipcRenderer.invoke('ysp:extractMediaInfo', url),
  extractPlaylistInfo: (url) => ipcRenderer.invoke('ysp:extractPlaylistInfo', url),

  enqueueDownload: (info, option) => ipcRenderer.invoke('ysp:enqueueDownload', info, option),
  enqueuePlaylist: (params) => ipcRenderer.invoke('ysp:enqueuePlaylist', params),
  cancelDownload: (id) => ipcRenderer.invoke('ysp:cancelDownload', id),
  retryDownload: (id) => ipcRenderer.invoke('ysp:retryDownload', id),
  retryAllFailed: () => ipcRenderer.invoke('ysp:retryAllFailed'),
  cancelAllActive: () => ipcRenderer.invoke('ysp:cancelAllActive'),
  removeDownload: (id) => ipcRenderer.invoke('ysp:removeDownload', id),
  clearCompletedDownloads: () => ipcRenderer.invoke('ysp:clearCompletedDownloads'),

  deleteMedia: (id, deleteFile) => ipcRenderer.invoke('ysp:deleteMedia', id, deleteFile),
  importLocalFiles: () => ipcRenderer.invoke('ysp:importLocalFiles'),
  createPlaylist: (name) => ipcRenderer.invoke('ysp:createPlaylist', name),
  deletePlaylist: (id) => ipcRenderer.invoke('ysp:deletePlaylist', id),
  addItemToPlaylist: (playlistId, mediaId) => ipcRenderer.invoke('ysp:addItemToPlaylist', playlistId, mediaId),
  removeItemFromPlaylist: (playlistId, mediaId) => ipcRenderer.invoke('ysp:removeItemFromPlaylist', playlistId, mediaId),
  upsertHistory: (entry) => ipcRenderer.invoke('ysp:upsertHistory', entry),
  removeHistory: (mediaId) => ipcRenderer.invoke('ysp:removeHistory', mediaId),
  clearHistory: () => ipcRenderer.invoke('ysp:clearHistory'),
  addSearchHistory: (query) => ipcRenderer.invoke('ysp:addSearchHistory', query),
  removeSearchHistory: (query) => ipcRenderer.invoke('ysp:removeSearchHistory', query),

  updateSettings: (patch) => ipcRenderer.invoke('ysp:updateSettings', patch),
  pickDirectory: (defaultPath) => ipcRenderer.invoke('ysp:pickDirectory', defaultPath),
  pickExecutable: () => ipcRenderer.invoke('ysp:pickExecutable'),
  openInExplorer: (filePath) => ipcRenderer.invoke('ysp:openInExplorer', filePath),
  readClipboardText: () => ipcRenderer.invoke('ysp:readClipboardText'),
  toLocalMediaUrl: (filePath) => `ysp-media://local?path=${encodeURIComponent(filePath)}`,

  getUpdateState: () => ipcRenderer.invoke('ysp:update:getState'),
  onUpdateStateChanged: (cb) => {
    const listener = (_event: Electron.IpcRendererEvent, st: AppUpdateState) => cb(st);
    ipcRenderer.on('ysp:updateStateChanged', listener);
    return () => ipcRenderer.removeListener('ysp:updateStateChanged', listener);
  },
  checkForUpdates: () => ipcRenderer.invoke('ysp:update:check'),
  downloadUpdate: () => ipcRenderer.invoke('ysp:update:download'),
  cancelUpdateDownload: () => ipcRenderer.invoke('ysp:update:cancel'),
  installUpdate: () => ipcRenderer.invoke('ysp:update:install'),
  openUpdateReleasePage: () => ipcRenderer.invoke('ysp:update:openReleasePage'),
  openExternalUrl: (url) => ipcRenderer.invoke('ysp:openExternalUrl', url),

  windowMinimize: () => ipcRenderer.send('ysp:win:minimize'),
  windowToggleMaximize: () => ipcRenderer.send('ysp:win:toggleMaximize'),
  windowClose: () => ipcRenderer.send('ysp:win:close')
};

contextBridge.exposeInMainWorld('ysp', api);

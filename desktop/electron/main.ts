import { app, BrowserWindow, clipboard, dialog, ipcMain, protocol, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { YspStore } from './store';
import { MediaDownloadEngine } from './engine';
import { DownloadManager } from './downloadManager';
import { AppUpdater } from './updater';
import type { AppSettings, MediaType, PlaybackHistoryRecord } from '../shared/types';

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'ysp-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true
    }
  }
]);

let mainWindow: BrowserWindow | null = null;
let store: YspStore;
let engine: MediaDownloadEngine;
let downloadManager: DownloadManager;
let updater: AppUpdater;

const AUDIO_EXTS = new Set(['.mp3', '.m4a', '.opus', '.ogg', '.wav', '.flac', '.aac']);
const VIDEO_EXTS = new Set(['.mp4', '.mkv', '.webm', '.mov', '.avi', '.m4v']);

function mimeTypeForPath(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.mp4':
    case '.m4v':
      return 'video/mp4';
    case '.webm':
      return 'video/webm';
    case '.mkv':
      return 'video/x-matroska';
    case '.mov':
      return 'video/quicktime';
    case '.mp3':
      return 'audio/mpeg';
    case '.m4a':
      return 'audio/mp4';
    case '.opus':
      return 'audio/opus';
    case '.ogg':
      return 'audio/ogg';
    case '.wav':
      return 'audio/wav';
    case '.flac':
      return 'audio/flac';
    default:
      return 'application/octet-stream';
  }
}

function registerLocalMediaProtocol(): void {
  protocol.handle('ysp-media', async (request) => {
    try {
      const url = new URL(request.url);
      const rawPath = url.searchParams.get('path');
      if (!rawPath) {
        return new Response('Media file not found', { status: 404 });
      }

      const resolvedPath = path.resolve(rawPath);
      if (!fs.existsSync(resolvedPath)) {
        return new Response('Media file not found', { status: 404 });
      }

      const stat = fs.statSync(resolvedPath);
      if (!stat.isFile()) {
        return new Response('Forbidden media target', { status: 403 });
      }

      const ext = path.extname(resolvedPath).toLowerCase();
      const isKnownMedia = store
        .getSnapshot()
        .mediaItems.some((m) => path.resolve(m.filePath) === resolvedPath);
      if (!isKnownMedia && !AUDIO_EXTS.has(ext) && !VIDEO_EXTS.has(ext)) {
        return new Response('Forbidden media type', { status: 403 });
      }

      const total = stat.size;
      const mimeType = mimeTypeForPath(resolvedPath);
      const rangeHeader = request.headers.get('range');

      if (rangeHeader) {
        const match = rangeHeader.match(/bytes=(\d*)-(\d*)/i);
        const start = match?.[1] ? parseInt(match[1], 10) : 0;
        const end = match?.[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
        const chunkSize = end - start + 1;
        const nodeStream = fs.createReadStream(resolvedPath, { start, end });
        const webStream = Readable.toWeb(nodeStream) as ReadableStream;

        return new Response(webStream, {
          status: 206,
          headers: {
            'Content-Type': mimeType,
            'Content-Length': String(chunkSize),
            'Content-Range': `bytes ${start}-${end}/${total}`,
            'Accept-Ranges': 'bytes'
          }
        });
      }

      const nodeStream = fs.createReadStream(resolvedPath);
      const webStream = Readable.toWeb(nodeStream) as ReadableStream;
      return new Response(webStream, {
        status: 200,
        headers: {
          'Content-Type': mimeType,
          'Content-Length': String(total),
          'Accept-Ranges': 'bytes'
        }
      });
    } catch {
      return new Response('Internal media read error', { status: 500 });
    }
  });
}

function resolveAppIcon(): string | undefined {
  const candidates = [
    path.join(__dirname, '..', '..', 'build', 'icon.ico'),
    path.join(__dirname, '..', '..', 'build', 'icon.png'),
    path.join(process.resourcesPath, 'build', 'icon.ico')
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#0C0C0F',
    frame: false,
    title: 'YSP — You Save Play',
    icon: resolveAppIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      webSecurity: true
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL || (!app.isPackaged ? 'http://localhost:5173' : '');
  const prodHtml = path.join(__dirname, '..', '..', 'dist', 'index.html');

  if (devUrl && !fs.existsSync(prodHtml)) {
    void mainWindow.loadURL(devUrl);
  } else if (process.env.YSP_DEV === '1') {
    void mainWindow.loadURL('http://localhost:5173');
  } else {
    void mainWindow.loadFile(prodHtml);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers(): void {
  store.subscribe((snapshot) => {
    mainWindow?.webContents.send('ysp:stateUpdated', snapshot);
  });

  ipcMain.handle('ysp:getSnapshot', () => store.getSnapshot());
  ipcMain.handle('ysp:getDiagnostics', () => engine.getDiagnostics(store.getSettings()));
  ipcMain.handle('ysp:updateEngine', () => engine.updateEngine(store.getSettings()));
  ipcMain.handle('ysp:searchYouTube', (_e, query: string, limit = 15) =>
    engine.searchYouTube(query, store.getSettings(), limit)
  );
  ipcMain.handle('ysp:extractMediaInfo', (_e, url: string) =>
    engine.extractMediaInfo(url, store.getSettings())
  );
  ipcMain.handle('ysp:extractPlaylistInfo', (_e, url: string) =>
    engine.extractPlaylistInfo(url, store.getSettings())
  );

  ipcMain.handle('ysp:enqueueDownload', (_e, info, option) =>
    downloadManager.enqueueSingle(info, option)
  );
  ipcMain.handle('ysp:enqueuePlaylist', (_e, params) => downloadManager.enqueuePlaylist(params));
  ipcMain.handle('ysp:cancelDownload', (_e, id: string) => downloadManager.cancel(id));
  ipcMain.handle('ysp:retryDownload', (_e, id: string) => downloadManager.retry(id));
  ipcMain.handle('ysp:retryAllFailed', () => downloadManager.retryAllFailed());
  ipcMain.handle('ysp:cancelAllActive', () => downloadManager.cancelAllActive());
  ipcMain.handle('ysp:removeDownload', (_e, id: string) => downloadManager.removeRecord(id));
  ipcMain.handle('ysp:clearCompletedDownloads', () => store.clearCompletedDownloads());

  ipcMain.handle('ysp:deleteMedia', (_e, id: string, deleteFile: boolean) =>
    store.deleteMediaItem(id, deleteFile)
  );

  ipcMain.handle('ysp:importLocalFiles', async () => {
    if (!mainWindow) return 0;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Importar vídeos ou áudios para o YSP',
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'Mídia (Vídeo e Áudio)',
          extensions: ['mp4', 'mkv', 'webm', 'mov', 'mp3', 'm4a', 'opus', 'ogg', 'wav', 'flac']
        }
      ]
    });
    if (res.canceled || res.filePaths.length === 0) return 0;
    let imported = 0;
    for (const filePath of res.filePaths) {
      if (!fs.existsSync(filePath)) continue;
      const ext = path.extname(filePath).toLowerCase();
      const mediaType: MediaType = AUDIO_EXTS.has(ext) ? 'AUDIO' : VIDEO_EXTS.has(ext) ? 'VIDEO' : 'VIDEO';
      const stat = fs.statSync(filePath);
      store.upsertMediaItem({
        id: crypto.randomUUID(),
        title: path.basename(filePath, ext),
        artist: 'Arquivo local',
        filePath,
        mediaType,
        durationMs: 0,
        fileSizeBytes: stat.size,
        container: ext.replace('.', ''),
        addedAt: Date.now()
      });
      imported++;
    }
    return imported;
  });

  ipcMain.handle('ysp:createPlaylist', (_e, name: string) => {
    store.findOrCreatePlaylist(name);
  });
  ipcMain.handle('ysp:deletePlaylist', (_e, id: string) => store.deletePlaylist(id));
  ipcMain.handle('ysp:addItemToPlaylist', (_e, playlistId: string, mediaId: string) =>
    store.addItemToPlaylist(playlistId, mediaId)
  );
  ipcMain.handle('ysp:removeItemFromPlaylist', (_e, playlistId: string, mediaId: string) =>
    store.removeItemFromPlaylist(playlistId, mediaId)
  );
  ipcMain.handle('ysp:upsertHistory', (_e, entry: PlaybackHistoryRecord) => store.upsertHistory(entry));
  ipcMain.handle('ysp:removeHistory', (_e, mediaId: string) => store.removeHistory(mediaId));
  ipcMain.handle('ysp:clearHistory', () => store.clearHistory());
  ipcMain.handle('ysp:addSearchHistory', (_e, query: string) => store.addSearchHistory(query));
  ipcMain.handle('ysp:removeSearchHistory', (_e, query: string) => store.removeSearchHistory(query));

  ipcMain.handle('ysp:updateSettings', (_e, patch: Partial<AppSettings>) => store.updateSettings(patch));
  ipcMain.handle('ysp:pickDirectory', async (_e, defaultPath?: string) => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      defaultPath,
      properties: ['openDirectory', 'createDirectory']
    });
    return res.canceled ? null : res.filePaths[0] ?? null;
  });
  ipcMain.handle('ysp:pickExecutable', async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Selecionar executável (yt-dlp.exe ou youtube-dl.exe)',
      properties: ['openFile'],
      filters: [{ name: 'Executáveis', extensions: ['exe', 'bat', 'cmd', 'py'] }]
    });
    return res.canceled ? null : res.filePaths[0] ?? null;
  });
  ipcMain.handle('ysp:openInExplorer', (_e, filePath: string) => {
    if (fs.existsSync(filePath)) {
      shell.showItemInFolder(filePath);
    } else {
      const parent = path.dirname(filePath);
      if (fs.existsSync(parent)) void shell.openPath(parent);
    }
  });
  ipcMain.handle('ysp:readClipboardText', () => clipboard.readText());

  // App Auto-Updater
  updater.subscribe((state) => {
    mainWindow?.webContents.send('ysp:updateStateChanged', state);
  });
  ipcMain.handle('ysp:update:getState', () => updater.getState());
  ipcMain.handle('ysp:update:check', () => updater.checkForUpdates(false));
  ipcMain.handle('ysp:update:download', () => updater.downloadUpdate());
  ipcMain.handle('ysp:update:cancel', () => updater.cancelDownload());
  ipcMain.handle('ysp:update:install', () => updater.installDownloadedUpdate());
  ipcMain.handle('ysp:update:openReleasePage', () => updater.openReleasePage());
  ipcMain.handle('ysp:openExternalUrl', (_e, rawUrl: string) => {
    if (typeof rawUrl === 'string' && /^https?:\/\//i.test(rawUrl)) {
      void shell.openExternal(rawUrl);
    }
  });

  ipcMain.on('ysp:win:minimize', () => mainWindow?.minimize());
  ipcMain.on('ysp:win:toggleMaximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.on('ysp:win:close', () => mainWindow?.close());
}

app.on('web-contents-created', (_event, contents) => {
  contents.on('will-attach-webview', (event, webPreferences, params) => {
    delete webPreferences.preload;
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.webSecurity = true;
    if (params.src && !/^https?:\/\//i.test(params.src)) {
      event.preventDefault();
    }
  });

  contents.on('will-navigate', (event, navigationUrl) => {
    if (contents.getType() === 'webview') {
      if (!/^https?:\/\//i.test(navigationUrl)) {
        event.preventDefault();
      }
      return;
    }
    const isDevLocal = /^http:\/\/localhost(?::\d+)?\//i.test(navigationUrl);
    const isAppFile = /^file:\/\//i.test(navigationUrl);
    if (!isDevLocal && !isAppFile) {
      event.preventDefault();
    }
  });

  contents.setWindowOpenHandler(({ url }) => {
    if (contents.getType() === 'webview' && /^https?:\/\//i.test(url)) {
      void contents.loadURL(url);
    }
    return { action: 'deny' };
  });
});

app.whenReady().then(() => {
  registerLocalMediaProtocol();
  store = new YspStore(app.getPath('userData'), (filePath) => shell.trashItem(filePath));
  engine = new MediaDownloadEngine(app.getPath('userData'));
  downloadManager = new DownloadManager(store, engine);
  updater = new AppUpdater();
  registerIpcHandlers();
  createWindow();

  // Silent background check 3.5s after startup
  setTimeout(() => {
    void updater.checkForUpdates(true);
  }, 3500);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

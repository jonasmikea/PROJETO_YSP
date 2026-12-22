import type { FormatOption, LinkKind, MediaType } from './types';

export interface RawFormatInfo {
  formatId?: string;
  ext?: string;
  protocol?: string;
  width?: number;
  height?: number;
  fps?: number;
  vcodec?: string;
  acodec?: string;
  abr?: number;
  fileSizeBytes?: number;
  url?: string;
}

const URL_REGEX = /https?:\/\/[^\s<>"]+/i;
const LIST_PARAM_REGEX = /[?&]list=([A-Za-z0-9_-]+)/i;
const VIDEO_PARAM_REGEX = /[?&]v=([A-Za-z0-9_-]+)/i;

const DIRECT_MEDIA_EXTENSIONS = [
  '.mp4', '.mkv', '.webm', '.m3u8', '.mpd', '.mp3', '.m4a', '.aac', '.opus', '.ogg', '.wav'
];

const SUPPORTED_MEDIA_PATTERNS = [
  /youtube\.com\/watch\?.*v=/i,
  /youtube\.com\/playlist\?.*list=/i,
  /youtube\.com\/shorts\//i,
  /youtu\.be\/[A-Za-z0-9_-]+/i,
  /music\.youtube\.com\/watch\?.*v=/i,
  /music\.youtube\.com\/playlist\?.*list=/i,
  /instagram\.com\/(reel|p|tv)\//i,
  /tiktok\.com\/.+\/video\//i,
  /vm\.tiktok\.com\//i,
  /(x|twitter)\.com\/.+\/status\//i,
  /soundcloud\.com\/[^/]+\/[^/]+/i,
  /vimeo\.com\/\d+/i,
  /dailymotion\.com\/video\//i,
  /facebook\.com\/.+\/(videos|reel)\//i,
  /fb\.watch\//i,
  /reddit\.com\/r\/.+\/comments\//i,
  /twitch\.tv\/(videos\/|.+\/clip\/)/i,
  /kwai\.com\//i,
  /pinterest\.com\/pin\//i,
  /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist)\/[A-Za-z0-9]+/i,
  /(?:spotify\.link|spoti\.fi)\/[^\s]+/i
];

export const UrlDetector = {
  extractFirstUrl(text?: string | null): string | null {
    if (!text || !text.trim()) return null;
    const match = text.trim().match(URL_REGEX);
    if (!match) return null;
    return match[0].replace(/[.,)\]"']+$/, '');
  },

  isHttpUrl(input?: string | null): boolean {
    if (!input) return false;
    const trimmed = input.trim();
    return /^https?:\/\//i.test(trimmed);
  },

  isDirectMediaUrl(url?: string | null): boolean {
    if (!url) return false;
    const clean = url.split('?')[0].split('#')[0].toLowerCase();
    return DIRECT_MEDIA_EXTENSIONS.some((ext) => clean.endsWith(ext));
  },

  isLikelyDownloadablePage(url?: string | null): boolean {
    if (!url) return false;
    if (this.isDirectMediaUrl(url)) return true;
    return SUPPORTED_MEDIA_PATTERNS.some((rx) => rx.test(url));
  },

  extractPlaylistId(url?: string | null): string | null {
    if (!url) return null;
    if (!/youtube\.com|youtu\.be/i.test(url)) return null;
    return url.match(LIST_PARAM_REGEX)?.[1] ?? null;
  },

  classifyUrl(url?: string | null): LinkKind {
    if (!url) return 'SINGLE_MEDIA';
    const spotifyMatch = url.match(
      /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist)\/[A-Za-z0-9]+/i
    );
    if (spotifyMatch) {
      const kind = spotifyMatch[1].toLowerCase();
      return kind === 'album' || kind === 'playlist' ? 'PURE_PLAYLIST' : 'SINGLE_MEDIA';
    }

    const listId = this.extractPlaylistId(url);
    if (!listId) return 'SINGLE_MEDIA';

    if (/\/playlist/i.test(url)) return 'PURE_PLAYLIST';

    const isDynamicMix = /^RD/i.test(listId);
    const hasVideo = VIDEO_PARAM_REGEX.test(url) || /youtu\.be\//i.test(url);

    if (hasVideo && !isDynamicMix) return 'VIDEO_IN_PLAYLIST';
    if (!hasVideo) return 'PURE_PLAYLIST';
    return 'SINGLE_MEDIA';
  },

  toCanonicalPlaylistUrl(url: string): string {
    const listId = this.extractPlaylistId(url);
    if (!listId) return url;
    return `https://www.youtube.com/playlist?list=${listId}`;
  },

  normalizeBrowserInput(rawInput: string): string {
    const trimmed = rawInput.trim();
    if (!trimmed) return 'https://www.youtube.com';
    if (this.isHttpUrl(trimmed)) return trimmed;
    if (!trimmed.includes(' ') && trimmed.includes('.')) {
      return `https://${trimmed}`;
    }
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(trimmed)}`;
  }
};

function hasVideo(fmt: RawFormatInfo): boolean {
  return Boolean(fmt.vcodec && fmt.vcodec !== 'none');
}

function hasAudio(fmt: RawFormatInfo): boolean {
  return Boolean(fmt.acodec && fmt.acodec !== 'none');
}

function hasAudioOnly(fmt: RawFormatInfo): boolean {
  return hasAudio(fmt) && (!fmt.vcodec || fmt.vcodec === 'none');
}

function isDirectHttpStream(fmt: RawFormatInfo): boolean {
  if (!fmt.url || !/^https?:\/\//i.test(fmt.url)) return false;
  const proto = (fmt.protocol || '').toLowerCase();
  if (
    proto.includes('m3u8') ||
    proto.includes('mhtml') ||
    proto.includes('dash') ||
    proto.includes('rtmp') ||
    proto.includes('rtsp') ||
    proto.includes('f4m')
  ) {
    return false;
  }
  const lowerUrl = fmt.url.toLowerCase();
  if (lowerUrl.includes('.m3u8') || lowerUrl.includes('.mpd') || lowerUrl.includes('/manifest/')) {
    return false;
  }
  return true;
}

function isChromiumFriendlyVideoCodec(vcodec?: string): boolean {
  if (!vcodec) return true;
  const v = vcodec.toLowerCase();
  return v.startsWith('avc1') || v.startsWith('vp9') || v.startsWith('vp09') || v.startsWith('av01') || v.startsWith('h264');
}

export const FormatMapper = {
  buildVideoOptions(rawFormats: RawFormatInfo[]): FormatOption[] {
    const standardHeights = [2160, 1440, 1080, 720, 480, 360];
    const bestAudio = rawFormats
      .filter(hasAudioOnly)
      .sort((a, b) => (b.abr ?? 0) - (a.abr ?? 0))[0];

    const availableHeights = Array.from(
      new Set(rawFormats.map((f) => f.height ?? 0).filter((h) => h >= 240))
    ).sort((a, b) => b - a);

    let selectedHeights: number[];
    if (availableHeights.length > 0) {
      const matched = standardHeights.filter((target) =>
        availableHeights.some((h) => h >= target - 60 && h <= target + 60)
      );
      selectedHeights = matched.length > 0 ? matched : availableHeights.slice(0, 4);
    } else {
      selectedHeights = [1080, 720, 480, 360];
    }

    return selectedHeights.map((targetHeight) => {
      const matching = rawFormats
        .filter((f) => {
          const h = f.height ?? 0;
          return h >= targetHeight - 60 && h <= targetHeight + 60 && hasVideo(f);
        })
        .sort((a, b) => (b.fileSizeBytes ?? 0) - (a.fileSizeBytes ?? 0))[0];

      const estimatedSizeBytes = matching?.fileSizeBytes
        ? hasAudio(matching)
          ? matching.fileSizeBytes
          : matching.fileSizeBytes + (bestAudio?.fileSizeBytes ?? 0)
        : undefined;

      const badge =
        targetHeight >= 2160
          ? '4K Ultra HD'
          : targetHeight >= 1440
            ? '2K QHD'
            : targetHeight >= 1080
              ? 'Full HD'
              : targetHeight >= 720
                ? 'HD'
                : targetHeight >= 480
                  ? 'SD'
                  : 'Econômico';

      return {
        id: `video_${targetHeight}p`,
        label: `${targetHeight}p`,
        subLabel: `${badge} · MP4`,
        container: 'mp4',
        mediaType: 'VIDEO' as MediaType,
        formatSelector: `bestvideo[height<=${targetHeight}]+bestaudio/best[height<=${targetHeight}]/best`,
        height: targetHeight,
        estimatedSizeBytes
      };
    });
  },

  buildBatchVideoOptions(): FormatOption[] {
    return this.buildVideoOptions([]);
  },

  buildAudioOptions(durationSec: number): FormatOption[] {
    const estimate = (kbps: number) =>
      durationSec > 0 ? Math.floor((durationSec * kbps * 1000) / 8) : undefined;

    return [
      {
        id: 'audio_mp3_320',
        label: 'MP3 320 kbps',
        subLabel: 'Máxima qualidade · Capa embutida',
        container: 'mp3',
        mediaType: 'AUDIO',
        formatSelector: 'bestaudio/best',
        audioFormat: 'mp3',
        audioQuality: '320K',
        estimatedSizeBytes: estimate(320)
      },
      {
        id: 'audio_mp3_192',
        label: 'MP3 192 kbps',
        subLabel: 'Equilibrado · Ideal para música',
        container: 'mp3',
        mediaType: 'AUDIO',
        formatSelector: 'bestaudio/best',
        audioFormat: 'mp3',
        audioQuality: '192K',
        estimatedSizeBytes: estimate(192)
      },
      {
        id: 'audio_mp3_128',
        label: 'MP3 128 kbps',
        subLabel: 'Leve · Economiza espaço',
        container: 'mp3',
        mediaType: 'AUDIO',
        formatSelector: 'bestaudio/best',
        audioFormat: 'mp3',
        audioQuality: '128K',
        estimatedSizeBytes: estimate(128)
      },
      {
        id: 'audio_m4a',
        label: 'M4A (AAC)',
        subLabel: 'Nativo rápido · Alta compatibilidade',
        container: 'm4a',
        mediaType: 'AUDIO',
        formatSelector: 'bestaudio[ext=m4a]/bestaudio/best',
        audioFormat: 'm4a',
        audioQuality: '0',
        estimatedSizeBytes: estimate(160)
      },
      {
        id: 'audio_opus',
        label: 'OPUS',
        subLabel: 'Alta eficiência · Menor tamanho',
        container: 'opus',
        mediaType: 'AUDIO',
        formatSelector: 'bestaudio/best',
        audioFormat: 'opus',
        audioQuality: '0',
        estimatedSizeBytes: estimate(128)
      }
    ];
  },

  pickBestDirectVideoStream(
    rawFormats: RawFormatInfo[],
    fallbackUrl?: string
  ): { url?: string; hasAudio: boolean } {
    const directFormats = rawFormats.filter(isDirectHttpStream);

    // 1. Prefer direct HTTPS progressive streams (both video & audio) at >= 720p (up to 1080p)
    const progressiveHd = directFormats
      .filter((f) => hasVideo(f) && hasAudio(f) && (f.height ?? 0) >= 720 && (f.height ?? 0) <= 1080)
      .sort((a, b) => {
        const aMp4 = a.ext?.toLowerCase() === 'mp4' ? 1 : 0;
        const bMp4 = b.ext?.toLowerCase() === 'mp4' ? 1 : 0;
        if (bMp4 !== aMp4) return bMp4 - aMp4;
        return (b.height ?? 0) - (a.height ?? 0);
      })[0];

    if (progressiveHd?.url) {
      return { url: progressiveHd.url, hasAudio: true };
    }

    // 2. If a direct HTTPS audio track exists, prefer direct HTTPS HD video-only (avc1/vp9 up to 1080p) for synced playback
    const hasDirectAudio = Boolean(this.pickBestDirectAudioStreamUrl(rawFormats));
    if (hasDirectAudio) {
      const videoOnly = directFormats
        .filter((f) => hasVideo(f) && !hasAudio(f) && (f.height ?? 0) <= 1080 && isChromiumFriendlyVideoCodec(f.vcodec))
        .sort((a, b) => {
          const aAvc = a.vcodec?.toLowerCase().startsWith('avc1') ? 2 : a.ext?.toLowerCase() === 'mp4' ? 1 : 0;
          const bAvc = b.vcodec?.toLowerCase().startsWith('avc1') ? 2 : b.ext?.toLowerCase() === 'mp4' ? 1 : 0;
          const aCap = (a.height ?? 0) >= 720 ? 1 : 0;
          const bCap = (b.height ?? 0) >= 720 ? 1 : 0;
          if (bCap !== aCap) return bCap - aCap;
          if (bAvc !== aAvc) return bAvc - aAvc;
          return (b.height ?? 0) - (a.height ?? 0);
        })[0];

      if (videoOnly?.url) {
        return { url: videoOnly.url, hasAudio: false };
      }
    }

    // 3. Fallback to any direct HTTPS progressive stream (e.g., 360p/480p)
    const progressiveAny = directFormats
      .filter((f) => hasVideo(f) && hasAudio(f))
      .sort((a, b) => (b.height ?? 0) - (a.height ?? 0))[0];

    if (progressiveAny?.url) {
      return { url: progressiveAny.url, hasAudio: true };
    }

    // 4. Last resort: direct fallback URL if it isn't an HLS/DASH manifest
    if (fallbackUrl && !fallbackUrl.toLowerCase().includes('.m3u8') && !fallbackUrl.toLowerCase().includes('.mpd')) {
      return { url: fallbackUrl, hasAudio: true };
    }

    return { url: undefined, hasAudio: false };
  },

  pickBestDirectVideoStreamUrl(rawFormats: RawFormatInfo[], fallbackUrl?: string): string | undefined {
    return this.pickBestDirectVideoStream(rawFormats, fallbackUrl).url;
  },

  pickBestDirectAudioStreamUrl(rawFormats: RawFormatInfo[], fallbackUrl?: string): string | undefined {
    const directAudio = rawFormats
      .filter((f) => hasAudioOnly(f) && isDirectHttpStream(f))
      .sort((a, b) => {
        const aM4a = a.ext?.toLowerCase() === 'm4a' ? 2 : a.ext?.toLowerCase() === 'webm' ? 1 : 0;
        const bM4a = b.ext?.toLowerCase() === 'm4a' ? 2 : b.ext?.toLowerCase() === 'webm' ? 1 : 0;
        if (bM4a !== aM4a) return bM4a - aM4a;
        return (b.abr ?? 0) - (a.abr ?? 0);
      })[0]?.url;

    if (directAudio) return directAudio;

    // Fallback to any direct progressive stream carrying audio
    const progressive = rawFormats
      .filter((f) => hasAudio(f) && isDirectHttpStream(f))
      .sort((a, b) => (b.abr ?? 0) - (a.abr ?? 0))[0]?.url;

    if (progressive) return progressive;
    if (fallbackUrl && !fallbackUrl.toLowerCase().includes('.m3u8')) return fallbackUrl;
    return undefined;
  }
};

export const FormatUtils = {
  formatDurationSeconds(totalSeconds: number): string {
    if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0:00';
    const sec = Math.floor(totalSeconds);
    const hours = Math.floor(sec / 3600);
    const minutes = Math.floor((sec % 3600) / 60);
    const seconds = sec % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
  },

  formatDurationMs(ms: number): string {
    return this.formatDurationSeconds(Math.max(0, Math.floor(ms / 1000)));
  },

  formatFileSize(bytes?: number | null): string {
    if (!bytes || bytes <= 0) return '—';
    const kb = bytes / 1024;
    const mb = kb / 1024;
    const gb = mb / 1024;
    if (gb >= 1) return `${gb.toFixed(2)} GB`;
    if (mb >= 1) return `${mb.toFixed(1)} MB`;
    return `${Math.round(kb)} KB`;
  },

  formatViewCount(views?: number | null): string | null {
    if (!views || views <= 0) return null;
    if (views >= 1_000_000_000) return `${(views / 1_000_000_000).toFixed(1)}B views`;
    if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)}M views`;
    if (views >= 1_000) return `${(views / 1_000).toFixed(1)}K views`;
    return `${views} views`;
  },

  sanitizeFilename(raw: string, maxLength = 80): string {
    const cleaned = raw
      .replace(/[\\/:*?"<>|\r\n\t]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^\.+|\.+$/g, '');
    return cleaned.slice(0, maxLength) || `ysp_media_${Date.now()}`;
  }
};

export function extractCleanError(raw?: string | null): string {
  if (!raw || !raw.trim()) return 'Falha ao processar mídia';
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const errorLines = lines.filter((l) => /^ERROR:/i.test(l));
  if (errorLines.length > 0) {
    return errorLines.join('\n').slice(0, 600);
  }

  const nonWarnings = lines.filter(
    (l) => !/^WARNING:/i.test(l) && !/^It is strongly recommended/i.test(l) && !/^See /i.test(l)
  );
  return (nonWarnings.length > 0 ? nonWarnings : lines).slice(-4).join('\n').slice(0, 600);
}

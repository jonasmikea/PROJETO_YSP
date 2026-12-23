import { describe, expect, it } from 'vitest';
import { FormatMapper, FormatUtils, UrlDetector, extractCleanError } from '../shared/utils';
import { compareSemver, normalizeSemver, selectDesktopRelease, verifySha256Hex } from '../shared/updaterUtils';
import { MediaDownloadEngine } from '../electron/engine';
import { SpotifyResolver } from '../electron/spotifyResolver';

describe('YSP Desktop shared utilities & engine parsers', () => {
  it('classifies YouTube single videos, pure playlists, hybrid links, and dynamic mixes', () => {
    expect(UrlDetector.classifyUrl('https://www.youtube.com/playlist?list=PL12345')).toBe('PURE_PLAYLIST');
    expect(UrlDetector.classifyUrl('https://music.youtube.com/playlist?list=OLAK5uy_abc')).toBe('PURE_PLAYLIST');
    expect(UrlDetector.classifyUrl('https://www.youtube.com/watch?v=abc123&list=PL12345')).toBe('VIDEO_IN_PLAYLIST');
    expect(UrlDetector.classifyUrl('https://www.youtube.com/watch?v=abc123&list=RDabc123')).toBe('SINGLE_MEDIA');
    expect(UrlDetector.toCanonicalPlaylistUrl('https://www.youtube.com/watch?v=abc&list=PL999&index=4')).toBe(
      'https://www.youtube.com/playlist?list=PL999'
    );
  });

  it('skips m3u8 HLS manifests and selects direct HTTPS HD video + audio pair for YouTube DASH', () => {
    const dashOnly = [
      { formatId: '234', ext: 'mp4', protocol: 'm3u8_native', vcodec: 'none', acodec: 'mp4a', url: 'https://manifest.googlevideo.com/playlist.m3u8' },
      { formatId: '140', ext: 'm4a', protocol: 'https', vcodec: 'none', acodec: 'mp4a.40.2', abr: 130, url: 'https://rr1.googlevideo.com/audio140.m4a' },
      { formatId: '270', ext: 'mp4', protocol: 'm3u8_native', height: 1080, vcodec: 'avc1.640028', acodec: 'none', url: 'https://manifest.googlevideo.com/video1080.m3u8' },
      { formatId: '136', ext: 'mp4', protocol: 'https', height: 720, vcodec: 'avc1.4D401F', acodec: 'none', url: 'https://rr1.googlevideo.com/video720.mp4' },
      { formatId: '137', ext: 'mp4', protocol: 'https', height: 1080, vcodec: 'avc1.640028', acodec: 'none', url: 'https://rr1.googlevideo.com/video1080.mp4' }
    ];

    const bestVideo = FormatMapper.pickBestDirectVideoStream(dashOnly);
    const bestAudio = FormatMapper.pickBestDirectAudioStreamUrl(dashOnly);

    expect(bestVideo.url).toBe('https://rr1.googlevideo.com/video1080.mp4');
    expect(bestVideo.hasAudio).toBe(false);
    expect(bestAudio).toBe('https://rr1.googlevideo.com/audio140.m4a');
  });

  it('builds curated video & audio options and picks best progressive stream', () => {
    const raw = [
      { formatId: '18', ext: 'mp4', height: 360, vcodec: 'avc1', acodec: 'mp4a', fileSizeBytes: 15_000_000, url: 'https://s/360.mp4' },
      { formatId: '22', ext: 'mp4', height: 720, vcodec: 'avc1', acodec: 'mp4a', fileSizeBytes: 42_000_000, url: 'https://s/720.mp4' },
      { formatId: '137', ext: 'mp4', height: 1080, vcodec: 'avc1', acodec: 'none', fileSizeBytes: 80_000_000, url: 'https://s/1080v.mp4' },
      { formatId: '140', ext: 'm4a', vcodec: 'none', acodec: 'mp4a', abr: 128, fileSizeBytes: 4_000_000, url: 'https://s/audio.m4a' }
    ];
    const videoOpts = FormatMapper.buildVideoOptions(raw);
    expect(videoOpts.some((o) => o.label === '1080p')).toBe(true);
    expect(FormatMapper.pickBestDirectVideoStreamUrl(raw)).toBe('https://s/720.mp4');
    expect(FormatMapper.pickBestDirectAudioStreamUrl(raw)).toBe('https://s/audio.m4a');

    const audioOpts = FormatMapper.buildAudioOptions(240);
    expect(audioOpts).toHaveLength(5);
    expect(audioOpts[0].label).toContain('320');
  });

  it('extracts clean ERROR lines over WARNING noise and formats helpers', () => {
    const stderr = [
      'WARNING: Your youtube-dl version is outdated',
      'ERROR: HTTP Error 403: Forbidden'
    ].join('\n');
    expect(extractCleanError(stderr)).toBe('ERROR: HTTP Error 403: Forbidden');
    expect(FormatUtils.formatDurationSeconds(3661)).toBe('1:01:01');
    expect(FormatUtils.sanitizeFilename('Track: #1 / Live?*')).toBe('Track #1 Live');
  });

  it('builds compatible CLI args for both yt-dlp and youtube-dl', () => {
    const engine = new MediaDownloadEngine();
    const audioOpt = FormatMapper.buildAudioOptions(180)[0];

    const ytdlpArgs = engine.buildDownloadArgs({
      engine: 'yt-dlp',
      sourceUrl: 'https://youtu.be/test',
      option: audioOpt,
      outputTemplate: 'C:/tmp/song.%(ext)s',
      embedMetadata: true,
      includeThumbnail: true
    });
    expect(ytdlpArgs).toContain('--convert-thumbnails');
    expect(ytdlpArgs).toContain('--force-overwrites');
    expect(ytdlpArgs).toContain('--embed-thumbnail');

    const ytdlArgs = engine.buildDownloadArgs({
      engine: 'youtube-dl',
      sourceUrl: 'https://youtu.be/test',
      option: audioOpt,
      outputTemplate: 'C:/tmp/song.%(ext)s',
      embedMetadata: true,
      includeThumbnail: true
    });
    expect(ytdlArgs).not.toContain('--convert-thumbnails');
    expect(ytdlArgs).not.toContain('--force-overwrites');
    expect(ytdlArgs).toContain('--embed-thumbnail');
    expect(ytdlArgs).toContain('--audio-format');
  });

  it('parses flat playlist JSON and skips deleted/private placeholders', () => {
    const engine = new MediaDownloadEngine();
    const sample = JSON.stringify({
      title: 'Minha Playlist',
      uploader: 'Canal X',
      entries: [
        { id: 'vid1', title: 'Música 1', duration: 210 },
        { id: 'vid2', title: '[Deleted video]', duration: null },
        { id: 'vid3', title: '[Private video]', duration: null },
        { id: 'vid4', title: 'Música 2', duration: 180 }
      ]
    });

    const parsed = engine.parsePlaylistJson('https://www.youtube.com/playlist?list=PL1', sample);
    expect(parsed).not.toBeNull();
    expect(parsed?.title).toBe('Minha Playlist');
    expect(parsed?.entries).toHaveLength(2);
    expect(parsed?.entries[0].title).toBe('Música 1');
    expect(parsed?.entries[1].title).toBe('Música 2');
  });

  it('compares SemVer tags and selects the right Windows installer or portable release', () => {
    expect(normalizeSemver('ysp-desktop-v1.2.3')).toEqual([1, 2, 3]);
    expect(compareSemver('1.2.0', '1.1.9')).toBeGreaterThan(0);
    expect(compareSemver('1.0.0', '1.0.0')).toBe(0);
    expect(compareSemver('1.0.0', '1.0.1')).toBeLessThan(0);

    const releases = [
      {
        tag_name: 'ysp-android-v2.0.0',
        assets: [{ name: 'app-debug.apk', size: 180_000_000, browser_download_url: 'https://gh/app.apk' }]
      },
      {
        tag_name: 'ysp-desktop-v1.1.0',
        name: 'YSP Windows v1.1.0',
        body: 'Correções e melhorias',
        assets: [
          { name: 'YSP-Setup-1.1.0.exe', size: 84_000_000, browser_download_url: 'https://gh/setup.exe' },
          { name: 'YSP-Portable-1.1.0.exe', size: 83_000_000, browser_download_url: 'https://gh/portable.exe' }
        ]
      },
      {
        tag_name: 'ysp-desktop-v1.0.0',
        assets: [{ name: 'YSP-Setup-1.0.0.exe', size: 84_000_000, browser_download_url: 'https://gh/old.exe' }]
      }
    ];

    const setupUpdate = selectDesktopRelease(releases, '1.0.0', false);
    expect(setupUpdate?.latestVersion).toBe('1.1.0');
    expect(setupUpdate?.fileName).toBe('YSP-Setup-1.1.0.exe');

    const portableUpdate = selectDesktopRelease(releases, '1.0.0', true);
    expect(portableUpdate?.fileName).toBe('YSP-Portable-1.1.0.exe');

    expect(selectDesktopRelease(releases, '1.1.0', false)).toBeNull();
  });

  it('detects pip-managed yt-dlp update messages and TikTok impersonate retries', () => {
    expect(
      MediaDownloadEngine.isPipManagedOutput(
        'You installed yt-dlp with pip or using the wheel from PyPi; Use that to update.'
      )
    ).toBe(true);
    expect(MediaDownloadEngine.isPipManagedOutput('yt-dlp is up to date')).toBe(false);

    expect(
      MediaDownloadEngine.shouldRetryWithImpersonate(
        'https://www.tiktok.com/@user/video/123',
        'ERROR: [TikTok] 123: Unexpected response from webpage request'
      )
    ).toBe(true);
    expect(
      MediaDownloadEngine.shouldRetryWithImpersonate(
        'https://www.youtube.com/watch?v=abc',
        'Video unavailable'
      )
    ).toBe(false);
  });

  it('resolves bundled yt-dlp.exe and ffmpeg.exe even without PATH', () => {
    const engine = new MediaDownloadEngine();
    const ytdlp = engine.resolveBundledBinary('yt-dlp.exe');
    const ffmpeg = engine.resolveBundledBinary('ffmpeg.exe');
    expect(ytdlp).toBeTruthy();
    expect(ffmpeg).toBeTruthy();
  });

  it('classifies Spotify links and prefers official YouTube Topic studio masters', () => {
    expect(UrlDetector.classifyUrl('https://open.spotify.com/intl-pt/track/4cOdK2wGLETKBW3PvgPWqT?si=123')).toBe('SINGLE_MEDIA');
    expect(UrlDetector.classifyUrl('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M')).toBe('PURE_PLAYLIST');
    expect(UrlDetector.classifyUrl('https://open.spotify.com/intl-pt/album/4aawyAB9vmqN3uQ7FjRGTy')).toBe('PURE_PLAYLIST');
    expect(UrlDetector.isLikelyDownloadablePage('https://spotify.link/demo123')).toBe(true);

    const parsed = SpotifyResolver.parseSpotifyUrl('https://open.spotify.com/intl-pt/track/4cOdK2wGLETKBW3PvgPWqT');
    expect(parsed).toEqual({ type: 'track', id: '4cOdK2wGLETKBW3PvgPWqT' });

    const winner = SpotifyResolver.pickBestYouTubeMatch(
      [
        {
          id: 'slowed',
          title: 'Never Gonna Give You Up (Slowed + Reverb)',
          uploader: 'Edits',
          durationSec: 255,
          webpageUrl: 'https://www.youtube.com/watch?v=slowed'
        },
        {
          id: 'live',
          title: 'Rick Astley - Never Gonna Give You Up (Live)',
          uploader: 'Rick Astley',
          durationSec: 238,
          webpageUrl: 'https://www.youtube.com/watch?v=live'
        },
        {
          id: 'topic',
          title: 'Never Gonna Give You Up',
          uploader: 'Rick Astley - Topic',
          durationSec: 213,
          webpageUrl: 'https://www.youtube.com/watch?v=topic'
        }
      ],
      'Never Gonna Give You Up',
      'Rick Astley',
      213
    );
    expect(winner?.id).toBe('topic');

    const absentMatch = SpotifyResolver.pickBestYouTubeMatch(
      [
        {
          id: 'wrong',
          title: 'Outra Musica Diferente',
          uploader: 'Artista Indie - Topic',
          durationSec: 200,
          webpageUrl: 'https://www.youtube.com/watch?v=wrong'
        }
      ],
      'Faixa Exclusiva Sem Video',
      'Artista Indie',
      200
    );
    expect(absentMatch).toBeNull();
    expect(SpotifyResolver.unavailableTrackMessage('Faixa Exclusiva', 'Artista Indie')).toContain(
      'outra plataforma'
    );
  });

  it('prevents yt-dlp argument injection and validates SHA-256 update digests', () => {
    expect(() => MediaDownloadEngine.assertHttpUrl('--exec calc.exe')).toThrow();
    expect(() => MediaDownloadEngine.assertHttpUrl('file:///C:/Windows/win.ini')).toThrow();
    expect(MediaDownloadEngine.assertHttpUrl('https://youtube.com/watch?v=abc')).toBe(
      'https://youtube.com/watch?v=abc'
    );

    const engine = new MediaDownloadEngine();
    const audioOpt = FormatMapper.buildAudioOptions(180)[0];
    const args = engine.buildDownloadArgs({
      engine: 'yt-dlp',
      sourceUrl: 'https://youtube.com/watch?v=abc',
      option: audioOpt,
      outputTemplate: 'C:/tmp/song.%(ext)s',
      embedMetadata: true,
      includeThumbnail: true
    });
    expect(args[args.length - 2]).toBe('--');
    expect(args[args.length - 1]).toBe('https://youtube.com/watch?v=abc');

    const validHex = 'a'.repeat(64);
    expect(verifySha256Hex(validHex, `sha256:${validHex}`)).toBe(true);
    expect(verifySha256Hex('b'.repeat(64), `sha256:${validHex}`)).toBe(false);
  });
});

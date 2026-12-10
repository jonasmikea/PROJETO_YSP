import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  FastForward,
  Headphones,
  ListMusic,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  Repeat1,
  Rewind,
  Shuffle,
  SkipBack,
  SkipForward,
  Video,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import type { PlayableItem } from '@shared/types';
import { FormatUtils } from '@shared/utils';

export interface ActivePlayback {
  queue: PlayableItem[];
  currentIndex: number;
  audioOnlyMode: boolean;
  isFullOpen: boolean;
  startPositionMs?: number;
}

interface MediaPlayerProps {
  playback: ActivePlayback | null;
  onUpdatePlayback: (updater: (prev: ActivePlayback | null) => ActivePlayback | null) => void;
  onRequestDownload: (url: string) => void;
  onNotify: (msg: string) => void;
}

export const MediaPlayer: React.FC<MediaPlayerProps> = ({
  playback,
  onUpdatePlayback,
  onRequestDownload,
  onNotify
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fullContainerRef = useRef<HTMLDivElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<'off' | 'all' | 'one'>('off');
  const [showQueue, setShowQueue] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const lastSavedRef = useRef(0);
  const currentItem = playback ? playback.queue[playback.currentIndex] ?? null : null;

  // True when YouTube / DASH stream provides separate HD video + dedicated audio track
  const useSeparateAudio = Boolean(currentItem?.separateAudioTrack && currentItem?.audioUri);

  const getMasterElement = (): HTMLMediaElement | null => {
    if (useSeparateAudio) return audioRef.current;
    return videoRef.current;
  };

  // Load track into master element (+ synced muted video if separate HD stream)
  useEffect(() => {
    const videoEl = videoRef.current;
    const audioEl = audioRef.current;
    if (!currentItem || !videoEl || !audioEl) return;

    setIsBuffering(true);
    setCurrentTime(0);
    setDuration(currentItem.durationMs > 0 ? currentItem.durationMs / 1000 : 0);

    const startSec =
      playback?.startPositionMs && playback.startPositionMs > 2000
        ? playback.startPositionMs / 1000
        : 0;

    if (useSeparateAudio && currentItem.audioUri) {
      // Master clock & sound = <audio>
      audioEl.src = currentItem.audioUri;
      audioEl.playbackRate = speed;
      audioEl.volume = muted ? 0 : volume;
      audioEl.currentTime = startSec;

      // Visual HD track = muted <video>
      videoEl.muted = true;
      if (!playback?.audioOnlyMode) {
        videoEl.src = currentItem.uri;
        videoEl.playbackRate = speed;
        videoEl.currentTime = startSec;
        videoEl.play().catch(() => {});
      } else {
        videoEl.pause();
        videoEl.removeAttribute('src');
        videoEl.load();
      }

      audioEl.play().catch(() => {});
    } else {
      // Single-file or progressive stream: <video> is master, <audio> stays idle
      audioEl.pause();
      audioEl.removeAttribute('src');
      audioEl.load();

      videoEl.muted = muted;
      videoEl.volume = muted ? 0 : volume;
      videoEl.src =
        playback?.audioOnlyMode && currentItem.audioUri ? currentItem.audioUri : currentItem.uri;
      videoEl.playbackRate = speed;
      videoEl.currentTime = startSec;
      videoEl.play().catch(() => {});
    }
  }, [currentItem?.id, currentItem?.uri, currentItem?.audioUri, useSeparateAudio]);

  // Handle seamless switching between Video <-> Audio-Only mode without losing position
  useEffect(() => {
    const videoEl = videoRef.current;
    const audioEl = audioRef.current;
    if (!currentItem || !videoEl || !audioEl || !playback) return;

    if (useSeparateAudio) {
      // Audio keeps playing continuously! Just attach or pause the companion HD video element
      if (playback.audioOnlyMode) {
        videoEl.pause();
      } else {
        videoEl.muted = true;
        if (!videoEl.src || videoEl.src !== currentItem.uri) {
          videoEl.src = currentItem.uri;
        }
        videoEl.playbackRate = speed;
        videoEl.currentTime = audioEl.currentTime || 0;
        if (!audioEl.paused) {
          videoEl.play().catch(() => {});
        }
      }
    }
  }, [playback?.audioOnlyMode, useSeparateAudio]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed;
    if (videoRef.current) videoRef.current.playbackRate = speed;
  }, [speed]);

  useEffect(() => {
    if (useSeparateAudio) {
      if (audioRef.current) audioRef.current.volume = muted ? 0 : volume;
      if (videoRef.current) videoRef.current.muted = true;
    } else {
      if (videoRef.current) {
        videoRef.current.muted = muted;
        videoRef.current.volume = muted ? 0 : volume;
      }
    }
  }, [volume, muted, useSeparateAudio]);

  // Save playback history every ~5 seconds
  const saveHistory = (force = false) => {
    const master = getMasterElement();
    if (!master || !currentItem) return;
    const now = Date.now();
    if (!force && now - lastSavedRef.current < 5000) return;
    lastSavedRef.current = now;
    void window.ysp.upsertHistory({
      mediaId: currentItem.id,
      title: currentItem.title,
      artist: currentItem.artist,
      uri: currentItem.uri,
      filePath: currentItem.filePath,
      thumbnailUrl: currentItem.thumbnailUrl,
      mediaType: currentItem.mediaType,
      isStream: currentItem.isStream,
      sourceUrl: currentItem.sourceUrl,
      resumePositionMs: Math.floor((master.currentTime || 0) * 1000),
      durationMs: Math.floor(
        ((Number.isFinite(master.duration) ? master.duration : 0) || currentItem.durationMs / 1000) * 1000
      ),
      lastPlayedAt: now
    });
  };

  const syncCompanionVideo = (targetTime?: number) => {
    if (!useSeparateAudio || playback?.audioOnlyMode) return;
    const videoEl = videoRef.current;
    const audioEl = audioRef.current;
    if (!videoEl || !audioEl) return;

    const desired = targetTime ?? audioEl.currentTime;
    if (Math.abs(videoEl.currentTime - desired) > 0.35) {
      try {
        videoEl.currentTime = desired;
      } catch {
        // video metadata not loaded yet
      }
    }
    if (!audioEl.paused && videoEl.paused && videoEl.readyState >= 2) {
      videoEl.play().catch(() => {});
    } else if (audioEl.paused && !videoEl.paused) {
      videoEl.pause();
    }
  };

  const togglePlayPause = () => {
    const master = getMasterElement();
    if (!master) return;
    if (master.paused) {
      master.play().catch(() => {});
      if (useSeparateAudio && !playback?.audioOnlyMode) {
        videoRef.current?.play().catch(() => {});
      }
    } else {
      master.pause();
      if (useSeparateAudio) videoRef.current?.pause();
      saveHistory(true);
    }
  };

  const seekToSeconds = (sec: number) => {
    const master = getMasterElement();
    if (!master) return;
    const max = Number.isFinite(master.duration) ? master.duration : duration;
    const clamped = Math.max(0, Math.min(max || 0, sec));
    master.currentTime = clamped;
    setCurrentTime(clamped);
    if (useSeparateAudio && !playback?.audioOnlyMode && videoRef.current) {
      try {
        videoRef.current.currentTime = clamped;
      } catch {
        // ignore
      }
    }
  };

  const seekBy = (deltaSec: number) => {
    const master = getMasterElement();
    if (!master) return;
    seekToSeconds(master.currentTime + deltaSec);
  };

  const skipNext = () => {
    if (!playback || playback.queue.length <= 1) return;
    saveHistory(true);
    onUpdatePlayback((prev) => {
      if (!prev) return null;
      const nextIndex = shuffle
        ? Math.floor(Math.random() * prev.queue.length)
        : (prev.currentIndex + 1) % prev.queue.length;
      const nextItem = prev.queue[nextIndex];
      return {
        ...prev,
        currentIndex: nextIndex,
        audioOnlyMode: nextItem.mediaType === 'AUDIO' ? true : prev.audioOnlyMode,
        startPositionMs: 0
      };
    });
  };

  const skipPrev = () => {
    const master = getMasterElement();
    if (master && master.currentTime > 3) {
      seekToSeconds(0);
      return;
    }
    if (!playback || playback.queue.length <= 1) return;
    saveHistory(true);
    onUpdatePlayback((prev) => {
      if (!prev) return null;
      const prevIndex = (prev.currentIndex - 1 + prev.queue.length) % prev.queue.length;
      const prevItem = prev.queue[prevIndex];
      return {
        ...prev,
        currentIndex: prevIndex,
        audioOnlyMode: prevItem.mediaType === 'AUDIO' ? true : prev.audioOnlyMode,
        startPositionMs: 0
      };
    });
  };

  const handleEnded = () => {
    if (repeatMode === 'one') {
      seekToSeconds(0);
      getMasterElement()?.play().catch(() => {});
      if (useSeparateAudio && !playback?.audioOnlyMode) {
        videoRef.current?.play().catch(() => {});
      }
      return;
    }
    if (playback && (playback.currentIndex < playback.queue.length - 1 || repeatMode === 'all' || shuffle)) {
      skipNext();
    } else {
      setIsPlaying(false);
      if (useSeparateAudio) videoRef.current?.pause();
    }
  };

  const togglePip = async () => {
    const el = videoRef.current;
    if (!el) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled && el.readyState >= 1) {
        await el.requestPictureInPicture();
      } else {
        onNotify('Picture-in-Picture disponível apenas durante reprodução de vídeo.');
      }
    } catch {
      onNotify('Não foi possível ativar o modo Picture-in-Picture.');
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      } else if (fullContainerRef.current) {
        await fullContainerRef.current.requestFullscreen();
        setIsFullscreen(true);
      }
    } catch {
      // ignore
    }
  };

  // Keyboard shortcuts when Full Player is open
  useEffect(() => {
    if (!playback?.isFullOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        seekBy(10);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        seekBy(-10);
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        setMuted(false);
        setVolume((v) => Math.min(1, +(v + 0.1).toFixed(2)));
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        setVolume((v) => Math.max(0, +(v - 0.1).toFixed(2)));
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((m) => !m);
      } else if (e.key.toLowerCase() === 'f') {
        void toggleFullscreen();
      } else if (e.code === 'Escape' && !document.fullscreenElement) {
        onUpdatePlayback((p) => (p ? { ...p, isFullOpen: false } : null));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playback?.isFullOpen, duration, useSeparateAudio, playback?.audioOnlyMode]);

  if (!playback || !currentItem) return null;

  const showVideoCanvas =
    playback.isFullOpen && currentItem.mediaType === 'VIDEO' && !playback.audioOnlyMode;
  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <>
      {/* Dedicated Companion Audio Element (Master clock for HD YouTube dual-stream playback) */}
      <audio
        ref={audioRef}
        onPlay={() => {
          if (!useSeparateAudio) return;
          setIsPlaying(true);
          setIsBuffering(false);
          syncCompanionVideo();
        }}
        onPause={() => {
          if (!useSeparateAudio) return;
          setIsPlaying(false);
          videoRef.current?.pause();
        }}
        onWaiting={() => {
          if (!useSeparateAudio) return;
          setIsBuffering(true);
          videoRef.current?.pause();
        }}
        onPlaying={() => {
          if (!useSeparateAudio) return;
          setIsBuffering(false);
          syncCompanionVideo();
        }}
        onTimeUpdate={(e) => {
          if (!useSeparateAudio) return;
          setCurrentTime(e.currentTarget.currentTime);
          syncCompanionVideo(e.currentTarget.currentTime);
          saveHistory(false);
        }}
        onLoadedMetadata={(e) => {
          if (!useSeparateAudio) return;
          if (Number.isFinite(e.currentTarget.duration)) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onEnded={() => {
          if (useSeparateAudio) handleEnded();
        }}
      />

      {/* Persistent Full-Screen Overlay */}
      <div
        ref={fullContainerRef}
        className={`fixed inset-0 z-40 flex flex-col bg-obsidian transition-all duration-200 ${
          playback.isFullOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        style={
          playback.isFullOpen && !showVideoCanvas
            ? {
                background:
                  'radial-gradient(circle at 50% 15%, rgba(255,59,92,0.22) 0%, #0C0C0F 62%)'
              }
            : undefined
        }
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-gradient-to-b from-black/80 to-transparent z-10">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => onUpdatePlayback((p) => (p ? { ...p, isFullOpen: false } : null))}
              className="p-2 rounded-xl bg-surface2/80 hover:bg-surface3 text-textPrimary transition-colors"
              title="Minimizar para Mini-Player (Esc)"
            >
              <ChevronDown className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-textPrimary truncate">{currentItem.title}</p>
              <p className="text-xs text-textSecondary truncate">
                {currentItem.artist}
                {currentItem.isStream ? ' · Streaming' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {currentItem.isStream && currentItem.sourceUrl && (
              <button
                onClick={() => {
                  onUpdatePlayback((p) => (p ? { ...p, isFullOpen: false } : null));
                  onRequestDownload(currentItem.sourceUrl!);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-crimson hover:bg-crimson/90 text-white text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                Baixar
              </button>
            )}

            {currentItem.mediaType === 'VIDEO' && (
              <button
                onClick={() =>
                  onUpdatePlayback((p) => (p ? { ...p, audioOnlyMode: !p.audioOnlyMode } : null))
                }
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface2 hover:bg-surface3 text-textPrimary text-xs font-medium"
                title={playback.audioOnlyMode ? 'Voltar para vídeo' : 'Modo somente áudio'}
              >
                {playback.audioOnlyMode ? (
                  <>
                    <Video className="w-4 h-4 text-crimson" />
                    Ver Vídeo
                  </>
                ) : (
                  <>
                    <Headphones className="w-4 h-4 text-amberYsp" />
                    Somente Áudio
                  </>
                )}
              </button>
            )}

            {showVideoCanvas && (
              <>
                <button
                  onClick={() => void togglePip()}
                  className="p-2 rounded-xl bg-surface2 hover:bg-surface3 text-textPrimary"
                  title="Picture-in-Picture (Janela Flutuante)"
                >
                  <PictureInPicture2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => void toggleFullscreen()}
                  className="p-2 rounded-xl bg-surface2 hover:bg-surface3 text-textPrimary"
                  title="Tela cheia (F)"
                >
                  {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
                </button>
              </>
            )}

            <button
              onClick={() => setShowQueue((s) => !s)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                showQueue ? 'bg-crimsonContainer text-crimson' : 'bg-surface2 text-textPrimary hover:bg-surface3'
              }`}
            >
              <ListMusic className="w-4 h-4" />
              Fila ({playback.queue.length})
            </button>
          </div>
        </div>

        {/* Center Stage: Video Canvas OR Audio Cover Art + Optional Queue Panel */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <div className="flex-1 relative flex items-center justify-center p-6">
            <video
              ref={videoRef}
              onPlay={() => {
                if (!useSeparateAudio) {
                  setIsPlaying(true);
                  setIsBuffering(false);
                }
              }}
              onPause={() => {
                if (!useSeparateAudio) setIsPlaying(false);
              }}
              onWaiting={() => {
                if (!useSeparateAudio) setIsBuffering(true);
              }}
              onPlaying={() => {
                if (!useSeparateAudio) setIsBuffering(false);
              }}
              onLoadedData={() => {
                if (useSeparateAudio && !playback.audioOnlyMode) {
                  syncCompanionVideo();
                }
              }}
              onTimeUpdate={(e) => {
                if (useSeparateAudio) return;
                setCurrentTime(e.currentTarget.currentTime);
                saveHistory(false);
              }}
              onLoadedMetadata={(e) => {
                if (useSeparateAudio) return;
                if (Number.isFinite(e.currentTarget.duration)) {
                  setDuration(e.currentTarget.duration);
                }
              }}
              onEnded={() => {
                if (!useSeparateAudio) handleEnded();
              }}
              onError={() => {
                setIsBuffering(false);
                if (useSeparateAudio && !playback.audioOnlyMode) {
                  onNotify('Codec de vídeo incompatível no stream; continuando no modo áudio.');
                  onUpdatePlayback((p) => (p ? { ...p, audioOnlyMode: true } : null));
                }
              }}
              onClick={togglePlayPause}
              onDoubleClick={() => void toggleFullscreen()}
              className={
                showVideoCanvas
                  ? 'max-h-full max-w-full w-full h-full object-contain rounded-xl bg-black cursor-pointer'
                  : 'w-0 h-0 opacity-0 absolute pointer-events-none'
              }
            />

            {playback.isFullOpen && isBuffering && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="p-3.5 rounded-2xl bg-black/70">
                  <Loader2 className="w-8 h-8 text-crimson animate-spin" />
                </div>
              </div>
            )}

            {/* Audio Mode Visual Artwork */}
            {playback.isFullOpen && !showVideoCanvas && (
              <div className="flex flex-col items-center text-center max-w-md space-y-5">
                <div className="w-64 h-64 sm:w-72 sm:h-72 rounded-3xl overflow-hidden bg-surface2 border border-borderYsp shadow-2xl flex items-center justify-center">
                  {currentItem.thumbnailUrl ? (
                    <img
                      src={currentItem.thumbnailUrl}
                      alt={currentItem.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Headphones className="w-20 h-20 text-crimson" />
                  )}
                </div>
                <div className="space-y-1">
                  <h2 className="text-xl font-bold text-textPrimary line-clamp-2">{currentItem.title}</h2>
                  <p className="text-sm text-textSecondary">{currentItem.artist}</p>
                </div>
              </div>
            )}
          </div>

          {/* Queue Side Drawer */}
          {playback.isFullOpen && showQueue && (
            <div className="w-80 border-l border-borderYsp bg-surface1/95 p-4 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-textPrimary">Fila de Reprodução</h3>
                <button onClick={() => setShowQueue(false)} className="text-textSecondary hover:text-textPrimary">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto space-y-1.5">
                {playback.queue.map((qItem, idx) => {
                  const active = idx === playback.currentIndex;
                  return (
                    <button
                      key={`${qItem.id}-${idx}`}
                      onClick={() =>
                        onUpdatePlayback((p) =>
                          p
                            ? {
                                ...p,
                                currentIndex: idx,
                                audioOnlyMode: qItem.mediaType === 'AUDIO' ? true : p.audioOnlyMode,
                                startPositionMs: 0
                              }
                            : null
                        )
                      }
                      className={`w-full flex items-center gap-2.5 p-2 rounded-xl text-left transition-colors ${
                        active ? 'bg-crimsonContainer text-crimson' : 'hover:bg-surface2 text-textPrimary'
                      }`}
                    >
                      <span className="text-xs w-5 text-center tabular-nums text-textMuted">{idx + 1}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold truncate">{qItem.title}</p>
                        <p className="text-[11px] text-textSecondary truncate">{qItem.artist}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Transport Bar */}
        <div className="px-6 py-4 bg-gradient-to-t from-black/90 via-surface1/90 to-transparent space-y-3">
          {/* Scrubber */}
          <div className="flex items-center gap-3">
            <span className="text-xs text-textSecondary tabular-nums w-12 text-right">
              {FormatUtils.formatDurationSeconds(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={0.5}
              value={Math.min(currentTime, duration || 1)}
              onChange={(e) => seekToSeconds(parseFloat(e.target.value))}
              className="ysp-slider flex-1"
              style={{
                background: `linear-gradient(to right, #FF3B5C ${progressPct}%, #2A2A35 ${progressPct}%)`
              }}
            />
            <span className="text-xs text-textSecondary tabular-nums w-12">
              {FormatUtils.formatDurationSeconds(duration)}
            </span>
          </div>

          {/* Controls Row */}
          <div className="flex items-center justify-between">
            {/* Speed selector */}
            <div className="flex items-center gap-1.5 w-48">
              {[0.75, 1, 1.25, 1.5, 2].map((s) => (
                <button
                  key={s}
                  onClick={() => setSpeed(s)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    speed === s ? 'bg-crimson text-white' : 'bg-surface2 text-textSecondary hover:text-textPrimary'
                  }`}
                >
                  {s}x
                </button>
              ))}
            </div>

            {/* Center Play Controls */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShuffle((v) => !v)}
                className={`p-2 rounded-lg transition-colors ${
                  shuffle ? 'text-crimson' : 'text-textSecondary hover:text-textPrimary'
                }`}
                title="Aleatório"
              >
                <Shuffle className="w-4 h-4" />
              </button>
              <button
                onClick={() => seekBy(-10)}
                className="p-2 text-textSecondary hover:text-textPrimary"
                title="-10s (←)"
              >
                <Rewind className="w-5 h-5" />
              </button>
              <button
                onClick={skipPrev}
                className="p-2 text-textPrimary hover:text-crimson"
                title="Anterior"
              >
                <SkipBack className="w-5 h-5" />
              </button>
              <button
                onClick={togglePlayPause}
                className="w-12 h-12 rounded-full bg-crimson hover:bg-crimson/90 text-white flex items-center justify-center shadow-lg transition-transform hover:scale-105"
                title="Play / Pause (Espaço)"
              >
                {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 ml-0.5" />}
              </button>
              <button
                onClick={skipNext}
                className="p-2 text-textPrimary hover:text-crimson"
                title="Próximo"
              >
                <SkipForward className="w-5 h-5" />
              </button>
              <button
                onClick={() => seekBy(10)}
                className="p-2 text-textSecondary hover:text-textPrimary"
                title="+10s (→)"
              >
                <FastForward className="w-5 h-5" />
              </button>
              <button
                onClick={() =>
                  setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'))
                }
                className={`p-2 rounded-lg transition-colors ${
                  repeatMode !== 'off' ? 'text-crimson' : 'text-textSecondary hover:text-textPrimary'
                }`}
                title="Repetir"
              >
                {repeatMode === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
              </button>
            </div>

            {/* Volume */}
            <div className="flex items-center justify-end gap-2 w-48">
              <button
                onClick={() => setMuted((m) => !m)}
                className="p-1.5 text-textSecondary hover:text-textPrimary"
                title="Mudo (M)"
              >
                {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  setMuted(false);
                  setVolume(parseFloat(e.target.value));
                }}
                className="ysp-slider w-28"
                style={{
                  background: `linear-gradient(to right, #FF3B5C ${(muted ? 0 : volume) * 100}%, #2A2A35 ${(muted ? 0 : volume) * 100}%)`
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Persistent Docked Mini-Player Bar */}
      {!playback.isFullOpen && (
        <div className="border-t border-borderYsp bg-surface1 shrink-0">
          <div className="h-0.5 w-full bg-surface3">
            <div className="h-full bg-crimson transition-all duration-200" style={{ width: `${progressPct}%` }} />
          </div>

          <div className="flex items-center justify-between px-4 py-2.5 gap-4">
            <div
              onClick={() => onUpdatePlayback((p) => (p ? { ...p, isFullOpen: true } : null))}
              className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer group"
            >
              <div className="w-11 h-11 rounded-xl overflow-hidden bg-surface3 shrink-0 flex items-center justify-center">
                {currentItem.thumbnailUrl ? (
                  <img src={currentItem.thumbnailUrl} alt={currentItem.title} className="w-full h-full object-cover" />
                ) : (
                  <Headphones className="w-5 h-5 text-crimson" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-textPrimary truncate group-hover:text-crimson transition-colors">
                  {currentItem.title}
                </p>
                <p className="text-xs text-textSecondary truncate">
                  {currentItem.artist}
                  {currentItem.isStream ? ' · Stream' : ''}
                  {' · '}
                  <span className="tabular-nums">
                    {FormatUtils.formatDurationSeconds(currentTime)} / {FormatUtils.formatDurationSeconds(duration)}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button onClick={skipPrev} className="p-2 text-textSecondary hover:text-textPrimary" title="Anterior">
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                onClick={togglePlayPause}
                className="w-9 h-9 rounded-full bg-crimson hover:bg-crimson/90 text-white flex items-center justify-center"
                title="Play / Pause"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>
              <button onClick={skipNext} className="p-2 text-textSecondary hover:text-textPrimary" title="Próximo">
                <SkipForward className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setMuted((m) => !m)}
                className="p-1.5 text-textSecondary hover:text-textPrimary"
              >
                {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  setMuted(false);
                  setVolume(parseFloat(e.target.value));
                }}
                className="ysp-slider w-20"
                style={{
                  background: `linear-gradient(to right, #FF3B5C ${(muted ? 0 : volume) * 100}%, #2A2A35 ${(muted ? 0 : volume) * 100}%)`
                }}
              />
              <button
                onClick={() => onUpdatePlayback((p) => (p ? { ...p, isFullOpen: true } : null))}
                className="p-2 rounded-lg text-textSecondary hover:text-textPrimary hover:bg-surface2"
                title="Expandir player"
              >
                <Maximize className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  saveHistory(true);
                  videoRef.current?.pause();
                  audioRef.current?.pause();
                  onUpdatePlayback(() => null);
                }}
                className="p-2 rounded-lg text-textSecondary hover:text-crimson hover:bg-surface2"
                title="Fechar player"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

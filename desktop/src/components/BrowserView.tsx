import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Download,
  Home,
  ListVideo,
  RefreshCw,
  X
} from 'lucide-react';
import { UrlDetector } from '@shared/utils';
import type { ElectronWebviewElement } from '../env';

interface BrowserViewProps {
  initialUrl: string;
  onInspectUrl: (url: string) => void;
}

export const BrowserView: React.FC<BrowserViewProps> = ({ initialUrl, onInspectUrl }) => {
  const webviewRef = useRef<ElectronWebviewElement | null>(null);
  const [currentUrl, setCurrentUrl] = useState(initialUrl);
  const [addressInput, setAddressInput] = useState(initialUrl);
  const [isLoading, setIsLoading] = useState(false);
  const [canGoBack, setCanGoBack] = useState(false);
  const [canGoForward, setCanGoForward] = useState(false);

  useEffect(() => {
    const view = webviewRef.current;
    if (!view) return;
    if (initialUrl && initialUrl !== currentUrl) {
      setCurrentUrl(initialUrl);
      setAddressInput(initialUrl);
      try {
        void view.loadURL(initialUrl);
      } catch {
        view.src = initialUrl;
      }
    }
  }, [initialUrl]);

  useEffect(() => {
    const view = webviewRef.current;
    if (!view) return;

    const syncNav = () => {
      try {
        const url = view.getURL();
        if (url) {
          setCurrentUrl(url);
          setAddressInput(url);
        }
        setCanGoBack(view.canGoBack());
        setCanGoForward(view.canGoForward());
      } catch {
        // webview not ready yet
      }
    };

    const onStart = () => setIsLoading(true);
    const onStop = () => {
      setIsLoading(false);
      syncNav();
    };
    const onNavigate = (event: Event) => {
      const navUrl = (event as CustomEvent & { url?: string }).url;
      if (navUrl) {
        setCurrentUrl(navUrl);
        setAddressInput(navUrl);
      }
      syncNav();
    };

    view.addEventListener('did-start-loading', onStart);
    view.addEventListener('did-stop-loading', onStop);
    view.addEventListener('did-navigate', onNavigate);
    view.addEventListener('did-navigate-in-page', onNavigate);

    return () => {
      view.removeEventListener('did-start-loading', onStart);
      view.removeEventListener('did-stop-loading', onStop);
      view.removeEventListener('did-navigate', onNavigate);
      view.removeEventListener('did-navigate-in-page', onNavigate);
    };
  }, []);

  const navigateTo = (raw: string) => {
    const normalized = UrlDetector.normalizeBrowserInput(raw);
    setCurrentUrl(normalized);
    setAddressInput(normalized);
    try {
      void webviewRef.current?.loadURL(normalized);
    } catch {
      if (webviewRef.current) webviewRef.current.src = normalized;
    }
  };

  const isMediaDetected = UrlDetector.isLikelyDownloadablePage(currentUrl);
  const isPlaylist = UrlDetector.classifyUrl(currentUrl) === 'PURE_PLAYLIST';

  return (
    <div className="h-full flex flex-col bg-obsidian">
      {/* Top Browser Toolbar */}
      <div className="flex items-center gap-2 px-3 py-2 bg-surface1 border-b border-borderYsp">
        <button
          disabled={!canGoBack}
          onClick={() => webviewRef.current?.goBack()}
          className="p-2 rounded-lg text-textPrimary disabled:text-textMuted hover:bg-surface2 transition-colors"
          title="Voltar"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button
          disabled={!canGoForward}
          onClick={() => webviewRef.current?.goForward()}
          className="p-2 rounded-lg text-textPrimary disabled:text-textMuted hover:bg-surface2 transition-colors"
          title="Avançar"
        >
          <ArrowRight className="w-4 h-4" />
        </button>
        <button
          onClick={() => (isLoading ? webviewRef.current?.stop() : webviewRef.current?.reload())}
          className="p-2 rounded-lg text-textPrimary hover:bg-surface2 transition-colors"
          title={isLoading ? 'Parar' : 'Recarregar'}
        >
          {isLoading ? <X className="w-4 h-4" /> : <RefreshCw className="w-4 h-4" />}
        </button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            navigateTo(addressInput);
          }}
          className="flex-1"
        >
          <input
            type="text"
            value={addressInput}
            onChange={(e) => setAddressInput(e.target.value)}
            className="w-full px-3.5 py-1.5 rounded-xl bg-surface2 border border-borderYsp focus:border-crimson text-xs text-textPrimary focus:outline-none"
            placeholder="Digite um endereço ou busque no YouTube..."
          />
        </form>

        <button
          onClick={() => navigateTo('https://www.youtube.com')}
          className="p-2 rounded-lg text-textSecondary hover:text-textPrimary hover:bg-surface2 transition-colors"
          title="YouTube"
        >
          <Home className="w-4 h-4" />
        </button>
      </div>

      {/* Loading progress line */}
      {isLoading && (
        <div className="h-0.5 w-full bg-surface2 overflow-hidden">
          <div className="h-full w-1/3 bg-crimson animate-pulse" />
        </div>
      )}

      {/* Embedded Chromium WebView + Floating Action Button */}
      <div className="relative flex-1 bg-black">
        <webview
          ref={webviewRef as React.RefObject<any>}
          src={initialUrl}
          className="w-full h-full"
        />

        <div className="absolute bottom-5 right-5 z-20">
          {isMediaDetected ? (
            <button
              onClick={() => onInspectUrl(currentUrl)}
              className="flex items-center gap-2.5 px-5 py-3 rounded-2xl bg-crimson hover:bg-crimson/90 text-white text-sm font-semibold shadow-xl shadow-black/50 transition-all hover:scale-[1.02]"
            >
              {isPlaylist ? <ListVideo className="w-5 h-5" /> : <Download className="w-5 h-5" />}
              <span>{isPlaylist ? 'Baixar Playlist' : 'Baixar / Stream'}</span>
            </button>
          ) : (
            <button
              onClick={() => onInspectUrl(currentUrl)}
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-surface2/95 border border-borderYsp hover:border-crimson text-textPrimary text-xs font-medium shadow-lg transition-colors"
              title="Analisar página atual"
            >
              <Download className="w-4 h-4 text-crimson" />
              <span>Analisar página</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

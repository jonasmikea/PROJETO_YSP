import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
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

const DESKTOP_CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36';

export const BrowserView: React.FC<BrowserViewProps> = ({ initialUrl, onInspectUrl }) => {
  const webviewRef = useRef<ElectronWebviewElement | null>(null);
  const initialMountSrcRef = useRef(
    UrlDetector.normalizeBrowserInput(initialUrl || 'https://www.youtube.com')
  );
  const isDomReadyRef = useRef(false);
  const pendingUrlRef = useRef<string | null>(null);

  const [currentUrl, setCurrentUrl] = useState(initialMountSrcRef.current);
  const [addressInput, setAddressInput] = useState(initialMountSrcRef.current);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [canGoForward, setCanGoForward] = useState(false);

  const loadIntoWebview = (targetUrl: string) => {
    const view = webviewRef.current;
    setLoadError(null);
    setCurrentUrl(targetUrl);
    setAddressInput(targetUrl);
    if (!view) {
      pendingUrlRef.current = targetUrl;
      return;
    }
    if (!isDomReadyRef.current) {
      pendingUrlRef.current = targetUrl;
      return;
    }
    try {
      void view.loadURL(targetUrl);
    } catch {
      pendingUrlRef.current = targetUrl;
    }
  };

  useEffect(() => {
    const normalized = UrlDetector.normalizeBrowserInput(initialUrl || 'https://www.youtube.com');
    if (normalized && normalized !== currentUrl) {
      loadIntoWebview(normalized);
    }
  }, [initialUrl]);

  useEffect(() => {
    const view = webviewRef.current;
    if (!view) return;

    const syncNav = () => {
      try {
        const url = view.getURL();
        if (url && /^https?:\/\//i.test(url)) {
          setCurrentUrl(url);
          setAddressInput(url);
        }
        setCanGoBack(view.canGoBack());
        setCanGoForward(view.canGoForward());
      } catch {
        // webview not ready yet
      }
    };

    const onDomReady = () => {
      isDomReadyRef.current = true;
      if (pendingUrlRef.current) {
        const next = pendingUrlRef.current;
        pendingUrlRef.current = null;
        try {
          void view.loadURL(next);
        } catch {
          // ignore
        }
      }
      syncNav();
    };

    const onStart = () => {
      setIsLoading(true);
      setLoadError(null);
    };
    const onStop = () => {
      setIsLoading(false);
      syncNav();
    };
    const onNavigate = (event: Event) => {
      const navUrl = (event as CustomEvent & { url?: string }).url;
      if (navUrl && /^https?:\/\//i.test(navUrl)) {
        setCurrentUrl(navUrl);
        setAddressInput(navUrl);
        setLoadError(null);
      }
      syncNav();
    };
    const onFailLoad = (event: Event) => {
      const e = event as CustomEvent & {
        errorCode?: number;
        errorDescription?: string;
        isMainFrame?: boolean;
      };
      // Ignore ERR_ABORTED (-3) caused by normal SPA/redirect navigations
      if (e.errorCode === -3 || e.isMainFrame === false) return;
      setIsLoading(false);
      setLoadError(e.errorDescription || 'Não foi possível carregar esta página.');
    };

    view.addEventListener('dom-ready', onDomReady);
    view.addEventListener('did-start-loading', onStart);
    view.addEventListener('did-stop-loading', onStop);
    view.addEventListener('did-navigate', onNavigate);
    view.addEventListener('did-navigate-in-page', onNavigate);
    view.addEventListener('did-fail-load', onFailLoad);

    return () => {
      isDomReadyRef.current = false;
      view.removeEventListener('dom-ready', onDomReady);
      view.removeEventListener('did-start-loading', onStart);
      view.removeEventListener('did-stop-loading', onStop);
      view.removeEventListener('did-navigate', onNavigate);
      view.removeEventListener('did-navigate-in-page', onNavigate);
      view.removeEventListener('did-fail-load', onFailLoad);
    };
  }, []);

  const navigateTo = (raw: string) => {
    const normalized = UrlDetector.normalizeBrowserInput(raw);
    loadIntoWebview(normalized);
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
      <div className="relative flex-1 min-h-0 flex bg-black">
        <webview
          ref={webviewRef as React.RefObject<any>}
          src={initialMountSrcRef.current}
          useragent={DESKTOP_CHROME_UA}
          partition="persist:ysp-browser"
          style={{ display: 'inline-flex', width: '100%', height: '100%', flex: 1 }}
        />

        {loadError && (
          <div className="absolute inset-x-6 top-6 z-20 flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-surface1/95 border border-crimson/40 shadow-xl">
            <div className="flex items-center gap-2.5 text-xs text-textPrimary">
              <AlertTriangle className="w-4 h-4 text-amber shrink-0" />
              <span>Falha ao carregar página ({loadError}).</span>
            </div>
            <button
              onClick={() => navigateTo(currentUrl)}
              className="px-3 py-1.5 rounded-lg bg-crimson hover:bg-crimson/90 text-white text-xs font-semibold shrink-0"
            >
              Recarregar
            </button>
          </div>
        )}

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
            >
              <Download className="w-4 h-4 text-crimson" />
              <span>Analisar página atual</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

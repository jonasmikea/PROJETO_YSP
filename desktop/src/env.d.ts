/// <reference types="vite/client" />
import type { YspBridgeApi } from '../electron/preload';

declare global {
  interface Window {
    ysp: YspBridgeApi;
  }

  namespace JSX {
    interface IntrinsicElements {
      webview: React.DetailedHTMLProps<
        React.HTMLAttributes<HTMLElement> & {
          src?: string;
          allowpopups?: string;
          partition?: string;
          preload?: string;
          useragent?: string;
        },
        HTMLElement
      >;
    }
  }
}

export interface ElectronWebviewElement extends HTMLElement {
  src: string;
  loadURL: (url: string) => Promise<void>;
  goBack: () => void;
  goForward: () => void;
  reload: () => void;
  stop: () => void;
  canGoBack: () => boolean;
  canGoForward: () => boolean;
  getURL: () => string;
}

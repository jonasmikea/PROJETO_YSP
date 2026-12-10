# YSP — You Save Play (Desktop Windows + Site Oficial)

Aplicativo Windows (**Electron + React + TypeScript + Tailwind**) e site oficial de demonstração do **YSP (You Save Play)** — downloader de vídeos até 4K, áudios MP3/M4A/OPUS com capa ID3 e playlists inteiras (+1.000 sites), com navegador Chromium embutido, reprodutor integrado, Picture-in-Picture e **atualização automática**.

- **Site Oficial / Demonstração:** https://jonasmikea.github.io/PROJETO_YSP/ (atalho: https://tinyurl.com/PROJETOYSP)
- **Repositório Android Nativo:** https://github.com/jonasmikea/PROJETO_YSP_ANDROID
- **Loja Projetos DEV-JM & Releases:** https://jonasmikea.github.io/Projetos_DEV_JM/

## Estrutura

```text
PROJETO_YSP/
├── index.html      # Site oficial / demonstração (GitHub Pages)
└── desktop/        # Código-fonte do YSP Desktop v1.1.0 (Electron + React + TS)
```

## Recursos do YSP Desktop (`desktop/`)

- **Motor duplo:** `yt-dlp` (padrão) ou `youtube-dl` (`ytdl-org/youtube-dl`) / executável `.exe` personalizado + `FFmpeg`.
- **Vídeos, Áudios e Playlists:** MP4 até 4K, MP3 (128/192/320k), M4A e OPUS com metadados e capa embutidos, seleção por faixa, pulo de duplicados e subpastas organizadas.
- **Navegador Chromium Embutido:** navegação direta com botão flutuante **Baixar / Stream** ou **Baixar Playlist**.
- **Player Integrado:** streaming pré-download HD dual-stream, Picture-in-Picture, modo Somente Áudio, Mini-Player persistente e atalhos de teclado.
- **Auto-Updater:** verifica automaticamente novas releases (`ysp-desktop-v*`), baixa com progresso em tempo real e inicia a instalação (Instalador NSIS ou Portátil).

## Como desenvolver ou compilar

```bash
cd desktop
npm install
npm test        # Testes unitários (Vitest)
npm run dev     # Modo desenvolvimento (hot reload)
npm run build   # Build Vite + Electron TypeScript
npm run dist    # Gera YSP-Setup-*.exe e YSP-Portable-*.exe em desktop/release/
```

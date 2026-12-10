# YSP — You Save Play (Desktop / Windows)

<p align="center">
  <strong>Downloader desktop de vídeos, áudios e playlists inteiras + Reprodutor HD integrado + Navegador Chromium embutido.</strong><br/>
  100% gratuito · Zero anúncios · Sem limites de playlist · Código aberto.
</p>

<p align="center">
  <img alt="Platform" src="https://img.shields.io/badge/Windows-x64%20(Setup%20%2B%20Portable)-0078D6?style=flat-square&logo=windows&logoColor=white" />
  <img alt="Electron" src="https://img.shields.io/badge/Electron-33-47848F?style=flat-square&logo=electron&logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React-18%20%2B%20TypeScript-61DAFB?style=flat-square&logo=react&logoColor=black" />
  <img alt="Tailwind" src="https://img.shields.io/badge/Tailwind%20CSS-3.4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" />
  <img alt="Engine" src="https://img.shields.io/badge/Engine-yt--dlp%20%7C%20youtube--dl%20%2B%20FFmpeg-FF3B5C?style=flat-square" />
</p>

---

## Por que o YSP Desktop é diferente?

A maioria dos downloaders para Windows cobra assinatura para baixar playlists com mais de 20 itens, limita a velocidade ou instala adware junto com o executável — e ainda obriga você a abrir outro player para assistir ou organizar suas músicas.

O **YSP Desktop** traz a mesma experiência limpa e identidade visual **Obsidian Cinema** da versão Android adaptada para monitores widescreen no Windows:

| Diferencial | Como funciona no YSP Desktop |
|---|---|
| **Zero anúncios e sem limites** | Sem banners, sem adware no instalador, sem limite de faixas por playlist e sem recursos bloqueados em plano pago. |
| **Playlists inteiras convertidas de uma vez** | Baixe e converta playlists completas do YouTube / YouTube Music em **MP3 (até 320 kbps)**, **M4A**, **OPUS** ou **MP4** com fila concorrente (1–3 simultâneos), pulo de duplicados, subpasta e sincronização automática na Biblioteca. |
| **Player integrado com streaming HD sincronizado** | Assista streams do YouTube em **até 1080p** antes mesmo de baixar (sincronização dual-stream vídeo + áudio), troque para **Somente Áudio sem cortes**, use **Picture-in-Picture (PiP)** e atalhos de teclado. |
| **Navegador Chromium embutido** | Navegue em +1.000 sites dentro do próprio app com botão flutuante automático **Baixar / Stream** ou **Baixar Playlist**. |
| **Motor duplo (`yt-dlp` + `youtube-dl`)** | Usa **`yt-dlp`** como padrão de alta performance e permite alternar para **`youtube-dl` (`ytdl-org`)** ou apontar um `.exe` personalizado nas Configurações. |
| **Integração real com o Windows** | Importe vídeos e músicas já existentes no seu PC, abra qualquer arquivo diretamente no **Windows Explorer** e rode como instalador ou `.exe` portátil. |

---

## Recursos em Detalhe

### 1. Zero Anúncios, Privacidade Local e Sem Restrições
- **Sem telemetria e sem conta obrigatória**: todo o histórico, fila, biblioteca e playlists ficam salvos localmente em formato JSON atômico no diretório de usuário (`%APPDATA%\ysp-desktop\ysp-db.json`).
- **Qualidade máxima liberada**: vídeos de **360p até 4K Ultra HD (2160p)** em MP4 e extração de áudio em **MP3 320/192/128 kbps**, **M4A (AAC)** e **OPUS** com capa e metadados embutidos via **FFmpeg**.
- **Pastas configuráveis**: por padrão salva em `Vídeos\YSP` e `Músicas\YSP`, com seleção livre de destino nas Configurações.

---

### 2. Download de Playlists Inteiras Convertidas de Uma Vez
Ideal para baixar álbuns, cursos, sets musicais ou playlists longas do **YouTube** e **YouTube Music**:

- **Detecção automática de playlists e links híbridos**:
  - Links `/playlist?list=...` abrem diretamente o **PlaylistSheet**.
  - Links híbridos (`watch?v=...&list=...`) oferecem a escolha imediata entre **Apenas este vídeo** ou **Baixar playlist inteira** (ignorando mixes automáticos infinitos `RD...`).
- **Extração rápida em lote**: usa `--flat-playlist --dump-single-json`, pulando automaticamente vídeos removidos (`[Deleted video]`) ou privados (`[Private video]`).
- **Personalização antes de baixar**:
  - Checklist individual por faixa com **Selecionar tudo / Desmarcar** e **filtro de busca em tempo real**.
  - Formato único para todo o lote (**Somente Áudio** ou **Vídeo**).
  - Toggles rápidos para **Salvar na Biblioteca** (cria e preenche a playlist automaticamente), **Pular duplicados** (reaproveita itens já baixados sem baixar de novo) e **Criar subpasta** (`Músicas\YSP\<Playlist>` ou `Vídeos\YSP\<Playlist>`).
- **Fila concorrente e resiliente**:
  - Escolha entre **1 · Sequencial (Seguro)**, **2 · Balanceado** ou **3 · Rápido** nas Configurações.
  - Se uma faixa falhar, o restante do lote segue normalmente; a aba **Downloads** oferece **Tentar falhas**, **Cancelar tudo** e diálogo de erro completo clicável.

---

### 3. Reprodutor Integrado (HD Dual-Stream, PiP, Mini-Player e Atalhos)
Projetado para substituir players externos tanto no consumo de streams quanto na sua biblioteca offline:

- **Streaming HD pré-download (YouTube DASH)**:
  - Filtra automaticamente manifestos `.m3u8`/`.mpd` incompatíveis com o Chromium e seleciona o melhor stream HTTPS direto (até **1080p**).
  - Quando o vídeo do YouTube separa vídeo e áudio (DASH), o player reproduz o `<video>` HD sincronizado com o `<audio>` dedicado como relógio mestre (play/pause, seek, velocidade e correção automática de sincronia).
- **Troca instantânea para Somente Áudio (sem cortes)**:
  - Ao clicar em **Somente Áudio**, o vídeo pausa e a faixa de áudio continua tocando exatamente do mesmo ponto; clicar em **Ver Vídeo** retoma o vídeo sincronizado no mesmo instante.
- **Seek instantâneo em arquivos locais (`ysp-media://`)**:
  - Protocolo local customizado no processo principal do Electron com suporte completo a **HTTP Range Requests (`206 Partial Content`)**, garantindo avanço e retrocesso instantâneos mesmo em vídeos longos em 1080p/4K.
- **Experiência Desktop Completa**:
  - **Picture-in-Picture (PiP)** em janela flutuante sobre outros programas.
  - **Mini-Player persistente** no rodapé em todas as abas (sem interromper a reprodução ao minimizar o player).
  - **Fila de reprodução lateral**, velocidade (**0.75x, 1x, 1.25x, 1.5x, 2x**), **Aleatório**, **Repetir (Lista / Faixa)** e **Histórico com retomada automática**.

#### Atalhos de Teclado (no Player Expandido)

| Tecla | Ação |
|---|---|
| `Espaço` | Reproduzir / Pausar |
| `←` / `→` | Retroceder / Avançar **10 segundos** |
| `↑` / `↓` | Aumentar / Diminuir volume |
| `M` | Ativar / Desativar mudo |
| `F` | Entrar / Sair da Tela Cheia *(ou duplo clique no vídeo)* |
| `Esc` | Minimizar para o Mini-Player |

---

### 4. Navegador Chromium Embutido, Busca e Área de Transferência
- **Navegador integrado (`<webview>`)**: barra de endereço/busca, histórico voltar/avançar, atalhos rápidos (**YouTube**, **YT Music**, **Instagram**, **TikTok**, **SoundCloud**, **Vimeo**) e botão flutuante contextual **Baixar / Stream** ou **Baixar Playlist**.
- **Busca integrada no YouTube**: pesquise direto na aba **Início** sem chave de API, com histórico de buscas removível.
- **Detecção automática da área de transferência**: ao copiar um link ou playlist no navegador do sistema e voltar para o YSP, um banner discreto oferece análise imediata em um clique.

---

### 5. Biblioteca Unificada & Integração com Windows
- **Abas organizadas**: **Vídeos**, **Áudios**, **Playlists** e **Histórico** (com barra de progresso de retomada).
- **Importar do PC**: adicione seus próprios arquivos locais (`MP4`, `MKV`, `WEBM`, `MOV`, `MP3`, `M4A`, `OPUS`, `OGG`, `WAV`, `FLAC`) diretamente na biblioteca e playlists do YSP.
- **Abrir no Windows Explorer**: botão rápido nos downloads concluídos, na biblioteca e nas configurações de pasta.

---

### 6. Motor Duplo (`yt-dlp` / `youtube-dl`) & Diagnóstico Integrado
- Detecta automaticamente `yt-dlp`, `youtube-dl` (`ytdl-org/youtube-dl`) e `ffmpeg` no `PATH` do Windows, exibindo versão e caminho resolvido na aba **Configurações** e no rodapé da barra lateral.
- Adapta automaticamente os parâmetros de linha de comando entre `yt-dlp` e `youtube-dl` (com fallback automático sem capa caso o pós-processamento de thumbnail falhe).
- Botão **Atualizar (`-U`)** integrado e seletor para apontar um executável `.exe` personalizado.

---

## Arquitetura Técnica

```mermaid
flowchart TD
    UI["Renderer — React 18 + TypeScript + Tailwind\nHome · BrowserView (<webview>) · DownloadModal · Downloads · Library · Settings · MediaPlayer"]
    IPC["Preload Bridge (contextBridge → window.ysp)"]
    MAIN["Electron Main Process\nFrameless Window · IPC Handlers · Protocolo ysp-media:// (Range 206)"]
    DM["DownloadManager\nFila concorrente (1–3) · Deduplicação · Sync de Playlists"]
    ENG["MediaDownloadEngine\nyt-dlp / youtube-dl + FFmpeg (child_process)"]
    STORE["YspStore\nPersistência JSON atômica (userData/ysp-db.json)"]

    UI <--> IPC
    IPC <--> MAIN
    MAIN --> DM
    MAIN --> ENG
    MAIN --> STORE
    DM --> ENG
    DM --> STORE
```

### Estrutura de Pastas (`desktop/`)
```text
desktop/
├── package.json                  # Scripts Vite, Electron, Vitest e configuração electron-builder (NSIS + Portable)
├── shared/
│   ├── types.ts                  # Modelos compartilhados entre Main e Renderer
│   └── utils.ts                  # UrlDetector, FormatMapper (filtro anti-m3u8), FormatUtils e extractCleanError
├── electron/
│   ├── main.ts                   # Janela frameless, handlers IPC e protocolo local ysp-media:// (Range 206)
│   ├── preload.ts                # Ponte segura contextBridge (window.ysp)
│   ├── engine.ts                 # Motor duplo yt-dlp / youtube-dl + FFmpeg + parsers de busca/playlist
│   ├── downloadManager.ts        # Fila concorrente, subpastas, pulo de duplicados e vínculo em playlists
│   └── store.ts                  # Banco JSON local atômico com eventos reativos
├── src/
│   ├── App.tsx                   # Shell frameless, sidebar, toasts e orquestração global
│   └── components/
│       ├── HomeView.tsx          # Busca YouTube, colar link, banner de área de transferência e atalhos
│       ├── BrowserView.tsx       # Navegador Chromium (<webview>) com botão flutuante contextual
│       ├── DownloadModal.tsx     # Modal unificado: Vídeo, Áudio, Streaming, Escolha Híbrida e PlaylistSheet
│       ├── DownloadsView.tsx     # Fila ativa, controles em lote, modal de erro e abrir no Explorer
│       ├── LibraryView.tsx       # Vídeos, Áudios, Playlists, Histórico e Importar do PC
│       ├── MediaPlayer.tsx       # Player HD dual-stream, Somente Áudio sem cortes, PiP, Fila e Mini-Player
│       └── SettingsView.tsx      # Troca yt-dlp/youtube-dl, atualização (-U), pastas e concorrência
└── tests/
    └── yspUtils.test.ts          # Testes unitários Vitest (URLs, DASH vs m3u8, args yt-dlp/youtube-dl, playlists)
```

---

## Requisitos e Como Executar

### Pré-requisitos no Windows
- **Para usar os executáveis prontos (`.exe`)**:
  - **`yt-dlp`** (recomendado) ou **`youtube-dl`** disponível no `PATH` *(ou selecionado manualmente nas Configurações)*.
  - **`ffmpeg`** disponível no `PATH` (necessário para conversão em MP3/M4A/OPUS, embutir capas e unir vídeo+áudio 1080p/4K).
- **Para compilar a partir do código-fonte**:
  - **Node.js 18+** e **npm**.

### Comandos (dentro da pasta `desktop/`)

```powershell
# Instalar dependências
npm install

# Rodar os testes unitários (6 testes Vitest)
npm test

# Compilar e abrir o app localmente
npm start

# Modo desenvolvimento com hot reload (Vite + Electron)
npm run dev

# Gerar executáveis para Windows x64 (Instalador + Portátil)
npm run dist
```

### Executáveis Gerados (`desktop/release/`)
Ao rodar `npm run dist`, o `electron-builder` gera dois arquivos prontos para distribuição (inclusive para **GitHub Releases**):
- **`YSP-Setup-1.0.0.exe`** — Instalador Windows (NSIS) com escolha de diretório e atalhos no Desktop / Menu Iniciar.
- **`YSP-Portable-1.0.0.exe`** — Versão portátil de arquivo único (executa direto, sem precisar instalar).

---

## Créditos e Referências
- Compatível com **[yt-dlp/yt-dlp](https://github.com/yt-dlp/yt-dlp)** (padrão) e **[ytdl-org/youtube-dl](https://github.com/ytdl-org/youtube-dl)**.
- Processamento de mídia via **[FFmpeg](https://ffmpeg.org/)**.
- Identidade visual e experiência compartilhadas com o **[YSP Android](../app/README.md)**.

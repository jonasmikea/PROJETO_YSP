# YSP Desktop — You Save Play (Windows / PC)

Versão para PC do **YSP (You Save Play)** construída com **Electron + React + TypeScript + Tailwind**, mantendo o mesmo visual escuro Obsidian + Crimson Coral do app Android e oferecendo paridade completa de recursos.

## Recursos

- **Motor duplo de extração e download**: usa **`yt-dlp`** como padrão e permite alternar para **`youtube-dl` (`ytdl-org/youtube-dl`)** ou informar um executável `.exe` personalizado nas Configurações.
- **Vídeos, Somente Áudio e Playlists Inteiras**: MP4 (360p–4K), MP3 (128/192/320k), M4A e OPUS com capa/metadados via FFmpeg, seleção de faixas por checkbox, pulo de duplicados, subpastas organizadas e sincronização automática na Biblioteca.
- **Navegador Chromium Embutido**: navegue direto no app com detecção automática de vídeos e playlists pelo botão flutuante **Baixar / Stream** ou **Baixar Playlist**.
- **Reprodutor de Mídia Integrado**: player de vídeo e áudio com streaming pré-download, **Picture-in-Picture (PiP)**, modo somente áudio, fila de reprodução, atalhos de teclado (`Espaço`, `←/→`, `↑/↓`, `M`, `F`, `Esc`), Mini-Player persistente e histórico com retomada.
- **Integração com Windows**: abrir arquivo/pasta no Windows Explorer e importar mídias locais do PC.

## Como Executar

```bash
cd desktop
npm install
npm start
```

### Desenvolvimento (hot reload)
```bash
npm run dev
```

### Testes Unitários
```bash
npm test
```

### Gerar Executável / Instalador Windows (`.exe`)
```bash
npm run dist
```

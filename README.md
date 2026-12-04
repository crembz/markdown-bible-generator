# Bible Markdown Generator

Desktop app that downloads Bible translations from [bolls.life](https://bolls.life) and generates markdown output.

![Electron](https://img.shields.io/badge/Electron-280000?style=for-the-badge&logo=electron&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)

## Download

Get the pre-built installer from [GitHub Releases](https://github.com/crembz/markdown-bible-generator/releases).

## Prerequisites

- [Node.js 18+](https://nodejs.org/)
- npm (comes with Node.js)

## Quick Start

```bash
npm install
npm run dev
```

`npm run dev` = `tsc` + `copy-renderer` + `electron .`

## Tests

```bash
npm test    # vitest run — golden tests for formatter, file-writer, client cache
```

## Build Executable

```bash
npm install
npm run package
```

Outputs:
- **Windows**: `release/Markdown Bible Generator Setup {version}.exe` (NSIS)
- **macOS**: `release/Markdown Bible Generator {version}.dmg`
- **Linux**: `release/Markdown Bible Generator {version}.AppImage`

Note: macOS builds require running on an actual macOS host (Apple's tooling doesn't support cross-building `.dmg` from Linux/Windows).

## Releasing

Pushing a `v*` tag (e.g. `v1.1.0`) triggers [`.github/workflows/release.yml`](.github/workflows/release.yml), which builds Windows, macOS, and Linux installers on their native runners and publishes them to a GitHub Release via `electron-builder --publish always`.

## Key Architecture

```
src/
  main/
    main.ts              → Electron app entry, BrowserWindow setup, IPC registration + input validation
    api/
      client.ts            → languages.json fetch (w/ timeout, shape validation, 24h on-disk cache + offline fallback)
      downloader.ts        → fetches translation JSON (w/ timeout, size cap, Content-Length progress)
    processor.ts           → htmlToMarkdown() (cheerio strips tags, decodes entities)
    formatter.ts           → formatBible() (single/book/chapter/verse output) — single source of truth
    file-writer.ts         → writeOutput() (pooled writes, refuses paths outside chosen dir)
    books.ts               → BOOK_NAMES dict (hardcoded 1-88, ported from Python)
    preload.ts             → contextBridge for renderer IPC
  renderer/
    index.html             → UI layout (dropdowns, progress, output)
    styles.css             → Styling (dark theme)
    script.js              → IPC calls + UI state only (no formatting logic)
tests/                     → Vitest suites (outside tsc; run with `npm test`)
scripts/
  copy-renderer.js         → Copies renderer files to dist/renderer/
package.json
tsconfig.json
electron-builder.yml
```

### IPC Channels

| Channel | Direction | Purpose |
|---------|-----------|---------|
| `translations:fetch` | renderer → main (invoke) | Fetch available translations from bolls.life (cached 24 h; result carries `offline` flag) |
| `bible:download` | renderer → main (invoke) | Download a translation; verses are held in main, returns `{downloadId, translationName}` |
| `bible:count` | renderer → main (invoke) | File count for a stored `downloadId` + format (refreshed on format change) |
| `bible:preview` | renderer → main (invoke) | First generated file (formatted) for the preview pane |
| `bible:progress` | main → renderer (event) | Download progress (percent, status) |
| `theme:get` / `theme:changed` | invoke / event | System light/dark state (`nativeTheme`) for the renderer |
| `file:save` | renderer → main (invoke) | Format + write the stored download: `(format, downloadId, baseDir, options)` |
| `dialog:showSaveFolder` | renderer → main (invoke) | Open folder picker dialog |

## Output Formats

| Format | Example |
|--------|---------|
| single | `{translation}.md` (e.g., `kjv.md`) |
| book | `01_Genesis.md` |
| chapter | `01_Genesis/01_Genesis_01.md` |
| verse | `01_Genesis/01/01_Genesis_01_01.md` |

## API Notes

- Translations list: `https://bolls.life/static/bolls/app/views/languages.json`
  - Nested: `language → translations[] → {short_name, full_name, updated, dir}`
- Full download: `https://bolls.life/static/translations/{slug}.json`
  - Flat array: `{book, book_name, chapter, verse, text}` (text is HTML)
- Book names are **hardcoded** in `src/main/books.ts`, NOT from the API.
- Book IDs: 1-66 = Protestant canon, 67-88 = apocrypha/deuterocanonical (KJV has 89 books, ESV/NKJV have 66).
- All translations are downloaded in full (no per-book filtering).
- Single file output uses the translation slug as the filename (e.g., `kjv.md`, `esv.md`).
- The translations list is cached at `{userData}/languages-cache.json` (24 h fresh window; stale cache is served with an offline flag when the network fetch fails).

## Security Notes

- `nodeIntegration: false` / `contextIsolation: true`; the renderer only talks to the main process through the narrow `contextBridge` API in `preload.ts`.
- The `file:save` IPC handler validates `format`/`baseDir`/`verses` before use, and `file-writer.ts` refuses to write any resolved path outside the chosen save directory.
- Outbound requests to bolls.life have a request timeout; the full-translation download also enforces a response size cap.
- The renderer sets a Content-Security-Policy (`default-src 'self'`, etc.) and avoids `innerHTML` with dynamic content.

## Stack

- **Electron** (desktop shell)
- **TypeScript** (main process only)
- **Plain HTML/CSS** (UI — no React/Vue overhead)
- **JavaScript** (renderer — simple DOM manipulation)
- **Node.js built-ins** (`https`, `fs`, `path`) + **cheerio 1.0.0-rc.12** (HTML stripping in main process)
- **Vitest** (test suite in `tests/`, outside the tsc build)
- **electron-builder** (packaging to .exe/.dmg/.AppImage; configured solely via `electron-builder.yml`)

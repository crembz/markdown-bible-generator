# AGENTS.md — Bible Markdown Generator

## Commands

```bash
npm install
npx tsc                          # build main process (TypeScript → dist/)
npm test                         # vitest run (tests/ — outside tsc)
node scripts/copy-renderer.js   # copy renderer to dist/renderer/
npx electron .                   # dev run
npm run package                  # build executables → release/
```

Dev shortcut: `npm run dev` = `tsc && copy-renderer && electron .`

## Architecture

- **TypeScript only in main process.** Renderer is plain HTML/CSS/JS — not compiled.
- `tsconfig.json` includes only `src/main/**/*`. Renderer files are untouched by tsc.
- Build output: `dist/main/` (compiled JS) + `dist/renderer/` (copied HTML/CSS/JS).
- App entry: `dist/main/main.js` (per `main` field in package.json).

## Build artifacts (gitignored)

`dist/`, `release/`, `out/`, `*.exe`, `*.dmg`, `*.AppImage`, `*.tgz`, `*.js.map`, `.tsbuildinfo`

## Key files

| File | Purpose |
|------|---------|
| `src/main/main.ts` | Electron entry, window setup, IPC registration; validates `file:save`/`bible:download` inputs; holds the last download (`downloadId → verses`) in memory |
| `src/main/api/client.ts` | languages.json fetch — request timeout, response shape validation, 24 h cache in `{userData}` with offline fallback |
| `src/main/api/downloader.ts` | Fetches translation JSON — request timeout + response size cap + `Content-Length` byte progress |
| `src/main/processor.ts` | `htmlToMarkdown()` via cheerio |
| `src/main/formatter.ts` | `formatBible()` — single/book/chapter/verse output; **the only formatter** (renderer has no copy) |
| `src/main/file-writer.ts` | `writeOutput()` — 16-way pooled writes, memoized mkdir; refuses to write outside the given base directory (all paths validated before any write) |
| `src/main/books.ts` | BOOK_NAMES dict (hardcoded 1–88) |
| `src/main/preload.ts` | contextBridge for renderer IPC |
| `src/renderer/` | UI: index.html, styles.css, script.js (UI state + IPC calls only) |
| `tests/` | Vitest suites (golden formatter output, file-writer containment, client cache) — run with `npm test` |
| `scripts/copy-renderer.js` | Copies renderer → dist/renderer/ |

## API

- Translations list: `https://bolls.life/static/bolls/app/views/languages.json`
- Translation data: `https://bolls.life/static/translations/{slug}.json`
- Book names are **hardcoded** in `books.ts`, not fetched from API.
- Book IDs: 1–66 Protestant canon, 67–88 apocrypha/deuterocanonical.
- Translations list is cached at `{userData}/languages-cache.json` (24 h fresh; stale cache served with `offline: true` on fetch failure).

## Security

- `nodeIntegration: false`, `contextIsolation: true`; renderer only reaches main via the `contextBridge` API in `preload.ts`.
- `file:save` handler validates its IPC arguments (format whitelist, absolute baseDir, options shape, `downloadId` must match the stored download); `file-writer.ts` enforces that resolved output paths stay within `baseDir`.
- `bible:download` validates the slug against `[A-Za-z0-9_-]+` before building the URL.
- Network calls to bolls.life use a timeout; the translation download also caps response size.
- Renderer has a CSP meta tag and avoids `innerHTML` with dynamic/untrusted strings.

## IPC channels

| Channel | Direction | Purpose |
|---------|-----------|---------|
| `translations:fetch` | renderer → main (invoke) | Fetch translations list (cached; result has `offline` flag) |
| `bible:download` | renderer → main (invoke) | Download translation; returns `{downloadId, translationName}` — verses stay in main |
| `bible:count` | renderer → main (invoke) | File count for `downloadId` + format |
| `bible:preview` | renderer → main (invoke) | First generated file for the preview pane |
| `bible:progress` | main → renderer (event) | Download progress (percent, status) |
| `theme:get` / `theme:changed` | invoke / event | System theme (`nativeTheme`) bridge |
| `file:save` | renderer → main (invoke) | `(format, downloadId, baseDir, options)` → formats stored download + writes |
| `dialog:showSaveFolder` | renderer → main | Open folder picker |

## Output formats

| Format | Example |
|--------|---------|
| single | `{translation}.md` (e.g. `kjv.md`) |
| book | `01_Genesis.md` |
| chapter | `01_Genesis/01_Genesis_01.md` |
| verse | `01_Genesis/01/01_Genesis_01_01.md` |

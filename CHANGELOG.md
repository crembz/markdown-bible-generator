# Changelog

## [v1.3.0] — 2026-12-04

### Changed
- **UI redesign**: two-column Configure / Run & preview layout; searchable translation combobox (replaces the mega `<select>`), format radio-cards with live per-format file counts, toggle switches, drag-and-drop folder picker, system light/dark theme sync (via `nativeTheme`), design tokens in CSS custom properties (`oklch`, `color-mix`, `clamp()`)
- One-click flow: choose a folder first, then **Download & save** performs download + write in one action; changing format/options after the first save auto re-saves (debounced)
- New `bible:preview` IPC returns the first generated file (formatted from the stored download) for the preview pane; `theme:get`/`theme:changed` IPC bridge system theme; `dialog:showSaveFolder` accepts an optional `defaultPath`
- Downloaded translations are now held in the main process and referenced by a `downloadId`; the verse array no longer crosses the IPC boundary twice per save
- `file:save` IPC now takes `(format, downloadId, baseDir, options)` instead of the full verse array; `bible:download` returns `{downloadId, translationName}`; new `bible:count` IPC reports the generated file count for a download/format pair
- Deleted the duplicated formatter, book list, and HTML stripper from the renderer — the main-process `formatter.ts` is the single source of truth (the renderer copy had drifted: it named single-file output `bible.md` where main used `{slug}.md`)
- Progress bar reflects real download state: byte-level progress from the translation download's `Content-Length` (`bible:progress` is now actually consumed by the renderer)
- File writes are pooled (16-way) with memoized directory creation — ~1.5× faster on per-verse output (measured 1.9s vs 2.8s for 31,680 files)
- Translations list (`languages.json`) is cached in the app's user-data directory for 24 h and served offline (with an "offline" note in the picker) when bolls.life is unreachable
- Consolidated electron-builder config: `electron-builder.yml` is the only source of truth (duplicate `build` block removed from `package.json`)

### Removed
- Dead IPC surface: `translations:response` and `bible:complete` (documented but never implemented/emitted)
- Unused `deriveBooks()` / `BookInfo` from the downloader

### Fixed
- Save errors were silently swallowed — the result panel now shows them
- The displayed file count refreshed when the output format changed after a download (previously stale from download time)
- A path that escapes the save directory now fails before any file is written (previously earlier files in the list were already on disk)

### Added
- "Last used" one-click redo: last translation/format/options/folder persisted in the renderer (`localStorage`), offered as a chip on launch
- Linux packaging sets `desktopName` + `linux.syncDesktopName` for proper window↔taskbar association
- Vitest test suite (`npm test`): golden output tests for all four formats, file-writer containment, translations validation and cache fallback
- Validation of the `languages.json` response shape instead of an unchecked cast

## [v1.2.0] — 2026-08-12

### Added
- "Include Properties" checkbox: prepends YAML frontmatter to generated files, with fields scoped per output format (verse: Verse/Chapter Number, Book Name, Testament, Translation; chapter: Chapter Number, Book Name, Testament, Translation; book: Book Name, Testament, Translation; single: Translation)
- "Apply Markdown Formatting" checkbox (checked by default): toggles the book/chapter heading scheme on or off
- App icon (window/taskbar icon and cross-platform packaging assets)

## [v1.1.2] — 2026-08-12

### Fixed
- Bump `actions/checkout` and `actions/setup-node` to v7 in the release workflow to clear a Node.js 20 runtime deprecation warning from GitHub Actions.

## [v1.1.1] — 2026-08-12

### Changed
- Flatten repo structure: move `package.json`, `tsconfig.json`, `electron-builder.yml`, `scripts/`, and `src/` from `electron/` up to the repo root. This repo contains a single standalone app with no sibling packages, so the subfolder was pure indirection. No functional changes.

## [v1.1.0] — 2026-08-12

### Fixed
- Fix a packaging bug where the electron-builder output directory collided with the TypeScript/renderer build output directory (both named `dist/`), causing the builder to recursively bundle its own previous build output into the app package (inflating the packaged app from ~3MB to 300+MB). Builder output now goes to `release/`, and `npm run package` now runs the build first.

### Security
- Validate `file:save` IPC inputs (`format`, `baseDir`, `verses`) in the main process instead of trusting the renderer
- Add a path-containment guard in the file writer so output files can never be written outside the chosen save directory
- Add a request timeout and response size cap to the translation downloader, and a timeout to the translations-list fetch, so a hung or oversized response from bolls.life can't hang the app
- Replace string-concatenated `innerHTML` error rendering in the renderer with safe DOM construction
- Add a Content-Security-Policy to the renderer

### Changed
- Bump `electron` devDependency from `^28.3.3` to `^43.4.0`

## [v1.0.0] — 2026-07-14

Initial release.

### Features
- Download Bible translations from bolls.life (KJV, ESV, NKJV, etc.)
- Convert HTML text to markdown
- Output formats: single file, per-book, per-chapter, per-verse
- Cross-platform builds (Windows .exe, macOS .dmg, Linux .AppImage)
- Desktop UI with translation picker, progress tracking, and folder selection

### Technical
- Electron desktop app with TypeScript main process
- cheerio for HTML stripping, custom formatter for markdown output
- Book names hardcoded (1–66 Protestant canon, 67–88 apocrypha/deuterocanonical)
- Full translation download (no per-book filtering)

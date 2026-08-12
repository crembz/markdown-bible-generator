# Changelog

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

# Optimisation Plan — Markdown Bible Generator

Full-sweep audit of `a145e7c` (v1.2.0, clean tree, `tsc` green). 2026-12-04.

**STATUS: W0–W4 all executed 2026-12-04. Gates: `tsc` clean · vitest 33/33 · AppImage rebuilt from yml-only config and verified at artifact level (asar contents checked). Changes uncommitted. GUI flows not exercised (no display) — see manual-QA list in the run report.**

## Sequencing rationale

1. **Tests first, before anything moves.** There is zero test coverage and the biggest item (W2) deletes and rewires the formatter; without a golden-output baseline for `formatBible`/`writeOutput`, that refactor is unverifiable.
2. **Contract change before its dependents.** W2 changes the `bible:download`/`file:save` payload contract (verses no longer cross IPC). Every later item touches those handlers, so they land *after* W2 settles.
3. **Shared-file items run strictly sequential.** `main.ts`, `preload.ts`, `script.js`, `formatter.ts` are each touched by several items — one workstream owns them per wave, no parallel lanes. This repo is too small to fan out anyway.
4. **Perf items are ordered by measured impact**, not intuition (numbers below are measured on this machine, not estimated).
5. **Docs-sync last within each wave** — README/AGENTS.md describe final behaviour, not intermediate states.

## Measured baselines (this host, Linux, scratch fs)

| Probe | Result | Verdict |
|---|---|---|
| `htmlToMarkdown` × 31 102 verses (cheerio.load per verse) | 463–648 ms total | **Not** a bottleneck; no rewrite needed |
| Serial `mkdir`+`writeFile` × 31 680 files (verse format, KJV-sized) | 2 798 ms | Pooled-16: 1 180 ms (2.4×). Worth doing, cheap |
| `bible:download` → `file:save` verse array IPC round-trip | ~31k objects cloned main→renderer→main | ~6–10 MB × 2 structured clones; eliminated by W2 as a side effect |

## Findings inventory (all verified against code)

| ID | Finding | Where |
|---|---|---|
| F1 | Renderer carries a **full duplicate of the formatter** (~120 lines + `BOOK_NAMES` + regex `htmlToMarkdown`) used only to print a file count; already drifted: renderer names single file `bible.md`, main uses `{slug}.md` | `script.js:1-178` vs `formatter.ts`, `books.ts` |
| F2 | Whole `verses[]` crosses IPC twice (download result, then save request) | `main.ts:34-50`, `main.ts:54`, `script.js:263-313` |
| F3 | **Silent failure on save errors**: `saveFiles` only updates UI on success | `script.js:315-317` |
| F4 | Progress bar is decorative: main emits `bible:progress`, renderer never subscribes; downloader hardcodes 0→50→95 | `script.js` (no `onProgress`), `downloader.ts:85-87` |
| F5 | Dead IPC surface: `bible:complete` (documented, never implemented), `translations:response` (preload listener + doc row; main only uses `invoke`/`handle`) | `preload.ts:38-39`, README:78, AGENTS.md IPC table |
| F6 | Docs drift: Output Formats table says `Genesis.md`, `Genesis/01_Genesis.md` — code emits `01_Genesis.md`, `01_Genesis/01_Genesis_01.md`; AGENTS/README list `html_to_markdown()`/`format_bible()`/`write_output()` snake_case — code is camelCase | README:82-89, AGENTS.md |
| F7 | Two electron-builder config sources of truth: `package.json > build` and `electron-builder.yml` (identical content) | `package.json:18-38` |
| F8 | `deriveBooks()` exported, never called | `downloader.ts:60-79` |
| F9 | Serial file writes; one `mkdir` per file even for the same dir | `file-writer.ts:30-36` |
| F10 | `languages.json` refetched on every app start; no cache, no offline fallback | `client.ts:24-29`, `script.js:334-345` |
| F11 | Stale file count: count computed at download time; changing format/options afterwards shows wrong count (save itself re-reads format) | `script.js:276-288` |
| F12 | No tests, no lint config | repo-wide |
| F13 | `translations:fetch` result is cast, never validated (`as Language[]`) | `client.ts:25-27` |

Minor (fold into whichever item touches the file, not standalone items):
- Unbounded listener growth if `onProgress`/`onTranslations` ever subscribe repeatedly (`preload.ts:36-39` — use `once`-style remove or `removeAllListeners` first).
- `CSP style-src 'unsafe-inline'` is only needed for the inline `style="display:none"` attributes in `index.html:40,47`; moving visibility toggles to a class would allow tightening.
- `formatSelect` "change" listener calls `updateDownloadButton` only — harmless after W2 deletes the renderer formatter (F11 dies with it).

## Waves

### W0 — Test harness (parent-owned, lands first)
**Size M.** Add `vitest` (dev-dep only) + `npm test`. Golden tests pinning *current* behaviour of the pure modules before any refactor:
- `formatter.test.ts` — all 4 formats × both option flags on a small fixed verse set (frontmatter quoting, file-name padding, slug filename, merged-content separators).
- `file-writer.test.ts` — path-escape rejection (`../`, absolute sibling), single-file vs multi-file branch, `fileContents[i]` fallback to `content`.
- `processor.test.ts` — entity decoding, `<i>`/`<p>` stripping, CRLF collapse.
- `books.test.ts` — testament boundaries 39/66/67, id 89 → `Unknown` fallback in formatter.
Gate: `npx vitest run` green + `npm run build` green.
Do **not** add eslint/prettier here — that's a decision point (D3).

### W1 — Correctness fixes (behaviour-visible, small)
**Size S.**
1. **F3**: render save errors in `script.js` (`result.error` into `resultContent`, error styling on the progress bar as in `downloadBible`).
2. **F13**: validate shape of `languages.json` in `client.ts` before cast; throw a clear error on unexpected shape.
3. **F5**: delete `onTranslations` from `preload.ts`, drop dead interfaces; keep `onProgress` (W3 wires it).

### W2 — Single-source formatter + main-held download state (the structural item)
**Size L. One implementer** — touches `main.ts`, `preload.ts`, `script.js`, `formatter.ts` contract atomically.
- Main keeps the last downloaded `BibleVerse[]` in a module-level slot, returns `bible:download` → `{ success, downloadId, translationName, fileCount }` (fileCount from `formatBible(...).filePaths.length` in main).
- `file:save` signature becomes `(format, downloadId, baseDir, options)`; main validates `downloadId` matches its slot and `translationName` is the held one. Verses never cross IPC again (kills F1+F2+F11 together).
- Delete `script.js:1-178` (duplicate formatter/BOOK_NAMES/htmlToMarkdown) and `deriveBooks` (**F8**).
- Renderer keeps only format/options UI state; count message comes straight from main's response.
- Invariants: `file:save` argument validation stays as strict as today (format whitelist, absolute baseDir, options booleans); path-escape guard untouched; W0 tests still green (they test `formatBible` directly — signature unchanged).

### W3 — Real progress + faster writes + translation cache
**Size M, three sub-items, same owner (they share `main.ts`/`downloader.ts`/`script.js`).**
1. **F4**: stream `Content-Length` byte progress in `fetchTranslationJSON` (chunk-received / content-length → percent 0–80), then 85 "Formatting", 100 "Done"; subscribe `onProgress` in `script.js` (replace fake 0→100). Use `removeAllListeners` before re-subscribe.
2. **F9**: `file-writer.ts` — pool writes (concurrency 16), memoize created dirs in a `Set`. Measured 2.4× on 31k files. Keep `resolveWithinBase` per path.
3. **F10**: `client.ts` — write fetched `languages.json` to `app.getPath("userData")/languages-cache.json` with timestamp; on fetch failure serve cache with a `(offline)` marker; on success overwrite if >24 h old. Pass userData path in via a setter (keep `client.ts` free of Electron imports so W0-style tests stay trivial).

### W4 — Config + docs close-out
**Size S.**
1. **F7**: delete `package.json > build` block (yml wins); verify `npm run package` output unchanged (`release/` artifacts list).
2. **F5/F6**: sync README + AGENTS.md: Output Formats table to actual padded paths, IPC table (remove `bible:complete`/`translations:response`, document new `file:save` signature and main-held state), function names to camelCase, note the translations cache + progress semantics.
3. Update CHANGELOG.

## Dependency graph

```
W0 (tests) ──► W1 (fixes) ──► W2 (formatter/IPC) ──► W3 (perf) ──► W4 (config+docs)
   golden        F3 F13 F5       F1 F2 F8 F11           F4 F9 F10        F7 F5 F6
                     └──────────── shared files: main.ts, preload.ts, script.js → strictly serial ────────────┘
```

## Effort

| Wave | Files touched | Est. |
|---|---|---|
| W0 | +4 test files, package.json | 1–2 h |
| W1 | script.js, client.ts, preload.ts | 0.5 h |
| W2 | main.ts, preload.ts, script.js, downloader.ts | 2–3 h |
| W3 | downloader.ts, file-writer.ts, client.ts, main.ts, script.js | 2 h |
| W4 | package.json, README, AGENTS.md, CHANGELOG | 0.5 h |

## Decision points

| # | Question | Recommendation |
|---|---|---|
| D1 | Remove renderer formatter entirely (main holds verses, count comes from main)? | **Yes** — deletes ~180 lines, one source of truth, kills the IPC double-pass |
| D2 | Keep cheerio for HTML stripping? | **Yes** — measured 0.5 s/31k verses; a fast-path saves ~0.4 s, not worth the dual-codec risk |
| D3 | Add vitest? eslint/prettier? | **vitest yes** (needed as W2's safety net); **eslint skip** unless you want CI lint — adds config churn for a 6k-line repo |
| D4 | Offline translations cache? | **Yes** — 24 h TTL, silent fallback on network failure |
| D5 | Consolidate electron-builder config into the yml only? | **Yes** — yml is what electron-builder loads; the package.json block is dead weight |

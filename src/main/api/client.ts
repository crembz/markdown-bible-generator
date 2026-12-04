import * as fs from "fs/promises";
import * as path from "path";

export interface TranslationInfo {
  short_name: string;
  full_name: string;
  updated: number;
  dir?: string;
}

export interface Language {
  language: string;
  translations: TranslationInfo[];
}

export interface TranslationListResult {
  translations: Language[];
  offline: boolean;
}

interface TranslationListCache {
  cachedAt: number;
  languages: Language[];
}

const LANGUAGES_URL = "https://bolls.life/static/bolls/app/views/languages.json";
const CACHE_FILE = "languages-cache.json";
const FRESH_MS = 24 * 60 * 60 * 1000;

let cacheDir: string | null = null;

export function setTranslationsCacheDir(dir: string): void {
  cacheDir = dir;
}

async function readCache(): Promise<TranslationListCache | null> {
  if (!cacheDir) return null;
  try {
    const raw = await fs.readFile(path.join(cacheDir, CACHE_FILE), "utf-8");
    const parsed = JSON.parse(raw) as TranslationListCache;
    if (typeof parsed?.cachedAt !== "number" || !Array.isArray(parsed?.languages)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function writeCache(languages: Language[]): Promise<void> {
  if (!cacheDir) return;
  try {
    await fs.mkdir(cacheDir, { recursive: true });
    const payload: TranslationListCache = { cachedAt: Date.now(), languages };
    await fs.writeFile(path.join(cacheDir, CACHE_FILE), JSON.stringify(payload), "utf-8");
  } catch {
    // Cache is best-effort; never fail a successful fetch because of it.
  }
}

async function fetchJSON(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { "User-Agent": "BibleMarkdownGenerator/1.0" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${url}`);
  }
  return res.json();
}

export function validateLanguages(data: unknown): Language[] {
  if (!Array.isArray(data)) {
    throw new Error("languages.json: expected an array of languages");
  }
  for (const [i, lang] of data.entries()) {
    if (typeof lang !== "object" || lang === null) {
      throw new Error(`languages.json: language #${i} is not an object`);
    }
    const entry = lang as Partial<Language>;
    if (typeof entry.language !== "string" || !Array.isArray(entry.translations)) {
      throw new Error(`languages.json: language #${i} is missing "language" or "translations"`);
    }
    for (const [j, t] of entry.translations.entries()) {
      if (typeof t !== "object" || t === null || typeof (t as Partial<TranslationInfo>).short_name !== "string") {
        throw new Error(`languages.json: translation #${j} of language #${i} is missing "short_name"`);
      }
    }
  }
  return data as Language[];
}

export async function fetchTranslations(): Promise<TranslationListResult> {
  const cached = await readCache();
  if (cached && Date.now() - cached.cachedAt < FRESH_MS) {
    return { translations: cached.languages, offline: false };
  }
  try {
    const translations = validateLanguages(await fetchJSON(LANGUAGES_URL));
    await writeCache(translations);
    return { translations, offline: false };
  } catch (err) {
    if (cached) {
      return { translations: validateLanguages(cached.languages), offline: true };
    }
    throw err;
  }
}

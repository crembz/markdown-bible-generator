import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import * as fs from "fs/promises";
import * as os from "os";
import * as path from "path";
import { validateLanguages, fetchTranslations, setTranslationsCacheDir } from "../src/main/api/client";

const good = [{ language: "English", translations: [{ short_name: "kjv", full_name: "KJV", updated: 1 }] }];

describe("validateLanguages", () => {
  it("accepts a well-formed payload", () => {
    expect(validateLanguages(good)).toEqual(good);
  });

  it("rejects non-array payloads", () => {
    expect(() => validateLanguages({})).toThrow(/expected an array/);
    expect(() => validateLanguages(null)).toThrow(/expected an array/);
  });

  it("rejects language entries missing fields", () => {
    expect(() => validateLanguages([{ translations: [] }])).toThrow(/language #0/);
    expect(() => validateLanguages([{ language: "X", translations: "nope" }])).toThrow(/language #0/);
  });

  it("rejects translations missing short_name", () => {
    expect(() => validateLanguages([{ language: "X", translations: [{ full_name: "y" }] }])).toThrow(/translation #0 of language #0/);
  });
});

describe("fetchTranslations cache", () => {
  let cacheDir: string;

  beforeEach(async () => {
    cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), "mbg-cache-"));
    setTranslationsCacheDir(cacheDir);
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    setTranslationsCacheDir(""); // disable cache for other suites
    await fs.rm(cacheDir, { recursive: true, force: true });
  });

  const okFetch = vi.fn(async () => ({ ok: true, json: async () => good }));
  const failFetch = vi.fn(async () => { throw new Error("offline"); });

  it("fetches and populates the cache on a cold start", async () => {
    vi.stubGlobal("fetch", okFetch);
    const result = await fetchTranslations();
    expect(result).toEqual({ translations: good, offline: false });
    expect(okFetch).toHaveBeenCalledTimes(1);
    const raw = JSON.parse(await fs.readFile(path.join(cacheDir, "languages-cache.json"), "utf-8"));
    expect(raw.languages).toEqual(good);
    expect(typeof raw.cachedAt).toBe("number");
  });

  it("serves a fresh cache without touching the network", async () => {
    await fs.writeFile(
      path.join(cacheDir, "languages-cache.json"),
      JSON.stringify({ cachedAt: Date.now(), languages: good }),
      "utf-8"
    );
    vi.stubGlobal("fetch", failFetch);
    const result = await fetchTranslations();
    expect(result).toEqual({ translations: good, offline: false });
    expect(failFetch).not.toHaveBeenCalled();
  });

  it("falls back to a stale cache with offline=true when the fetch fails", async () => {
    await fs.writeFile(
      path.join(cacheDir, "languages-cache.json"),
      JSON.stringify({ cachedAt: Date.now() - 7 * 24 * 3600 * 1000, languages: good }),
      "utf-8"
    );
    vi.stubGlobal("fetch", failFetch);
    const result = await fetchTranslations();
    expect(result).toEqual({ translations: good, offline: true });
    expect(failFetch).toHaveBeenCalledTimes(1);
  });

  it("rethrows when there is no cache and the fetch fails", async () => {
    vi.stubGlobal("fetch", failFetch);
    await expect(fetchTranslations()).rejects.toThrow("offline");
  });

  it("ignores a corrupt cache file", async () => {
    await fs.writeFile(path.join(cacheDir, "languages-cache.json"), "{not json", "utf-8");
    vi.stubGlobal("fetch", okFetch);
    const result = await fetchTranslations();
    expect(result).toEqual({ translations: good, offline: false });
  });
});

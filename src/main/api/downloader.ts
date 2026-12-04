import https from "https";
import { BOOK_NAMES } from "../books";

export interface BibleVerse {
  book: number;
  book_name: string;
  chapter: number;
  verse: number;
  text: string;
}

const REQUEST_TIMEOUT_MS = 30_000;
const MAX_RESPONSE_BYTES = 100 * 1024 * 1024; // 100MB

function fetchTranslationJSON(slug: string, onProgress: (percent: number, status: string) => void): Promise<BibleVerse[]> {
  return new Promise((resolve, reject) => {
    const url = `https://bolls.life/static/translations/${slug}.json`;
    const req = https
      .get(url, { headers: { "User-Agent": "BibleMarkdownGenerator/1.0" }, timeout: REQUEST_TIMEOUT_MS }, (res) => {
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode} from ${url}`));
          res.resume();
          return;
        }
        const total = Number(res.headers["content-length"]) || 0;
        const chunks: Buffer[] = [];
        let received = 0;
        let lastPercent = -1;
        res.on("data", (chunk: Buffer) => {
          received += chunk.length;
          if (received > MAX_RESPONSE_BYTES) {
            reject(new Error(`Translation response from ${url} exceeded maximum allowed size`));
            req.destroy();
            return;
          }
          if (total > 0) {
            const percent = Math.min(85, Math.floor((received / total) * 80) + 5);
            if (percent !== lastPercent) {
              lastPercent = percent;
              const mb = (n: number) => (n / (1024 * 1024)).toFixed(1);
              onProgress(percent, `Downloading... ${mb(received)} of ${mb(total)} MB`);
            }
          }
          chunks.push(chunk);
        });
        res.on("end", () => {
          try {
            const json = JSON.parse(Buffer.concat(chunks).toString("utf-8"));
            if (!Array.isArray(json)) {
              reject(new Error("Translation JSON is not an array"));
              return;
            }
            resolve(json as BibleVerse[]);
          } catch (e) {
            reject(e);
          }
        });
      })
      .on("error", reject);
    req.on("timeout", () => req.destroy(new Error(`Request to ${url} timed out`)));
  });
}

export async function downloadTranslation(
  slug: string,
  onProgress: (percent: number, status: string) => void
): Promise<BibleVerse[]> {
  onProgress(0, "Fetching translation data...");
  const data = await fetchTranslationJSON(slug, onProgress);
  onProgress(90, "Preparing...");
  return data;
}

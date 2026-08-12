import { BibleVerse } from "./api/downloader";
import { BOOK_NAMES, getTestament } from "./books";
import { htmlToMarkdown } from "./processor";

export type OutputFormat = "single" | "book" | "chapter" | "verse";

export interface OutputOptions {
  includeProperties: boolean;
  applyMarkdownFormatting: boolean;
}

interface VerseEntry {
  verse: number;
  text: string;
}

interface BookChapters {
  [chapter: number]: VerseEntry[];
}

interface BookData {
  [book: number]: BookChapters;
}

interface BookResult {
  content: string;
  filePaths: string[];
}

function frontmatterValue(value: string | number): string {
  if (typeof value === "number") return String(value);
  return `"${value.replace(/"/g, '\\"')}"`;
}

function buildFrontmatter(fields: [string, string | number][]): string {
  const lines = fields.map(([key, value]) => `${key}: ${frontmatterValue(value)}`);
  return `---\n${lines.join("\n")}\n---\n\n`;
}

function renderVerse(entry: VerseEntry): string {
  return `${entry.verse} ${entry.text}`;
}

export function formatBible(
  verses: BibleVerse[],
  format: OutputFormat,
  translationName?: string,
  options: OutputOptions = { includeProperties: false, applyMarkdownFormatting: true }
): { content: string; filePaths: string[]; fileContents: string[] } {
  const bookData: BookData = {};

  for (const verse of verses) {

    if (!bookData[verse.book]) {
      bookData[verse.book] = {};
    }
    if (!bookData[verse.book][verse.chapter]) {
      bookData[verse.book][verse.chapter] = [];
    }
    bookData[verse.book][verse.chapter].push({
      verse: verse.verse,
      text: htmlToMarkdown(verse.text),
    });
  }

  const filePaths: string[] = [];
  const translation = translationName || "Unknown";

  if (format === "single") {
    let content = "";
    if (options.includeProperties) {
      content += buildFrontmatter([["Translation", translation]]);
    }
    for (const bookId of Object.keys(bookData).map(Number).sort((a, b) => a - b)) {
      const name = BOOK_NAMES[bookId] || "Unknown";
      if (options.applyMarkdownFormatting) {
        content += `# ${name}\n\n`;
      }
      for (const chapterId of Object.keys(bookData[bookId]).map(Number).sort((a, b) => a - b)) {
        if (options.applyMarkdownFormatting) {
          content += `## Chapter ${chapterId}\n\n`;
        }
        content += bookData[bookId][chapterId]
          .map((v) => renderVerse(v))
          .join("\n\n") + "\n\n";
      }
    }
    const slug = (translationName || "bible")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    filePaths.push(`${slug}.md`);
    return { content, filePaths, fileContents: [content] };
  }

  if (format === "book") {
    const bookContents: string[] = [];
    for (const bookId of Object.keys(bookData).map(Number).sort((a, b) => a - b)) {
      const name = BOOK_NAMES[bookId] || "Unknown";
      const padded = String(bookId).padStart(2, "0");
      let content = "";
      if (options.includeProperties) {
        content += buildFrontmatter([
          ["Book Name", name],
          ["Testament", getTestament(bookId)],
          ["Translation", translation],
        ]);
      }
      if (options.applyMarkdownFormatting) {
        content += `# ${name}\n\n`;
      }
      for (const chapterId of Object.keys(bookData[bookId]).map(Number).sort((a, b) => a - b)) {
        if (options.applyMarkdownFormatting) {
          content += `## Chapter ${chapterId}\n\n`;
        }
        content += bookData[bookId][chapterId]
          .map((v) => renderVerse(v))
          .join("\n\n") + "\n\n";
      }
      filePaths.push(`${padded}_${name}.md`);
      bookContents.push(content);
    }
    const mergedContent = bookContents.join("\n\n---\n\n");
    return { content: mergedContent, filePaths, fileContents: bookContents };
  }

  if (format === "chapter") {
    const chapterContents: string[] = [];
    for (const bookId of Object.keys(bookData).map(Number).sort((a, b) => a - b)) {
      const bookName = BOOK_NAMES[bookId] || "Unknown";
      const paddedBook = String(bookId).padStart(2, "0");
      const bookDir = `${paddedBook}_${bookName}`;
      for (const chapterId of Object.keys(bookData[bookId]).map(Number).sort((a, b) => a - b)) {
        let content = "";
        if (options.includeProperties) {
          content += buildFrontmatter([
            ["Chapter Number", chapterId],
            ["Book Name", bookName],
            ["Testament", getTestament(bookId)],
            ["Translation", translation],
          ]);
        }
        if (options.applyMarkdownFormatting) {
          content += `# ${bookName} - Chapter ${chapterId}\n\n`;
        }
        content += bookData[bookId][chapterId]
          .map((v) => renderVerse(v))
          .join("\n\n") + "\n\n";
        const padded = String(chapterId).padStart(2, "0");
        filePaths.push(`${bookDir}/${padded}_${bookName}_${padded}.md`);
        chapterContents.push(content);
      }
    }
    const allContent = chapterContents.join("\n");
    return { content: allContent, filePaths, fileContents: chapterContents };
  }

  if (format === "verse") {
    const verseContents: string[] = [];
    for (const bookId of Object.keys(bookData).map(Number).sort((a, b) => a - b)) {
      const bookName = BOOK_NAMES[bookId] || "Unknown";
      const paddedBook = String(bookId).padStart(2, "0");
      const bookDir = `${paddedBook}_${bookName}`;
      for (const chapterId of Object.keys(bookData[bookId]).map(Number).sort((a, b) => a - b)) {
        const paddedChapter = String(chapterId).padStart(2, "0");
        for (const entry of bookData[bookId][chapterId]) {
          const paddedVerse = String(entry.verse).padStart(2, "0");
          const fileName = `${paddedBook}_${bookName}_${paddedChapter}_${paddedVerse}.md`;
          filePaths.push(`${bookDir}/${paddedChapter}/${fileName}`);

          let content = "";
          if (options.includeProperties) {
            content += buildFrontmatter([
              ["Verse Number", entry.verse],
              ["Chapter Number", chapterId],
              ["Book Name", bookName],
              ["Testament", getTestament(bookId)],
              ["Translation", translation],
            ]);
          }
          content += renderVerse(entry);
          verseContents.push(content);
        }
      }
    }
    return { content: "", filePaths, fileContents: verseContents };
  }

  return { content: "", filePaths: [], fileContents: [] };
}

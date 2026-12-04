import { describe, it, expect } from "vitest";
import { formatBible } from "../src/main/formatter";
import type { BibleVerse } from "../src/main/api/downloader";

// Fixture: crosses the OT/NT/Apocrypha boundaries (39/40, 66/67) and exercises
// HTML stripping + entity decoding + chapter/verse padding.
export const FIXTURE_VERSES: BibleVerse[] = [
  { book: 1, book_name: "Genesis", chapter: 1, verse: 1, text: "In the <i>beginning</i> God created." },
  { book: 1, book_name: "Genesis", chapter: 1, verse: 2, text: "And the earth was without form &amp; void." },
  { book: 1, book_name: "Genesis", chapter: 2, verse: 1, text: "Thus the heavens &lt;were&gt; finished." },
  { book: 39, book_name: "Malachi", chapter: 1, verse: 1, text: "The burden of the word of the LORD." },
  { book: 40, book_name: "Matthew", chapter: 1, verse: 1, text: "The book of the generation &#39;of Jesus&#39;." },
  { book: 66, book_name: "Revelation", chapter: 22, verse: 5, text: "And they shall reign for ever." },
  { book: 67, book_name: "Tobit", chapter: 1, verse: 1, text: "The book of the words of Tobit." },
];

const OPTS_ON = { includeProperties: true, applyMarkdownFormatting: true };
const OPTS_OFF = { includeProperties: false, applyMarkdownFormatting: false };

describe("formatBible — single", () => {
  it("writes one slug-named file with full golden content", () => {
    const { content, filePaths, fileContents } = formatBible(FIXTURE_VERSES, "single", "kjv", OPTS_ON);
    expect(filePaths).toEqual(["kjv.md"]);
    expect(fileContents).toHaveLength(1);
    expect(content).toBe(
      [
        '---\nTranslation: "kjv"\n---\n\n',
        "# Genesis\n\n",
        "## Chapter 1\n\n",
        "1 In the beginning God created.\n\n2 And the earth was without form & void.\n\n",
        "## Chapter 2\n\n",
        "1 Thus the heavens <were> finished.\n\n",
        "# Malachi\n\n",
        "## Chapter 1\n\n",
        "1 The burden of the word of the LORD.\n\n",
        "# Matthew\n\n",
        "## Chapter 1\n\n",
        "1 The book of the generation 'of Jesus'.\n\n",
        "# Revelation\n\n",
        "## Chapter 22\n\n",
        "5 And they shall reign for ever.\n\n",
        "# Tobit\n\n",
        "## Chapter 1\n\n",
        "1 The book of the words of Tobit.\n\n",
      ].join("")
    );
  });

  it("without options: no frontmatter, no headings", () => {
    const { content } = formatBible(FIXTURE_VERSES, "single", "kjv", OPTS_OFF);
    expect(content).toBe(
      "1 In the beginning God created.\n\n2 And the earth was without form & void.\n\n" +
        "1 Thus the heavens <were> finished.\n\n1 The burden of the word of the LORD.\n\n" +
        "1 The book of the generation 'of Jesus'.\n\n5 And they shall reign for ever.\n\n" +
        "1 The book of the words of Tobit.\n\n"
    );
  });

  it("slugifies the translation name; falls back to bible.md", () => {
    expect(formatBible(FIXTURE_VERSES, "single", "ESV (UK)", OPTS_ON).filePaths).toEqual(["esv_uk.md"]);
    expect(formatBible(FIXTURE_VERSES, "single", undefined, OPTS_ON).filePaths).toEqual(["bible.md"]);
  });
});

describe("formatBible — book", () => {
  it("pads book ids and derives testament in frontmatter", () => {
    const { filePaths, fileContents } = formatBible(FIXTURE_VERSES, "book", "kjv", OPTS_ON);
    expect(filePaths).toEqual([
      "01_Genesis.md", "39_Malachi.md", "40_Matthew.md", "66_Revelation.md", "67_Tobit.md",
    ]);
    expect(fileContents[0]).toBe(
      '---\nBook Name: "Genesis"\nTestament: "Old Testament"\nTranslation: "kjv"\n---\n\n' +
        "# Genesis\n\n## Chapter 1\n\n1 In the beginning God created.\n\n" +
        "2 And the earth was without form & void.\n\n## Chapter 2\n\n" +
        "1 Thus the heavens <were> finished.\n\n"
    );
    expect(fileContents[4]).toContain('Testament: "Apocrypha"');
    expect(fileContents[2]).toContain('Testament: "New Testament"');
  });

  it("merged content joins books with horizontal rules", () => {
    const { content, fileContents } = formatBible(FIXTURE_VERSES, "book", "kjv", OPTS_ON);
    expect(content).toBe(fileContents.join("\n\n---\n\n"));
  });
});

describe("formatBible — chapter", () => {
  it("nests padded chapter files under book dirs", () => {
    const { filePaths, fileContents } = formatBible(FIXTURE_VERSES, "chapter", "kjv", OPTS_ON);
    expect(filePaths).toEqual([
      "01_Genesis/01_Genesis_01.md", "01_Genesis/02_Genesis_02.md", "39_Malachi/01_Malachi_01.md",
      "40_Matthew/01_Matthew_01.md", "66_Revelation/22_Revelation_22.md", "67_Tobit/01_Tobit_01.md",
    ]);
    expect(fileContents[0]).toBe(
      '---\nChapter Number: 1\nBook Name: "Genesis"\nTestament: "Old Testament"\nTranslation: "kjv"\n---\n\n' +
        "# Genesis - Chapter 1\n\n1 In the beginning God created.\n\n2 And the earth was without form & void.\n\n"
    );
  });
});

describe("formatBible — verse", () => {
  it("one file per verse under book/chapter dirs, no merged content", () => {
    const { content, filePaths, fileContents } = formatBible(FIXTURE_VERSES, "verse", "kjv", OPTS_ON);
    expect(content).toBe("");
    expect(filePaths).toEqual([
      "01_Genesis/01/01_Genesis_01_01.md", "01_Genesis/01/01_Genesis_01_02.md", "01_Genesis/02/01_Genesis_02_01.md",
      "39_Malachi/01/39_Malachi_01_01.md", "40_Matthew/01/40_Matthew_01_01.md",
      "66_Revelation/22/66_Revelation_22_05.md", "67_Tobit/01/67_Tobit_01_01.md",
    ]);
    expect(fileContents[0]).toBe(
      '---\nVerse Number: 1\nChapter Number: 1\nBook Name: "Genesis"\nTestament: "Old Testament"\nTranslation: "kjv"\n---\n\n' +
        "1 In the beginning God created."
    );
  });

  it("filePaths do not depend on output options (count is format-only)", () => {
    const on = formatBible(FIXTURE_VERSES, "verse", "kjv", OPTS_ON);
    const off = formatBible(FIXTURE_VERSES, "verse", "kjv", OPTS_OFF);
    expect(on.filePaths).toEqual(off.filePaths);
    expect(off.fileContents[0]).toBe("1 In the beginning God created.");
  });
});

describe("formatBible — edge cases", () => {
  it("unknown book ids render as Unknown", () => {
    const verses = [{ book: 89, book_name: "?", chapter: 1, verse: 1, text: "Apocryphal extra." }];
    const { content, filePaths } = formatBible(verses, "single", "kjv", OPTS_ON);
    expect(content).toContain("# Unknown\n\n");
    expect(filePaths).toEqual(["kjv.md"]);
  });

  it("empty verse list yields empty output", () => {
    const r = formatBible([], "single", "kjv", OPTS_ON);
    expect(r.content).toBe('---\nTranslation: "kjv"\n---\n\n');
    expect(r.filePaths).toEqual(["kjv.md"]);
  });

  it("frontmatter escapes embedded double quotes", () => {
    const { content } = formatBible([], "single", 'kj"v', OPTS_ON);
    expect(content).toContain('Translation: "kj\\"v"');
  });
});

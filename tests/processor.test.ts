import { describe, it, expect } from "vitest";
import { htmlToMarkdown } from "../src/main/processor";

describe("htmlToMarkdown", () => {
  it("strips inline and block tags", () => {
    expect(htmlToMarkdown("<p>And he said <i>behold</i>, <b>lo</b></p>")).toBe("And he said behold, lo");
  });

  it("decodes HTML entities", () => {
    expect(htmlToMarkdown("a &amp; b &lt;c&gt; d &#39;e&#39; f&quot;g&quot;")).toBe("a & b <c> d 'e' f\"g\"");
  });

  it("normalises CRLF/CR and collapses 3+ newlines", () => {
    expect(htmlToMarkdown("one\r\ntwo\rthree\n\n\n\nfour")).toBe("one\ntwo\nthree\n\nfour");
  });

  it("keeps plain text untouched", () => {
    expect(htmlToMarkdown("For God so loved the world.")).toBe("For God so loved the world.");
  });
});

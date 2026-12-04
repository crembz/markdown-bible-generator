import { describe, it, expect } from "vitest";
import { BOOK_NAMES, getTestament } from "../src/main/books";

describe("getTestament", () => {
  it("splits canon at the historical boundaries", () => {
    expect(getTestament(1)).toBe("Old Testament");
    expect(getTestament(39)).toBe("Old Testament");
    expect(getTestament(40)).toBe("New Testament");
    expect(getTestament(66)).toBe("New Testament");
    expect(getTestament(67)).toBe("Apocrypha");
    expect(getTestament(88)).toBe("Apocrypha");
  });
});

describe("BOOK_NAMES", () => {
  it("covers ids 1-88 contiguously", () => {
    for (let id = 1; id <= 88; id++) expect(BOOK_NAMES[id], `book ${id}`).toBeTruthy();
    expect(BOOK_NAMES[89]).toBeUndefined();
  });

  it("has the anchor books", () => {
    expect(BOOK_NAMES[1]).toBe("Genesis");
    expect(BOOK_NAMES[40]).toBe("Matthew");
    expect(BOOK_NAMES[66]).toBe("Revelation");
    expect(BOOK_NAMES[67]).toBe("Tobit");
  });
});

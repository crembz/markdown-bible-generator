import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as fs from "fs/promises";
import * as os from "os";
import * as path from "path";
import { writeOutput } from "../src/main/file-writer";

let baseDir: string;

beforeEach(async () => {
  baseDir = await fs.mkdtemp(path.join(os.tmpdir(), "mbg-test-"));
});

afterEach(async () => {
  await fs.rm(baseDir, { recursive: true, force: true });
});

describe("writeOutput", () => {
  it("single file: writes the merged content, creating dirs", async () => {
    const written = await writeOutput("MERGED", ["out/kjv.md"], baseDir);
    expect(written).toEqual([path.join(baseDir, "out/kjv.md")]);
    expect(await fs.readFile(path.join(baseDir, "out/kjv.md"), "utf-8")).toBe("MERGED");
  });

  it("single file: prefers content over fileContents", async () => {
    await writeOutput("MERGED", ["kjv.md"], baseDir, ["PER-FILE"]);
    expect(await fs.readFile(path.join(baseDir, "kjv.md"), "utf-8")).toBe("MERGED");
  });

  it("multi file: writes each fileContents entry", async () => {
    const written = await writeOutput(
      "MERGED",
      ["01_Gen/01/01_Gen_01_01.md", "01_Gen/01/01_Gen_01_02.md", "40_Mat/01/40_Mat_01_01.md"],
      baseDir,
      ["V1", "V2", "V3"]
    );
    expect(written).toHaveLength(3);
    expect(await fs.readFile(written[0], "utf-8")).toBe("V1");
    expect(await fs.readFile(written[2], "utf-8")).toBe("V3");
  });

  it("multi file: falls back to merged content when fileContents is short", async () => {
    await writeOutput("MERGED", ["a.md", "b.md"], baseDir, ["only-a"]);
    expect(await fs.readFile(path.join(baseDir, "a.md"), "utf-8")).toBe("only-a");
    expect(await fs.readFile(path.join(baseDir, "b.md"), "utf-8")).toBe("MERGED");
  });

  it("refuses paths escaping the base dir", async () => {
    await expect(writeOutput("x", ["../evil.md"], baseDir)).rejects.toThrow(/outside/);
    await expect(writeOutput("x", ["ok.md", "../../evil.md"], baseDir)).rejects.toThrow(/outside/);
    const sibling = baseDir + "2";
    await expect(writeOutput("x", [`../${path.basename(sibling)}/evil.md`], baseDir)).rejects.toThrow(/outside/);
    // nothing written for the escaped single case
    await expect(fs.readFile(path.join(path.dirname(baseDir), "evil.md"), "utf-8")).rejects.toThrow();
  });

  it("refuses absolute relPaths outside base", async () => {
    await expect(writeOutput("x", [path.resolve(os.tmpdir(), "mbg-abs-test.md")], baseDir)).rejects.toThrow(/outside/);
  });
});

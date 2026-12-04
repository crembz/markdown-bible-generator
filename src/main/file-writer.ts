import * as fs from "fs/promises";
import * as path from "path";

const WRITE_CONCURRENCY = 16;

function resolveWithinBase(resolvedBase: string, relPath: string): string {
  const fullPath = path.resolve(resolvedBase, relPath);
  if (fullPath !== resolvedBase && !fullPath.startsWith(resolvedBase + path.sep)) {
    throw new Error(`Refusing to write outside target directory: ${relPath}`);
  }
  return fullPath;
}

export async function writeOutput(
  content: string,
  filePaths: string[],
  baseDir: string,
  fileContents?: string[]
): Promise<string[]> {
  const resolvedBase = path.resolve(baseDir);

  // Resolve every path up front so an escaping path fails before any file is written.
  const fullPaths = filePaths.map((p) => resolveWithinBase(resolvedBase, p));
  const written: string[] = new Array(fullPaths.length);

  if (fullPaths.length === 1) {
    const fullPath = fullPaths[0];
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, content, "utf-8");
    return [fullPath];
  }

  const createdDirs = new Set<string>();
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < fullPaths.length) {
      const i = next++;
      const fullPath = fullPaths[i];
      const dir = path.dirname(fullPath);
      if (!createdDirs.has(dir)) {
        await fs.mkdir(dir, { recursive: true });
        createdDirs.add(dir);
      }
      await fs.writeFile(fullPath, fileContents?.[i] || content, "utf-8");
      written[i] = fullPath;
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(WRITE_CONCURRENCY, fullPaths.length) }, () => worker())
  );

  return written;
}

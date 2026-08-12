import * as fs from "fs/promises";
import * as path from "path";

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
  const written: string[] = [];

  if (filePaths.length === 1) {
    const fullPath = resolveWithinBase(resolvedBase, filePaths[0]);
    const dir = path.dirname(fullPath);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(fullPath, content, "utf-8");
    written.push(fullPath);
    return written;
  }

  for (let i = 0; i < filePaths.length; i++) {
    const fullPath = resolveWithinBase(resolvedBase, filePaths[i]);
    const dir = path.dirname(fullPath);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(fullPath, fileContents?.[i] || content, "utf-8");
    written.push(fullPath);
  }

  return written;
}

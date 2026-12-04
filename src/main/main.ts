import { app, BrowserWindow, ipcMain, dialog, nativeTheme } from "electron";
import * as path from "path";
import { fetchTranslations, setTranslationsCacheDir } from "./api/client";
import { downloadTranslation, BibleVerse } from "./api/downloader";
import { formatBible, OutputFormat, OutputOptions } from "./formatter";
import { writeOutput } from "./file-writer";

let mainWindow: BrowserWindow | null = null;

interface StoredDownload {
  id: number;
  verses: BibleVerse[];
  slug: string;
}

let lastDownload: StoredDownload | null = null;
let downloadSeq = 0;

const SLUG_RE = /^[A-Za-z0-9_-]+$/;

const VALID_FORMATS: OutputFormat[] = ["single", "book", "chapter", "verse"];

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 900,
    height: 700,
    icon: path.join(__dirname, "..", "renderer", "icon.png"),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, "preload.js"),
    },
  });

  mainWindow.loadFile(path.join(__dirname, "..", "renderer", "index.html"));
  mainWindow.webContents.on("did-finish-load", () => {
    mainWindow?.webContents.send("theme:changed", { dark: nativeTheme.shouldUseDarkColors });
  });
}

nativeTheme.on("updated", () => {
  mainWindow?.webContents.send("theme:changed", { dark: nativeTheme.shouldUseDarkColors });
});

ipcMain.handle("translations:fetch", async () => {
  try {
    const { translations, offline } = await fetchTranslations();
    return { success: true, translations, offline };
  } catch (error) {
    return { success: false, error: (error as Error).message };
  }
});

ipcMain.handle("bible:download", async (_event, slug: string) => {
  if (typeof slug !== "string" || !SLUG_RE.test(slug)) {
    return { success: false, error: "Invalid translation slug" };
  }

  try {
    const allData = await downloadTranslation(slug, (percent, status) => {
      mainWindow?.webContents.send("bible:progress", { percent, status });
    });

    const id = ++downloadSeq;
    lastDownload = { id, verses: allData, slug };

    mainWindow?.webContents.send("bible:progress", { percent: 100, status: "Download complete" });

    return { success: true, downloadId: id, translationName: slug };
  } catch (error) {
    return { success: false, error: (error as Error).message };
  }
});

ipcMain.handle("bible:count", async (_event, downloadId: number, format: OutputFormat) => {
  if (!lastDownload || lastDownload.id !== downloadId) {
    return { success: false, error: "No stored download for this id" };
  }
  if (!VALID_FORMATS.includes(format)) {
    return { success: false, error: "Invalid output format" };
  }
  try {
    const { filePaths } = formatBible(lastDownload.verses, format, lastDownload.slug);
    return { success: true, fileCount: filePaths.length };
  } catch (error) {
    return { success: false, error: (error as Error).message };
  }
});

ipcMain.handle("theme:get", () => ({ dark: nativeTheme.shouldUseDarkColors }));

// Format a small slice of the stored download so the UI can show a real
// preview of the first generated file without reformatting everything.
function previewFirstFile(
  verses: BibleVerse[],
  format: OutputFormat,
  slug: string,
  options: OutputOptions
): { fileName: string; preview: string } {
  let firstBook = Infinity;
  for (const v of verses) if (v.book < firstBook) firstBook = v.book;
  const subset = verses
    .filter((v) => v.book === firstBook)
    .sort((a, b) => a.chapter - b.chapter || a.verse - b.verse)
    .slice(0, 60);
  const { filePaths, fileContents } = formatBible(subset, format, slug, options);
  const text = fileContents[0] || "";
  const cut = text.length > 1200 ? text.slice(0, text.lastIndexOf("\n", 1200)) : text;
  return { fileName: filePaths[0] || "", preview: cut === text ? cut : cut + "\n…" };
}

ipcMain.handle("bible:preview", async (_event, downloadId: number, format: OutputFormat, options: OutputOptions) => {
  if (!lastDownload || lastDownload.id !== downloadId) {
    return { success: false, error: "No stored download for this id" };
  }
  if (!VALID_FORMATS.includes(format)) {
    return { success: false, error: "Invalid output format" };
  }
  if (
    typeof options !== "object" ||
    options === null ||
    typeof options.includeProperties !== "boolean" ||
    typeof options.applyMarkdownFormatting !== "boolean"
  ) {
    return { success: false, error: "Invalid options" };
  }
  try {
    return { success: true, ...previewFirstFile(lastDownload.verses, format, lastDownload.slug, options) };
  } catch (error) {
    return { success: false, error: (error as Error).message };
  }
});

ipcMain.handle("file:save", async (_event, format: OutputFormat, downloadId: number, baseDir: string, options: OutputOptions) => {
  if (!VALID_FORMATS.includes(format)) {
    return { success: false, error: "Invalid output format" };
  }
  if (!lastDownload || lastDownload.id !== downloadId) {
    return { success: false, error: "No stored download — download a translation first" };
  }
  if (typeof baseDir !== "string" || !baseDir || !path.isAbsolute(baseDir)) {
    return { success: false, error: "Invalid save location" };
  }
  if (
    typeof options !== "object" ||
    options === null ||
    typeof options.includeProperties !== "boolean" ||
    typeof options.applyMarkdownFormatting !== "boolean"
  ) {
    return { success: false, error: "Invalid options" };
  }

  try {
    const { content, filePaths, fileContents } = formatBible(
      lastDownload.verses,
      format,
      lastDownload.slug,
      options
    );
    const written = await writeOutput(content, filePaths, baseDir, fileContents);
    return { success: true, paths: written };
  } catch (error) {
    return { success: false, error: (error as Error).message };
  }
});

ipcMain.handle("dialog:showSaveFolder", async (_event, defaultPath?: unknown) => {
  const options: Electron.OpenDialogOptions = { properties: ["openDirectory"] };
  if (typeof defaultPath === "string" && defaultPath) {
    options.defaultPath = defaultPath;
  }
  const result = await dialog.showOpenDialog(mainWindow!, options);
  if (result.canceled || !result.filePaths.length) {
    return { canceled: true };
  }
  return { canceled: false, path: result.filePaths[0] };
});

app.whenReady().then(() => {
  setTranslationsCacheDir(app.getPath("userData"));
  createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

const { contextBridge, ipcRenderer, webUtils } = require("electron");

interface ProgressData {
  percent: number;
  status: string;
}

interface TranslationData {
  success: boolean;
  translations?: unknown[];
  error?: string;
}

interface DownloadResult {
  success: boolean;
  downloadId?: number;
  translationName?: string;
  error?: string;
}

interface CountResult {
  success: boolean;
  fileCount?: number;
  error?: string;
}

interface PreviewResult {
  success: boolean;
  fileName?: string;
  preview?: string;
  error?: string;
}

interface SaveResult {
  success: boolean;
  paths?: string[];
  error?: string;
}

interface OutputOptions {
  includeProperties: boolean;
  applyMarkdownFormatting: boolean;
}

interface DialogResult {
  canceled: boolean;
  path?: string;
}

const api = {
  fetchTranslations: (): Promise<TranslationData> => ipcRenderer.invoke("translations:fetch"),
  downloadBible: (slug: string): Promise<DownloadResult> =>
    ipcRenderer.invoke("bible:download", slug),
  countFiles: (downloadId: number, format: string): Promise<CountResult> =>
    ipcRenderer.invoke("bible:count", downloadId, format),
  previewFiles: (downloadId: number, format: string, options: OutputOptions): Promise<PreviewResult> =>
    ipcRenderer.invoke("bible:preview", downloadId, format, options),
  saveFiles: (format: string, downloadId: number, baseDir: string, options: OutputOptions): Promise<SaveResult> =>
    ipcRenderer.invoke("file:save", format, downloadId, baseDir, options),
  showSaveDialog: (defaultPath?: string): Promise<DialogResult> =>
    ipcRenderer.invoke("dialog:showSaveFolder", defaultPath),
  pathForFile: (file: File): string => {
    try {
      return webUtils.getPathForFile(file) || "";
    } catch {
      return "";
    }
  },
  getTheme: (): Promise<{ dark: boolean }> => ipcRenderer.invoke("theme:get"),
  onTheme: (cb: (data: { dark: boolean }) => void): void => {
    ipcRenderer.removeAllListeners("theme:changed");
    ipcRenderer.on("theme:changed", (_event: unknown, data: { dark: boolean }) => cb(data));
  },
  onProgress: (cb: (data: ProgressData) => void): void => {
    ipcRenderer.removeAllListeners("bible:progress");
    ipcRenderer.on("bible:progress", (_event: unknown, data: ProgressData) => cb(data));
  },
};

contextBridge.exposeInMainWorld("electronAPI", api);

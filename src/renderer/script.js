"use strict";

/* ============================== state ============================== */
const state = {
  translations: [],   // flat list: [{ lang, name, slug }]
  offline: false,
  slug: null, name: "", lang: "",
  folder: null,
  downloadId: null,   // stored in main; re-used for save/preview/count
  downloadSlug: null, // slug the stored download belongs to
  savedOnce: false,
  busy: false,
  fetching: false,
};

const api = () => window.electronAPI;
const $ = (id) => document.getElementById(id);
const combo = $("combo"), comboInput = $("comboInput"), comboList = $("comboList"), chosen = $("chosen");
const fmts = $("fmts"), optProps = $("optProps"), optFmt = $("optFmt");
const drop = $("drop"), dropText = $("dropText"), goBtn = $("goBtn");
const statusText = $("statusText"), pct = $("pct"), bar = $("bar"), fill = $("fill"), errline = $("errline");
const done = $("done"), doneMsg = $("doneMsg"), donePath = $("donePath");
const prevFile = $("prevFile"), prevMeta = $("prevMeta"), prevCode = $("prevCode");
const recent = $("recent"), recChip = $("recChip");

const RECENT_KEY = "mbg" + ".lastRun.v1";
const FORMATS = ["single", "book", "chapter", "verse"];

function selectedFormat() { return fmts.querySelector('input[name="fmt"]:checked').value; }
function currentOptions() {
  return { includeProperties: optProps.checked, applyMarkdownFormatting: optFmt.checked };
}

/* ============================== theme ============================== */
function applyTheme(dark) { document.documentElement.dataset.theme = dark ? "dark" : "light"; }

/* ============================== recents ============================== */
function loadRecent() {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || null; } catch { return null; }
}
function saveRecent() {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify({
      slug: state.slug, name: state.name, lang: state.lang,
      format: selectedFormat(), props: optProps.checked, headings: optFmt.checked, folder: state.folder,
    }));
  } catch { /* storage unavailable */ }
}
function renderRecentChip() {
  const r = loadRecent();
  if (!r || !r.slug) return;
  recChip.textContent = "";
  const b = document.createElement("b");
  b.textContent = r.slug.toUpperCase();
  recChip.append(b, " · " + r.format + " · ");
  const c = document.createElement("code");
  c.textContent = r.folder || "—";
  recChip.append(c);
  recent.hidden = false;
}
recChip.addEventListener("click", () => {
  const r = loadRecent();
  if (!r || !r.slug) return;
  state.slug = r.slug; state.name = r.name || r.slug; state.lang = r.lang || "";
  const f = fmts.querySelector(`input[value="${CSS.escape(r.format)}"]`);
  if (f) f.checked = true;
  optProps.checked = !!r.props;
  optFmt.checked = r.headings !== false;
  if (r.folder) setFolder(r.folder);
  renderChosen();
  onConfigChanged();
});

/* ============================== combobox ============================== */
let comboOpen = false, comboHi = -1, comboShown = [];

function renderList(q) {
  q = (q || "").toLowerCase().trim();
  comboShown = state.translations.filter(
    (t) => !q || t.slug.includes(q) || t.name.toLowerCase().includes(q) || t.lang.toLowerCase().includes(q)
  ).slice(0, 60);
  comboList.textContent = "";
  comboList.append(...buildListNodes(comboShown));
  comboHi = -1;
}

function buildListNodes(items) {
  const nodes = [];
  let lastLang = null;
  if (!items.length && state.translations.length) {
    const empty = document.createElement("div");
    empty.className = "grp";
    empty.textContent = "No matches.";
    nodes.push(empty);
  }
  items.forEach((t, i) => {
    if (t.lang !== lastLang) {
      lastLang = t.lang;
      const grp = document.createElement("div");
      grp.className = "grp";
      grp.textContent = t.lang;
      nodes.push(grp);
    }
    const opt = document.createElement("div");
    opt.className = "opt";
    opt.setAttribute("role", "option");
    opt.dataset.i = String(i);
    opt.setAttribute("aria-selected", String(state.slug === t.slug));
    const name = document.createElement("span");
    name.textContent = t.name;
    const slug = document.createElement("small");
    slug.textContent = t.slug;
    opt.append(name, slug);
    nodes.push(opt);
  });
  return nodes;
}

function setComboOpen(open) {
  comboOpen = open;
  combo.dataset.open = String(open);
  comboInput.setAttribute("aria-expanded", String(open));
}

function renderChosen() {
  chosen.textContent = "";
  if (!state.slug) return;
  chosen.append("Selected: ");
  const b = document.createElement("b");
  b.textContent = state.name;
  chosen.append(b, " · ");
  const c = document.createElement("code");
  c.textContent = state.slug;
  chosen.append(c, " · " + state.lang);
  if (state.offline) {
    const o = document.createElement("span");
    o.className = "offline";
    o.textContent = " · offline (cached list)";
    chosen.append(o);
  }
}

function pickTranslation(t) {
  state.slug = t.slug; state.name = t.name; state.lang = t.lang;
  comboInput.value = "";
  setComboOpen(false);
  renderChosen();
  updateGo();
}

comboInput.addEventListener("focus", () => {
  if (!state.translations.length && !state.fetching) fetchTranslations();
  renderList(comboInput.value);
  setComboOpen(true);
});
comboInput.addEventListener("input", () => { renderList(comboInput.value); setComboOpen(true); });
comboInput.addEventListener("keydown", (e) => {
  const opts = [...comboList.querySelectorAll(".opt")];
  if (e.key === "ArrowDown") { e.preventDefault(); comboHi = Math.min(comboHi + 1, opts.length - 1); }
  else if (e.key === "ArrowUp") { e.preventDefault(); comboHi = Math.max(comboHi - 1, 0); }
  else if (e.key === "Enter") {
    if (comboHi >= 0 && opts[comboHi]) { pickTranslation(comboShown[comboHi.dataset.i]); e.preventDefault(); }
    return;
  } else if (e.key === "Escape") { setComboOpen(false); return; }
  else return;
  opts.forEach((o, i) => o.setAttribute("aria-selected", String(i === comboHi)));
  if (opts[comboHi]) opts[comboHi].scrollIntoView({ block: "nearest" });
});
comboList.addEventListener("mousedown", (e) => {
  const opt = e.target.closest(".opt");
  if (opt) pickTranslation(comboShown[opt.dataset.i]);
});
document.addEventListener("mousedown", (e) => { if (!combo.contains(e.target)) setComboOpen(false); });

/* ============================== translations fetch ============================== */
async function fetchTranslations() {
  if (state.fetching) return;
  state.fetching = true;
  comboInput.disabled = true;
  comboInput.placeholder = "Loading translations…";
  try {
    const result = await api().fetchTranslations();
    if (!result.success) throw new Error(result.error || "fetch failed");
    state.translations = result.translations.flatMap(
      (l) => l.translations.map((t) => ({ lang: l.language, name: t.full_name || t.short_name, slug: t.short_name }))
    );
    state.offline = !!result.offline;
    comboInput.placeholder = `Search ${state.translations.length} translations — type a name or language`;
    renderChosen();
  } catch (err) {
    comboInput.placeholder = `Fetch failed (${err.message}) — focus to retry`;
  } finally {
    comboInput.disabled = false;
    state.fetching = false;
  }
}

/* ============================== folder ============================== */
function setFolder(p) {
  state.folder = p;
  dropText.textContent = "";
  dropText.append("Saving to ");
  const c = document.createElement("code");
  c.textContent = p;
  dropText.append(c, " — click to change");
  updateGo();
}

async function browseFolder() {
  const d = await api().showSaveDialog(state.folder || undefined);
  if (!d.canceled && d.path) setFolder(d.path);
}

drop.addEventListener("click", browseFolder);
drop.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); browseFolder(); }
});
document.addEventListener("dragover", (e) => e.preventDefault());
document.addEventListener("drop", (e) => e.preventDefault());
drop.addEventListener("dragover", () => drop.classList.add("drag"));
drop.addEventListener("dragleave", () => drop.classList.remove("drag"));
drop.addEventListener("drop", (e) => {
  drop.classList.remove("drag");
  const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
  if (!file) return;
  const path = api().pathForFile(file);
  if (path) setFolder(path);
});

/* ============================== progress ============================== */
function setProgress(percent, status) {
  bar.classList.remove("indet");
  const p = Math.max(0, Math.min(100, Math.round(percent)));
  fill.style.width = p + "%";
  pct.textContent = p > 0 && p < 100 ? p + "%" : p === 100 ? "100%" : "";
  if (status) statusText.textContent = status;
}

/* ============================== preview ============================== */
let previewTimer = null;
function refreshPreview() {
  if (state.downloadId === null) return;
  clearTimeout(previewTimer);
  previewTimer = setTimeout(refreshPreviewNow, 300);
}
async function refreshPreviewNow() {
  if (state.downloadId === null || !api()) return;
  const r = await api().previewFiles(state.downloadId, selectedFormat(), currentOptions());
  if (r.success) {
    prevFile.textContent = r.fileName || "output preview";
    prevCode.textContent = r.preview || "";
    prevMeta.textContent = "first lines";
  }
}

/* ============================== per-card counts ============================== */
let counting = false;
async function refreshAllCounts() {
  if (state.downloadId === null || counting || !api()) return;
  counting = true;
  try {
    for (const f of FORMATS) {
      const r = await api().countFiles(state.downloadId, f);
      const el = fmts.querySelector(`[data-count="${f}"]`);
      if (el) el.textContent = r.success ? r.fileCount.toLocaleString() + " files" : "";
    }
  } finally {
    counting = false;
  }
}

/* ============================== run ============================== */
function updateGo() {
  const ready = !!state.slug && !!state.folder && !state.busy;
  goBtn.disabled = !ready;
  if (state.busy) { goBtn.textContent = "Working…"; return; }
  const fmt = selectedFormat();
  const base = state.downloadId !== null && state.downloadSlug === state.slug ? "Save again" : "Download & save";
  goBtn.textContent = state.slug && state.folder
    ? `${base} — ${state.slug.toUpperCase()}, ${fmt}`
    : "Download & save";
}

async function saveNow() {
  const sv = await api().saveFiles(selectedFormat(), state.downloadId, state.folder, currentOptions());
  if (!sv.success) throw new Error(sv.error || "save failed");
  statusText.textContent = "Done.";
  doneMsg.textContent = `Saved ${sv.paths.length} file(s) — ${state.downloadSlug}, ${selectedFormat()}`;
  donePath.textContent = state.folder;
  done.dataset.show = "true";
  state.savedOnce = true;
  saveRecent();
  refreshPreviewNow();
}

async function go() {
  if (!state.slug || !state.folder || state.busy) return;
  state.busy = true;
  errline.textContent = "";
  done.dataset.show = "false";
  bar.classList.add("indet");
  fill.style.width = "0%";
  pct.textContent = "";
  statusText.textContent = "Starting…";
  updateGo();
  try {
    if (state.downloadId === null || state.downloadSlug !== state.slug) {
      const dl = await api().downloadBible(state.slug);
      if (!dl.success) throw new Error(dl.error);
      state.downloadId = dl.downloadId;
      state.downloadSlug = dl.translationName;
      setProgress(92, "Preparing…");
    }
    statusText.textContent = "Writing files…";
    await saveNow();
    refreshAllCounts();
  } catch (err) {
    statusText.textContent = "Idle.";
    errline.textContent = "Error: " + err.message;
    bar.classList.remove("indet");
  } finally {
    state.busy = false;
    updateGo();
  }
}

goBtn.addEventListener("click", go);

/* format/options change: live preview; auto re-save if already saved once */
let resaveTimer = null;
function onConfigChanged() {
  updateGo();
  refreshPreview();
  if (state.savedOnce && state.downloadId !== null && state.folder && !state.busy) {
    clearTimeout(resaveTimer);
    resaveTimer = setTimeout(async () => {
      if (state.busy) return;
      state.busy = true;
      updateGo();
      try {
        await saveNow();
        refreshAllCounts();
      } catch (err) {
        errline.textContent = "Error: " + err.message;
      } finally {
        state.busy = false;
        updateGo();
      }
    }, 600);
  }
}
fmts.addEventListener("change", onConfigChanged);
optProps.addEventListener("change", onConfigChanged);
optFmt.addEventListener("change", onConfigChanged);

/* ============================== boot ============================== */
function startApp() {
  if (!api()) { setTimeout(startApp, 200); return; }
  api().onProgress((d) => setProgress(d.percent, d.status));
  api().getTheme().then((t) => applyTheme(t.dark)).catch(() => {});
  api().onTheme((d) => applyTheme(d.dark));
  renderRecentChip();
  updateGo();
  fetchTranslations();
}
startApp();

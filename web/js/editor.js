// Open files: tabs, splits, saving, moving around.
import { S, get, set, project, setProject, api, el, icon, ib, clear, base, dir, on, emit, later, command, exec, keyText, menu, item, toast, fail, confirm, fileIcon, dialog } from "./core.js";

export const files = new Map(); // path -> { path, model, saved, readOnly }
export const groups = [];
export let active = null;
const past = [], future = [];
let lastSpot = null;

export const editor = () => active?.ed;
export const current = () => active?.at || null;
export const model = () => editor()?.getModel();
export const isDirty = f => f.model.getAlternativeVersionId() !== f.saved;
export const uri = p => monaco.Uri.from({ scheme: "xoco", path: "/" + p });
export const pathOf = m => decodeURIComponent(m.uri.path.slice(1));
export const text = p => files.get(p)?.model.getValue();

export const language = p => ({ xoco: "xoco", md: "markdown", json: "json5", js: "js", mjs: "js", css: "css5", ini: "ini", toml: "ini", xml: "xml", html: "xml", yml: "yaml", yaml: "yaml" })[p.split(".").pop()] || "plaintext";

/** Monaco gets its tooltips from the editor that was made last, so that one has to stay until there is a newer one. */
const retired = [];
export const born = e => { retired.splice(0).forEach(x => x.dispose()); return e; };
export const retire = e => { if (e) { e.setModel(null); retired.push(e); } };

export function options() {
  const size = get("fontSize");
  return {
    fontFamily: `"${get("font")}", "Cascadia Code", Consolas, monospace`, fontSize: size, lineHeight: Math.round(size * get("lineHeight")), fontLigatures: get("ligatures"), tabSize: get("tabSize"), insertSpaces: true, detectIndentation: false,
    wordWrap: get("wrap"), wordWrapColumn: get("margin") || 120, rulers: get("margin") ? [get("margin")] : [], lineNumbers: get("lineNumbers"), minimap: { enabled: get("minimap"), renderCharacters: false, maxColumn: 90 }, stickyScroll: { enabled: get("sticky") }, folding: get("folding"), guides: { indentation: get("guides"), bracketPairs: "active" }, bracketPairColorization: { enabled: get("brackets") },
    renderWhitespace: get("whitespace"), cursorStyle: get("cursor"), smoothScrolling: get("smooth"), cursorSmoothCaretAnimation: get("smooth") ? "on" : "off", mouseWheelZoom: get("wheelZoom"), autoClosingBrackets: get("autoClose") ? "languageDefined" : "never", autoClosingQuotes: get("autoClose") ? "languageDefined" : "never", autoSurround: get("autoClose") ? "languageDefined" : "never",
    quickSuggestions: get("suggest") ? { other: true, comments: false, strings: true } : false, suggestOnTriggerCharacters: get("suggest"), quickSuggestionsDelay: get("suggestDelay"), acceptSuggestionOnEnter: get("enterAccepts") ? "on" : "off", acceptSuggestionOnCommitCharacter: get("dotAccepts"), parameterHints: { enabled: get("paramInfo"), cycle: true }, inlineSuggest: { enabled: get("wholeLine") || get("ai.lines"), suppressSuggestions: false }, suggest: { showIcons: true, preview: false, showStatusBar: true, localityBonus: false, snippetsPreventQuickSuggestions: false, showWords: false }, wordBasedSuggestions: "off", suggestSelection: "first", tabCompletion: "off",
    inlayHints: { enabled: get("typeHints") || get("paramHints") ? "on" : "off", fontSize: Math.max(9, size - 2), padding: true }, codeLens: true, lightbulb: { enabled: get("bulb") ? "on" : "off" }, hover: { enabled: get("hover"), delay: 350, above: false }, "semanticHighlighting.enabled": get("colorNames"),
    glyphMargin: true, automaticLayout: true, scrollBeyondLastLine: false, padding: { top: 8, bottom: 80 }, renderLineHighlight: "all", occurrencesHighlight: "singleFile", linkedEditing: true, multiCursorModifier: "alt", dragAndDrop: true, contextmenu: false, fixedOverflowWidgets: true, unusualLineTerminators: "off", accessibilitySupport: "auto", overviewRulerBorder: false, renderValidationDecorations: "on", unicodeHighlight: { ambiguousCharacters: false }, definitionLinkOpensInPeek: false, gotoLocation: { multiple: "peek", multipleDefinitions: "goto" }, links: true, find: { addExtraSpaceOnTop: false, seedSearchStringFromSelection: "selection" },
  };
}

export async function load(path) {
  if (files.has(path)) return files.get(path);
  const { text, readOnly } = await api("read", { path });
  if (files.has(path)) return files.get(path);
  const m = monaco.editor.createModel(text, language(path), uri(path));
  m.setEOL(text.includes("\r\n") ? monaco.editor.EndOfLineSequence.CRLF : monaco.editor.EndOfLineSequence.LF);
  const f = { path, model: m, saved: m.getAlternativeVersionId(), disk: m.getValue(), readOnly };
  files.set(path, f);
  const send = later(() => files.get(f.path) === f && isDirty(f) && api("edit", { path: f.path, text: m.getValue() }).catch(() => {}), 80);
  const auto = later(() => { if (get("autosave") === "delay" && files.get(f.path) === f && isDirty(f)) save(f.path, true).catch(fail); }, 1200);
  f.stop = () => { send.stop(); auto.stop(); };
  m.onDidChangeContent(() => { drawTabs(); send(); auto(); if (!f.quiet) emit("edited", f); });
  emit("loaded", f);
  return f;
}

/** Text in the editor goes to disk. `quiet` leaves the text itself alone, so the cursor never jumps. */
export async function save(path, quiet) {
  const f = files.get(path); if (!f || f.readOnly) return;
  if (!quiet) {
    if (get("formatOnSave") && path.endsWith(".xoco")) await exec("code.format", f);
    const edits = [];
    if (get("trimOnSave") && !path.endsWith(".md")) for (let n = 1; n <= f.model.getLineCount(); n++) { const l = f.model.getLineContent(n), k = l.trimEnd().length; if (k < l.length) edits.push({ range: new monaco.Range(n, k + 1, n, l.length + 1), text: "" }); }
    const n = f.model.getLineCount(), l = f.model.getLineContent(n);
    if (get("finalLine") && l.trim()) edits.push({ range: new monaco.Range(n, l.length + 1, n, l.length + 1), text: f.model.getEOL(), forceMoveMarkers: false });
    if (edits.length) f.model.pushEditOperations([], edits, () => null);
  }
  const v = f.model.getAlternativeVersionId();
  const text = f.disk = f.model.getValue(); await api("write", { path, text });
  f.saved = v; drawTabs(); emit("saved", f);
  if (isDirty(f)) api("edit", { path, text: f.model.getValue() });
}
export async function saveAll(quiet = true) { for (const f of files.values()) if (isDirty(f)) await save(f.path, quiet); }

// ---- groups and tabs ----
function group() {
  const g = { tabs: [], at: null, views: new Map(), pinned: new Set() };
  g.bar = el(".tabs", { role: "tablist", ondragover: e => e.preventDefault(), ondrop: e => dropTab(e, g, g.tabs.length), ondblclick: e => { if (e.target === g.bar) exec("file.new"); } });
  g.crumbs = el(".crumbs"); g.host = el(".monaco"); g.blank = el(".blank");
  g.box = el(".group", { onmousedown: () => activate(g) }, g.bar, g.crumbs, g.edBox = el(".ed", {}, g.host, g.blank));
  return g;
}
function build(g) {
  g.ed = born(monaco.editor.create(g.host, { ...options(), model: null, theme: "xoco" }));
  g.ed.onDidFocusEditorText(() => activate(g));
  g.ed.onDidChangeCursorPosition(e => { if (g === active) { emit("cursor", { group: g, position: e.position, reason: e.reason }); if (e.reason !== monaco.editor.CursorChangeReason.ContentFlush) remember(); } });
  g.ed.onDidChangeCursorSelection(() => g === active && emit("selection"));
  g.ed.onDidBlurEditorWidget(() => { const f = files.get(g.at); if (get("autosave") === "focus" && f && isDirty(f)) save(f.path, true).catch(fail); });
  g.ed.onContextMenu(e => { e.event.preventDefault(); emit("context", { group: g, event: e.event.browserEvent, position: e.target.position }); });
  emit("editor", g);
}
export function start(host) {
  for (const g of groups) retire(g.ed);
  for (const f of files.values()) { f.stop?.(); f.model.dispose(); }
  files.clear(); groups.length = 0; past.length = future.length = 0; active = null; lastSpot = null;
  start.host = host; addGroup(); drawBlank();
}
function addGroup(after, down) {
  const g = group();
  const i = after ? groups.indexOf(after) + 1 : groups.length;
  groups.splice(i, 0, g);
  start.host.classList.toggle("down", !!down);
  layout(); build(g); active ??= g;
  return g;
}
function layout() {
  const kids = [];
  groups.forEach((g, i) => { if (i) { const s = el(".split." + (start.host.classList.contains("down") ? "h" : "v")); drag(s, groups[i - 1].box, g.box); kids.push(s); } g.box.style.flex = "1"; kids.push(g.box); });
  clear(start.host, kids);
}
export function drag(bar, a, b, done) {
  bar.onmousedown = e => {
    e.preventDefault(); const v = bar.classList.contains("v"), size = x => v ? x.offsetWidth : x.offsetHeight;
    const from = v ? e.clientX : e.clientY, sa = size(a), sb = size(b);
    const move = m => { const d = Math.max(80 - sa, Math.min(sb - 80, (v ? m.clientX : m.clientY) - from)); a.style.flex = `${sa + d} 1 0`; b.style.flex = `${sb - d} 1 0`; };
    const up = () => { removeEventListener("mousemove", move); removeEventListener("mouseup", up); document.body.style.cursor = ""; done?.(); };
    document.body.style.cursor = v ? "col-resize" : "row-resize"; addEventListener("mousemove", move); addEventListener("mouseup", up);
  };
}
function activate(g) { if (active === g) return; active = g; drawTabs(); emit("active", g.at); }

let dragged = null;
function dropTab(e, g, at) {
  if (!dragged) return; e.preventDefault(); e.stopPropagation();
  const { from, path } = dragged; dragged = null;
  let i = at;
  if (from === g) { const old = g.tabs.indexOf(path); g.tabs.splice(old, 1); if (old < i) i--; } else { if (g.tabs.includes(path)) { close(path, from); return show(g, path); } }
  g.tabs.splice(i, 0, path);
  if (from !== g) { drop(from, path); }
  show(g, path);
}
export function drawTabs() {
  for (const g of groups) {
    g.box.classList.toggle("active", g === active && groups.length > 0);
    clear(g.bar, g.tabs.map((p, i) => {
      const f = files.get(p); const twins = g.tabs.filter(q => q !== p && base(q) === base(p)).length;
      return el(".tab" + (p === g.at ? ".on" : "") + (f && isDirty(f) ? ".dirty" : "") + (g.pinned.has(p) ? ".pin" : "") + (f?.errors ? ".bad" : ""), {
        title: p, role: "tab", "aria-selected": p === g.at, draggable: true,
        ondragstart: e => { dragged = { from: g, path: p }; e.dataTransfer.setData("text/plain", p); }, ondragover: e => { e.preventDefault(); e.currentTarget.classList.add("drop"); }, ondragleave: e => e.currentTarget.classList.remove("drop"), ondrop: e => dropTab(e, g, i),
        onmousedown: e => { if (e.button === 0 && !e.target.closest(".x")) { activate(g); show(g, p); } if (e.button === 1) { e.preventDefault(); close(p, g); } },
        oncontextmenu: e => { e.preventDefault(); tabMenu(g, p, e); },
      }, fileIcon(p), el("span.name", {}, base(p)), twins ? el("span.dim", {}, dir(p) || ".") : null, el("span.x", { title: "Close", onclick: e => { e.stopPropagation(); if (g.pinned.has(p)) { g.pinned.delete(p); drawTabs(); } else close(p, g); } }, icon("close")));
    }));
    g.bar.querySelector(".on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
    g.blank.style.display = g.at ? "none" : ""; g.host.style.visibility = g.at ? "" : "hidden"; g.crumbs.style.display = g.at && get("crumbs") ? "" : "none";
  }
  keepTabs();
}
const keepTabs = later(() => S.project && !start.loading && setProject("open", { groups: groups.map(g => ({ tabs: g.tabs, at: g.at, pinned: [...g.pinned] })), down: start.host.classList.contains("down") }), 600);
function drawBlank() {
  for (const g of groups) clear(g.blank, [["Search everywhere", "Double Shift"], ["Go to file", keyText("search.file")], ["Recent files", keyText("search.recent")], ["All actions", keyText("search.action")], ["Run", keyText("run.run")]].map(([a, k]) => el("div", {}, a, el("kbd", {}, k))));
}
on("setting", id => { if (id === "keymap" || id === "keys") drawBlank(); });
function tabMenu(g, p, e) {
  const others = g.tabs.filter(q => q !== p && !g.pinned.has(q)), right = g.tabs.slice(g.tabs.indexOf(p) + 1).filter(q => !g.pinned.has(q));
  menu([["Close", () => close(p, g), { key: keyText("file.close") }], ["Close others", () => closeMany(others, g), { off: !others.length }], ["Close all to the right", () => closeMany(right, g), { off: !right.length }], ["Close all", () => closeMany(g.tabs.filter(q => !g.pinned.has(q)), g)], "-",
    [g.pinned.has(p) ? "Unpin" : "Pin", () => { g.pinned.has(p) ? g.pinned.delete(p) : g.pinned.add(p); drawTabs(); }, { icon: "pin" }], "-",
    ["Split right", () => split(false, p), { icon: "split-horizontal" }], ["Split down", () => split(true, p), { icon: "split-vertical" }], ["Move to the other side", () => { const o = groups.find(x => x !== g); dragged = { from: g, path: p }; dropTab({ preventDefault() {}, stopPropagation() {} }, o, o.tabs.length); }, { off: groups.length < 2 }], "-",
    ["Copy path", () => navigator.clipboard.writeText(p), { icon: "copy" }], ["Show in project", () => emit("reveal", p), { icon: "target" }], ["Show in folder", () => api("reveal", { path: p }), { icon: "folder-opened" }], ["Local history…", () => emit("history", p), { icon: "history" }]], e);
}
function show(g, p) {
  if (g.at && g.at !== p) g.views.set(g.at, g.ed.saveViewState());
  g.at = p;
  const f = files.get(p); if (!f) return;
  g.ed.setModel(f.model); g.ed.updateOptions({ readOnly: !!f.readOnly });
  const v = g.views.get(p); if (v) g.ed.restoreViewState(v);
  const r = project("recentFiles", []); if (r[0] !== p) setProject("recentFiles", [p, ...r.filter(x => x !== p)].slice(0, 40));
  drawTabs(); if (g === active) emit("active", p);
}
/** Open a file, and go to a place in it. line and col count from 1. */
export async function open(path, at = {}) {
  const f = await load(path);
  const g = at.group || (groups.find(x => x === active && x.tabs.includes(path)) || groups.find(x => x.tabs.includes(path)) || active || groups[0]);
  if (at.line) remember(true);
  if (!g.tabs.includes(path)) g.tabs.splice(g.at ? g.tabs.indexOf(g.at) + 1 : 0, 0, path);
  active = g; show(g, path);
  if (at.line) {
    const r = new monaco.Range(at.line, at.col || 1, at.endLine || at.line, at.end || at.col || 1);
    g.ed.setSelection(r); g.ed.revealRangeInCenterIfOutsideViewport(r); remember(true);
  }
  if (at.focus !== false) g.ed.focus();
  return f;
}
function drop(g, path) {
  const i = g.tabs.indexOf(path); if (i >= 0) g.tabs.splice(i, 1);
  g.views.delete(path); g.pinned.delete(path);
  if (g.at === path) { g.at = null; const n = g.tabs[Math.min(i, g.tabs.length - 1)]; if (n) show(g, n); else { g.ed.setModel(null); if (groups.length > 1) removeGroup(g); else if (g === active) emit("active", null); } }
  drawTabs();
}
function removeGroup(g) { retire(g.ed); groups.splice(groups.indexOf(g), 1); if (active === g) { active = groups[0]; emit("active", active.at); } layout(); drawTabs(); }
export async function close(path, g = active, force) {
  const f = files.get(path); if (!g) return;
  const last = groups.filter(x => x.tabs.includes(path)).length <= 1;
  if (last && f && isDirty(f) && !force) {
    if (get("autosave") !== "off") await save(path, true);
    else { const a = await dialog("Save the changes?", el("div", {}, `${base(path)} has changes that are not saved.`), [["Cancel", () => "no"], ["Throw away", () => "drop", "danger"], ["Save", () => "save", "main"]]).result; if (a === "save") await save(path, true); else if (a !== "drop") return false; }
  }
  drop(g, path);
  if (last && f && !groups.some(x => x.tabs.includes(path))) { forget(path); closed.push(path); }
}
const closed = [];
export function forget(path) { const f = files.get(path); if (!f) return; f.stop?.(); files.delete(path); api("edit", { path, text: null }).catch(() => {}); f.model.dispose(); emit("closed", path); }
async function closeMany(list, g) { for (const p of [...list]) if (await close(p, g) === false) return; }
export function split(down, path = current()) {
  if (!path) return;
  const v = active.ed.saveViewState();
  const g = addGroup(active, down); g.tabs.push(path); g.views.set(path, v); active = g; show(g, path); g.ed.focus();
}

// ---- back and forward ----
export function spot() { const p = current(), pos = editor()?.getPosition(); return p && pos ? { path: p, line: pos.lineNumber, col: pos.column } : null; }
function remember(jump) {
  const s = spot(); if (!s) return;
  if (jump || (lastSpot && (lastSpot.path !== s.path || Math.abs(lastSpot.line - s.line) > 12))) { const from = jump ? s : lastSpot; const top = past.at(-1); if (!top || top.path !== from.path || Math.abs(top.line - from.line) > 3) { past.push(from); if (past.length > 100) past.shift(); future.length = 0; } }
  lastSpot = s;
}
async function go(from, to) {
  const here = spot(); let s;
  while ((s = from.pop())) { if (!here || s.path !== here.path || Math.abs(s.line - here.line) > 3) break; }
  if (!s) return; if (here) to.push(here);
  lastSpot = null; const f = await load(s.path).catch(() => null); if (!f) return go(from, to);
  const g = groups.find(x => x.tabs.includes(s.path)) || active; if (!g.tabs.includes(s.path)) g.tabs.push(s.path);
  active = g; show(g, s.path); g.ed.setPosition({ lineNumber: s.line, column: s.col }); g.ed.revealLineInCenterIfOutsideViewport(s.line); g.ed.focus(); lastSpot = s;
}

/** After files changed on disk: take over the new text unless there are edits here. */
on("files", async ({ changed }) => {
  for (const f of [...files.values()]) {
    if (!changed.includes(f.path)) continue;
    let t; try { t = (await api("read", { path: f.path })).text; } catch { continue; }
    if (t === f.model.getValue() || t === f.disk || !files.has(f.path)) continue; f.disk = t;
    if (!isDirty(f)) replaceAll(f, t);
    else if (!f.asking) { f.asking = true; toast(`${base(f.path)} was changed by another program, and you changed it here too.`, "error", [["Keep mine", () => { f.asking = false; save(f.path, true); }], ["Take theirs", () => { f.asking = false; replaceAll(f, t); }]]); }
  }
});
export function replaceAll(f, t, saved = true) {
  f.quiet = false; f.model.pushStackElement(); f.model.pushEditOperations([], [{ range: f.model.getFullModelRange(), text: t }], () => null); f.model.pushStackElement();
  if (saved) f.saved = f.model.getAlternativeVersionId(); drawTabs();
}
/** A file or folder got another name. */
export function renamed(from, to) {
  const under = p => p === from || p.startsWith(from + "/"), fix = p => to + p.slice(from.length);
  const moves = [...files.values()].filter(f => under(f.path));
  for (const f of moves) {
    const now = fix(f.path), old = f.path, textNow = f.model.getValue(), dirty = isDirty(f);
    f.stop?.(); files.delete(old); api("edit", { path: old, text: null });
    const m = monaco.editor.createModel(textNow, language(now), uri(now)), n = { path: now, model: m, disk: f.disk, saved: dirty ? -1 : m.getAlternativeVersionId() };
    files.set(now, n);
    const send = later(() => files.get(n.path) === n && isDirty(n) && api("edit", { path: n.path, text: m.getValue() }).catch(() => {}), 80), auto = later(() => { if (get("autosave") === "delay" && files.get(n.path) === n && isDirty(n)) save(n.path, true).catch(fail); }, 1200);
    n.stop = () => { send.stop(); auto.stop(); };
    m.onDidChangeContent(() => { drawTabs(); send(); auto(); emit("edited", n); });
    for (const g of groups) { g.tabs = g.tabs.map(p => p === old ? now : p); const v = g.at === old ? g.ed.saveViewState() : g.views.get(old); g.views.delete(old); if (g.pinned.delete(old)) g.pinned.add(now); if (v) g.views.set(now, v); if (g.at === old) { g.at = now; g.ed.setModel(m); if (v) g.ed.restoreViewState(v); } }
    f.model.dispose(); emit("loaded", n);
  }
  drawTabs(); if (moves.length) emit("active", current());
}
export function removed(path) { for (const f of [...files.values()]) if (f.path === path || f.path.startsWith(path + "/")) for (const g of [...groups]) if (g.tabs.includes(f.path)) { drop(g, f.path); if (!groups.some(x => x.tabs.includes(f.path))) forget(f.path); } }

export async function restore() {
  const o = project("open"); if (!o?.groups?.length) return;
  start.loading = true;
  try {
    for (let i = 0; i < Math.min(o.groups.length, 4); i++) {
      const s = o.groups[i], g = i ? addGroup(groups[i - 1], o.down) : groups[0];
      for (const p of s.tabs || []) { try { await load(p); g.tabs.push(p); } catch { /* it is gone */ } }
      g.pinned = new Set((s.pinned || []).filter(p => g.tabs.includes(p)));
      const at = g.tabs.includes(s.at) ? s.at : g.tabs[0]; if (at) show(g, at);
    }
    for (const g of [...groups]) if (!g.tabs.length && groups.length > 1) removeGroup(g);
    active = groups[0]; drawTabs(); emit("active", active.at);
  } finally { start.loading = false; }
}

on("setting", id => { if (!["theme", "layout"].includes(id)) for (const g of groups) g.ed.updateOptions(options()); drawTabs(); });
addEventListener("blur", () => { if (get("autosave") !== "off") saveAll().catch(() => {}); });

// ---- commands ----
const has = () => !!current();
const E = (id, title, act, key, icon) => command("edit." + id, title, () => { const e = editor(); e?.focus(); if (typeof act === "function") return act(e); return e?.trigger("menu", act, null); }, { key, icon, when: has, text: true });
command("file.save", "Save", async () => { const p = current(); if (p) await save(p); await saveAll(); }, { key: "Ctrl+S", icon: "save", when: has });
command("file.close", "Close tab", () => close(current()), { key: { idea: ["Ctrl+F4"], code: ["Ctrl+W", "Ctrl+F4"] }, when: has });
command("file.reopen", "Open the last closed tab again", async () => { const p = closed.pop(); if (p) await open(p); }, { key: { idea: [], code: "Ctrl+Shift+T" } });
command("view.splitRight", "Split right", () => split(false), { icon: "split-horizontal", when: has, key: { idea: [], code: "Ctrl+\\" } });
command("view.splitDown", "Split down", () => split(true), { icon: "split-vertical", when: has });
command("view.unsplit", "Undo the split", () => { while (groups.length > 1) { const g = groups.at(-1); for (const p of g.tabs) if (!groups[0].tabs.includes(p)) groups[0].tabs.push(p); removeGroup(g); } if (!groups[0].at && groups[0].tabs[0]) show(groups[0], groups[0].tabs[0]); }, { when: () => groups.length > 1 });
command("view.nextTab", "Next tab", () => step(1), { key: { idea: "Alt+Right", code: "Ctrl+PageDown" }, when: has });
command("view.prevTab", "Previous tab", () => step(-1), { key: { idea: "Alt+Left", code: "Ctrl+PageUp" }, when: has });
command("view.otherSide", "Go to the other side", () => { const g = groups[(groups.indexOf(active) + 1) % groups.length]; activate(g); g.ed.focus(); }, { when: () => groups.length > 1 });
const step = d => { const g = active, i = g.tabs.indexOf(g.at); show(g, g.tabs[(i + d + g.tabs.length) % g.tabs.length]); g.ed.focus(); };
command("go.back", "Back", () => go(past, future), { key: { idea: "Ctrl+Alt+Left", code: "Alt+Left" }, icon: "arrow-left" });
command("go.forward", "Forward", () => go(future, past), { key: { idea: "Ctrl+Alt+Right", code: "Alt+Right" }, icon: "arrow-right" });
E("undo", "Undo", "undo", "Ctrl+Z", "discard"); E("redo", "Redo", "redo", { idea: ["Ctrl+Shift+Z"], code: ["Ctrl+Y", "Ctrl+Shift+Z"] }, "redo");
const clip = async (cut) => { const e = editor(), m = e.getModel(), s = e.getSelection(); let r = s; if (s.isEmpty()) r = new monaco.Range(s.startLineNumber, 1, Math.min(s.startLineNumber + 1, m.getLineCount() + 1), 1); await navigator.clipboard.writeText(m.getValueInRange(r)); if (cut) e.executeEdits("cut", [{ range: r, text: "" }]); };
command("edit.cut", "Cut", () => clip(true), { icon: "screen-cut", when: has, shown: "Ctrl+X" }); command("edit.copy", "Copy", () => clip(false), { icon: "copy", when: has, shown: "Ctrl+C" });
command("edit.paste", "Paste", async () => { const t = await navigator.clipboard.readText(); const e = editor(); e.executeEdits("paste", e.getSelections().map(range => ({ range, text: t, forceMoveMarkers: true }))); e.focus(); }, { icon: "clippy", when: has, shown: "Ctrl+V" });
E("comment", "Comment lines", "editor.action.commentLine", "Ctrl+/", "comment"); E("blockComment", "Comment the selection", "editor.action.blockComment", { idea: "Ctrl+Shift+/", code: "Alt+Shift+A" });
E("duplicate", "Duplicate line or selection", e => e.trigger("menu", e.getSelection().isEmpty() ? "editor.action.copyLinesDownAction" : "editor.action.duplicateSelection", null), { idea: "Ctrl+D", code: "Alt+Shift+Down" });
E("deleteLine", "Delete line", "editor.action.deleteLines", { idea: "Ctrl+Y", code: "Ctrl+Shift+K" });
E("moveUp", "Move line up", "editor.action.moveLinesUpAction", { idea: ["Alt+Shift+Up", "Ctrl+Shift+Up"], code: "Alt+Up" }); E("moveDown", "Move line down", "editor.action.moveLinesDownAction", { idea: ["Alt+Shift+Down", "Ctrl+Shift+Down"], code: "Alt+Down" });
E("grow", "Select more", "editor.action.smartSelect.expand", { idea: "Ctrl+W", code: "Alt+Shift+Right" }); E("shrink", "Select less", "editor.action.smartSelect.shrink", { idea: "Ctrl+Shift+W", code: "Alt+Shift+Left" });
E("joinLines", "Join lines", "editor.action.joinLines", { idea: "Ctrl+Shift+J", code: [] }); E("upper", "Change to upper or lower case", e => { const s = e.getModel().getValueInRange(e.getSelection()); e.trigger("menu", s === s.toUpperCase() ? "editor.action.transformToLowercase" : "editor.action.transformToUppercase", null); }, { idea: "Ctrl+Shift+U", code: [] });
E("nextSame", "Also select the next one like it", "editor.action.addSelectionToNextFindMatch", { idea: "Alt+J", code: "Ctrl+D" }); E("allSame", "Select all like it", "editor.action.selectHighlights", { idea: "Ctrl+Alt+Shift+J", code: "Ctrl+Shift+L" });
E("cursorUp", "Add a cursor above", "editor.action.insertCursorAbove", { idea: [], code: "Ctrl+Alt+Up" }); E("cursorDown", "Add a cursor below", "editor.action.insertCursorBelow", { idea: [], code: "Ctrl+Alt+Down" }); E("sortLines", "Sort lines", "editor.action.sortLinesAscending");
E("newLine", "Start a new line below", "editor.action.insertLineAfter", { idea: "Shift+Enter", code: "Ctrl+Enter" }); E("newLineAbove", "Start a new line above", "editor.action.insertLineBefore", { idea: "Ctrl+Alt+Enter", code: "Ctrl+Shift+Enter" });
E("find", "Find in this file", "actions.find", "Ctrl+F", "search"); E("replace", "Replace in this file", "editor.action.startFindReplaceAction", { idea: "Ctrl+R", code: "Ctrl+H" }, "replace"); E("findNext", "Find next", "editor.action.nextMatchFindAction", "F3"); E("findPrev", "Find previous", "editor.action.previousMatchFindAction", "Shift+F3");
E("fold", "Fold", "editor.fold", { idea: "Ctrl+-", code: "Ctrl+Shift+[" }); E("unfold", "Unfold", "editor.unfold", { idea: "Ctrl+=", code: "Ctrl+Shift+]" }); E("foldAll", "Fold everything", "editor.foldAll", { idea: "Ctrl+Shift+-", code: [] }); E("unfoldAll", "Unfold everything", "editor.unfoldAll", { idea: "Ctrl+Shift+=", code: [] });
E("bracket", "Go to the matching bracket", "editor.action.jumpToBracket", { idea: "Ctrl+Shift+M", code: "Ctrl+Shift+\\" }); E("line", "Go to line…", "editor.action.gotoLine", "Ctrl+G"); E("selectAll", "Select everything", "editor.action.selectAll", "Ctrl+A");
E("bigger", "Bigger text", () => set("fontSize", Math.min(40, get("fontSize") + 1)), { idea: "Alt+Shift+.", code: "Ctrl+=" }); E("smaller", "Smaller text", () => set("fontSize", Math.max(8, get("fontSize") - 1)), { idea: "Alt+Shift+,", code: "Ctrl+-" });
command("view.wrap", "Wrap long lines", () => set("wrap", get("wrap") === "off" ? "on" : "off"), { key: { idea: [], code: "Alt+Z" }, icon: "word-wrap" });
E("deleteWord", "Delete to the start of the word", "deleteWordLeft", "Ctrl+Backspace");
E("transpose", "Swap letters", "editor.action.transposeLetters");
E("outdent", "Indent less", "editor.action.outdentLines", { idea: [], code: "Ctrl+[" }); E("indent", "Indent more", "editor.action.indentLines", { idea: [], code: "Ctrl+]" });
E("paramInfo", "Show parameters", "editor.action.triggerParameterHints", { idea: "Ctrl+P", code: "Ctrl+Shift+Space" }); E("complete", "Suggest", "editor.action.triggerSuggest", "Ctrl+Space"); E("quickDoc", "Explain this name", "editor.action.showHover", { idea: "Ctrl+Q", code: "Ctrl+I" });
E("nextLine", "Suggest the rest of the line", "editor.action.inlineSuggest.trigger", { idea: "Alt+Shift+\\", code: "Alt+\\" });
export { remember, past };

// Finding things: files, names, actions and text.
import { S, api, el, ib, clear, base, dir, command, commands, exec, pick, fits, keyText, project, on, emit, plural, confirm, fail, toast, icon, later } from "./core.js";
import * as ed from "./editor.js";
import { files } from "./tree.js";
import { tool, toggle } from "./frame.js";

const fileItems = q => files().map(p => [p, fits(base(p), q) || fits(p, q) / 2]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).map(([p]) => ({ label: base(p), note: dir(p), icon: "file", run: () => ed.open(p).catch(fail) }));
export const actionItems = q => [...commands.values()].filter(c => !c.when || c.when()).map(c => [c, fits(c.title, q)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).map(([c]) => ({ label: c.title, note: { edit: "Edit", file: "File", view: "View", go: "Navigate", code: "Code", run: "Run", debug: "Debug", git: "Git", tool: "Tool window", app: "Program", search: "Search", help: "Help", plugin: "Plugin" }[c.group] || c.group, icon: c.icon || "symbol-event", key: keyText(c.id), run: () => exec(c.id) }));
const symbolItems = async (q, types) => (await api("symbols", {})).filter(s => !types || ["class", "enum", "interface", "object", "type"].includes(s.kind)).map(s => [s, fits(s.name, q)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).map(([s]) => ({ label: s.name, note: `${s.detail || ""}  ${s.path}`, kind: s.kind, run: () => ed.open(s.path, { line: s.line, col: s.col }).catch(fail) }));
const textItems = async q => q.length < 2 ? [] : (await api("find", { text: q })).slice(0, 100).map(h => ({ label: h.text.trim().slice(0, 140), note: `${h.path}:${h.line}`, icon: "search", run: () => ed.open(h.path, { line: h.line, col: h.from, end: h.to }).catch(fail) }));
const settingItems = async q => (await import("./settings.js")).find(q);
const recentItems = q => project("recentFiles", []).filter(p => files().includes(p)).map(p => [p, fits(base(p), q)]).filter(x => x[1] > 0).map(([p]) => ({ label: base(p), note: dir(p), icon: "file", run: () => ed.open(p).catch(fail) }));

const tabs = ["All", "Classes", "Files", "Symbols", "Actions", "Text"];
async function everything(q, tab) {
  if (tab === "Files") return fileItems(q); if (tab === "Classes") return symbolItems(q, true); if (tab === "Symbols") return symbolItems(q); if (tab === "Actions") return actionItems(q); if (tab === "Text") return textItems(q);
  if (!q) return recentItems("").slice(0, 15);
  const sym = await symbolItems(q).catch(() => []), some = [...sym.slice(0, 8), ...fileItems(q).slice(0, 8), ...actionItems(q).slice(0, 7), ...(await settingItems(q)).slice(0, 5)];
  return some.length < 25 ? [...some, ...(await textItems(q)).slice(0, 12)] : some;
}
const open = tab => { const s = ed.editor()?.getSelection(), t = s && !s.isEmpty() && s.startLineNumber === s.endLineNumber ? ed.model().getValueInRange(s) : ""; pick({ hint: "Search files, names, actions, settings and text", tabs, tab, find: everything, value: t, foot: "Tab changes what to look for" }); };
const when = () => !!S.project;
command("search.everywhere", "Search everywhere", () => open("All"), { icon: "search", when, key: { idea: [], code: "Ctrl+P" } });
command("search.class", "Go to class…", () => open("Classes"), { key: { idea: "Ctrl+N", code: [] }, when, icon: "symbol-class" });
command("search.file", "Go to file…", () => open("Files"), { key: { idea: "Ctrl+Shift+N", code: "Ctrl+Shift+E" }, when, icon: "file" });
command("search.symbol", "Go to name…", () => open("Symbols"), { key: { idea: "Ctrl+Alt+Shift+N", code: "Ctrl+T" }, when, icon: "symbol-method" });
command("search.action", "Find action…", () => open("Actions"), { key: { idea: "Ctrl+Shift+A", code: ["Ctrl+Shift+P", "F1"] }, icon: "lightbulb", when });
command("search.recent", "Recent files", () => pick({ hint: "Recent files", find: async q => recentItems(q), foot: "Newest first" }), { key: { idea: "Ctrl+E", code: "Ctrl+E" }, when, icon: "history" });

// ---- find in files ----
let ui, hits = [], scope = "";
function panel() {
  const q = el("input.grow", { type: "text", placeholder: "Find in all files", spellcheck: false }), r = el("input.grow", { type: "text", placeholder: "Replace with", spellcheck: false }), list = el("div"), note = el("span.dim");
  const flag = (t, n) => { const b = el("button.ib", { title: t, onclick: () => { b.classList.toggle("on"); search(); } }, n); return b; };
  ui = { q, r, list, note, case: flag("Same upper and lower case", "Aa"), word: flag("Whole words", "W"), scope: el("span.dim") };
  const soon = later(search, 200); q.oninput = soon; q.onkeydown = e => { if (e.key === "Enter") search(); };
  return el(".tool", {}, el("header", {}, el("b", {}, "Find"), note, el(".grow"), ui.scope), el(".body", {}, el(".col", { style: "padding:4px 12px;position:sticky;top:0;background:var(--panel);z-index:2" }, el(".row", {}, q, ui.case, ui.word), ui.rep = el(".row", {}, r, el("button.btn", { onclick: replace }, "Replace all"))), list));
}
async function search() {
  const text = ui.q.value; if (!text) { hits = []; return paint(); }
  const res = await api("find", { text, case: ui.case.classList.contains("on"), word: ui.word.classList.contains("on") }).catch(e => { fail(e); return []; });
  if (text !== ui.q.value) return;
  hits = scope ? res.filter(h => h.path.startsWith(scope + "/")) : res; paint();
}
function paint() {
  ui.note.textContent = ui.q.value ? `${hits.length === 2000 ? "2000 or more" : hits.length} found` : ""; clear(ui.scope, scope ? ["in " + scope, ib("close", "Look everywhere", () => { scope = ""; search(); })] : null);
  clear(ui.list, results(hits));
}
/** Places in files, grouped by file. */
export function results(hits) {
  const by = new Map(); for (const h of hits) (by.get(h.path) || by.set(h.path, []).get(h.path)).push(h);
  return [...by].slice(0, 300).map(([p, hs]) => { const rows = el("div", {}, hs.map(h => el(".item", { style: "padding-left:30px", onclick: () => ed.open(h.path, { line: h.line, col: h.from, end: h.to }).catch(fail) }, el("span.dim", { style: "min-width:34px;text-align:right" }, h.line), el("span.n.mono", {}, h.text.slice(0, h.from - 1).trimStart(), el("b", { style: "color:var(--accent)" }, h.text.slice(h.from - 1, h.to - 1)), h.text.slice(h.to - 1, h.to + 200)))));
    return el("div", {}, el(".item", { onclick: () => rows.hidden = !rows.hidden }, icon("chevron-down", "arrow"), icon("file"), el("b.n", {}, base(p)), el("span.dim", {}, `${dir(p)} ${hs.length}`)), rows); });
}
async function replace() {
  if (!hits.length) return; const to = ui.r.value, by = new Map(); for (const h of hits) (by.get(h.path) || by.set(h.path, []).get(h.path)).push(h);
  if (!await confirm("Replace all?", `${plural(hits.length, "place")} in ${plural(by.size, "file")} will become “${to}”. You can undo this in each file.`, "Replace")) return;
  for (const [p, hs] of by) { const f = await ed.load(p); f.model.pushStackElement(); f.model.pushEditOperations([], hs.map(h => ({ range: new monaco.Range(h.line, h.from, h.line, h.to), text: to })), () => null); f.model.pushStackElement(); await ed.save(p, true); }
  toast(`Replaced ${plural(hits.length, "place")}.`, "good"); search();
}
tool("find", "Find", "search", "bottom", panel, { key: { idea: "Alt+3", code: [] }, shown: () => setTimeout(() => ui.q.focus()) });
const show = (rep, o) => { toggle("find", true); scope = o?.in ?? scope; ui.rep.style.display = rep ? "" : "none"; const s = ed.editor()?.getSelection(); if (s && !s.isEmpty() && s.startLineNumber === s.endLineNumber) ui.q.value = ed.model().getValueInRange(s); ui.q.focus(); ui.q.select(); search(); };
command("search.text", "Find in all files…", o => show(false, o), { key: "Ctrl+Shift+F", when, icon: "search" });
command("search.replace", "Replace in all files…", () => show(true), { key: { idea: "Ctrl+Shift+R", code: "Ctrl+Shift+H" }, when, icon: "replace-all" });

// ---- notes to yourself ----
let todo;
const loadTodo = async () => { if (!todo?.isConnected) return; const all = []; for (const w of ["TODO", "FIXME"]) all.push(...(await api("find", { text: w, case: true, word: true })).filter(h => h.text.slice(0, h.from - 1).includes("//") || /\/?\*/.test(h.text.slice(0, h.from - 1)))); clear(todo, all.length ? results(all.sort((a, b) => a.path.localeCompare(b.path) || a.line - b.line)) : el(".empty", {}, "Write // TODO in your code to see it here.")); };
tool("todo", "To do", "checklist", "bottom", () => el(".tool", {}, el("header", {}, el("b", {}, "To do")), todo = el(".body")), { shown: () => setTimeout(() => loadTodo().catch(fail)) });
on("saved", later(() => loadTodo().catch(() => {}), 500));

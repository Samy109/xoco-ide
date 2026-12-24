// The frame: tool windows around the editors, the top bar and the status bar.
import { S, get, set, project, setProject, el, icon, ib, clear, on, emit, command, commands, exec, keyText, item, menu, plural, later } from "./core.js";
import * as ed from "./editor.js";

const tools = new Map(), shown = {}; // side -> id
let left, right, bottom, stripL, stripR, mid, status, size = {};
/** make() builds the panel once; badge() gives a number for its button. */
export function tool(id, title, ic, side, make, o = {}) {
  tools.set(id, { id, title, icon: ic, side, make, ...o });
  command("tool." + id, title, keep => toggle(id, keep === true), { key: o.key, icon: ic, when: () => !!S.project, group: "tool" });
}
export function untool(id) { const t = tools.get(id); if (!t) return; if (shown[t.side] === id) hide(t.side); tools.delete(id); commands.delete("tool." + id); if (stripL) strips(); }
export function toggle(id, show) {
  const t = tools.get(id), host = { left, right, bottom }[t.side]; if (!host) return;
  if (shown[t.side] === id && !show) { hide(t.side); return; }
  shown[t.side] = id; t.el ??= t.make(); clear(host, t.el); host.style.display = ""; host.previousElementSibling?.classList.contains("split") && (host.previousElementSibling.style.display = ""); if (t.side === "left") host.nextElementSibling.style.display = "";
  if (!t.el.querySelector(".hide")) t.el.querySelector("header").append(ib("chrome-minimize", "Hide", () => hide(t.side), "hide"));
  t.shown?.(); strips(); keep(); emit("resized");
}
export function hide(side) { const host = { left, right, bottom }[side]; delete shown[side]; host.style.display = "none"; const s = side === "left" ? host.nextElementSibling : host.previousElementSibling; if (s) s.style.display = "none"; strips(); keep(); ed.editor()?.focus(); }
export const isShown = id => shown[tools.get(id)?.side] === id;
const keep = later(() => setProject("tools", { shown: { ...shown }, size }), 400);
export function strips() {
  const b = t => { const n = t.badge?.(); return el("button.ib" + (shown[t.side] === t.id ? ".on" : ""), { title: `${t.title} ${keyText("tool." + t.id)}`, "aria-label": t.title, onclick: () => toggle(t.id) }, icon(t.icon), n ? el("span.badge", {}, n > 99 ? "99+" : n) : null); };
  const of = s => [...tools.values()].filter(t => t.side === s && !t.off?.());
  clear(stripL, of("left").map(b), el(".grow"), of("bottom").map(b)); clear(stripR, of("right").map(b));
}
function sizer(bar, host, side) {
  bar.onmousedown = e => {
    e.preventDefault(); const v = side !== "bottom", from = v ? e.clientX : e.clientY, was = v ? host.offsetWidth : host.offsetHeight, sign = side === "left" ? 1 : -1;
    const move = m => { const n = Math.max(120, Math.min((v ? innerWidth : innerHeight) * .75, was + sign * ((v ? m.clientX : m.clientY) - from))); host.style[v ? "width" : "height"] = n + "px"; size[side] = n; emit("resized"); };
    const up = () => { removeEventListener("mousemove", move); removeEventListener("mouseup", up); keep(); }; addEventListener("mousemove", move); addEventListener("mouseup", up);
  };
}
export function build(root) {
  for (const t of tools.values()) t.el = null;
  for (const k in shown) delete shown[k];
  const t = project("tools", {}); size = { left: 270, right: 380, bottom: 260, ...t.size };
  const groups = el(".groups"), sl = el(".split.v"), sr = el(".split.v"), sb = el(".split.h");
  left = el(".side", { style: `width:${size.left}px` }); right = el(".side", { style: `width:${size.right}px` }); bottom = el(".side", { style: `height:${size.bottom}px` });
  sizer(sl, left, "left"); sizer(sr, right, "right"); sizer(sb, bottom, "bottom");
  mid = el(".mid", {}, el(".upper", {}, left, sl, groups, sr, right), sb, bottom);
  stripL = el(".strip.l"); stripR = el(".strip.r"); status = el(".status");
  clear(root, el(".ide", {}, topBar(), stripL, mid, stripR, status));
  for (const s of ["left", "right", "bottom"]) { const h = { left, right, bottom }[s]; h.style.display = "none"; const x = s === "left" ? sl : s === "right" ? sr : sb; x.style.display = "none"; }
  ed.start(groups);
  const first = t.shown || { left: "project", right: project("open") ? null : "learn" };
  for (const s in first) if (first[s] && tools.has(first[s])) toggle(first[s], true);
  strips(); drawStatus(); showStatus();
}
for (const c of ["left", "right", "bottom"]) document.addEventListener("focusin", e => { for (const [s, h] of Object.entries({ left, right, bottom })) if (h) h.firstChild?.classList.toggle("focus", h.contains(e.target)); });

// ---- top bar ----
const slots = {};
export const slot = id => slots[id];
function topBar() {
  for (const s of ["branch", "config", "run"]) slots[s] = el(".row", { style: "gap:2px" });
  const b = el(".top", {}, el(".logo", { title: "Xoco IDE" }, "X"),
    ib("menu", "Menu", e => menu(mainMenu(), e.currentTarget)), el("button.pick", { title: "Project", onclick: e => emit("projectMenu", e.currentTarget) }, el("b.clip", {}, S.project.name), icon("chevron-down")), slots.branch, el(".grow"),
    slots.config, slots.run, el(".sep"), ib("search", "Search everywhere (double Shift)", () => exec("search.everywhere")), ib("mortar-board", "Learn", () => exec("tool.learn")), ib("gear", `Settings ${keyText("app.settings")}`, () => exec("app.settings")));
  setTimeout(() => emit("topbar"));
  return b;
}
export const mainMenu = () => {
  const sub = (title, ic, ids) => [title, () => menu(ids.map(i => i === "-" ? "-" : item(i)), { x: 60, y: 46 }), { icon: ic, note: "›" }];
  return [sub("File", "files", ["file.new", "app.newProject", "app.openProject", "-", "file.save", "file.close", "file.reopen", "-", "libs.add", "code.exportHtml", "app.settings", "app.closeProject"]),
    sub("Edit", "edit", ["edit.undo", "edit.redo", "-", "edit.cut", "edit.copy", "edit.paste", "-", "edit.find", "edit.replace", "search.text", "search.replace", "-", "edit.duplicate", "edit.deleteLine", "edit.moveUp", "edit.moveDown", "edit.joinLines", "edit.sortLines", "-", "edit.nextSame", "edit.allSame", "edit.grow", "edit.shrink"]),
    sub("Navigate", "compass", ["search.everywhere", "search.class", "search.file", "search.symbol", "search.recent", "search.action", "-", "go.definition", "go.usages", "go.implementations", "go.parent", "go.type", "-", "go.back", "go.forward", "edit.line", "code.structure", "-", "go.nextError", "go.prevError", "go.bookmark", "go.bookmarks"]),
    sub("Code", "code", ["code.generate", "code.override", "code.implement", "code.surround", "code.template", "-", "edit.complete", "edit.nextLine", "code.fix", "-", "code.format", "code.imports", "edit.comment", "edit.blockComment", "-", "code.checkAll", "code.explain", "code.hierarchy"]),
    sub("Refactor", "wand", ["code.rename", "code.extractVal", "code.extractFun", "code.extractConst", "code.inline", "code.signature", "code.move", "code.safeDelete"]),
    sub("Run", "play", ["run.run", "debug.start", "run.file", "debug.file", "run.tests", "run.stop", "run.build", "run.configs", "-", "debug.over", "debug.into", "debug.out", "debug.resume", "debug.toCursor", "debug.eval", "debug.breakpoint", "debug.breakpoints"]),
    sub("Git", "git-branch", ["git.commit", "git.push", "git.pull", "git.fetch", "-", "git.branch", "git.branches", "git.log", "git.fileLog", "-", "git.diff", "git.nextChange", "git.prevChange", "git.revert", "git.blame", "-", "git.stash", "git.unstash", "-", "git.remote", "git.clone", "git.init", "-", "file.history", "file.lost"]),
    sub("Assistant", "sparkle", ["tool.ai", "ai.ask", "ai.new", "-", "ai.explain", "ai.fix", "ai.tests", "ai.better", "ai.exercise", "ai.review"]),
    sub("View", "layout", [...[...tools.values()].map(t => "tool." + t.id), "-", "view.splitRight", "view.splitDown", "view.unsplit", "view.wrap", "edit.bigger", "edit.smaller", "view.focus"]),
    sub("Help", "question", ["tool.learn", "help.guide", "help.libraries", "help.reference", "help.mistakes", "help.ide", "-", "help.keys", "help.tip", "help.about"])];
};

// ---- status bar ----
const spots = {};
export function setStatus(id, text, title, run, ic) { spots[id] = text == null ? null : { text, title, run, icon: ic }; drawStatus(); }
function drawStatus() {
  if (!status) return;
  const b = s => s && el("button", { title: s.title || "", onclick: s.run }, s.icon ? icon(s.icon) : null, s.text);
  const s = ed.editor()?.getSelection(), m = ed.model();
  const picked = s && m && !s.isEmpty() ? ` (${plural(m.getValueInRange(s).length, "character")})` : "";
  clear(status, b(spots.problems), b(spots.busy), el(".grow"), b(spots.blame), s && m ? el("button", { title: "Go to line", onclick: () => exec("edit.line") }, `${s.positionLineNumber}:${s.positionColumn}${picked}`) : null, m ? el("button", { title: "Line ends; click to change", onclick: () => { const lf = m.getEOL() === "\n"; m.pushEOL(lf ? monaco.editor.EndOfLineSequence.CRLF : monaco.editor.EndOfLineSequence.LF); drawStatus(); } }, m.getEOL() === "\n" ? "LF" : "CRLF") : null, m ? el("button", { title: "Spaces per indent", onclick: () => exec("app.settings", "Editor") }, `${get("tabSize")} spaces`) : null, b(spots.plugins), b(spots.ai), b(spots.branch));
}
on("cursor", drawStatus); on("selection", drawStatus); on("active", drawStatus);
const showStatus = () => { const h = get("statusBar"), g = document.querySelector(".ide"); if (g) { status.style.display = h ? "" : "none"; g.style.gridTemplateRows = h ? "" : "42px 1fr 0"; } };
on("setting", id => { if (id === "statusBar" || id === "*") showStatus(); if (["keymap", "keys", "*"].includes(id) && stripL) strips(); drawStatus(); });
command("view.focus", "Hide all tool windows", () => { const s = Object.keys(shown); if (s.length) { view.was = { ...shown }; s.forEach(hide); } else for (const k in view.was || {}) toggle(view.was[k], true); }, { key: { idea: "Ctrl+Shift+F12", code: [] }, when: () => !!S.project });
const view = {};

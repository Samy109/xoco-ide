// The debugger: breakpoints, stepping, variables, watches.
import { S, get, project, setProject, api, el, icon, ib, clear, on, emit, later, command, exec, toast, fail, menu, ask, dialog, base, plural, keyText } from "./core.js";
import * as ed from "./editor.js";
import { tool, toggle } from "./frame.js";
import * as run from "./run.js";

// ---- breakpoints: { path, line, on, when, log, skip } ----
export const points = () => project("points", []);
export const errors = () => project("stopOnErrors", true);
const change = l => { setProject("points", l); for (const f of ed.files.values()) paint(f); tell(); drawPoints(); };
const tell = later(() => { if (now && !now.over) api("debug", { id: now.id, do: "points", points: points(), errors: errors() }).catch(() => {}); }, 30);
const find = (path, line) => points().find(p => p.path === path && p.line === line);
export function flip(path, line) { const p = find(path, line); change(p ? points().filter(x => x !== p) : [...points(), { path, line, on: true }]); }
const alter = (p, v) => change(points().map(x => x.path === p.path && x.line === p.line ? { ...x, ...v } : x));

const spots = new WeakMap(); // file -> [[decoration, breakpoint], …]
function paint(f) {
  const l = points().filter(p => p.path === f.path && p.line <= f.model.getLineCount());
  const ids = f.model.deltaDecorations((spots.get(f) || []).map(x => x[0]), l.map(p => ({ range: new monaco.Range(p.line, 1, p.line, 1), options: { glyphMarginClassName: "gb" + (p.on === false ? " off" : "") + (p.when || p.log || p.skip ? " if" : ""), glyphMarginHoverMessage: { value: [p.log ? `Prints \`${p.log}\` and goes on` : "Stops here", p.when && `when \`${p.when}\``, p.skip && `after ${plural(p.skip, "time")}`, p.on === false && "(switched off)"].filter(Boolean).join(" ") }, stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges, zIndex: 20, overviewRuler: { color: "#f2777a", position: monaco.editor.OverviewRulerLane.Left } } })));
  spots.set(f, ids.map((id, i) => [id, l[i]]));
}
on("loaded", f => paint(f)); on("project", () => { now = null; for (const f of ed.files.values()) paint(f); draw(); });
// They move along with the text.
on("edited", later(f => {
  const s = spots.get(f); if (!s?.length || f.model.isDisposed()) return; let moved = false;
  const next = points().filter(p => p.path !== f.path); const seen = new Set();
  for (const [id, p] of s) { const r = f.model.getDecorationRange(id), line = r?.startLineNumber; if (!r || seen.has(line)) { moved = true; continue; } seen.add(line); if (line !== p.line) moved = true; next.push({ ...p, line }); }
  if (moved) change(next);
}, 250));
on("gutter", ({ group, line }) => group.at.endsWith(".xoco") && flip(group.at, line));
on("editor", g => {
  g.ed.onMouseDown(e => { if (e.event.rightButton && [2, 3].includes(e.target.type) && g.at?.endsWith(".xoco")) { e.event.preventDefault(); const line = e.target.position.lineNumber, p = find(g.at, line), at = e.event.browserEvent; setTimeout(() => menu(p ? [["Edit breakpoint…", () => edit(p), { icon: "edit" }], [p.on === false ? "Switch on" : "Switch off", () => alter(p, { on: p.on === false })], ["Remove", () => flip(g.at, line), { icon: "trash" }]] : [["Stop here", () => flip(g.at, line), { icon: "debug-breakpoint" }], ["Stop here when…", () => { flip(g.at, line); edit(find(g.at, line)); }, { icon: "debug-breakpoint-conditional" }], ["Print something here…", () => { flip(g.at, line); edit(find(g.at, line)); }, { icon: "debug-breakpoint-log" }]], at)); } });
});
function edit(p) {
  const i = (v, hint) => el("input", { type: "text", value: v || "", placeholder: hint, spellcheck: false, style: "width:100%" }), when = i(p.when, "age > 12"), log = i(p.log, '"age is $age"'), skip = el("input", { type: "number", min: 0, value: p.skip || 0, style: "width:90px" });
  const row = (t, x, h) => el(".field", {}, el("label", {}, t), el("div", {}, x, el(".dim", { style: "font-size:12px;margin-top:3px" }, h)));
  return dialog(`Breakpoint in ${base(p.path)}, line ${p.line}`, el("div", { style: "width:520px" }, row("Only when", when, "Empty: always. Use the variables of that place."), row("Skip first", skip, "How often to pass by before it stops"), row("Print", log, "Shows this in the debugger and goes on without stopping")), [["Cancel", () => undefined], ["Save", () => alter(p, { when: when.value.trim(), log: log.value.trim(), skip: +skip.value || 0 }), "main"]]);
}
let pointBox; const drawPoints = () => { if (pointBox?.isConnected) fillPoints(pointBox); };
const fillPoints = b => clear(b, el("label.item", {}, el("input", { type: "checkbox", checked: errors(), onchange: e => { setProject("stopOnErrors", e.target.checked); tell(); } }), "Stop when an error is thrown"), points().map(p => el(".item", { ondblclick: () => ed.open(p.path, { line: p.line }) }, el("input", { type: "checkbox", checked: p.on !== false, onchange: e => alter(p, { on: e.target.checked }) }), el("span.n", {}, `${base(p.path)}:${p.line}`), el("span.dim.grow.clip", {}, [p.when && "when " + p.when, p.log && "prints " + p.log, p.skip && "skips " + p.skip].filter(Boolean).join(", ")), ib("go-to-file", "Show", () => ed.open(p.path, { line: p.line })), ib("edit", "Edit", () => edit(p)), ib("trash", "Remove", () => flip(p.path, p.line)))), points().length ? null : el(".empty", {}, "Click next to a line number to stop there."));
command("debug.breakpoints", "Breakpoints…", () => { pointBox = el("div", { style: "width:560px;min-height:200px" }); fillPoints(pointBox); dialog("Breakpoints", pointBox, [["Remove all", () => { change([]); return false; }, "danger"], ["Close", () => undefined, "main"]]); setTimeout(drawPoints); }, { icon: "debug-breakpoint", when: () => !!S.project, key: { idea: "Ctrl+Shift+F8", code: [] } });

// ---- the program that is looked at ----
let now = null, stopped = null, frame = 0, ui = {}, logs = [];
const opened = new Set(), decor = new Map();
export const isStopped = () => !!stopped;
on("debugging", t => { now = t; stopped = null; logs = []; toggle("debug", true); draw(); setTimeout(t.focus, 60); });
on("ended", t => { if (t === now) { stopped = null; marks(); draw(); } });
on("debug", async e => {
  if (e.log != null) { logs.push(e); drawLogs(); return; }
  if (e.note) return toast(e.note, "error");
  if (e.going) { stopped = null; frame = 0; soon(); return; }
  if (e.stop === "changed" && stopped) { stopped = { ...stopped, frames: e.frames }; return draw(); }
  soon.stop(); stopped = e; frame = Math.max(0, e.frames.findIndex(f => f.path)); toggle("debug", true); draw(); await show(); marks(); watch();
});
// A step takes a moment; without this the panel would flicker.
const soon = later(() => { if (!stopped) { marks(); draw(); } }, 120);
const order = (what, more = {}) => now && !now.over && api("debug", { id: now.id, do: what, ...more }).catch(fail);
const show = async () => { const f = stopped?.frames[frame]; if (f?.path) { const files = await import("./tree.js"); if (files.files().includes(f.path)) await ed.open(f.path, { line: f.line, focus: false }).catch(() => {}); } };

function marks() {
  for (const [m, ids] of decor) if (!m.isDisposed()) m.deltaDecorations(ids, []); decor.clear(); if (!stopped) return;
  const top = stopped.frames[frame], f = ed.files.get(top?.path); if (!f) return; const m = f.model, line = Math.min(top.line, m.getLineCount());
  const list = [{ range: new monaco.Range(line, 1, line, 1), options: { isWholeLine: true, className: frame ? "dbg-frame" : "dbg-line", glyphMarginClassName: "codicon codicon-debug-stackframe yellow", zIndex: 30 } }];
  // The values stand behind the lines that use them.
  const by = new Map();
  for (const v of top.vars) { if (v.n === "this" || v.v === "(being changed)") continue; const re = new RegExp(`(?<![\\w.$])${v.n.replace(/\W/g, "\\$&")}(?!\\w)`); for (let n = line; n > Math.max(0, line - 60); n--) { const l = m.getLineContent(n); if (re.test(l.replace(/"(?:[^"\\]|\\.)*"/g, ""))) { by.set(n, [...(by.get(n) || []), `${v.n} = ${short(v.v, 40)}`]); break; } if (/^\S.*\{\s*$/.test(l)) break; } }
  for (const [n, t] of by) list.push({ range: new monaco.Range(n, m.getLineMaxColumn(n), n, m.getLineMaxColumn(n)), options: { after: { content: "    " + t.join("   "), inlineClassName: "dbg-val", cursorStops: monaco.editor.InjectedTextCursorStops.None }, showIfCollapsed: true } });
  decor.set(m, m.deltaDecorations([], list));
}
on("active", later(() => stopped && !decor.has(ed.model()) && marks(), 50));
const short = (s, n) => { s = s.replace(/\s+/g, " "); return s.length > n ? s.slice(0, n) + "…" : s; };

/** Resting the mouse on a name shows its value. */
export async function hover(m, p) {
  if (!stopped || ed.pathOf(m) !== stopped.frames[frame]?.path) return null;
  const w = m.getWordAtPosition(p); if (!w) return null;
  const l = m.getLineContent(p.lineNumber), before = l.slice(0, w.startColumn - 1).match(/(?:[\w$]+(?:\[[^\]]*\])?\.)*$/)[0], code = before + w.word;
  const v = await api("debug", { id: now.id, do: "eval", code, frame }).catch(() => null); if (!v) return null;
  const inside = v.k.slice(0, 12).map(k => `${k.n} = ${short(k.v, 60)}`).join("\n");
  return { range: new monaco.Range(p.lineNumber, w.startColumn - before.length, p.lineNumber, w.endColumn), contents: [{ value: "```xoco\n" + `${code} = ${short(v.v, 300)}` + (inside ? "\n\n" + inside : "") + "\n```" }] };
}

// ---- the panel ----
const watches = () => project("watches", []);
let worked = new Map();
async function watch() { const id = now?.id; worked = new Map(); await Promise.all(watches().map(async c => { const v = await api("debug", { id, do: "eval", code: c, frame }).catch(e => ({ v: e.message, k: [], bad: true })); worked.set(c, v); })); draw(); }
function row(v, at, deep, more = {}) {
  const key = at + "/" + v.n, open = opened.has(key), kids = v.k || [];
  const set = v.w && !frame ? async () => { const n = await ask(`Change ${v.n}`, v.v, { note: v.t ? "It holds " + v.t : "" }); if (n != null) await order("set", { name: v.n, value: n }); } : null;
  return [el(".item.var", { style: `padding-left:${6 + deep * 16}px`, onclick: () => { if (kids.length) { open ? opened.delete(key) : opened.add(key); draw(); } }, ondblclick: set || undefined, oncontextmenu: e => { e.preventDefault(); menu([set && ["Change the value…", set, { icon: "edit" }], ["Copy the value", () => navigator.clipboard.writeText(v.v), { icon: "copy" }], ...(more.menu || [["Watch this", () => { setProject("watches", [...new Set([...watches(), at.split("/").slice(1).concat(v.n).join(".").replace(/\.\[/g, "[")])]); watch(); }, { icon: "eye" }]])], e); } },
    icon(kids.length ? open ? "chevron-down" : "chevron-right" : "blank", "arrow"), el("span.vn", {}, v.n), el("span.dim", {}, "="), el("span.vv" + (more.bad ? ".red" : /^["']/.test(v.v) ? ".str" : /^-?\d/.test(v.v) ? ".num" : ""), { title: v.v }, short(v.v, 200)), v.t ? el("span.dim.vt", {}, v.t) : null),
  open ? kids.map(k => row(k, key, deep + 1)) : null];
}
const drawLogs = () => { if (ui.logs) clear(ui.logs, logs.slice(-200).map(l => el(".item", { onclick: () => ed.open(l.path, { line: l.line }) }, icon("debug-breakpoint-log", "red"), el("span.n.mono.sel", {}, l.log), el("span.dim", {}, `${base(l.path)}:${l.line}`)))); if (ui.logs) { ui.logs.style.display = logs.length ? "" : "none"; ui.logs.scrollTop = 1e9; } };
function draw() {
  if (!ui.acts) return; const on = now && !now.over, b = (ic, id, t, c = "") => { const x = ib(ic, `${t} ${keyText(id)}`, () => exec(id), c); x.disabled = !stopped; return x; };
  clear(ui.acts, on && !stopped ? ib("debug-pause", "Pause", () => order("pause")) : b("debug-continue", "debug.resume", "Go on", "go"), b("debug-step-over", "debug.over", "Next line"), b("debug-step-into", "debug.into", "Step into the function"), b("debug-step-out", "debug.out", "Finish this function"), b("target", "debug.toCursor", "Run to the cursor"), el("span.sep"), ib("debug-restart", "Start again", () => now ? start(now.config) : exec("debug.start")), ib("debug-stop", `Stop ${keyText("run.stop")}`, () => run.stop(now), on ? "stop" : ""), ib("debug-breakpoint", `Breakpoints ${keyText("debug.breakpoints")}`, () => exec("debug.breakpoints")));
  clear(ui.state, stopped ? [icon("debug-pause", "yellow"), { breakpoint: "Stopped at a breakpoint", step: "Stopped", pause: "Paused", crash: "The program crashes here", error: "An error is thrown here", changed: "Stopped" }[stopped.stop] || "Stopped", stopped.msg ? el("span.red.clip.sel", { title: stopped.msg }, stopped.msg) : null] : on ? [icon("loading~spin"), "Running"] : now ? "Ended" : "");
  if (!now) clear(ui.main, el(".empty.grow", {}, el("p", {}, "Click next to a line number, and then start. The program stops there, and you can see every value."), el("button.btn.main", { onclick: () => exec("debug.start") }, "Debug")));
  else if (ui.main.firstChild !== ui.left) clear(ui.main, ui.left, ui.mid, ui.right);
  if (now && ui.term.firstChild !== now.box) clear(ui.term, now.box); now?.size();
  const f = stopped?.frames || [];
  clear(ui.left, el("h5", {}, "Where", stopped?.thread > 1 ? el("span.dim", {}, ` thread ${stopped.thread}`) : null), f.map((x, i) => el(".item" + (i === frame ? ".on" : ""), { onclick: async () => { frame = i; draw(); await show(); marks(); watch(); } }, icon(i ? "blank" : "debug-stackframe", "yellow"), el("span.n", {}, x.fn), el("span.dim", {}, x.path ? `${base(x.path)}:${x.line}` : ""))));
  const top = ui.vars.scrollTop, vars = f[frame]?.vars || [];
  clear(ui.vars, watches().length ? [el("h5", {}, "Watches"), watches().map(c => { const v = worked.get(c); return row({ n: c, t: "", v: stopped ? v?.v ?? "…" : "", k: stopped ? v?.k : [] }, "w" + frame, 0, { bad: v?.bad, menu: [["Remove", () => { setProject("watches", watches().filter(x => x !== c)); draw(); }, { icon: "trash" }]] }); })] : null, el("h5", {}, "Variables"), stopped ? vars.length ? vars.map(v => row(v, "v" + frame, 0)) : el(".empty", {}, "None here") : el(".empty", {}, on ? "They show up when the program stops." : ""));
  ui.vars.scrollTop = top; drawLogs();
}
tool("debug", "Debug", "debug-alt", "bottom", () => {
  const i = el("input", { type: "text", placeholder: "Work out a value, such as names.size", spellcheck: false, onkeydown: e => { if (e.key !== "Enter" || !i.value.trim()) return; setProject("watches", [...new Set([...watches(), i.value.trim()])]); i.value = ""; stopped ? watch() : draw(); } });
  ui = { acts: el(".row", { style: "gap:2px" }), state: el(".row.grow.clip", { style: "padding-left:10px;gap:6px" }), left: el(".dcol", { style: "width:230px;flex:none" }), vars: el(".grow", { style: "overflow:auto;min-height:0" }), term: el(".termhost.grow", { style: "min-height:0;position:relative" }), logs: el("div", { style: "max-height:40%;overflow:auto;border-bottom:1px solid var(--line);flex:none" }), input: i };
  ui.mid = el(".dcol.grow", { style: "display:flex;flex-direction:column;overflow:hidden" }, el("div", { style: "padding:6px 8px 2px" }, i), ui.vars); i.style.width = "100%"; ui.right = el(".dcol.grow", { style: "display:flex;flex-direction:column;overflow:hidden" }, ui.logs, ui.term); ui.main = el(".body.row", { style: "gap:0;align-items:stretch;overflow:hidden" });
  const t = el(".tool", {}, el("header", {}, el("b", {}, "Debug"), ui.acts, ui.state), ui.main); draw(); return t;
}, { key: { idea: "Alt+5", code: "Ctrl+Shift+D" }, shown: () => setTimeout(() => now?.size()) });

// ---- commands ----
const start = c => { if (c?.kind === "tests") return toast("Tests run without the debugger. Pick a program."); return run.run(c, { debug: true }); };
const idle = () => !!S.project && !stopped, halted = () => !!stopped;
command("debug.start", "Debug", () => start(run.current()), { icon: "debug-alt", when: idle, key: { idea: "Shift+F9", code: "F5" } });
command("debug.file", "Debug this file", p => start({ path: p || ed.current(), name: base(p || ed.current()), kind: "run" }), { icon: "debug-alt", when: () => !!S.project });
command("debug.resume", "Go on", () => order("go"), { icon: "debug-continue", when: halted, key: { idea: "F9", code: "F5" } });
command("debug.over", "Next line", () => order("over"), { icon: "debug-step-over", when: halted, key: { idea: "F8", code: "F10" } });
command("debug.into", "Step into the function", () => order("into"), { icon: "debug-step-into", when: halted, key: { idea: "F7", code: "F11" } });
command("debug.out", "Finish this function", () => order("out"), { icon: "debug-step-out", when: halted, key: { idea: "Shift+F8", code: "Shift+F11" } });
command("debug.toCursor", "Run to the cursor", () => order("to", { path: ed.current(), line: ed.editor().getPosition().lineNumber }), { icon: "target", when: halted, key: { idea: "Alt+F9", code: "Ctrl+F10" } });
command("debug.breakpoint", "Stop at this line", () => { const p = ed.current(); if (p?.endsWith(".xoco")) flip(p, ed.editor().getPosition().lineNumber); }, { icon: "debug-breakpoint", when: () => !!ed.current(), key: { idea: "Ctrl+F8", code: "F9" } });
command("debug.eval", "Work out a value", () => { toggle("debug", true); const s = ed.editor()?.getSelection(); if (s && !s.isEmpty()) ui.input.value = ed.model().getValueInRange(s); ui.input.focus(); }, { icon: "symbol-operator", when: () => !!S.project, key: { idea: "Alt+F8", code: [] } });

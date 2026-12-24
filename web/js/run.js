// Running programs, their tests, and terminals.
import { S, get, set, project, setProject, api, el, icon, ib, clear, on, emit, later, command, exec, toast, fail, menu, item, dialog, confirm, plural, base, fileIcon, keyText } from "./core.js";
import * as ed from "./editor.js";
import { tool, toggle, isShown, slot, setStatus, strips } from "./frame.js";
import { termTheme } from "./themes.js";
import { files } from "./tree.js";

// ---- what to run ----
/** { name, path, args, dir, env, kind: "run" | "tests", quick } */
export const configs = () => project("configs", []);
const picked = () => configs().find(c => c.name === project("config"));
export function current() {
  const c = picked(); if (c) return c;
  const p = ed.current(); if (p?.endsWith(".xoco")) return { name: base(p), path: p, kind: "run", now: true };
  const main = files().find(f => base(f) === "main.xoco") || files().find(f => f.endsWith(".xoco")); return main ? { name: base(main), path: main, kind: "run", now: true } : null;
}
/** Words as in a command line: quotes keep spaces together. */
export const words = s => [...(s || "").matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(m => m[1] ?? m[2] ?? m[3]);
const envOf = s => Object.fromEntries((s || "").split("\n").map(l => l.match(/^\s*([^=\s]+)\s*=(.*)$/)).filter(Boolean).map(m => [m[1], m[2].trim()]));

// ---- one terminal ----
export function terminal(id, o = {}) {
  const term = new Terminal({ fontFamily: `"${get("font")}", "Cascadia Code", Consolas, monospace`, fontSize: Math.max(8, get("fontSize") - 1), lineHeight: 1.15, theme: termTheme(), scrollback: get("outputSize"), cursorBlink: true, allowProposedApi: true, windowsPty: /Windows/.test(navigator.userAgent) ? { backend: "conpty", buildNumber: 22000 } : undefined });
  const fit = new FitAddon.FitAddon(); term.loadAddon(fit);
  const host = el(".termbox"), box = el(".termwrap", {}, host); let ready = false;
  const t = { id, term, box, over: false, size() { if (box.offsetWidth && box.offsetHeight) { if (!ready) { term.open(host); ready = true; } try { fit.fit(); } catch { /* not visible yet */ } } } };
  const watch = new ResizeObserver(later(() => t.size(), 30)); watch.observe(box);
  term.onResize(({ cols, rows }) => { size.cols = cols; size.rows = rows; if (!t.over) api("resize", { id, cols, rows }).catch(() => {}); });
  // Letters are sent in the order they are typed, one request at a time.
  let line = Promise.resolve(), waiting = "";
  term.onData(d => { if (t.over) return o.key?.(d); waiting += d; line = line.then(() => { if (!waiting) return; const text = waiting; waiting = ""; return api("input", { id, text }).catch(() => {}); }); });
  term.attachCustomKeyEventHandler(e => {
    if (e.type !== "keydown") return true;
    if (e.ctrlKey && !e.shiftKey && !e.altKey && e.code === "KeyC" && term.hasSelection()) { navigator.clipboard.writeText(term.getSelection()); term.clearSelection(); return false; }
    if (e.ctrlKey && e.code === "KeyV") return false;
    if (e.ctrlKey && e.code === "KeyF") { e.preventDefault(); search(); return false; }
    return true;
  });
  box.addEventListener("contextmenu", e => { e.preventDefault(); menu([["Copy", () => navigator.clipboard.writeText(term.getSelection()), { icon: "copy", off: !term.hasSelection() }], ["Paste", async () => term.paste(await navigator.clipboard.readText()), { icon: "clippy", off: t.over }], ["Select everything", () => term.selectAll()], "-", ["Find…", search, { icon: "search", key: "Ctrl+F" }], ["Empty", () => term.clear(), { icon: "clear-all" }], ...(o.menu?.() || [])], e); });
  // `zoo.xoco:12` in the output can be clicked.
  term.registerLinkProvider({ provideLinks(y, done) {
    const l = term.buffer.active.getLine(y - 1)?.translateToString(true) || "", out = [];
    for (const m of l.matchAll(/((?:[A-Za-z]:)?[\w\-. \\/]*?[\w-]+\.xoco):(\d+)(?::(\d+))?/g)) {
      const p = here(m[1].trim()); if (!p) continue; const from = m.index + m[0].length - m[0].trimStart().length + 1;
      out.push({ text: m[0], range: { start: { x: from, y }, end: { x: m.index + m[0].length, y } }, activate: () => ed.open(p, { line: +m[2], col: +(m[3] || 1) }).catch(fail) });
    }
    done(out);
  } });
  function search() {
    if (box.querySelector(".termfind")) return box.querySelector("input").focus();
    let at = null; const i = el("input", { type: "text", placeholder: "Find" });
    const go = up => {
      const q = i.value.toLowerCase(), b = term.buffer.active; if (!q) return;
      for (let n = 1; n <= b.length; n++) { const y = (((at ?? b.length) + (up ? -n : n)) % b.length + b.length) % b.length, x = (b.getLine(y)?.translateToString() || "").toLowerCase().indexOf(q); if (x >= 0) { at = y; term.select(x, y, q.length); term.scrollToLine(Math.max(0, y - 3)); return; } }
    };
    const bar = el(".termfind", {}, i, ib("arrow-up", "Before", () => go(true)), ib("arrow-down", "After", () => go(false)), ib("close", "Close", () => { bar.remove(); term.focus(); }));
    i.onkeydown = e => { e.stopPropagation(); if (e.key === "Enter") go(!e.shiftKey); if (e.key === "Escape") { bar.remove(); term.focus(); } }; box.append(bar); i.focus();
  }
  t.write = s => term.write(s); t.focus = () => { t.size(); term.focus(); }; t.end = () => { watch.disconnect(); term.dispose(); };
  return t;
}
const size = { cols: 110, rows: 14 };
const here = p => { const q = p.replace(/\\/g, "/"), r = (S.project?.path || "").replace(/\\/g, "/"); const rel = q.toLowerCase().startsWith(r.toLowerCase() + "/") ? q.slice(r.length + 1) : q; return files().find(f => f.toLowerCase() === rel.toLowerCase()) || files().find(f => f.endsWith("/" + rel) || base(f) === rel); };
on("setting", id => { if (["theme", "colors", "font", "fontSize", "*"].includes(id)) for (const t of [...runs, ...shells]) { t.term.options.theme = termTheme(); t.term.options.fontSize = Math.max(8, get("fontSize") - 1); t.term.options.fontFamily = `"${get("font")}", Consolas, monospace`; t.size(); } });

// ---- programs ----
export const runs = [], shells = [];
let shown = null, box, bar, acts;
export const byId = id => runs.find(r => r.id === id) || shells.find(r => r.id === id);
export const busy = () => runs.filter(r => !r.over && r.path);
let building = null;

export async function run(c, o = {}) {
  if (!c) return toast("There is no Xoco file to run yet.");
  if (c.kind === "tests") return tests({ paths: c.path ? [c.path] : [] });
  if (building) return;
  if (get("stopBefore")) for (const r of busy()) if (r.config?.path === c.path) await stop(r);
  if (get("saveBeforeRun")) await ed.saveAll();
  building = c; setStatus("busy", `Building ${c.name}…`, "", null, "loading~spin"); drawRun();
  let r; const { points, errors } = o.debug ? await import("./debug.js").then(d => ({ points: d.points(), errors: d.errors() })) : {};
  try { pending = { config: c, debug: o.debug }; r = await api("run", { path: c.path, name: c.name, args: words(c.args), env: envOf(c.env), dir: c.dir || "", quick: !!c.quick, debug: !!o.debug, points, errors, test: o.test, ...size }); }
  finally { building = null; pending = null; setStatus("busy", null); drawRun(); }
  if (r.mistakes || r.failed) return broken(c, r);
  return r.id;
}
let pending = null;
/** The program did not build: show why, in the same place as its output. */
function broken(c, r) {
  const old = runs.find(x => x.over && x.config?.path === c.path); if (old) drop(old, true);
  const t = terminal(0); Object.assign(t, { over: true, name: c.name, config: c, bad: true }); t.write((r.mistakes ? r.mistakes.join("\r\n") : r.failed).replace(/\r?\n/g, "\r\n") + "\r\n");
  t.write("\x1b[?25l"); runs.push(t); shown = t; toggle("run", true); draw();
}
on("started", e => {
  const c = pending?.config || { path: e.path, name: e.name }, list = e.shell ? shells : runs;
  if (!e.shell) for (const old of runs.filter(x => x.over && x.config?.path === c.path)) drop(old, true);
  const t = terminal(e.id, { key: d => { if (d === "\r" && !e.shell) run(t.config, { debug: t.debug }); }, menu: () => e.shell ? [] : ["-", ["Run again", () => run(t.config), { icon: "debug-restart" }]] });
  Object.assign(t, { name: e.shell ? "Terminal " + (shells.length + 1) : c.name, path: e.path, config: c, from: Date.now(), debug: e.debug, shell: e.shell }); list.push(t);
  if (e.shell) { shellShown = t; toggle("terminal", true); drawShells(); setTimeout(t.focus, 60); }
  else if (e.debug) emit("debugging", t); else { shown = t; toggle("run", true); draw(); setTimeout(t.focus, 60); }
  drawRun();
});
on("out", e => byId(e.id)?.write(e.text));
on("exit", e => {
  const t = byId(e.id); if (!t) return; t.over = true; t.code = e.code;
  if (t.shell) { shells.splice(shells.indexOf(t), 1); if (shellShown === t) shellShown = shells.at(-1); t.end(); drawShells(); if (!shells.length && isShown("terminal")) toggle("terminal"); return; }
  const s = ((Date.now() - t.from) / 1000).toFixed(1);
  t.term.write(`\r\n\x1b[90m${t.stopped ? "Stopped" : e.code === 0 ? "Finished" : `Ended with code ${e.code}`} after ${s} s. Press Enter to run it again.\x1b[0m\x1b[?25l`);
  emit("ended", t); draw(); drawRun();
});
export async function stop(t = busy().at(-1)) { if (!t || t.over) return; t.stopped = true; await api("kill", { id: t.id }).catch(() => {}); for (let i = 0; i < 40 && !t.over; i++) await new Promise(r => setTimeout(r, 25)); }
function drop(t, quiet) { runs.splice(runs.indexOf(t), 1); if (shown === t) shown = runs.at(-1); t.end(); if (!quiet) draw(); }

const tabs = (list, on, choose, close) => list.map(t => el("button" + (t === on ? ".on" : ""), { onclick: () => choose(t), onmouseup: e => e.button === 1 && close(t) }, icon(t.shell ? "terminal" : t.bad ? "error" : t.over ? t.code ? "error" : "pass" : "play-circle", t.bad || t.code ? "red" : t.over ? "dim" : "green"), t.name, el("span.x", { title: "Close", onclick: e => { e.stopPropagation(); close(t); } }, icon("close"))));
async function closeRun(t) { if (!t.over) { if (!await confirm("Stop it?", `${t.name} is still running.`, "Stop")) return; await stop(t); } drop(t); drawRun(); }
function draw() {
  if (!box) return; clear(bar, tabs(runs, shown, t => { shown = t; draw(); }, closeRun));
  clear(acts, ib("debug-restart", `Run again ${keyText("run.run")}`, () => shown && run(shown.config), "go"), ib("debug-stop", `Stop ${keyText("run.stop")}`, () => stop(shown), shown && !shown.over ? "stop" : ""), ib("clear-all", "Empty", () => shown?.term.clear()));
  if (shown) { if (box.firstChild !== shown.box) clear(box, shown.box); shown.size(); } else clear(box, el(".empty", {}, el("p", {}, "The output of your program comes here."), el("button.btn.main", { onclick: () => exec("run.run") }, "Run")));
}
tool("run", "Run", "play", "bottom", () => { const t = el(".tool", {}, el("header", {}, el("b", {}, "Run"), bar = el(".tabs2.grow"), acts = el(".row", { style: "gap:2px" })), box = el(".body.termhost")); draw(); return t; }, { key: { idea: "Alt+4", code: [] }, shown: () => setTimeout(() => shown?.size()), badge: () => busy().length });

// ---- the buttons at the top ----
export function drawRun() {
  const h = slot("run"), c = slot("config"); if (!h) return; const now = current(), on = busy().length > 0, x = picked();
  clear(c, el("button.pick", { title: "What to run", onclick: e => configMenu(e.currentTarget) }, now?.kind === "tests" ? icon("beaker") : icon("file-code"), el("span.clip", {}, x ? x.name : now ? "Current file" : "Nothing to run"), icon("chevron-down")));
  clear(h, building ? ib("loading~spin", "Building…", () => {}) : ib(on ? "debug-rerun" : "play", `${on ? "Run again" : "Run"} ${now?.name || ""} ${keyText("run.run")}`, () => exec("run.run"), "go"), ib("debug-alt", `Debug ${now?.name || ""} ${keyText("debug.start")}`, () => exec("debug.start"), "go"), ib("beaker", `Run all tests ${keyText("run.tests")}`, () => exec("run.tests")), ib("debug-stop", `Stop ${keyText("run.stop")}`, () => exec("run.stop"), on ? "stop" : "dim"));
  strips();
}
on("topbar", drawRun); on("active", later(drawRun, 60)); on("projectSetting", k => { if (k === "configs" || k === "config") drawRun(); });
const configMenu = at => menu([["Current file", () => setProject("config", null), { on: !picked(), icon: "file-code" }], ...configs().map(c => [c.name, () => setProject("config", c.name), { on: c === picked(), icon: c.kind === "tests" ? "beaker" : "play" }]), "-", ["Change these…", () => exec("run.configs"), { icon: "gear" }]], at);

command("run.configs", "Run settings…", () => {
  const list = structuredClone(configs()); let at = Math.max(0, list.findIndex(c => c.name === project("config")));
  const side = el(".cfglist"), page = el(".grow", { style: "min-width:0" }); const sources = files().filter(f => f.endsWith(".xoco"));
  const fresh = kind => { let n = kind === "tests" ? "All tests" : base(ed.current() || "Program").replace(".xoco", ""), k = 2; const b = n; while (list.some(c => c.name === n)) n = `${b} ${k++}`; list.push({ name: n, kind, path: kind === "tests" ? "" : ed.current()?.endsWith(".xoco") ? ed.current() : sources[0] || "", args: "", dir: "", env: "" }); at = list.length - 1; draw(); };
  const row = (t, x, help) => el(".field", {}, el("label", {}, t), el("div", {}, x, help ? el(".dim", { style: "font-size:12px;margin-top:3px" }, help) : null));
  const text = (c, k, o = {}) => el("input", { type: "text", value: c[k] || "", style: "width:100%", spellcheck: false, placeholder: o.hint || "", oninput: e => { c[k] = e.target.value; if (k === "name") drawSide(); } });
  const drawSide = () => clear(side, list.map((c, i) => el(".item" + (i === at ? ".on" : ""), { onclick: () => { at = i; draw(); } }, icon(c.kind === "tests" ? "beaker" : "play"), el("span.n", {}, c.name))), el(".row", { style: "margin-top:auto;padding:6px" }, ib("add", "Add", e => menu([["A program", () => fresh("run"), { icon: "play" }], ["Tests", () => fresh("tests"), { icon: "beaker" }]], e.currentTarget)), ib("remove", "Remove", () => { list.splice(at, 1); at = Math.max(0, at - 1); draw(); }), ib("copy", "Copy this one", () => { if (list[at]) { list.push({ ...list[at], name: list[at].name + " (copy)" }); at = list.length - 1; draw(); } })));
  const draw = () => {
    drawSide(); const c = list[at]; if (!c) return clear(page, el(".empty", {}, "Add a way to run your program: with other arguments, another folder, or only tests."));
    const s = el("select", { onchange: e => c.path = e.target.value }, c.kind === "tests" ? el("option", { value: "" }, "The whole project") : null, sources.map(f => el("option", { value: f, selected: f === c.path }, f)));
    clear(page, row("Name", text(c, "name")), row("File", s), c.kind === "tests" ? null : [row("Arguments", text(c, "args", { hint: "one \"two words\"" }), "Your program gets them in `args`."), row("Work in folder", text(c, "dir", { hint: "the project folder" }), "Files that the program opens are looked for here."), row("Variables", el("textarea", { rows: 3, style: "width:100%", placeholder: "NAME=value", spellcheck: false, value: c.env || "", oninput: e => c.env = e.target.value })), row("", el("label.row", {}, el("input", { type: "checkbox", checked: !!c.quick, onchange: e => c.quick = e.target.checked }), "Build faster, run slower"))]);
  };
  draw();
  dialog("Run settings", el(".row", { style: "width:760px;height:400px;align-items:stretch" }, side, page), [["Cancel", () => undefined], ["Save", () => { if (new Set(list.map(c => c.name)).size < list.length || list.some(c => !c.name.trim())) { toast("Every one needs its own name.", "error"); return false; } setProject("configs", list); setProject("config", list[at]?.name || null); }, "main"]]);
}, { icon: "gear", when: () => !!S.project });

// ---- commands ----
const has = () => !!S.project;
command("run.run", "Run", () => run(current()), { icon: "play", when: has, key: { idea: "Shift+F10", code: "Ctrl+F5" } });
command("run.file", "Run this file", p => run({ path: p || ed.current(), name: base(p || ed.current()), kind: "run" }), { icon: "play", when: has, key: { idea: "Ctrl+Shift+F10", code: [] } });
command("run.stop", "Stop", async () => { for (const r of busy()) await stop(r); if (testing.id) api("kill", { id: testing.id }); }, { icon: "debug-stop", when: has, key: { idea: "Ctrl+F2", code: "Shift+F5" } });
command("run.build", "Build a program to share", async () => {
  const c = current(); if (!c?.path) return toast("There is no Xoco file to build yet."); await ed.saveAll(); setStatus("busy", `Building ${base(c.path)}…`, "", null, "loading~spin");
  let r; try { r = await api("export", { path: c.path }); } finally { setStatus("busy", null); }
  if (!r.made) return broken(c, r); toast(`Made ${r.made} (${(r.size / 1e6).toFixed(1)} MB). It works on computers without Xoco too.`, "good", [["Show in folder", () => api("reveal", { path: r.made })]]);
}, { icon: "package", when: has, key: { idea: "Ctrl+F9", code: "Ctrl+Shift+B" } });

// ---- tests ----
let testing = { list: [], id: null }, tree, note, head, chosenTest = null, last = {};
export async function tests(o = {}) {
  if (testing.id) await api("kill", { id: testing.id }).catch(() => {});
  if (get("saveBeforeRun")) await ed.saveAll(); last = o;
  testing = { list: [], id: null, from: Date.now(), only: o.only }; chosenTest = null; toggle("tests", true); drawTests();
  try { testing.id = (await api("tests", { paths: o.paths, only: o.only })).id; } catch (e) { testing.said = e.message; } drawTests();
}
on("tests", e => {
  if (testing.id && e.id !== testing.id) return; testing.id ??= e.id; const l = testing.list;
  if (e.begin) for (const p of e.begin) l.push({ path: p, tests: [], state: "wait" });
  const f = l.find(x => x.path === (e.file || e.broken));
  if (e.file && f && f.state === "wait") f.state = "build";
  if (e.broken) { f.state = "bad"; f.why = e.why.mistakes ? e.why.mistakes.join("\n") : e.why.failed; chosenTest ??= f; }
  if (e.start) { f.state = "run"; f.tests.push({ name: e.start, line: +String(e.at).split(":").pop(), path: f.path, state: "run" }); }
  if (e.done != null) { const t = f.tests.findLast(x => x.name === e.done); if (t) { t.state = e.ok ? "good" : "bad"; t.ms = parseFloat(e.ms); t.msg = e.msg; t.at = e.at; t.out = e.out; if (!e.ok) chosenTest ??= t; } }
  if (e.end) { testing.id = null; testing.took = Date.now() - testing.from; for (const x of l) if (x.state !== "bad") x.state = x.tests.some(t => t.state === "bad") ? "bad" : "good"; const all = l.flatMap(x => x.tests), bad = all.filter(t => t.state === "bad").length + l.filter(x => x.why).length; if (!isShown("tests")) toast(bad ? `${plural(bad, "test")} failed.` : `All ${plural(all.length, "test")} passed.`, bad ? "error" : "good"); emit("tested", all); }
  drawTests();
});
const mark = s => ({ wait: icon("circle-outline", "dim"), build: icon("loading~spin"), run: icon("loading~spin"), good: icon("pass", "green"), bad: icon("error", "red") })[s];
const drawTests = later(() => {
  if (!tree) return; const all = testing.list.flatMap(f => f.tests), good = all.filter(t => t.state === "good").length, bad = all.filter(t => t.state === "bad").length;
  clear(head, testing.id ? [icon("loading~spin"), " Testing…"] : all.length ? [el("b", { class: bad ? "red" : "green" }, bad ? `${bad} failed` : "All passed"), el("span.dim", {}, `, ${good} of ${all.length} passed${testing.took ? " in " + (testing.took / 1000).toFixed(1) + " s" : ""}`)] : null, el(".bar", {}, el("i", { style: `width:${all.length ? good / all.length * 100 : 0}%` }), el("i.bad", { style: `width:${all.length ? bad / all.length * 100 : 0}%` })));
  const row = (x, name, pad) => el(".item" + (x === chosenTest ? ".on" : ""), { style: `padding-left:${pad}px`, onclick: () => { chosenTest = x; drawTests(); }, ondblclick: () => ed.open(x.at?.path || x.path, { line: x.at?.line || x.line || 1 }).catch(fail) }, mark(x.state), el("span.n", {}, name), x.ms != null ? el("span.dim", {}, `${x.ms} ms`) : null);
  clear(tree, testing.said ? el(".empty", {}, testing.said) : testing.list.length ? testing.list.map(f => [row(f, f.path, 8), f.tests.map(t => row(t, t.name, 28))]) : el(".empty", {}, el("p", {}, "Tests check your code for you."), el("pre.md", { style: "text-align:left;display:inline-block" }, 'test "adding works" {\n    assert(1 + 1 == 2)\n}'), el("p", {}, el("button.btn.main", { onclick: () => exec("run.tests") }, "Run all tests"))));
  const t = chosenTest; clear(note, t ? [t.why ? el("pre.sel.red", {}, t.why) : null, t.msg ? el(".sel.red", { style: "font-weight:600;margin-bottom:6px" }, t.msg) : null, t.at?.path && t.msg ? el("a", { onclick: () => ed.open(t.at.path, { line: t.at.line }) }, `${t.at.path}, line ${t.at.line}`) : null, t.out ? el("pre.sel", {}, t.out) : null, !t.msg && !t.out && !t.why ? el(".dim", {}, t.state === "good" ? "Passed, and printed nothing." : "") : null] : null);
}, 40);
tool("tests", "Tests", "beaker", "bottom", () => { const t = el(".tool", {}, el("header", {}, el("b", {}, "Tests"), ib("run-all", "Run them again", () => tests(last), "go"), ib("debug-rerun", "Run only the failed files again", () => { const p = testing.list.filter(f => f.state === "bad").map(f => f.path); if (p.length) tests({ paths: p }); }), ib("debug-stop", "Stop", () => testing.id && api("kill", { id: testing.id })), head = el(".row.grow", { style: "gap:4px;padding-left:8px" })), el(".body.row", { style: "gap:0;align-items:stretch" }, tree = el(".half"), note = el(".half.mono", { style: "border-left:1px solid var(--line);padding:8px 12px" }))); drawTests(); return t; }, { badge: () => testing.list.flatMap(f => f.tests).filter(t => t.state === "bad").length });
command("run.tests", "Run all tests", () => tests(), { icon: "beaker", when: has, key: { idea: "Ctrl+Shift+F11", code: [] } });
command("run.test", "Run the test here", (path, name) => {
  path ||= ed.current(); if (!name) { const m = ed.model(), at = ed.editor().getPosition().lineNumber; for (let i = at; i > 0 && !name; i--) name = m.getLineContent(i).match(/^test\s+"((?:[^"\\]|\\.)*)"/)?.[1]; if (!name) return toast("The cursor is not in a test."); }
  return tests({ paths: [path], only: name });
}, { icon: "beaker", when: () => !!ed.current()?.endsWith(".xoco") });

// ---- the terminal ----
let shellShown = null, shellBox, shellBar;
const newShell = dir => api("shell", { shell: get("shell"), dir, ...size }).catch(fail);
function drawShells() { if (!shellBox) return; clear(shellBar, tabs(shells, shellShown, t => { shellShown = t; drawShells(); t.focus(); }, t => api("kill", { id: t.id })), ib("add", "New terminal", () => newShell())); if (shellShown) { if (shellBox.firstChild !== shellShown.box) clear(shellBox, shellShown.box); shellShown.size(); } else clear(shellBox); strips(); }
tool("terminal", "Terminal", "terminal", "bottom", () => { const t = el(".tool", {}, el("header", {}, el("b", {}, "Terminal"), shellBar = el(".tabs2.grow")), shellBox = el(".body.termhost")); drawShells(); return t; }, { key: { idea: "Alt+F12", code: "Ctrl+`" }, shown: () => { if (!shells.length) newShell(); else setTimeout(() => shellShown?.focus()); } });
command("run.terminalHere", "Open a terminal in this folder", p => newShell(p), { icon: "terminal", when: has });
on("leaving", () => { for (const r of busy()) api("kill", { id: r.id }).catch(() => {}); });
on("project", () => { box = null; for (const l of [runs, shells]) { l.forEach(t => t.end()); l.length = 0; } shown = shellShown = null; testing = { list: [], id: null }; drawRun(); });

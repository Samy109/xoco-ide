// Plugins: a folder with plugin.json and a script. The script gets `xoco`, and everything it adds goes away with it.
import * as core from "./core.js";
import { S, api, get, set, el, icon, on, emit, command, commands, toast, fail, ask, confirm, exec } from "./core.js";
import { tool, untool, toggle, setStatus, isShown, strips } from "./frame.js";
import { themes, applyTheme } from "./themes.js";
import { templates } from "./lang.js";
import { files } from "./tree.js";
import * as ed from "./editor.js";

const running = new Map(); export const troubles = {}; export const checks = [], suggestions = [];
export const isOn = id => get("plugins")?.[id] !== false;

/** What a plugin can do. `undo` collects how to take it all back. */
function kit(id, undo) {
  const safe = f => async (...a) => { try { return await f(...a); } catch (e) { troubles[id] = e.message; console.error(id, e); toast(`The plugin ${id} had a problem: ${e.message}`, "error"); } };
  const range = r => r && new monaco.Range(r.line, r.col, r.endLine ?? r.line, r.endCol ?? r.col);
  return {
    id, el, icon, markdown: core.markdown,
    /** A command: it shows up in Search everywhere and on the Keymap page. */
    command(name, title, run, { key, icon: ic } = {}) { const n = `plugin.${id}.${name}`; command(n, title, safe(run), { key, icon: ic || "extensions" }); undo.push(() => commands.delete(n)); return n; },
    run: (name, ...args) => exec(commands.has(`plugin.${id}.${name}`) ? `plugin.${id}.${name}` : name, ...args),
    /** A window at the side: "left", "right" or "bottom". make(box) fills it. */
    tool(name, title, ic, side, make) {
      const n = `${id}.${name}`; let box; tool(n, title, ic, side, () => { box = el(".body", { style: "padding:10px 14px" }); safe(make)(box); return el(".tool", {}, el("header", {}, el("b", {}, title), el(".grow")), box); });
      undo.push(() => untool(n)); if (document.querySelector(".ide")) strips(); return { show: () => toggle(n, true), get visible() { return isShown(n); }, get box() { return box; } };
    },
    status(text, title, run) { const n = `plugin.${id}`; pluginSpots(n, text, title, run && safe(run)); undo.push(() => pluginSpots(n, null)); },
    theme(name, base, css, code) { const b = themes[base] || themes["Dark Chocolate"]; themes[name] = { base: b.base, css: { ...b.css, ...css }, code: { ...b.code, ...code } }; undo.push(() => delete themes[name]); if (get("theme") === name) applyTheme(); },
    template(name, body, about) { const was = templates[name]; templates[name] = [body, about || "From the plugin " + id]; undo.push(() => was ? templates[name] = was : delete templates[name]); },
    /** Adds remarks to a file: check(text, path) gives [{ line, col, endCol, message, kind }]. */
    check(f) { const x = { id, f: safe(f) }; checks.push(x); undo.push(() => { checks.splice(checks.indexOf(x), 1); look(); }); look(); },
    /** Adds suggestions: suggest(lineBeforeCursor, path) gives [{ label, insert, about }]. */
    suggest(f) { const x = { id, f: safe(f) }; suggestions.push(x); undo.push(() => suggestions.splice(suggestions.indexOf(x), 1)); },
    /** Events: "saved", "edited", "active", "cursor", "project", "tests", "exit", "setting". */
    on(type, f) { undo.push(on(type, safe(f))); },
    every(seconds, f) { const t = setInterval(safe(f), Math.max(.1, seconds) * 1000); undo.push(() => clearInterval(t)); return () => clearInterval(t); },
    editor: {
      get path() { return ed.current(); }, get text() { return ed.model()?.getValue() ?? ""; }, set text(t) { const f = ed.files.get(ed.current()); if (f) ed.replaceAll(f, t, false); },
      get selection() { const s = ed.editor()?.getSelection(); return s && { line: s.startLineNumber, col: s.startColumn, endLine: s.endLineNumber, endCol: s.endColumn, text: ed.model().getValueInRange(s) }; },
      replace(text, where) { const e = ed.editor(); if (!e) return; e.pushUndoStop(); e.executeEdits(id, [{ range: range(where) || e.getSelection(), text, forceMoveMarkers: true }]); e.pushUndoStop(); e.focus(); },
      open: (path, line, col) => ed.open(path, line ? { line, col: col || 1 } : {}),
      mark(list) { const c = ed.editor()?.createDecorationsCollection(list.map(m => ({ range: range(m), options: { inlineClassName: m.class, isWholeLine: !!m.whole, className: m.whole ? m.class : undefined, hoverMessage: m.about ? { value: m.about } : undefined, after: m.after ? { content: " " + m.after, inlineClassName: "dbg-val" } : undefined } }))); undo.push(() => c?.clear()); return { clear: () => c?.clear() }; },
    },
    project: { get name() { return S.project?.name; }, get path() { return S.project?.path; }, get files() { return files(); }, read: async path => ed.text(path) ?? (await api("read", { path })).text, write: async (path, text) => { const f = ed.files.get(path); if (f) { ed.replaceAll(f, text, false); return ed.save(path, true); } return api(files().includes(path) ? "write" : "create", { path, text }); } },
    settings: { get: (k, d) => get("pluginData")?.[id]?.[k] ?? d, set: (k, v) => set("pluginData", { ...get("pluginData"), [id]: { ...get("pluginData")?.[id], [k]: v } }), ide: get },
    ui: { toast, ask, confirm, pick: core.pick, menu: core.menu, dialog: core.dialog },
    style(css) { const s = document.adoptedStyleSheets, x = new CSSStyleSheet(); x.replaceSync(css); document.adoptedStyleSheets = [...s, x]; undo.push(() => document.adoptedStyleSheets = document.adoptedStyleSheets.filter(y => y !== x)); },
    undo: f => undo.push(f),
  };
}
const pluginSpots = (() => { const all = new Map(); return (n, text, title, run) => { text == null ? all.delete(n) : all.set(n, { text, title, run }); const l = [...all.values()]; if (l.length < 2) return setStatus("plugins", l[0]?.text ?? null, l[0]?.title, l[0]?.run); setStatus("plugins", l.map(x => x.text).join("   "), l.map(x => x.title || x.text).join("\n"), () => core.menu(l.map(x => [x.text, x.run])), null); }; })();

async function start(p) {
  if (running.has(p.id) || !isOn(p.id) || p.broken) return; const undo = []; running.set(p.id, undo); delete troubles[p.id];
  try { const m = await import(`/plugins/${p.id}/${p.main || "main.js"}?v=${Date.now()}`); const f = m.default || m.start; if (typeof f !== "function") throw new Error("main.js has to have: export default function (xoco) { … }"); await f(kit(p.id, undo)); }
  catch (e) { stop(p.id); troubles[p.id] = e.message; console.error(p.id, e); toast(`The plugin ${p.name || p.id} could not start: ${e.message}`, "error"); }
}
function stop(id) { const u = running.get(id); running.delete(id); for (const f of (u || []).reverse()) try { f(); } catch (e) { console.error(id, e); } if (!themes[get("theme")]) applyTheme(); }
const list = () => api("plugins");
export async function turn(id, yes) { const p = { ...get("plugins") }; yes ? delete p[id] : p[id] = false; set("plugins", p); if (!yes) return stop(id); const x = (await list()).find(p => p.id === id); if (x) await start(x); }
export async function reload(id) { stop(id); const x = (await list()).find(p => p.id === id); if (x) await start(x); if (!troubles[id]) toast("Loaded again.", "good"); }
export async function remove(id) { stop(id); await api("pluginRemove", { id }); }
export async function install(id) { const x = examples[id]; await api("pluginNew", { id, title: x.title, about: x.about, main: x.main }); await turn(id, true); toast(`${x.title} is on.`, "good"); }
export async function addFolder() {
  const { chooseFolder } = await import("./main.js"), path = await chooseFolder("Which folder has the plugin?"); if (!path) return;
  if (!await confirm("Trust this plugin?", "A plugin runs inside the IDE and can read and change your files. Only add plugins from people you trust.", "Add it", true)) return; try { const id = await api("pluginAdd", { path }); stop(id); await turn(id, true); return true; } catch (e) { fail(e); }
}
const blank = title => `// ${title}: a plugin for Xoco IDE. Everything that \`xoco\` can do is in the guide of the IDE, under Plugins.\nexport default function (xoco) {\n  xoco.command("hello", "${title}: say hello", () => {\n    xoco.ui.toast("Hello from ${title}!");\n  }, { key: "Ctrl+Alt+H" });\n}\n`;
export async function create() {
  const title = await ask("Name of the plugin", "My plugin", { ok: "Create" }); if (!title) return; const id = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); if (!id) return toast("Use some letters in the name.", "error");
  try { const { path } = await api("pluginNew", { id, title, main: blank(title.replace(/["\\\n]/g, "")) }); await turn(id, true); const { openProject } = await import("./main.js"); await openProject(path); await ed.open("main.js"); toast("This is your plugin. Save it, and it loads again by itself.", "good"); return true; } catch (e) { fail(e); }
}
// Saving a file of a plugin that is open as a project loads the plugin again.
on("saved", async f => { if (!S.project || !/[\\/]plugins[\\/][^\\/]+$/.test(S.project.path) || !/\.(js|json)$/.test(f.path)) return; const p = (await list()).find(p => p.at.replace(/\\/g, "/").toLowerCase() === S.project.path.replace(/\\/g, "/").toLowerCase()); if (p) { stop(p.id); await start(p); if (!troubles[p.id]) toast("The plugin was loaded again.", "good"); } });
on("ready", async () => { try { for (const p of await list()) await start(p); } catch (e) { fail(e); } });

// ---- what plugins say about files ----
const look = core.later(async (f = ed.files.get(ed.current())) => {
  if (!f || f.model.isDisposed()) return; const out = []; for (const c of checks) for (const r of await c.f(f.model.getValue(), f.path) || []) out.push({ startLineNumber: r.line, startColumn: r.col || 1, endLineNumber: r.line, endColumn: r.endCol || 9999, message: r.message, source: c.id, severity: { error: 8, warning: 4, hint: 1 }[r.kind] || 2 });
  if (!f.model.isDisposed()) monaco.editor.setModelMarkers(f.model, "plugins", out);
}, 300); on("edited", look); on("active", () => look());
monaco.languages.registerCompletionItemProvider("*", { provideCompletionItems: async (m, p) => { if (m.uri.scheme !== "xoco" || !suggestions.length) return { suggestions: [] }; const w = m.getWordUntilPosition(p), before = m.getLineContent(p.lineNumber).slice(0, p.column - 1), out = []; for (const s of suggestions) for (const x of await s.f(before, ed.pathOf(m)) || []) out.push({ label: { label: x.label, description: s.id }, insertText: x.insert || x.label, insertTextRules: 4, documentation: x.about, kind: 27, range: new monaco.Range(p.lineNumber, w.startColumn, p.lineNumber, w.endColumn) }); return { suggestions: out }; } });

/** Small plugins that come with the IDE, ready to install and to read. */
export const examples = {
  "word-count": { title: "Word count", about: "Shows the number of words in the status bar", main: `// Counts the words of the open file, or of what is selected.
export default function (xoco) {
  const count = () => {
    const some = xoco.editor.selection?.text;
    const words = (some || xoco.editor.text).match(/[\\p{L}\\p{N}_]+/gu)?.length ?? 0;
    if (xoco.editor.path) xoco.status(words + (some ? " words selected" : " words"), "From the plugin Word count");
  };
  for (const event of ["edited", "active", "selection"]) xoco.on(event, count);
  count();
}
` },
  "mint-chocolate": { title: "Mint Chocolate", about: "A cool green theme", main: `// A theme is a list of colors on top of another theme.
export default function (xoco) {
  xoco.theme("Mint Chocolate", "Dark Chocolate",
    { bg: "#14211d", panel: "#1a2a25", raised: "#22352f", line: "#2f463e", text: "#dcefe7", dim: "#8fb0a4", accent: "#5fd3a6", "accent-text": "#06231a", select: "#234a3d", hover: "#284038", input: "#101a17" },
    { kw: "5fd3a6", type: "f0c987", str: "c9e08a", fn: "7ec8ee" });
  xoco.command("use", "Use the theme Mint Chocolate", () => xoco.ui.toast("Choose Mint Chocolate in Settings, Appearance."));
}
` },
  confetti: { title: "Confetti", about: "A small party when all tests pass", main: `// Throws confetti when every test is green.
export default function (xoco) {
  xoco.style(\`
    .confetti { position: fixed; top: -12px; width: 9px; height: 14px; z-index: 400; pointer-events: none; animation: confetti 2.4s ease-in forwards; }
    @keyframes confetti { to { transform: translateY(105vh) rotate(720deg); opacity: .6; } }
    @media (prefers-reduced-motion: reduce) { .confetti { display: none; } }
  \`);
  const party = () => {
    const colors = ["#e0a064", "#6aab73", "#6aa5ee", "#b189f5", "#f2777a"];
    for (let i = 0; i < 90; i++) {
      const c = xoco.el(".confetti", { style: "left:" + Math.random() * 100 + "vw;background:" + colors[i % 5] + ";animation-delay:" + Math.random() * .8 + "s" });
      document.body.append(c);
      setTimeout(() => c.remove(), 3500);
    }
  };
  let failed = 0;
  xoco.on("tests", e => {
    if (e.begin) failed = 0;
    if (e.broken || e.ok === false) failed++;
    if (e.end && !failed) party();
  });
  xoco.command("party", "Throw confetti", party);
}
` },
  "to-do": { title: "To do list", about: "A window with things to do, kept between starts", main: `// A list in a window of its own. It shows how plugins keep data.
export default function (xoco) {
  xoco.tool("list", "To do", "tasklist", "right", box => {
    const input = xoco.el("input", { type: "text", placeholder: "What has to be done?", style: "width:100%" });
    const list = xoco.el("div", { style: "margin-top:10px" });
    const items = () => xoco.settings.get("items", []);
    const save = l => { xoco.settings.set("items", l); draw(); };
    const draw = () => list.replaceChildren(...items().map((t, i) => xoco.el("label.row", { style: "padding:4px 0" },
      xoco.el("input", { type: "checkbox", onchange: () => save(items().filter((_, n) => n !== i)) }), t)));
    input.onkeydown = e => { if (e.key === "Enter" && input.value.trim()) { save([...items(), input.value.trim()]); input.value = ""; } };
    box.append(input, list);
    draw();
  });
}
` },
};

// The settings window. Every plain setting comes from settings-list.js; the bigger pages are here.
import { S, get, set, setProject, project, api, el, icon, ib, clear, dialog, toast, fail, fits, commands, keysOf, chord, confirm, ask, exec, emit, on } from "./core.js";
import { settings, pages } from "./settings-list.js";
import { themes } from "./themes.js";
import { allTemplates, templates } from "./lang.js";
import * as plugins from "./plugins.js";
import * as run from "./run.js";
import { errors } from "./debug.js";

const all = ["Appearance", "Colors", "Keymap", "-", "Editor", "Saving", "Autocomplete", "Templates", "Hints", "Checks", "-", "Running", "Version control", "Learning", "AI assistant", "Plugins", "-", "This project"];
const icons = { Appearance: "color-mode", Colors: "symbol-color", Keymap: "keyboard", Editor: "edit", Saving: "save", Autocomplete: "lightbulb", Templates: "symbol-snippet", Hints: "comment", Checks: "checklist", Running: "play", "Version control": "git-branch", Learning: "mortar-board", "AI assistant": "sparkle", Plugins: "extensions", "This project": "folder" };
let mine = false, win = null, page = "Appearance", showAt = null;

// ---- values, for every project or only for this one ----
const own = id => S.project?.settings?.editor?.[id];
const value = id => mine ? get(id) : S.settings[id] ?? S.defaults[id];
function change(id, v) {
  if (!mine) return set(id, v);
  const e = { ...(S.project.settings.editor || {}) }; if (v === undefined) delete e[id]; else e[id] = v; setProject("editor", e); emit("setting", id);
}
const changed = id => mine ? own(id) !== undefined : S.settings[id] !== undefined;
const back = id => mine ? change(id, undefined) : set(id, S.defaults[id]);

function control(s, redraw) {
  const v = value(s.id), put = x => { change(s.id, x); redraw(); };
  if (s.type === "boolean") return el("button.switch" + (v ? ".on" : ""), { role: "switch", "aria-checked": String(!!v), "aria-label": s.title, onclick: () => put(!v) }, el("i"));
  if (s.type === "choice") { const o = typeof s.options === "function" ? s.options() : s.options, list = Array.isArray(o) ? o.map(x => [x, x]) : Object.entries(o); return el("select", { "aria-label": s.title, onchange: e => put(e.target.value) }, list.map(([k, t]) => el("option", { value: k, selected: k === v }, t))); }
  if (s.type === "number") return el("input", { type: "number", value: v, min: s.min, max: s.max, step: s.step || 1, "aria-label": s.title, style: "width:96px", onchange: e => { const n = Math.min(s.max, Math.max(s.min, parseFloat(e.target.value))); if (Number.isFinite(n)) put(n); else redraw(); } });
  const names = s.id === "ai.model" || s.id === "ai.fast" ? models : null;
  return el("input", { type: "text", value: v, spellcheck: false, "aria-label": s.title, style: "width:270px", ...(names ? { list: "models" } : {}), onchange: e => put(e.target.value.trim()) });
}
const row = (s, redraw) => el(".set" + (showAt === s.id ? ".flash" : ""), { "data-id": s.id }, el(".grow", {}, el("div", {}, s.title, changed(s.id) ? el("span.changed", { title: mine ? "Only in this project" : "You changed this" }, mine ? "this project" : "changed") : !mine && own(s.id) !== undefined ? el("span.changed", {}, "this project has its own") : null), s.help ? el(".dim", {}, s.help) : null), changed(s.id) ? ib("discard", "Back to normal", () => { back(s.id); redraw(); }) : null, control(s, redraw));
const plain = (name, redraw) => settings.filter(s => s.page === name).map(s => row(s, redraw));

// ---- colors ----
const colorNames = { kw: "Words of the language (`function`, `if`)", str: "Text", esc: "Values inside text (`$name`)", num: "Numbers", com: "Comments", type: "Classes and types", fn: "Functions", prop: "Fields and properties", con: "Constants and cases", par: "Names of values", builtin: "Types that come with Xoco", op: "Operators and brackets", mutate: "Values that can change" };
const sample = '// A dog that gets tired\nclass Dog(name: String) {\n    var energy = 10\n\n    mutate function play(minutes: Int) {\n        energy -= minutes\n        println("$name has $energy left")\n    }\n}\n\nfunction main() {\n    var rex = Dog("Rex")\n    rex.play(3)\n}';
function colors(redraw) {
  const code = (themes[get("theme")] || themes["Dark Chocolate"]).code, mineC = get("colors") || {}, show = el("pre.sample");
  monaco.editor.colorize(sample, "xoco", {}).then(h => show.innerHTML = h);
  return [el("p.dim", {}, `These colors go on top of the theme “${get("theme")}”.`), show, Object.entries(colorNames).map(([k, t]) => el(".set", {}, el(".grow", {}, ...t.split("`").map((x, i) => i % 2 ? el("code.mono", {}, x) : x)), mineC[k] ? ib("discard", "Back to the theme's color", () => { const c = { ...mineC }; delete c[k]; set("colors", c); redraw(); }) : null, el("input", { type: "color", value: mineC[k] || "#" + code[k], "aria-label": t, onchange: e => { set("colors", { ...get("colors"), [k]: e.target.value }); redraw(); } })))];
}

// ---- keys ----
const groups = { edit: "Edit", go: "Navigate", code: "Code", run: "Run", debug: "Debug", git: "Git", tool: "Tool windows", file: "Files", view: "View", search: "Search", app: "Program", help: "Help", ai: "Assistant", plugin: "Plugins" };
let keyFind = "";
function keymap(redraw) {
  const list = el("div"), find = el("input", { type: "search", placeholder: "Search actions, or type a shortcut such as Ctrl+D", value: keyFind, style: "width:100%", oninput: e => { keyFind = e.target.value; draw(); } });
  const draw = () => {
    const q = keyFind.toLowerCase(), by = {}; for (const c of commands.values()) { const k = keysOf(c.id); if (!q || c.title.toLowerCase().includes(q) || k.some(x => x.toLowerCase().includes(q))) (by[c.group] ??= []).push([c, k]); }
    clear(list, Object.entries(by).map(([g, l]) => [el("h5.head", {}, groups[g] || g), l.map(([c, k]) => el(".set.thin", {}, el(".grow", {}, c.title), k.map(x => el("kbd", {}, x)), !k.length && c.shown ? el("kbd", {}, c.shown) : null, get("keys")?.[c.id] !== undefined ? ib("discard", "Back to normal", () => { const o = { ...get("keys") }; delete o[c.id]; set("keys", o); draw(); }) : null, ib("edit", "Change the shortcut", () => press(c, draw))))]));
  }; draw();
  return [...plain("Keymap", redraw), find, list];
}
function press(c, done) {
  let got = ""; const show = el("div", { style: "font:22px var(--mono);text-align:center;padding:16px;min-height:62px" }, "…"), note = el(".dim", { style: "min-height:38px;text-align:center" }, "Press the keys together");
  const box = el(".catching", { tabIndex: 0, style: "width:400px;outline:none" }, show, note), save = l => { set("keys", { ...get("keys"), [c.id]: l }); done(); };
  const d = dialog(`Shortcut for “${c.title}”`, box, [["No shortcut", () => save([])], ["Cancel", () => undefined], ["Use it", () => {
    if (!got) return false; const o = { ...get("keys") }; for (const x of commands.values()) if (x !== c && keysOf(x.id).includes(got) && !(x.when && c.when)) o[x.id] = keysOf(x.id).filter(k => k !== got); o[c.id] = [got]; set("keys", o); done();
  }, "main"]]);
  const h = e => { if (e.key === "Escape" || e.target.tagName === "BUTTON" && /^(Enter| |Tab)$/.test(e.key)) return; e.preventDefault(); e.stopPropagation(); const k = chord(e); if (!k) return; got = /\+|^F\d/.test(k) ? k : ""; show.textContent = k; const o = [...commands.values()].filter(x => x !== c && keysOf(x.id).includes(k)); note.textContent = !/\+|^F\d/.test(k) ? "A single key would get in the way of typing." : o.length ? "Now used for: " + o.map(x => x.title).join(", ") : "This one is free."; if (!/\+|^F\d/.test(k)) got = ""; };
  addEventListener("keydown", h, true); d.result.then(() => removeEventListener("keydown", h, true)); box.focus();
}

// ---- templates ----
let tplAt = null;
function templatesPage(redraw) {
  const mineT = get("templates") || {}, list = allTemplates(); if (!tplAt || !list[tplAt]) tplAt = Object.keys(list)[0]; const [body, about] = list[tplAt], own = mineT[tplAt];
  const name = el("input", { type: "text", value: tplAt, spellcheck: false, style: "width:150px" }), what = el("input.grow", { type: "text", value: about }), text = el("textarea.mono", { rows: 11, value: body, spellcheck: false, style: "width:100%" });
  const save = () => { const n = name.value.trim(); if (!/^[\p{L}_]\w*$/u.test(n)) return toast("The name is one word.", "error"); const o = { ...get("templates") }; if (n !== tplAt) delete o[tplAt]; o[n] = [text.value, what.value.trim()]; set("templates", o); tplAt = n; redraw(); toast(`Type ${n} in the editor to use it.`, "good"); };
  return [el("p.dim", {}, "Type the name in the editor and press Tab."), el(".row", { style: "align-items:stretch;gap:14px;height:400px" }, el(".cfglist", {}, Object.entries(list).map(([k, [, a]]) => el(".item" + (k === tplAt ? ".on" : ""), { title: a, onclick: () => { tplAt = k; redraw(); } }, icon(mineT[k] ? "symbol-color" : "symbol-snippet"), el("span.n", {}, k))), el(".row", { style: "margin-top:auto;padding:6px" }, ib("add", "New template", () => { let n = "mine", i = 2; while (list[n]) n = "mine" + i++; set("templates", { ...get("templates"), [n]: ["println(\"$1\")$0", "My template"] }); tplAt = n; redraw(); }))),
    el(".col.grow", {}, el(".row", {}, name, what), text, el(".dim", {}, "$1 and ${2:name} are places that Tab goes to, in order. $0 is where the cursor ends. Write \\$ for a real dollar sign."), el(".row", {}, el("button.btn.main", { onclick: save }, "Save"), own ? el("button.btn.danger", { onclick: () => { const o = { ...get("templates") }; delete o[tplAt]; set("templates", o); redraw(); } }, templates[tplAt] ? "Back to normal" : "Delete") : null)))];
}

// ---- the assistant ----
let models = null, aiState = null;
function assistant(redraw) {
  const kind = get("ai.kind"), rows = plain("AI assistant", redraw).filter(r => kind !== "off" || r.dataset.id === "ai.kind").filter(r => kind === "ollama" || !/^ai\.(url|room)$/.test(r.dataset.id)).filter(r => kind === "anthropic" || r.dataset.id !== "ai.effort");
  const data = el("datalist", { id: "models" }, (models?.kind === kind ? models.list : []).map(m => el("option", { value: m })));
  if (kind !== "off" && models?.kind !== kind) { models = { kind, list: [] }; api("ai.models", { kind, url: get("ai.url") }).then(list => { models = { kind, list }; redraw(); }).catch(e => { models.why = e.message; redraw(); }); }
  if (kind !== "anthropic") return [rows, data, kind === "ollama" ? el("p.dim", {}, models?.why || (models?.list.length ? `Models on this computer: ${models.list.join(", ")}` : "Asking Ollama for its models…")) : el("p.dim", {}, "The assistant answers questions about your code, explains mistakes and can change files for you. The IDE works completely without it.")];
  if (!aiState) api("ai.state").then(s => { aiState = s; redraw(); }).catch(fail);
  const key = el("input", { type: "password", placeholder: aiState?.stored ? "A key is stored. Type a new one to replace it." : "sk-ant-…", autocomplete: "off", spellcheck: false, style: "flex:1" });
  const fresh = () => { aiState = null; models = null; emit("aiKey"); redraw(); };
  return [rows.slice(0, 1), el(".card", { style: "cursor:default;margin:8px 0" }, el("h4", {}, "Your key for Claude"), el("p", {}, aiState?.stored ? "Stored on this computer, locked with your own login." : aiState?.found ? "The IDE found a sign-in or a key that you already set up on this computer, and uses that." : "Make a key at platform.claude.com. What you use is billed to you by Anthropic."), el(".row", { style: "margin-top:10px" }, key, el("button.btn.main", { onclick: async () => { if (!key.value.trim()) return key.focus(); await api("ai.key", { key: key.value.trim() }).catch(fail); toast("Stored.", "good"); fresh(); } }, "Store"), aiState?.stored ? el("button.btn.danger", { onclick: async () => { await api("ai.key", { key: null }).catch(fail); fresh(); } }, "Forget it") : null, el("a", { onclick: () => emit("link", "https://platform.claude.com/settings/keys") }, "Get a key")), models?.why ? el("p.red", { style: "margin-top:8px" }, models.why) : models?.list.length ? el("p.green", { style: "margin-top:8px" }, "It works.") : null),
    rows.slice(1), data, el("p.dim", {}, "Your question, and the code that you or the assistant pick for it, go to Anthropic. The normal model is claude-opus-5-6; Anthropic keeps what is sent to it for 30 days. If a model declines a question, another Claude model may answer it.")];
}

// ---- plugins ----
function pluginsPage(redraw) {
  const list = el("div", {}, el(".empty", {}, "Looking…")), draw = async () => {
    const l = await api("plugins"); clear(list, l.length ? l.map(p => el(".set", {}, el("div.plug", {}, (p.name || p.id)[0].toUpperCase()), el(".grow", {}, el("div", {}, el("b", {}, p.name || p.id), el("span.dim", {}, "  " + (p.version || ""))), el(".dim", {}, p.broken || plugins.troubles[p.id] || p.description || "")), ib("folder-opened", "Show its folder", () => api("pluginShow", { id: p.id }).catch(fail)), ib("refresh", "Load it again", async () => { await plugins.reload(p.id); draw(); }), ib("trash", "Remove", async () => { if (await confirm("Remove this plugin?", `${p.name || p.id} goes to the recycle bin.`, "Remove", true)) { await plugins.remove(p.id).catch(fail); draw(); } }), el("button.switch" + (plugins.isOn(p.id) ? ".on" : ""), { role: "switch", "aria-label": p.name || p.id, "aria-checked": String(plugins.isOn(p.id)), onclick: async () => { await plugins.turn(p.id, !plugins.isOn(p.id)); draw(); } }, el("i")))) : el(".empty", {}, "No plugins yet. Take an example below, or write your own."));
    const free = Object.entries(plugins.examples).filter(([id]) => !l.some(p => p.id === id)); clear(more, free.length ? [el("h5.head", { style: "margin-left:0" }, "Examples to use and to learn from"), el(".cards", {}, free.map(([id, x]) => el("button.card", { onclick: async () => { await plugins.install(id).catch(fail); draw(); } }, el("h4", {}, x.title), el("p", {}, x.about), el("p", { style: "color:var(--accent);margin-top:8px" }, "Install"))))] : null);
  }, more = el("div"); draw().catch(fail);
  return [el(".row", { style: "margin-bottom:8px" }, el("button.btn", { onclick: async () => { if (await plugins.addFolder()) draw(); } }, "Add from a folder…"), el("button.btn", { onclick: async () => { if (await plugins.create()) win?.close(); } }, "Write a new one…"), el(".grow"), el("a", { onclick: () => { win?.close(); emit("doc", "ide#plugins"); } }, "How plugins work")), list, more];
}

// ---- this project ----
function projectPage(redraw) {
  if (!S.project) return [el(".empty", {}, "Open a project first.")]; const e = S.project.settings.editor || {}, l = run.configs();
  return [el(".field", {}, el("label", {}, "Name"), el("div", {}, S.project.name)), el(".field", {}, el("label", {}, "Folder"), el(".row", {}, el("span.sel.mono.clip", {}, S.project.path), ib("folder-opened", "Show it", () => api("reveal", {}).catch(fail)))),
    el(".set", {}, el(".grow", {}, el("div", {}, "Ways to run it"), el(".dim", {}, l.length ? l.map(c => c.name).join(", ") : "Only the usual one: the open file")), el("button.btn", { onclick: () => exec("run.configs") }, "Change…")),
    el(".set", {}, el(".grow", {}, el("div", {}, "Stop at errors when debugging"), el(".dim", {}, "Also at errors that the program catches by itself later")), el("button.switch" + (errors() ? ".on" : ""), { role: "switch", "aria-label": "Stop at errors", onclick: () => { setProject("stopOnErrors", !errors()); redraw(); } }, el("i"))),
    el("h5.head", { style: "margin-left:0" }, "Settings that differ here"), Object.keys(e).length ? settings.filter(s => e[s.id] !== undefined).map(s => el(".set", {}, el(".grow", {}, el("div", {}, s.title), el(".dim", {}, s.page + ": " + e[s.id])), el("button.btn", { onclick: () => { mine = true; change(s.id, undefined); mine = false; redraw(); } }, "Same as everywhere"))) : el("p.dim", {}, "None. On any page, choose “Only this project” at the top to change something just here."),
    el("p.dim", {}, "Saved in .xoco/project.json in the project's folder.")];
}

// ---- the window ----
const special = { Colors: colors, Keymap: keymap, Templates: templatesPage, "AI assistant": assistant, Plugins: pluginsPage, "This project": projectPage };
export function open(where, id) {
  if (where && all.includes(where)) page = where; showAt = id || null; if (win) { win.draw(); return; } mine = false; let q = "";
  const nav = el(".setnav"), body = el(".setbody"), top = el(".row", { style: "padding:10px 20px 0;min-height:38px" });
  const find = el("input", { type: "search", placeholder: "Search settings", style: "width:100%", oninput: e => { q = e.target.value.trim(); draw(); } });
  const draw = () => {
    const keep = body.scrollTop, at = body.dataset.page === page + q; clear(nav, find, all.map(p => p === "-" ? el("hr") : el("button" + (p === page && !q ? ".on" : ""), { onclick: () => { page = p; q = find.value = ""; showAt = null; draw(); } }, icon(icons[p]), p))); if (document.activeElement === document.body) find.focus();
    const scoped = S.project && settings.some(s => s.page === page) && !["AI assistant", "Keymap"].includes(page) || q && S.project; if (!scoped) mine = false;
    clear(top, el("h2", { style: "margin:0;font-size:17px" }, q ? `Results for “${q}”` : page), el(".grow"), scoped ? el(".tabs2", {}, [["Every project", false], ["Only this project", true]].map(([t, m]) => el("button" + (mine === m ? ".on" : ""), { onclick: () => { mine = m; draw(); } }, t))) : null);
    if (q) { const l = settings.map(s => [s, fits(s.title, q) || (s.page + " " + (s.help || "")).toLowerCase().includes(q.toLowerCase())]).filter(x => x[1] > 60 || x[1] === true).map(x => x[0]), p = all.filter(x => x !== "-" && x.toLowerCase().includes(q.toLowerCase())); clear(body, p.map(x => el(".set", {}, el("a.grow", { onclick: () => { page = x; q = find.value = ""; draw(); } }, "Page: " + x))), l.map(s => row(s, draw)), l.length || p.length ? null : el(".empty", {}, "Nothing found. Shortcuts are on the Keymap page.")); }
    else clear(body, (special[page] || (r => plain(page, r)))(draw));
    body.dataset.page = page + q; body.scrollTop = at ? keep : 0; if (showAt) { body.querySelector(".flash")?.scrollIntoView({ block: "center" }); setTimeout(() => showAt = null, 50); }
  };
  win = dialog("", el(".setwin", {}, nav, el(".col", { style: "gap:0;min-width:0;min-height:0" }, top, body)), [["Close", () => undefined, "main"]], { foot: el(".dim.grow", {}, "Changes count at once.") }); win.draw = draw; win.box.classList.add("big");
  const away = on("setting", id => { if (id === "theme" && page === "Colors") draw(); }); draw(); find.focus(); win.result.then(() => { win = null; away(); });
}
/** For “search everywhere”. */
export const find = q => q ? [...settings.map(s => [fits(s.title, q), { label: s.title, note: "Settings, " + s.page, icon: "gear", run: () => open(s.page, s.id) }]), ...all.filter(p => p !== "-").map(p => [fits(p, q), { label: p, note: "Settings", icon: icons[p], run: () => open(p) }])].filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).map(x => x[1]) : [];

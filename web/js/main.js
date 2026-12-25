// Starting up: the welcome screen, opening projects, and putting the parts together.
import { S, get, set, api, el, icon, ib, clear, on, emit, connect, command, exec, listenKeys, dialog, menu, item, fail, toast, ask, plural, markdown, keyText, commands, keysOf, project, flush } from "./core.js";
import "./settings-list.js";
import { applyTheme } from "./themes.js";
import * as ed from "./editor.js";
import * as frame from "./frame.js";
import * as tree from "./tree.js";
import "./search.js";

const root = document.getElementById("app");
frame.tool("project", "Project", "files", "left", tree.panel, { key: { idea: "Alt+1", code: "Ctrl+Shift+1" } });

async function leave() { if (S.project) { await ed.saveAll(); emit("leaving"); } await flush(); }
/** The window asks this before it closes. */
let leaving = false;
window.leaveIde = async () => {
  if (leaving) return; leaving = true;
  try {
    if (S.project && get("autosave") === "off" && [...ed.files.values()].some(ed.isDirty)) {
      const n = [...ed.files.values()].filter(ed.isDirty), yes = await dialog("Save the changes?", el("p", {}, `${n.map(f => f.path).slice(0, 8).join(", ")}${n.length > 8 ? " and more" : ""} ${n.length === 1 ? "is" : "are"} not saved.`), [["Cancel", () => "stay"], ["Do not save", () => "drop"], ["Save", () => "save", "main"]]).result;
      if (yes === "save") await ed.saveAll(); else if (yes !== "drop") return;
    } else if (S.project) await ed.saveAll();
    await flush(); await api("quit");
  } catch (e) { fail(e); } finally { leaving = false; }
};
async function show(state) {
  S.recent = state.recent; S.home = state.home; S.version = state.version; S.user = state.user;
  S.project = state.project; if (S.project) S.project.settings ??= {};
  document.title = S.project ? `${S.project.name} – Xoco IDE` : "Xoco IDE"; applyTheme();
  if (!S.project) return welcome();
  frame.build(root); tree.setTree(state.project.tree); emit("opening"); await ed.restore(); emit("project");
}
export const openProject = async path => { await leave(); await show(await api("openProject", { path })); };

// ---- welcome ----
const color = n => `hsl(${[...n].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7) % 360 >>> 0} 45% 42%)`;
function welcome(tab = "Projects") {
  const main = el("main"), nav = ["Projects", "Learn", "Customize"].map(t => el("button.nav" + (t === tab ? ".on" : ""), { onclick: () => t === "Customize" ? exec("app.settings") : welcome(t) }, icon({ Projects: "folder", Learn: "mortar-board", Customize: "gear" }[t]), t));
  clear(root, el(".welcome", {}, el("aside", {}, el(".big", {}, el("i", {}, "X"), el("div", {}, el("b", { style: "font-size:17px" }, "Xoco IDE"), el(".dim", {}, "version " + S.version))), nav), main));
  if (tab === "Learn") return import("./learn.js").then(l => clear(main, l.welcome(openProject)));
  const q = el("input", { type: "search", placeholder: "Search projects", style: "flex:1" }), list = el("div", { style: "margin-top:14px" });
  const big = (i, t, text, run) => el("button.card", { onclick: run }, icon(i), el("h4", {}, t), el("p", {}, text));
  const hello = el(".hello", {}, el("h2", {}, "Welcome to Xoco"), el("p", {}, "What would you like to do first?"), el(".cards", {},
    big("mortar-board", "Learn Xoco", "34 short lessons. You write code from the first minute.", () => welcome("Learn")),
    big("rocket", "Start a project", "A game, a program with classes, or an empty page.", () => exec("app.newProject")),
    big("folder-opened", "Open a folder", "Go on with .xoco files that you already have.", () => exec("app.openProject"))));
  const draw = () => { const r = S.recent.filter(p => p.toLowerCase().includes(q.value.toLowerCase())); clear(list, r.length ? r.map(p => { const n = p.split(/[\\/]/).filter(Boolean).pop() || p; return el(".proj", { role: "button", tabIndex: 0, onclick: () => openProject(p).catch(fail), onkeydown: e => e.key === "Enter" && openProject(p).catch(fail) }, el(".av", { style: "background:" + color(n) }, n[0].toUpperCase()), el(".grow", {}, el("div", {}, n), el(".dim.clip", {}, p)), ib("close", "Forget this project (the files stay)", async e => { e.stopPropagation(); await api("forgetProject", { path: p }); S.recent = S.recent.filter(x => x !== p); draw(); })); }) : S.recent.length ? el(".empty", {}, "No project has this name.") : hello); };
  q.oninput = draw;
  clear(main, el(".row", {}, q, el("button.btn.main", { onclick: () => exec("app.newProject") }, "New project"), el("button.btn", { onclick: () => exec("app.openProject") }, "Open"), el("button.btn", { onclick: () => exec("git.clone") }, "Get from Git")), list); draw();
}

/** Choose a folder on this computer. */
export async function chooseFolder(title, start = "", fresh) {
  const list = el("div", { style: "height:340px;overflow:auto;border:1px solid var(--line);border-radius:8px;margin-top:8px;padding:4px 0" }), field = el("input", { type: "text", style: "flex:1", spellcheck: false });
  let at = "";
  const go = async p => { const r = await api("folders", { path: p }); at = r.path; field.value = at; clear(list, r.parent != null ? el(".item", { ondblclick: () => go(r.parent), onclick: () => go(r.parent) }, icon("arrow-up"), "..") : null, r.folders.map(f => el(".item", { onclick: e => { list.querySelector(".on")?.classList.remove("on"); e.currentTarget.classList.add("on"); field.value = f.path; }, ondblclick: () => go(f.path).catch(fail) }, icon("folder"), el("span.n", {}, f.name), f.xoco ? el("span.ic-xoco", { title: "Has Xoco files" }, "X") : null))); };
  field.addEventListener("keydown", e => { if (e.key === "Enter") { e.stopPropagation(); e.preventDefault(); go(field.value).catch(fail); } });
  const d = dialog(title, el("div", { style: "width:560px" }, el(".row", {}, field, ib("home", "Your own folder", () => go(S.user).catch(fail)), ib("device-desktop", "This computer", () => go("").catch(fail))), list, el(".dim", { style: "margin-top:6px" }, "Click to choose, double-click to look inside.")), [["Cancel", () => undefined], ["Choose", () => field.value || false, "main"]]);
  await go(start || S.user).catch(() => go("")); return d.result;
}
export const templates = {
  "Program": ["A small program to start from", n => [["main.xoco", `function main() {\n    println("Hello from ${n}!")\n}\n`]]],
  "Program with classes": ["Classes in their own file, and tests", () => [["main.xoco", 'import animals\n\nfunction main() {\n    val all: List<Animal> = [Dog("Rex"), Cat("Mia")]\n    for (a in all) println(a.speak())\n}\n'], ["animals.xoco", 'abstract class Animal(name: String) {\n    abstract function sound(): String\n\n    function speak(): String = "$name says ${sound()}"\n}\n\nclass Dog(name: String) : Animal(name) {\n    override function sound(): String = "woof"\n}\n\nclass Cat(name: String) : Animal(name) {\n    override function sound(): String = "meow"\n}\n'], ["tests.xoco", 'import animals\n\ntest "a dog says woof" {\n    assert(Dog("Rex").speak() == "Rex says woof")\n}\n\ntest "a cat says meow" {\n    assert(Cat("Mia").speak() == "Mia says meow")\n}\n']]],
  "Game": ["Guess the number", () => [["main.xoco", 'function main() {\n    val secret = random(1..100)\n    var tries = 0\n    println("I am thinking of a number from 1 to 100.")\n    while (true) {\n        val guess = ask("Your guess? ").toInt()\n        if (guess == null) {\n            println("That is not a number.")\n            continue\n        }\n        tries += 1\n        if (guess == secret) break\n        println(guess < secret ? "Higher!" : "Lower!")\n    }\n    println("Yes! You got it in $tries tries.")\n}\n']]],
  "Script": ["Statements that run from top to bottom", () => [["main.xoco", 'val name = ask("What is your name? ")\nprintln("Hello, $name!")\n']]],
  "Empty": ["Only a folder", () => []],
};
command("app.newProject", "New project…", async () => {
  const name = el("input", { type: "text", value: "hello", spellcheck: false }), place = el("input", { type: "text", value: get("projectsAt") || (S.user ? S.user + "\\XocoProjects" : ""), spellcheck: false, style: "flex:1" }), git = el("input", { type: "checkbox" });
  let kind = "Program"; const cards = el(".cards"), note = el(".red", { style: "min-height:20px" });
  const draw = () => clear(cards, Object.entries(templates).map(([k, [about]]) => el("button.card" + (k === kind ? ".on" : ""), { type: "button", onclick: () => { kind = k; draw(); } }, el("h4", {}, k), el("p", {}, about)))); draw();
  const sep = () => place.value.includes("/") ? "/" : "\\";
  dialog("New project", el("div", { style: "width:680px" }, el(".field", {}, el("label", {}, "Name"), name), el(".field", {}, el("label", {}, "In folder"), el(".row", {}, place, el("button.btn", { type: "button", onclick: async () => { const f = await chooseFolder("Where should it go?"); if (f) place.value = f; } }, "Choose…"))), el(".field", {}, el("label", {}, "Start with"), cards), el(".field", {}, el("span"), el("label.row", {}, git, "Keep versions with Git")), note),
    [["Cancel", () => undefined], ["Create", async () => {
      const n = name.value.trim(); if (!n || /[<>:"|?*\\/]/.test(n)) { note.textContent = "Pick a name without special characters."; return false; }
      const path = place.value.replace(/[\\/]+$/, "") + sep() + n; let s; if (S.project) await ed.saveAll(); await flush();
      try { s = await api("newProject", { path, files: templates[kind][1](n).map(([path, text]) => ({ path, text })) }); } catch (e) { note.textContent = e.message; return false; }
      if (S.project) emit("leaving"); set("projectsAt", place.value.replace(/[\\/]+$/, "")); await show(s); if (git.checked) await exec("git.init"); if (templates[kind][1](n).length) await ed.open("main.xoco");
    }, "main"]]);
}, { icon: "new-folder" });
command("app.openProject", "Open…", async () => { const p = await chooseFolder("Open a project folder", S.project?.path || get("projectsAt")); if (p) await openProject(p); }, { icon: "folder-opened", key: { idea: [], code: "Ctrl+O" } });
command("app.closeProject", "Close project", async () => { await leave(); await show(await api("closeProject")); }, { when: () => !!S.project, icon: "close" });
command("app.settings", "Settings…", async page => (await import("./settings.js")).open(page), { key: { idea: "Ctrl+Alt+S", code: "Ctrl+," }, icon: "gear" });
on("projectMenu", at => menu([item("app.newProject"), item("app.openProject"), item("git.clone"), "-", { head: "Recent projects" }, ...S.recent.filter(p => p !== S.project.path).slice(0, 9).map(p => [p.split(/[\\/]/).pop() || p, async () => { await openProject(p); }, { icon: "folder" }]), "-", item("app.closeProject")], at));

// ---- help ----
command("help.keys", "All shortcuts", () => { const by = {}; for (const c of commands.values()) for (const k of [keysOf(c.id).join(" or ") || c.shown].filter(Boolean)) (by[c.group] ??= []).push([c.title, k]); dialog("Shortcuts", el("div", { style: "columns:3 260px;width:min(980px,86vw)" }, Object.entries(by).map(([g, l]) => el("div", { style: "break-inside:avoid;margin-bottom:14px" }, el("b", {}, { edit: "Edit", go: "Navigate", code: "Code", run: "Run", debug: "Debug", git: "Git", tool: "Tool windows", file: "Files", view: "View", search: "Search", app: "Program", help: "Help" }[g] || g), l.map(([t, k]) => el(".row", { style: "justify-content:space-between;margin:3px 0" }, el("span", {}, t), el("kbd", {}, k)))))), [["Close", () => undefined, "main"]]); }, { icon: "keyboard" });
command("help.about", "About Xoco IDE", () => dialog("Xoco IDE " + S.version, el("div", { style: "max-width:440px" }, markdown("The IDE for the Xoco language, with the Xoco compiler inside.\n\nThe text editor is **Monaco** (© Microsoft) and the terminal is **xterm.js**; both have the MIT license.\n\nYour settings are in:"), el("code.sel.mono", {}, S.home)), [["Close", () => undefined, "main"]]), { icon: "info" });
const tips = ["Press **Shift twice** to search for anything: files, classes, actions, settings.", "**Alt+Enter** on a mistake offers ways to fix it.", "Write a value and then `.if`, `.val` or `.println` to turn it into a statement.", "**Ctrl+W** selects a little more each time; **Ctrl+Shift+W** a little less.", "Click next to a line number to stop there when debugging.", "Hold **Ctrl** and click a name to see where it was made.", "The **Learn** window has lessons that check your answers.", "**Ctrl+Alt+L** tidies the whole file.", "Every save is kept: look in **Local history** if something went wrong.", "Type `main`, `fori` or `class` and press Tab.", "**Ctrl+Alt+V** gives a name to the selected value.", "Right-click a breakpoint to stop only when something is true."];
command("help.tip", "Tip of the day", () => { let i = Math.floor(Math.random() * tips.length); const body = el("div", { style: "width:400px;min-height:76px" }), off = el("input", { type: "checkbox", checked: get("tips"), onchange: e => set("tips", e.target.checked) }), draw = () => clear(body, markdown(tips[i])); draw(); dialog("Did you know?", el("div", {}, body, el("label.row.dim", {}, off, "Show tips at the start")), [["Another", () => { i = (i + 1) % tips.length; draw(); return false; }], ["Close", () => undefined, "main"]]); }, { icon: "lightbulb" });

// ---- start ----
on("link", l => { if (/^https:/.test(l)) api("openLink", { url: l }); else emit("doc", l); });
let gone; on("lost", () => { gone ??= setTimeout(() => toast("The connection to the Xoco program was lost. Your work is still here; copy it if the window does not recover.", "error"), 4000); }); on("connected", () => { clearTimeout(gone); gone = null; });
addEventListener("unhandledrejection", e => { if (e.reason?.message && !/Canceled/.test(e.reason.name + e.reason.message)) console.error(e.reason); });
self.MonacoEnvironment = { getWorkerUrl: () => "vendor/monaco/vs/assets/" + "editor.worker-Dpo8bqBT.js" };
require.config({ paths: { vs: "vendor/monaco/vs" } });
require(["vs/editor/editor.main"], async () => {
  try {
    for (const p of ["./lang.js", "./run.js", "./debug.js", "./git.js", "./learn.js", "./ai.js", "./plugins.js", "./libs.js"]) await import(p).catch(e => { if (!/Failed to fetch|404/.test(e.message)) throw e; console.warn(p, e.message); });
    connect(); listenKeys();
    let s = await api("state"); S.settings = s.settings || {};
    if (!s.project && get("reopen") && s.recent[0] && !sessionStorage.closed) s = await api("openProject", { path: s.recent[0] }).catch(() => s);
    await show(s); emit("ready"); if (S.project && get("tips") && !project("open")) exec("help.tip");
  } catch (e) { console.error(e); clear(root, el(".empty.sel", {}, "Xoco IDE could not start: " + e.message)); }
}, e => clear(root, el(".empty.sel", {}, "The editor could not be loaded: " + e.message)));

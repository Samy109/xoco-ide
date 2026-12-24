// Git and the local history: what changed, commits, branches, the log, and marks in the editor.
import { S, get, api, el, icon, ib, clear, base, dir, on, command, exec, menu, dialog, ask, confirm, toast, fail, pick, fits, item, plural, later, ago, keyText, fileIcon, emit } from "./core.js";
import { tool, toggle, slot, setStatus, strips, isShown } from "./frame.js";
import { marks as treeMarks, redraw } from "./tree.js";
import { viewer, compare, browse } from "./diff.js";
import { chooseFolder, openProject } from "./main.js";
import * as ed from "./editor.js";

export let state = { repo: false, git: true, files: [] };
const repo = () => !!S.project && state.repo, words = { A: "new", U: "new, not in Git yet", M: "changed", D: "deleted", R: "renamed", C: "both sides changed it" };
const local = p => p.replace(/^\.\//, "");

// ---- looking and doing ----
export async function look() {
  if (!S.project) return; const at = S.project; let s; try { s = await api("git.state"); } catch (e) { return console.error(e); }
  if (S.project !== at) return; s.files ??= []; const moved = s.head !== state.head || s.branch !== state.branch; state = s;
  treeMarks.git = Object.fromEntries(s.files.map(f => [f.path, f.kind])); redraw(); drawBranch(); drawCommit(); strips(); drawMarks(); if (moved) { blames.clear(); if (isShown("git")) loadLog(); }
}
const soon = later(look, 250);
on("project", () => { state = { repo: false, git: true, files: [] }; off.clear(); some.clear(); look(); }); on("saved", soon); on("files", soon); on("topbar", () => drawBranch()); addEventListener("focus", soon);
let working = null;
/** One Git action; `good` is said when it worked. */
export async function act(what, args = {}, good, busy) {
  if (working) return toast("Git is still busy with the last thing."); working = busy || "Git is working…"; setStatus("busy", working, "", null, "sync~spin"); drawCommit();
  try { await ed.saveAll(); const r = await api("git.do", { what, ...args }); if (good) toast(good, "good"); return r ?? true; }
  catch (e) { fail(friendly(e)); return null; } finally { working = null; setStatus("busy", null); await look(); emit("files", { changed: [...ed.files.keys()] }); }
}
function friendly(e) {
  const t = e.message || String(e);
  const say = [[/would be overwritten by (merge|checkout)/i, "You have changes that would get lost. Commit them or set them aside first."], [/non-fast-forward|fetch first|stale info/i, "Somebody else sent commits too. Pull first, then push again."], [/CONFLICT|could not apply|fix conflicts/i, "Both sides changed the same lines. Open the marked files in the Commit window and choose what stays."], [/not fully merged/i, "This branch has commits that are nowhere else."], [/Authentication failed|could not read Username|Permission denied \(publickey/i, "The server did not accept you. Sign in with Git once in the terminal, for example with: git push"], [/Could not resolve host|unable to access/i, "The server cannot be reached."], [/nothing to commit|no changes added/i, "There is nothing to commit."]].find(x => x[0].test(t));
  return new Error(say ? `${say[1]}\n\n${t.split("\n").filter(l => !/^hint:/.test(l)).slice(-6).join("\n")}` : t);
}

// ---- the branch in the top bar ----
function drawBranch() {
  const s = slot("branch"); if (!s) return; if (!repo()) { clear(s); setStatus("branch", null); return; }
  const name = state.branch === "(detached)" ? (state.head || "").slice(0, 7) : state.branch, n = [state.ahead ? `↑${state.ahead}` : "", state.behind ? `↓${state.behind}` : ""].filter(Boolean).join(" ");
  clear(s, el("button.pick", { title: "Branch", onclick: e => branchMenu(e.currentTarget) }, icon("git-branch"), el("span.clip", {}, name), n ? el("span.dim", {}, n) : null, icon("chevron-down")));
  setStatus("branch", name + (n ? " " + n : ""), "Branch", () => exec("git.branches"), "git-branch");
}
const branchMenu = async at => { const l = (await api("git.branches")).filter(b => b.kind === "local" && !b.current).slice(0, 8); menu([item("git.commit"), item("git.pull"), item("git.push"), item("git.fetch"), "-", item("git.branch"), item("git.branches"), ...(l.length ? ["-", { head: "Switch to" }] : []), ...l.map(b => [b.name, () => act("switch", { name: b.name }, `You are on ${b.name} now.`), { icon: "git-branch", note: b.track || "" }])], at); };
const goodName = n => /^[-\/.]|[\s~^:?*\[\\]|\.\.|@\{|\/$|\.$|\.lock$/.test(n) ? "A branch name has no spaces or special characters." : null;
const newBranch = async from => { const n = await ask("New branch", "", { note: from ? `Starts at ${from.slice(0, 40)}` : `Starts at ${state.branch}`, check: goodName, ok: "Create" }); if (n) await act("branch", { name: n, from }, `You are on the new branch ${n}.`); };
function branchActions(b, at) {
  const here = b.current, remote = b.kind === "remote";
  menu([{ head: b.name }, b.kind === "tag" ? ["Look at it", () => act("look", { name: b.name })] : ["Switch to it", () => act("switch", { name: b.name, remote }, `You are on ${remote ? b.name.replace(/^[^/]+\//, "") : b.name} now.`), { off: here, icon: "arrow-swap" }], ["New branch from it…", () => newBranch(b.name), { icon: "add" }], "-",
    [`Merge it into ${state.branch}`, () => act("merge", { name: b.name }, `Merged ${b.name}.`), { off: here, icon: "git-merge" }], [`Move ${state.branch} on top of it`, () => act("rebase", { name: b.name }, "Done."), { off: here }], ["Compare with it…", () => compareWith(b.name), { off: here, icon: "diff" }], "-",
    b.kind === "local" && ["Rename…", async () => { const n = await ask("New name", b.name, { check: goodName }); if (n && n !== b.name) await act("renameBranch", { name: b.name, to: n }); }, { icon: "edit" }],
    b.kind === "local" && ["Delete…", async () => { if (!await confirm("Delete this branch?", `${b.name}: its commits stay only if another branch has them.`, "Delete", true)) return; try { await api("git.do", { what: "deleteBranch", name: b.name }); toast(`Deleted ${b.name}.`, "good"); } catch (e) { if (/not fully merged/.test(e.message)) { if (await confirm("Really delete it?", `${b.name} has commits that are in no other branch. They would be gone.`, "Delete them", true)) await act("deleteBranch", { name: b.name, force: true }, "Deleted."); } else fail(e); } look(); }, { off: here, icon: "trash" }]], at);
}
async function compareWith(name) {
  const p = ed.current(); if (!p) return toast("Open the file that you want to compare."); const { text } = await api("git.old", { path: p, rev: name });
  compare(`${p}: ${name} and now`, text, (await ed.load(p)).model, { path: p, names: [name, "Now (you can change it here)"] });
}

// ---- the commit window ----
const off = new Set(), some = new Map(); let box, message = "", amend = false, chosen = null;
const picked = () => state.files.filter(f => !off.has(f.path) && f.kind !== "C");
function panel() {
  box = { list: el(".body", { tabIndex: 0 }), text: el("textarea", { placeholder: "What did you change, and why?", rows: 4, style: "width:100%;resize:none", value: message, oninput: e => { message = e.target.value; buttons(); }, onkeydown: e => { if (e.key === "Enter" && e.ctrlKey) { e.preventDefault(); commit(e.altKey); } } }), foot: el("div", { style: "padding:8px 12px 12px;border-top:1px solid var(--line);flex:none" }) };
  const t = el(".tool", {}, el("header", {}, el("b", {}, "Commit"), el(".grow"), ib("refresh", "Look again", look), ib("diff", "Show the differences", () => exec("git.diff")), ib("discard", "Undo the changes of the chosen files…", () => exec("git.revert")), ib("archive", "Set the changes aside…", () => exec("git.stash"))), box.list, box.foot);
  drawCommit(); return t;
}
const full = f => { const b = el("input", { type: "checkbox", checked: !off.has(f.path), title: "Put it in the commit", onclick: e => { e.stopPropagation(); e.target.checked ? off.delete(f.path) : off.add(f.path); drawCommit(); } }); b.indeterminate = some.has(f.path) && !off.has(f.path); return b; };
function drawCommit() {
  if (!box) return; const l = box.list, top = l.scrollTop;
  if (!repo()) { clear(box.foot); clear(l, el(".empty", {}, state.git ? [el("p", {}, "Git remembers every version of your project, and lets you work on it together."), el("button.btn.main", { onclick: () => exec("git.init") }, "Start using Git here")] : [el("p", {}, "Git is not installed on this computer."), el("a", { onclick: () => emit("link", "https://git-scm.com") }, "Get Git")])); return; }
  for (const p of [...some.keys()]) if (!state.files.some(f => f.path === p)) some.delete(p);
  const bad = state.files.filter(f => f.kind === "C"), rest = state.files.filter(f => f.kind !== "C");
  const row = f => el(".item." + f.kind + (chosen === f.path ? ".on" : ""), { title: `${f.path}: ${words[f.kind]}${f.from ? " from " + f.from : ""}`, onclick: () => { chosen = f.path; drawCommit(); }, ondblclick: () => f.kind === "C" ? merge(f.path) : showDiff(f), oncontextmenu: e => { e.preventDefault(); chosen = f.path; drawCommit(); fileMenu(f, e); } }, f.kind === "C" ? icon("warning", "red") : full(f), fileIcon(f.path), el("span.n", {}, base(f.path)), el("span.dim.clip.grow", {}, dir(f.path)), some.has(f.path) ? el("span.dim", {}, "some lines") : null, f.kind === "C" ? el("a", { onclick: e => { e.stopPropagation(); merge(f.path).catch(fail); } }, "Settle") : el("span.dim", {}, f.kind));
  clear(l, state.busy ? el(".note", {}, icon("info", "yellow"), el(".grow", {}, `Git is in the middle of a ${state.busy}.`, bad.length ? " Settle the files below, then go on." : " Everything is settled: go on."), el("button.btn", { onclick: () => act("abort", { busy: state.busy }, "Everything is as it was.") }, "Give up"), state.busy === "merge" ? null : el("button.btn.main", { disabled: !!bad.length, onclick: () => act("continue", { busy: state.busy }, "Done.") }, "Go on")) : null,
    bad.length ? [el("h5.head", {}, "Both sides changed these"), bad.map(row)] : null,
    rest.length ? [el("label.item.head", {}, (() => { const b = el("input", { type: "checkbox", checked: rest.every(f => !off.has(f.path)), onchange: e => { rest.forEach(f => e.target.checked ? off.delete(f.path) : off.add(f.path)); drawCommit(); } }); b.indeterminate = !b.checked && rest.some(f => !off.has(f.path)); return b; })(), plural(rest.length, "changed file")), rest.map(row)] : bad.length ? null : el(".empty", {}, "Nothing changed since the last commit."),
    state.stashes?.length ? [el("h5.head", {}, "Set aside"), state.stashes.map(s => el(".item", { title: s.text, oncontextmenu: e => { e.preventDefault(); stashMenu(s, e); }, onclick: e => stashMenu(s, e) }, icon("archive"), el("span.n", {}, s.text)))] : null);
  l.scrollTop = top; if (!box.foot.contains(box.text)) clear(box.foot, box.text, box.opts = el(".row", { style: "margin:6px 0" }), box.btns = el(".row")); buttons();
}
function buttons() {
  if (!box?.btns || !repo()) return; const n = picked().length, ok = message.trim() && (n || amend) && !working;
  if (box.text.value !== message) box.text.value = message;
  clear(box.opts, el("label.row", {}, el("input", { type: "checkbox", checked: amend, disabled: !state.born, onchange: async e => { amend = e.target.checked; if (amend && !message.trim()) message = await api("git.last").catch(() => "") || ""; buttons(); } }), "Change the last commit"), el(".grow"), get("ai.kind") !== "off" ? ib("sparkle", "Let the assistant write the message", writeMessage) : null, ib("history", "Earlier messages", async e => { const at = e.currentTarget, l = await api("git.log", { n: 15 }); menu(l.map(c => [c.title, () => { message = c.title + (c.body?.trim() ? "\n\n" + c.body.trim() : ""); buttons(); }]), at); }));
  clear(box.btns, el("button.btn.main", { disabled: !ok, style: "flex:1", title: keyText("git.commit"), onclick: () => commit(false) }, state.busy === "merge" ? "Finish the merge" : amend ? "Change the commit" : "Commit"), el("button.btn", { disabled: !ok, title: "Commit, and send it to the server", onclick: () => commit(true) }, "… and push"));
}
async function commit(push) {
  const list = picked(); if (!message.trim()) return box?.text.focus(); if (state.files.some(f => f.kind === "C")) return toast("Settle the files that both sides changed first.");
  const u = await api("git.user"); if (!u.name || !u.email) if (!await askUser(u)) return;
  if (state.busy === "merge" && some.size) { some.clear(); drawCommit(); return toast("A merge can only be committed with whole files. They are all chosen now."); }
  const parts = []; for (const f of list) if (some.has(f.path)) parts.push({ path: f.path, text: await partOf(f.path) });
  const renamed = list.filter(f => f.from).map(f => f.from), r = await act("commit", { message: message.trim() + "\n", paths: [...list.filter(f => !some.has(f.path)).map(f => f.path), ...renamed], parts, amend, merging: state.busy === "merge" }, "Committed.");
  if (!r) return; message = ""; amend = false; some.clear(); drawCommit(); if (push) await exec("git.push");
}
async function askUser(u) {
  const n = el("input", { type: "text", value: u.name }), m = el("input", { type: "text", value: u.email }), all = el("input", { type: "checkbox", checked: true });
  const ok = await dialog("Who are you?", el("div", { style: "width:420px" }, el("p.dim", {}, "Git writes this in every commit. Everyone who gets the project can see it."), el(".field", {}, el("label", {}, "Name"), n), el(".field", {}, el("label", {}, "E-mail"), m), el("label.row", {}, all, "Use it for all my projects")), [["Cancel", () => undefined], ["Save", () => n.value.trim() && m.value.trim() ? true : false, "main"]]).result;
  return ok && await act("user", { name: n.value.trim(), email: m.value.trim(), global: all.checked });
}
async function writeMessage() {
  const l = picked().slice(0, 25); if (!l.length) return toast("Choose at least one file."); let t = "";
  for (const f of l) { const a = f.kind === "A" || f.kind === "U" ? "" : (await api("git.old", { path: f.from || f.path })).text, b = f.kind === "D" ? "" : await now(f.path); t += `File ${f.path} (${words[f.kind]})\n${patch(a, b, await hunks(f.path, b))}\n`; if (t.length > 24000) break; }
  const ai = await import("./ai.js"); toast("The assistant is reading your changes…"); const r = await ai.once("Write a Git commit message for these changes. First line: at most 60 characters, says what the change does. If it needs more, add an empty line and a short text. Answer with the message only.\n\n" + t.slice(0, 24000)); if (r) { message = r.trim().replace(/^```\w*\n|\n```$/g, ""); buttons(); }
}
const now = async p => ed.text(p)?.replace(/\r\n/g, "\n") ?? (await api("read", { path: p })).text.replace(/\r\n/g, "\n");
const hunks = async (p, text) => { const r = await api("git.marks", { path: p, text }); return r.new ? [[1, text.split("\n").length, 1, 0]] : r.hunks; };
const patch = (a, b, hs) => { const x = a.split("\n"), y = b.split("\n"); return hs.map(([s, n, os, on]) => [`@@ line ${s}`, ...x.slice(os - 1, os - 1 + on).map(l => "-" + l), ...y.slice(s - 1, s - 1 + n).map(l => "+" + l)].join("\n")).join("\n"); };
function fileMenu(f, e) {
  menu([f.kind === "C" ? ["Settle it…", () => merge(f.path), { icon: "git-merge" }] : ["Show the differences", () => showDiff(f), { icon: "diff" }], f.kind === "C" && ["Keep mine", () => act("side", { paths: [f.path], theirs: false })], f.kind === "C" && ["Take theirs", () => act("side", { paths: [f.path], theirs: true })], f.kind !== "D" && ["Open it", () => ed.open(f.path), { icon: "go-to-file" }],
    f.kind === "M" && ["Commit only some of the changes…", () => choose(f.path), { icon: "list-selection" }], "-", f.kind !== "C" && ["Undo the changes…", () => undo([f]), { icon: "discard" }], f.kind === "U" && ["Never put it in Git", () => ignore(f.path), { icon: "circle-slash" }], ["Commits with this file", () => showLog({ path: f.path }), { icon: "history" }], ["Local history…", () => emit("history", f.path), { icon: "history" }]], e);
}
async function ignore(p) { const f = await api("read", { path: ".gitignore" }).catch(() => ({ text: "" })); await api("write", { path: ".gitignore", text: (f.text && !f.text.endsWith("\n") ? f.text + "\n" : f.text) + "/" + p + "\n" }); look(); }
async function undo(list) {
  if (!await confirm("Undo these changes?", list.slice(0, 12).map(f => f.path + (f.kind === "A" || f.kind === "U" ? " (goes to the recycle bin)" : "")).join("\n") + (list.length > 12 ? `\nand ${list.length - 12} more` : "") + "\n\nThe local history keeps what you had.", "Undo them", true)) return;
  await act("revert", { paths: list.flatMap(f => f.from ? [f.path, f.from] : [f.path]) }, "Undone.");
}
const stashMenu = (s, e) => menu([{ head: s.text }, ["Put it back", () => act("unstash", { id: s.id }, "It is back."), { icon: "reply" }], ["Throw it away…", async () => { if (await confirm("Throw it away?", `“${s.text}” cannot be brought back.`, "Throw away", true)) act("dropStash", { id: s.id }); }, { icon: "trash" }]], e);

/** The differences of a changed file; the right side can be edited. */
export async function showDiff(f) {
  const list = state.files.filter(x => x.kind !== "C"), at = Math.max(0, list.findIndex(x => x.path === f.path));
  browse("Changes since the last commit", list, x => [fileIcon(x.path), el("span.n", {}, base(x.path)), el("span.dim.clip", {}, dir(x.path)), el("span.grow"), el("span.dim", {}, x.kind)], async x => {
    const old = x.kind === "A" || x.kind === "U" ? "" : (await api("git.old", { path: x.from || x.path })).text; return [old, x.kind === "D" ? "" : (await ed.load(x.path)).model, x.path, x.kind === "D" ? "Deleted" : "Left: the last commit. Right: now, and you can change it."];
  }, { start: at, buttons: [["Open the file", x => { if (x.kind !== "D") ed.open(x.path); }], ["Some lines only…", x => { if (x.kind === "M") setTimeout(() => choose(x.path)); }]] });
}
// Only some of the changes in a file: the numbers of the chosen ones, and the text they were chosen in.
async function partOf(p) { const { on, text, hs, old } = some.get(p), a = old.split("\n"), b = text.split("\n"), out = []; let i = 0; hs.forEach(([s, n, os, m], k) => { out.push(...a.slice(i, os - 1)); out.push(...(on.has(k) ? b.slice(s - 1, s - 1 + n) : a.slice(os - 1, os - 1 + m))); i = os - 1 + m; }); out.push(...a.slice(i)); return out.join("\n"); }
async function choose(p) {
  const text = await now(p), r = await api("git.marks", { path: p, text }); if (r.new || !r.hunks.length) return toast("This file has no single changes to choose from."); const old = r.old, was = some.get(p), on = new Set(was?.text === text ? was.on : r.hunks.map((_, i) => i)), a = old.split("\n"), b = text.split("\n");
  const list = el("div", { style: "width:min(860px,84vw);max-height:66vh;overflow:auto" }, r.hunks.map(([s, n, os, m], k) => el("label.hunk", {}, el("input", { type: "checkbox", checked: on.has(k), onchange: e => e.target.checked ? on.add(k) : on.delete(k) }), el("div.grow", {}, el(".dim", {}, `Line ${s}`), el("pre", {}, a.slice(os - 1, os - 1 + m).map(l => el("div.minus", {}, "- " + l)), b.slice(s - 1, s - 1 + n).map(l => el("div.plus", {}, "+ " + l)))))));
  if (await dialog(`Which changes of ${base(p)}?`, list, [["Cancel", () => undefined], ["Choose", () => true, "main"]], { foot: el(".dim.grow", {}, "The others stay in the file for a later commit.") }).result) { if (on.size === r.hunks.length) { some.delete(p); off.delete(p); } else if (!on.size) { some.delete(p); off.add(p); } else { some.set(p, { on, text, hs: r.hunks, old }); off.delete(p); } drawCommit(); }
}

// ---- both sides changed the same lines ----
const conflict = m => { const l = m.getLinesContent(), out = []; let c; l.forEach((t, i) => { if (t.startsWith("<<<<<<<")) c = { a: i + 1, mine: t.slice(8) }; else if (c && t.startsWith("|||||||")) c.o = i + 1; else if (c && t.startsWith("=======")) c.m = i + 1; else if (c?.m && t.startsWith(">>>>>>>")) { out.push({ ...c, z: i + 1, theirs: t.slice(8) }); c = null; } }); return out; };
function settle(m, c, how) { const cut = (a, b) => a > b ? "" : m.getValueInRange(new monaco.Range(a, 1, b + 1, 1)), mine = cut(c.a + 1, (c.o || c.m) - 1), theirs = cut(c.m + 1, c.z - 1), t = how === "mine" ? mine : how === "theirs" ? theirs : mine + theirs; const last = c.z >= m.getLineCount(); m.pushStackElement(); m.pushEditOperations([], [{ range: last ? new monaco.Range(c.a, 1, c.z, m.getLineMaxColumn(c.z)) : new monaco.Range(c.a, 1, c.z + 1, 1), text: last ? t.replace(/\n$/, "") : t }], () => null); m.pushStackElement(); }
monaco.editor.registerCommand("xoco.settle", (_, path, a, how) => { const m = ed.files.get(path)?.model, c = m && conflict(m).find(c => c.a === a); if (c) settle(m, c, how); });
monaco.languages.registerCodeLensProvider("*", { provideCodeLenses: m => ({ lenses: m.uri.scheme !== "xoco" ? [] : conflict(m).flatMap(c => [["Keep mine", "mine"], ["Take theirs", "theirs"], ["Keep both", "both"]].map(([title, how]) => ({ range: new monaco.Range(c.a, 1, c.a, 1), command: { id: "xoco.settle", title, arguments: [ed.pathOf(m), c.a, how] } }))), dispose() {} }) });
// The two sides get a color, also in a usual editor.
const tint = new WeakMap(), paintSides = m => { if (m.isDisposed()) return; const R = (a, b, c) => a > b ? null : { range: new monaco.Range(a, 1, b, 1), options: { isWholeLine: true, className: c } }; tint.set(m, m.deltaDecorations(tint.get(m) || [], conflict(m).flatMap(c => [R(c.a, (c.o || c.m) - 1, "side-mine"), R(c.m, c.m, "side-mid"), R(c.m + 1, c.z, "side-theirs")]).filter(Boolean))); };
on("loaded", f => { if (f.model.getValue().includes("<<<<<<<")) paintSides(f.model); }); on("edited", f => { if (tint.has(f.model) || f.model.getValue().includes("<<<<<<<")) paintSides(f.model); });
async function merge(p) {
  const f = await ed.load(p), m = f.model, get1 = rev => api("git.old", { path: p, rev }).then(r => r.text).catch(() => ""), [mine, theirs] = await Promise.all([get1(":2"), get1(":3")]), l = ed.language(p), eds = [], note = el("span.dim");
  const pane = (title, model, readOnly) => { const h = el("div", { style: "flex:1;min-height:0;position:relative" }), p = el("div", { style: "flex:1;display:flex;flex-direction:column;min-width:0;border-right:1px solid var(--line)" }, el(".dim", { style: "padding:4px 10px" }, title), h); setTimeout(() => eds.push(ed.born(monaco.editor.create(h, { ...ed.options(), model, readOnly, minimap: { enabled: false }, codeLens: !readOnly, glyphMargin: false, inlayHints: { enabled: "off" }, theme: "xoco" })))); return p; }; setTimeout(() => { const c = conflict(m)[0]; if (c) eds.forEach(e => e.revealLineInCenter(c.a)); }, 80);
  const a = monaco.editor.createModel(mine, l), b = monaco.editor.createModel(theirs, l), count = () => { const n = conflict(m).length; note.textContent = n ? `${plural(n, "place")} to settle` : "Everything is settled."; }, h = m.onDidChangeContent(count); count();
  const all = how => { let c; while ((c = conflict(m)[0])) settle(m, c, how); };
  const d = dialog(`Settle ${base(p)}`, el("div", { style: "display:flex;width:89vw;height:74vh;border:1px solid var(--line);border-radius:8px;overflow:hidden" }, pane("Mine", a, true), pane("The result: choose above each marked place, or write it yourself", m, false), pane("Theirs", b, true)), [["All mine", () => { all("mine"); return false; }], ["All theirs", () => { all("theirs"); return false; }], ["Later", () => undefined], ["It is settled", async () => { if (conflict(m).length) { toast("There are still places to settle."); return false; } await ed.save(p, true); await act("resolved", { paths: [p] }); }, "main"]], { foot: el(".grow", {}, note) });
  d.result.then(() => { h.dispose(); eds.forEach(ed.retire); a.dispose(); b.dispose(); });
}

// ---- the log ----
let logs, commits = [], where = {}, at = null;
function logPanel() {
  const find = el("input", { type: "search", placeholder: "Search messages", style: "width:190px", oninput: later(() => { where.find = find.value; loadLog(); }, 250) });
  logs = { find, branch: el("button.btn", { onclick: async e => { const at = e.currentTarget, l = await api("git.branches"); menu([["All branches", () => { where = { all: true, find: where.find }; loadLog(); }, { on: where.all }], ["This branch", () => { where = { find: where.find }; loadLog(); }, { on: !where.all && !where.branch }], "-", ...l.slice(0, 40).map(b => [b.name, () => { where = { branch: b.name, find: where.find }; loadLog(); }, { on: where.branch === b.name, icon: b.kind === "tag" ? "tag" : "git-branch" }])], at); } }), list: el("div", { style: "flex:1;overflow:auto;min-width:0" }), side: el("div", { style: "width:340px;flex:none;overflow:auto;border-left:1px solid var(--line);padding:8px 12px" }) };
  const t = el(".tool", {}, el("header", {}, el("b", {}, "Git"), logs.branch, find, el(".grow"), ib("refresh", "Look again", loadLog), ib("cloud-download", "Ask the server for news", () => exec("git.fetch"))), el(".body", { style: "display:flex;overflow:hidden" }, logs.list, logs.side)); loadLog(); return t;
}
export function showLog(w) { where = w; toggle("git", true); if (logs) { logs.find.value = w.find || ""; loadLog(); } }
async function loadLog() {
  if (!logs) return; if (!repo()) return clear(logs.list, el(".empty", {}, "This project does not use Git yet.")), clear(logs.side); logs.branch.textContent = where.path ? base(where.path) : where.all ? "All branches" : where.branch || "This branch";
  try { commits = await api("git.log", { n: 400, ...where, find: where.find || "" }); } catch (e) { return fail(e); }
  const lanes = [], graph = !where.find && !where.path, colors = ["var(--accent)", "var(--blue)", "var(--green)", "var(--purple)", "var(--yellow)", "var(--red)"], H = 25, W = 13, x = i => 9 + i * W; let wide = 1; const rows = [];
  for (const c of commits) {
    const before = [...lanes]; let col = lanes.indexOf(c.hash); if (col < 0) { col = lanes.findIndex(l => !l); if (col < 0) col = lanes.length; } lanes.forEach((l, i) => { if (l === c.hash) lanes[i] = null; }); lanes[col] = null;
    const to = c.parents.map((p, k) => { let i = lanes.indexOf(p); if (i < 0) { i = k === 0 ? col : lanes.findIndex((l, j) => !l && j !== col); if (i < 0) i = lanes.length; lanes[i] = p; } return i; }); while (lanes.length && !lanes.at(-1)) lanes.pop();
    const lines = []; before.forEach((l, i) => { if (!l) return; const j = l === c.hash ? col : i; lines.push([x(i), 0, x(j), l === c.hash ? H / 2 : H, i]); }); to.forEach(i => lines.push([x(col), H / 2, x(i), H, i])); wide = Math.max(wide, before.length, lanes.length, col + 1); rows.push({ c, col, lines });
  }
  const w = graph ? 12 + Math.min(wide, 14) * W : 0;
  clear(logs.list, rows.length ? rows.map(({ c, col, lines }) => { const r = el(".item.commit", { "data-hash": c.hash, onclick: () => showCommit(c), oncontextmenu: e => { e.preventDefault(); showCommit(c); commitMenu(c, e); } }); if (graph) r.innerHTML = `<svg width="${w}" height="${H}">${lines.map(l => `<path d="M${l[0]} ${l[1]}C${l[0]} ${(l[1] + l[3]) / 2} ${l[2]} ${(l[1] + l[3]) / 2} ${l[2]} ${l[3]}" stroke="${colors[l[4] % 6]}" stroke-width="2" fill="none"/>`).join("")}<circle cx="${x(col)}" cy="${H / 2}" r="4" fill="${colors[col % 6]}"/></svg>`; r.append(...c.refs.filter(t => !/^[^>]+\/HEAD$/.test(t)).map(t => el("span.ref" + (/^tag: /.test(t) ? ".tag" : t.includes("HEAD") ? ".head" : ""), {}, t.replace("HEAD -> ", "").replace("tag: ", ""))), el("span.n.grow", {}, c.title), el("span.dim.clip", { style: "width:130px;flex:none" }, c.who), el("span.dim", { style: "width:130px;flex:none;text-align:right" }, ago(c.at))); return r; }) : el(".empty", {}, where.find ? "No commit has that in its message." : "No commits yet."));
  if (commits.length) showCommit(commits.find(c => c.hash === at) || commits[0]); else clear(logs.side);
}
async function showCommit(c) {
  at = c.hash; [...logs.list.children].forEach(r => r.classList.toggle("on", r.dataset?.hash === at)); const files = await api("git.show", { hash: c.hash }).catch(e => (fail(e), [])); if (at !== c.hash) return;
  clear(logs.side, el("b.sel", {}, c.title), c.body?.trim() ? el("p.sel", { style: "white-space:pre-wrap;margin:6px 0" }, c.body.trim()) : null, el(".dim.sel", { style: "margin:6px 0 10px" }, `${c.who}, ${new Date(c.at).toLocaleString()}`, el("br"), el("span.mono", {}, c.hash.slice(0, 10))), files.map(f => el(".item." + f.kind, { style: "margin:0 -6px", title: f.path, onclick: () => showOld(c, files, f) }, fileIcon(f.path), el("span.n", {}, base(f.path)), el("span.dim.clip.grow", {}, dir(f.path)), el("span.dim", {}, f.kind))));
}
const showOld = (c, files, f) => browse(c.title, files, x => [fileIcon(x.path), el("span.n", {}, base(x.path)), el("span.grow"), el("span.dim", {}, x.kind)], async x => { const get1 = (path, rev) => api("git.old", { path, rev }).then(r => r.text).catch(() => ""); return [x.kind === "A" || !c.parents[0] ? "" : await get1(x.from || x.path, c.parents[0]), x.kind === "D" ? "" : await get1(x.path, c.hash), x.path, x.path]; }, { start: files.indexOf(f), buttons: [["Open what it is now", x => { ed.open(x.path).catch(() => toast("That file is not there any more.")); }], ["Bring back this version", async x => { if (x.kind === "D") return; const { text } = await api("git.old", { path: x.path, rev: c.hash }); await putBack(x.path, text); }]] });
const commitMenu = (c, e) => menu([{ head: c.hash.slice(0, 10) + " " + c.title.slice(0, 40) }, ["New branch here…", () => newBranch(c.hash), { icon: "git-branch" }], ["New tag here…", async () => { const n = await ask("Tag", "", { hint: "v1.0", check: goodName }); if (n) act("tag", { name: n, at: c.hash }, `Tagged ${n}.`); }, { icon: "tag" }], ["Look at this version", () => act("look", { name: c.hash }, "You see the project as it was. Switch to a branch to go back."), { icon: "eye" }], "-", ["Copy it to this branch", () => act("pick", { name: c.hash }, "Copied."), { icon: "git-commit" }], ["Undo it with a new commit", () => act("undoCommit", { name: c.hash }, "Undone."), { icon: "discard" }], ["Go back to here, and keep the changes…", async () => { if (await confirm("Go back to here?", "The commits after this one leave the branch. What they changed stays in your files, ready for a new commit.", "Go back", true)) act("reset", { name: c.hash }, "Done."); }, { icon: "history" }], "-", ["Copy its number", () => navigator.clipboard.writeText(c.hash), { icon: "copy" }]], e);

// ---- marks beside changed lines ----
const seen = new WeakMap();
async function drawMarks(f = ed.files.get(ed.current())) {
  if (!f || f.model.isDisposed()) return; const old = seen.get(f); let r = null;
  if (repo() && get("gitMarks") && f.model.getLineCount() < 20000) r = await api("git.marks", { path: f.path, text: f.model.getValue().replace(/\r\n/g, "\n") }).catch(() => null);
  if (f.model.isDisposed()) return; const hs = r?.hunks || [], n = f.model.getLineCount();
  const ids = f.model.deltaDecorations(seen.get(f)?.ids || [], hs.map(([s, c, , o]) => { const a = Math.min(Math.max(1, c ? s : s - 1), n), kind = !c ? "D" : o ? "M" : "A"; return { range: new monaco.Range(a, 1, c ? Math.min(s + c - 1, n) : a, 1), options: { isWholeLine: true, linesDecorationsClassName: "git" + kind, overviewRuler: { color: { A: "#6aab7399", M: "#6aa5ee99", D: "#f2777a99" }[kind], position: 1 } } }; })); seen.set(f, { ids, hs, old: r?.old || "" });
}
const marksSoon = later(f => drawMarks(f), 350); on("edited", marksSoon); on("active", () => { drawMarks(); showBlame(); }); on("setting", id => { if (id === "gitMarks" || id === "*") drawMarks(); if (id === "gitBlame") showBlame(); if (id === "ai.kind") buttons(); });
const put = (m, [s, c, os, o], old) => { const l = old.split("\n").slice(os - 1, os - 1 + o), n = m.getLineCount(), end = s + c - 1; m.pushStackElement(); m.pushEditOperations([], [c ? end < n ? { range: new monaco.Range(s, 1, end + 1, 1), text: l.map(x => x + "\n").join("") } : { range: new monaco.Range(l.length || s === 1 ? s : s - 1, l.length || s === 1 ? 1 : m.getLineMaxColumn(s - 1), end, m.getLineMaxColumn(end)), text: l.join("\n") } : s > n ? { range: new monaco.Range(n, m.getLineMaxColumn(n), n, m.getLineMaxColumn(n)), text: "\n" + l.join("\n") } : { range: new monaco.Range(s, 1, s, 1), text: l.map(x => x + "\n").join("") }], () => null); m.pushStackElement(); };
on("editor", g => g.ed.onMouseDown(e => {
  if (e.target.type !== monaco.editor.MouseTargetType.GUTTER_LINE_DECORATIONS || !/git[AMD]/.test(e.target.element?.className || "")) return; const f = ed.files.get(g.at), x = seen.get(f), l = e.target.position.lineNumber, h = x?.hs.find(([s, c]) => c ? l >= s && l < s + c : l === Math.max(1, s - 1)); if (!h) return;
  const was = x.old.split("\n").slice(h[2] - 1, h[2] - 1 + h[3]).join("\n");
  menu([{ head: h[3] ? h[1] ? "Before:" : "Was here:" : "New lines" }, ...(was ? was.split("\n").slice(0, 8).map(t => [t.slice(0, 80) || " ", () => navigator.clipboard.writeText(was), { icon: "dash" }]) : []), "-", ["Undo this change", () => put(f.model, h, x.old), { icon: "discard" }], was && ["Copy the old text", () => navigator.clipboard.writeText(was), { icon: "copy" }], ["Show all differences", () => exec("git.diff"), { icon: "diff" }]], e.event.browserEvent);
}));
const hop = d => () => { const f = ed.files.get(ed.current()), l = ed.editor().getPosition().lineNumber, hs = (seen.get(f)?.hs || []).map(h => h[0]), n = d > 0 ? hs.find(s => s > l) ?? hs[0] : hs.findLast(s => s < l) ?? hs.at(-1); if (n) { ed.editor().setPosition({ lineNumber: Math.min(n, f.model.getLineCount()), column: 1 }); ed.editor().revealLineInCenterIfOutsideViewport(n); } else toast("Nothing changed in this file."); };

// ---- who wrote this line ----
const blames = new Map(); let blameIds = null, noteBy = null;
async function blameOf(p) { if (blames.has(p)) return blames.get(p); const r = api("git.blame", { path: p }).catch(() => []); blames.set(p, r); return r; }
on("edited", f => blames.delete(f.path));
const showBlame = later(async () => {
  const e = ed.editor(), p = ed.current(); noteBy?.clear(); if (!get("gitBlame") || !repo() || !p) return setStatus("blame", null); const l = e.getPosition()?.lineNumber, b = (await blameOf(p))[l - 1]; if (ed.current() !== p || e.getPosition()?.lineNumber !== l) return;
  if (!b) return setStatus("blame", null); const mine = /^0+$/.test(b.hash), t = mine ? "Not committed yet" : `${b.who}, ${ago(b.at)}: ${b.title}`; setStatus("blame", mine ? t : `${b.who}, ${ago(b.at)}`, t, () => mine || showLog({ path: p }), "git-commit");
  noteBy = e.createDecorationsCollection([{ range: new monaco.Range(l, 9999, l, 9999), options: { after: { content: "      " + t.slice(0, 90), inlineClassName: "dbg-val" }, showIfCollapsed: true } }]);
}, 250); on("cursor", showBlame);
async function annotate() {
  const e = ed.editor(), p = ed.current(); if (blameIds) { blameIds.clear(); blameIds = null; return; } const b = await blameOf(p); if (!b.length) return toast("Git does not know this file yet."); let last;
  blameIds = e.createDecorationsCollection(b.slice(0, e.getModel().getLineCount()).map((c, i) => { const same = c.hash === last; last = c.hash; const t = same ? "" : /^0+$/.test(c.hash) ? "not committed" : `${new Date(c.at).toLocaleDateString([], { year: "2-digit", month: "2-digit", day: "2-digit" })} ${c.who}`; return { range: new monaco.Range(i + 1, 1, i + 1, 1), options: { before: { content: t.slice(0, 24).padEnd(26, "\u00a0"), inlineClassName: "blame" }, showIfCollapsed: true, hoverMessage: { value: c.title || "" } } }; }));
}
on("active", () => { blameIds?.clear(); blameIds = null; }); on("edited", () => { blameIds?.clear(); blameIds = null; });

// ---- the local history ----
async function putBack(p, text) { try { const f = await ed.load(p); ed.replaceAll(f, text, false); await ed.save(p, true); } catch { await api("create", { path: p, text }); } toast(`${base(p)} is as it was then.`, "good"); await ed.open(p); }
const why = w => !w || w === "save" || w === "saved" ? "Saved" : w.startsWith("label ") ? "★ " + w.slice(6) : w[0].toUpperCase() + w.slice(1);
export async function history(p) {
  const l = await api("history", { path: p }); if (!l.length) return toast("There is no older version of this file yet. Every save makes one."); const m = (await ed.load(p).catch(() => null))?.model;
  browse(`Local history of ${base(p)}`, l, x => [icon("history"), el("div", { style: "padding:3px 0" }, el("div", {}, ago(x.at)), el(".dim", {}, why(x.why)))], async x => [(await api("historyText", { path: p, id: x.id })).text.replace(/\r\n/g, "\n"), m || "", p, `${new Date(x.at).toLocaleString()} on the left, now on the right`], { buttons: [["Name this moment…", async () => { const n = await ask("Name for the file as it is now", ""); if (n) { await api("historyLabel", { path: p, label: n }); toast("Named.", "good"); } }], ["Bring back this version", async x => { const { text } = await api("historyText", { path: p, id: x.id }); await putBack(p, text); }]] });
}
on("history", p => history(p).catch(fail));

// ---- commands ----
tool("commit", "Commit", "git-commit", "left", panel, { key: { idea: "Alt+0", code: "Ctrl+Shift+G" }, badge: () => repo() ? state.files.length : 0, shown: () => { drawCommit(); look(); } });
tool("git", "Git", "git-branch", "bottom", logPanel, { key: { idea: "Alt+9", code: [] }, shown: () => loadLog() });
on("project", () => { at = null; where = {}; message = ""; amend = false; });
const G = (id, title, run, key, ic, when = repo) => command("git." + id, title, run, { key, icon: ic, when });
G("commit", "Commit…", () => { toggle("commit", true); box?.text.focus(); }, { idea: "Ctrl+K", code: [] }, "git-commit", () => !!S.project);
G("push", "Push", async () => {
  if (!state.remotes?.length) { const u = await ask("Where is the server?", "", { hint: "https://github.com/you/project.git", note: "The address of an empty repository, for example on GitHub", ok: "Add" }); if (!u || !await act("remote", { url: u })) return; }
  if (state.upstream && !state.ahead) return toast("The server already has everything."); if (get("confirmPush")) { const l = (await api("git.log", { n: state.upstream ? state.ahead : 20 })).slice(0, 20); if (!await confirm(`Send ${state.upstream ? plural(state.ahead, "commit") : "the branch " + state.branch} to the server?`, l.map(c => "• " + c.title).join("\n"), "Push")) return; }
  await act("push", {}, "The server has your commits.", "Sending commits…");
}, { idea: "Ctrl+Shift+K", code: [] }, "repo-push");
G("pull", "Pull", () => act("pull", {}, "You have the newest version.", "Getting commits…"), { idea: "Ctrl+T", code: [] }, "repo-pull"); G("fetch", "Ask the server for news", () => act("fetch", {}, "Up to date.", "Asking the server…"), null, "cloud-download");
G("branch", "New branch…", () => newBranch(), null, "add");
G("branches", "Branches…", () => pick({ hint: "Which branch?", find: async t => (await api("git.branches")).filter(b => fits(b.name, t)).map(b => ({ label: (b.current ? "● " : "") + b.name, note: [{ remote: "on the server", tag: "tag" }[b.kind], b.track, b.title].filter(Boolean).join("  "), icon: b.kind === "tag" ? "tag" : b.kind === "remote" ? "cloud" : "git-branch", run: () => branchActions(b, { x: innerWidth / 2 - 130, y: innerHeight * .2 }) })) }), { idea: "Ctrl+Shift+`", code: [] }, "git-branch");
G("log", "Show the commits", () => showLog({}), null, "history"); G("fileLog", "Commits with this file", () => showLog({ path: ed.current() }), null, "history", () => repo() && !!ed.current());
G("diff", "Show the differences", () => { const f = state.files.find(f => f.path === (isShown("commit") && chosen || ed.current())) || state.files.find(f => f.kind !== "C"); return f ? showDiff(f) : toast("Nothing changed since the last commit."); }, { idea: "Ctrl+Alt+D", code: [] }, "diff");
G("revert", "Undo changes…", () => { const f = state.files.find(f => f.path === (isShown("commit") && chosen || ed.current())); return f && f.kind !== "C" ? undo([f]) : toast("This file did not change since the last commit."); }, { idea: "Ctrl+Alt+Z", code: [] }, "discard");
G("stash", "Set all changes aside…", async () => { if (!state.files.length) return toast("There are no changes."); const n = await ask("Set the changes aside", "", { hint: "what they are", note: "Your files go back to the last commit. You can bring the changes back later." }); if (n) await act("stash", { message: n }, "Set aside."); }, null, "archive");
G("unstash", "Bring changes back…", () => state.stashes?.length ? pick({ hint: "Which ones?", find: async t => state.stashes.filter(s => fits(s.text, t)).map(s => ({ label: s.text, note: s.id, icon: "archive", run: () => act("unstash", { id: s.id }, "They are back.") })) }) : toast("Nothing is set aside."), null, "reply");
G("blame", "Show who wrote each line", annotate, null, "person", () => repo() && !!ed.current());
G("nextChange", "Next changed line", hop(1), { idea: "Ctrl+Alt+Shift+Down", code: "Alt+F3" }, "arrow-down", () => repo() && !!ed.current()); G("prevChange", "Previous changed line", hop(-1), { idea: "Ctrl+Alt+Shift+Up", code: "Shift+Alt+F3" }, "arrow-up", () => repo() && !!ed.current());
G("clone", "Get a project from Git…", async () => {
  const u = el("input", { type: "text", placeholder: "https://github.com/someone/project.git", spellcheck: false }), d = el("input", { type: "text", spellcheck: false, value: get("projectsAt") || S.user + "\\XocoProjects", style: "flex:1" }), note = el(".dim", { style: "min-height:20px" });
  dialog("Get a project from Git", el("div", { style: "width:560px" }, el(".field", {}, el("label", {}, "Address"), u), el(".field", {}, el("label", {}, "Put it in"), el(".row", {}, d, el("button.btn", { onclick: async () => { const f = await chooseFolder("Where should it go?"); if (f) d.value = f; } }, "Choose…"))), note), [["Cancel", () => undefined], ["Get it", async () => { const url = u.value.trim(), n = url.replace(/\/+$/, "").split(/[\\/:]/).pop()?.replace(/\.git$/, ""); if (!n) { note.textContent = "Type the address first."; return false; } note.textContent = "Getting it. This can take a while…"; const path = d.value.replace(/[\\/]+$/, "") + (d.value.includes("/") ? "/" : "\\") + n; try { await api("git.do", { what: "clone", url, dir: path }); } catch (e) { note.textContent = e.message; note.className = "red"; return false; } await openProject(path); }, "main"]]);
}, null, "repo-clone", null);
G("init", "Start using Git here", async () => { if (await act("init", {}, "Git keeps the versions of this project now.")) toggle("commit", true); }, null, "repo-create", () => !!S.project && !state.repo && state.git);
G("remote", "Address of the server…", async () => { const u = await ask("Address of the server", "", { hint: "https://github.com/you/project.git" }); if (u) await act("remote", { url: u }, "Saved."); }, null, "cloud");
command("file.history", "Local history…", () => history(ed.current()), { icon: "history", when: () => !!ed.current() });
command("file.lost", "Bring back a deleted file…", async () => { const l = await api("historyGone"); if (!l.length) return toast("The local history has no deleted files."); pick({ hint: "Which file?", find: async t => l.filter(f => fits(f.path || f, t)).map(f => { const p = f.path || f; return { label: base(p), note: dir(p) + (f.at ? "  " + ago(f.at) : ""), icon: "history", run: async () => { const h = await api("history", { path: p }); const { text } = await api("historyText", { path: p, id: h[0].id }); await putBack(p, text); } }; }) }); }, { icon: "history", when: () => !!S.project });

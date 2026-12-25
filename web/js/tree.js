// The project's files.
import { S, api, el, icon, ib, clear, base, dir, join, on, emit, menu, item, ask, confirm, fail, toast, fileIcon, command, exec, project, setProject, keyText, later } from "./core.js";
import * as ed from "./editor.js";

let tree = [], opened = new Set(), chosen = null, box, cutPath = null, copyPath = null;
export const marks = { git: {}, errors: {} };
export const files = (list = tree, out = []) => { for (const n of list) n.children ? files(n.children, out) : out.push(n.path); return out; };

export function panel() {
  box = el(".body.files", { tabIndex: 0, role: "tree", onkeydown: keys, oncontextmenu: e => { if (e.target === box) { e.preventDefault(); context(e, null); } }, ondragover: e => e.preventDefault(), ondrop: e => dropOn(e, "") });
  const tool = el(".tool", {}, el("header", {}, el("b", {}, "Project"), el(".grow"), ib("target", "Show the open file", () => reveal(ed.current())), ib("new-file", "New file", () => make(false)), ib("new-folder", "New folder", () => make(true)), ib("collapse-all", "Close all folders", () => { opened.clear(); draw(); })), box);
  opened = new Set(project("openFolders", [])); draw();
  return tool;
}
export function setTree(t) { tree = t; draw(); }
export async function refresh() { if (!S.project) return; setTree(await api("tree")); emit("tree"); }
on("files", later(() => refresh().catch(() => {}), 150));

function draw() {
  if (!box) return;
  const rows = [], bad = p => Object.keys(marks.errors).some(e => e === p || e.startsWith(p + "/"));
  const walk = (list, depth) => {
    for (const n of list) {
      const isDir = !!n.children, open = opened.has(n.path);
      const git = isDir ? (Object.keys(marks.git).some(g => g.startsWith(n.path + "/")) ? "M" : "") : marks.git[n.path] || "";
      rows.push(el(".item" + (n.path === chosen ? ".on" : "") + (n.path === cutPath ? ".cut" : "") + (git ? "." + git : "") + (bad(n.path) ? ".bad" : ""), {
        style: `padding-left:${8 + depth * 15}px`, role: "treeitem", title: n.path, draggable: true, "data-path": n.path,
        onclick: () => { chosen = n.path; isDir ? toggle(n.path) : ed.open(n.path, { focus: false }).then(draw).catch(fail); box.focus(); },
        ondblclick: () => !isDir && ed.editor()?.focus(), oncontextmenu: e => { e.preventDefault(); e.stopPropagation(); chosen = n.path; draw(); context(e, n); },
        ondragstart: e => e.dataTransfer.setData("xoco/path", n.path), ondragover: e => { if (isDir) { e.preventDefault(); e.stopPropagation(); e.currentTarget.classList.add("drop"); } }, ondragleave: e => e.currentTarget.classList.remove("drop"), ondrop: e => isDir && dropOn(e, n.path),
      }, icon(isDir ? open ? "chevron-down" : "chevron-right" : "blank", "arrow"), isDir ? icon(open ? "folder-opened" : "folder") : fileIcon(n.name), el("span.n", {}, n.name)));
      if (isDir && open) walk(n.children, depth + 1);
    }
  };
  walk(tree, 0);
  const top = box.scrollTop;
  clear(box, rows.length ? rows : el(".empty", {}, "Nothing here yet.", el("p", {}, el("button.btn.main", { onclick: () => make(false) }, "New file"))));
  box.scrollTop = top;
}
export const redraw = draw;
function toggle(p) { opened.has(p) ? opened.delete(p) : opened.add(p); setProject("openFolders", [...opened]); draw(); }
export function reveal(p) { if (!p) return; exec("tool.project", true); let d = dir(p); while (d) { opened.add(d); d = dir(d); } chosen = p; draw(); box.querySelector(".on")?.scrollIntoView({ block: "center" }); }
on("reveal", reveal); on("active", p => { if (p) { chosen = p; draw(); } });

const find = (p, list = tree) => { for (const n of list) { if (n.path === p) return n; if (n.children && p?.startsWith(n.path + "/")) return find(p, n.children); } };
const here = () => { const n = find(chosen); return n ? n.children ? n.path : dir(n.path) : ""; };
function keys(e) {
  const rows = [...box.querySelectorAll(".item")], i = rows.findIndex(r => r.dataset.path === chosen), n = find(chosen);
  const to = r => { if (r) { chosen = r.dataset.path; draw(); box.querySelector(".on")?.scrollIntoView({ block: "nearest" }); } };
  if (e.target.tagName === "INPUT") return;
  if (e.key === "ArrowDown") to(rows[i + 1]); else if (e.key === "ArrowUp") to(rows[Math.max(0, i - 1)]);
  else if (e.key === "ArrowRight" && n?.children && !opened.has(chosen)) toggle(chosen); else if (e.key === "ArrowLeft") { if (n?.children && opened.has(chosen)) toggle(chosen); else to(rows.find(r => r.dataset.path === dir(chosen || ""))); }
  else if (e.key === "Enter" && n) n.children ? toggle(chosen) : ed.open(chosen).catch(fail); else if (e.key === "Delete" && n) remove(chosen); else if (e.key === "F2" && n) rename(chosen);
  else if (e.ctrlKey && e.key === "c" && n) { copyPath = chosen; cutPath = null; draw(); } else if (e.ctrlKey && e.key === "x" && n) { cutPath = chosen; copyPath = null; draw(); } else if (e.ctrlKey && e.key === "v") paste(); else return;
  e.preventDefault(); e.stopPropagation();
}
const badName = n => /[<>:"|?*\\]/.test(n) || n.split("/").some(x => !x || x === "." || x === ".." || /[. ]$/.test(x)) ? "That is not a usable name." : null;
const kinds = {
  "Empty file": () => "", "Program": () => 'function main() {\n    println("Hello!")\n}\n', "Class": n => `class ${n}(name: String) {\n\n}\n`, "Data class": n => `data class ${n}(name: String)\n`, "Abstract class": n => `abstract class ${n} {\n\n}\n`, "Enum": n => `enum ${n} {\n    First\n    Second\n}\n`, "Interface": n => `interface ${n} {\n\n}\n`, "Object": n => `object ${n} {\n\n}\n`, "Tests": () => 'test "it works" {\n    assert(1 + 1 == 2)\n}\n',
};
export async function make(folder, kind) {
  const d = here(), upper = kind && !["Program", "Empty file", "Tests"].includes(kind);
  const n = await ask(folder ? "New folder" : `New ${kind ? kind.toLowerCase() : "file"}`, "", { hint: folder ? "name" : upper ? "Name" : "name", note: d ? `In ${d}` : "In the project folder", check: badName }); if (!n) return;
  if (folder) { await api("create", { path: join(d, n), folder: true }).catch(fail); opened.add(d); opened.add(join(d, n)); return refresh(); }
  const file = n.includes(".") ? n : n + ".xoco", name = base(file).replace(/\.xoco$/, ""), Name = name[0].toUpperCase() + name.slice(1), path = join(d, upper ? join(dir(file), name[0].toLowerCase() + name.slice(1) + ".xoco") : file);
  try { await api("create", { path, text: kind ? kinds[kind](Name) : "" }); } catch (e) { return fail(e); }
  if (d) opened.add(d); await refresh(); await ed.open(path); if (kind && kind !== "Empty file") { const m = ed.model(), l = m.getLineCount() > 3 ? 2 : 1; ed.editor().setPosition({ lineNumber: l, column: m.getLineMaxColumn(l) }); }
}
async function rename(p) {
  const n = await ask("New name", base(p), { stem: true, check: badName }); if (!n || n === base(p)) return;
  await move(p, join(dir(p), n));
}
export async function move(from, to) {
  // Other files may import this one: let the compiler side change those lines too.
  const uses = from.endsWith(".xoco") && to.endsWith(".xoco") ? await importsOf(from) : [];
  try { await ed.saveAll(); await api("move", { path: from, to }); } catch (e) { return fail(e); }
  ed.renamed(from, to); chosen = to;
  if (uses.length) await fixImports(uses, from, to);
  emit("moved", { from, to }); await refresh();
}
const moduleOf = p => p.replace(/\.xoco$/, "").replace(/\//g, ".");
async function importsOf(path) {
  const out = [], name = base(path).replace(/\.xoco$/, "");
  for (const h of await api("find", { text: "import ", case: true })) { const m = h.text.match(/^\s*import\s+([\w.]+)/); if (!m || !h.path.endsWith(".xoco")) continue; const rel = m[1].replace(/\./g, "/") + ".xoco"; if (join(dir(h.path), rel) === path) out.push({ path: h.path, line: h.line, old: m[1], short: name, local: true }); else if (rel === path) out.push({ path: h.path, line: h.line, old: m[1], short: name }); }
  return out;
}
async function fixImports(uses, from, to) {
  for (const u of uses) {
    const at = u.path === from ? to : u.path;
    let now = moduleOf(to); if (u.local) { const d = dir(at); if (!d) now = moduleOf(to); else if (to.startsWith(d + "/")) now = moduleOf(to.slice(d.length + 1)); }
    const f = await ed.load(at), old = f.model.getLineContent(u.line); f.model.pushEditOperations([], [{ range: new monaco.Range(u.line, 1, u.line, old.length + 1), text: old.replace(u.old, now) }], () => null);
    const short = now.split(".").pop(); if (short !== u.short) for (const m of f.model.findMatches(`\\b${u.short}\\.(?=[A-Za-z_])`, false, true, true, null, false).reverse()) if (m.range.startLineNumber !== u.line) f.model.pushEditOperations([], [{ range: m.range, text: short + "." }], () => null);
    await ed.save(at, true);
  }
  toast(`Updated ${uses.length} import${uses.length > 1 ? "s" : ""}.`, "good");
}
async function remove(p) {
  const n = find(p); if (!await confirm("Delete?", `${n?.children ? "The folder " : ""}${p}${n?.children ? " and everything in it" : ""} goes to the recycle bin.`, "Delete", true)) return;
  try { ed.removed(p); await api("delete", { path: p }); } catch (e) { fail(e); } chosen = null; await refresh();
}
async function paste() {
  const from = cutPath || copyPath; if (!from) return; const d = here(); let to = join(d, base(from));
  if (cutPath) { if (to !== from) await move(from, to); cutPath = null; return draw(); }
  const n = find(from); if (n?.children) return toast("Folders can be moved, but not copied, here.");
  const all = files(), dot = to.lastIndexOf("."); let i = 2; const stem = dot > 0 ? to.slice(0, dot) : to, ext = dot > 0 ? to.slice(dot) : ""; while (all.includes(to)) to = `${stem}${i++}${ext}`;
  await api("create", { path: to, text: ed.text(from) ?? (await api("read", { path: from })).text }).catch(fail); await refresh(); ed.open(to).catch(fail);
}
async function dropOn(e, d) { const p = e.dataTransfer.getData("xoco/path"); if (!p) return; e.preventDefault(); e.stopPropagation(); const to = join(d, base(p)); if (to !== p && !d.startsWith(p + "/") && d !== p) await move(p, to); draw(); }
export const newMenu = at => menu([...Object.keys(kinds).map((k, i) => [k, () => make(false, k), { icon: ["file", "play", "symbol-class", "symbol-structure", "symbol-class", "symbol-enum", "symbol-interface", "symbol-object", "beaker"][i] }]), "-", ["Folder", () => make(true), { icon: "new-folder" }]], at);
function context(e, n) {
  const p = n?.path;
  menu([["New…", () => newMenu(e), { icon: "add" }], "-", p?.endsWith(".xoco") && ["Run", () => exec("run.file", p), { icon: "play" }], p?.endsWith(".xoco") && ["Debug", () => exec("debug.file", p), { icon: "debug-alt" }], "-",
    ["Cut", () => { cutPath = p; copyPath = null; draw(); }, { off: !p, icon: "screen-cut" }], ["Copy", () => { copyPath = p; cutPath = null; }, { off: !p, icon: "copy" }], ["Paste", paste, { off: !cutPath && !copyPath, icon: "clippy" }], ["Copy path", () => navigator.clipboard.writeText(p || ""), { off: !p }], "-",
    ["Rename…", () => rename(p), { off: !p, icon: "edit" }], ["Delete…", () => remove(p), { off: !p, icon: "trash" }], "-", ["Find in this folder…", () => exec("search.text", { in: n?.children ? p : dir(p || "") }), { icon: "search" }], p && !n.children && ["Local history…", () => emit("history", p), { icon: "history" }], ["Show in folder", () => api("reveal", p ? { path: p } : {}).catch(fail), { icon: "folder-opened" }]], e);
}
command("file.new", "New…", () => newMenu({ x: 60, y: 90 }), { key: { idea: [], code: "Ctrl+N" }, icon: "new-file", when: () => !!S.project });

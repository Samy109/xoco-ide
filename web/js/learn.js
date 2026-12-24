// Learning: the course with exercises, the guide, examples, and explanations of mistakes.
import { S, get, set, api, el, icon, ib, clear, on, emit, command, exec, markdown, toast, fail, dialog, confirm, base, later, plural, keyText } from "./core.js";
import { tool, toggle } from "./frame.js";
import { lessons } from "./lessons.js";
import { why } from "./why.js";
import * as ed from "./editor.js";

const state = () => ({ done: [], code: {}, ...get("learn") }), keep = x => set("learn", { ...state(), ...x });
const isDone = id => state().done.includes(id), next = () => lessons.find(l => !isDone(l.id)) || lessons[0];
let ui = null, tab = "Course", at = null, mini = null, docs = null;

/** Code in a text: colored, with buttons to copy it or to try it. */
export function code(text, lang) {
  const pre = el("pre"), c = el("code", {}, text); pre.append(c); if (!/^xoco/.test(lang)) return pre;
  monaco.editor.colorize(text, "xoco", {}).then(h => c.innerHTML = h.replace(/<br\/>$/, "")); const out = el("pre.out", { style: "display:none" });
  return el(".snippet", {}, pre, lang === "xoco" ? el(".acts", {}, ib("copy", "Copy", () => { navigator.clipboard.writeText(text); toast("Copied.", "good"); }), ib("play", "Try it here", async e => { const b = e.currentTarget; b.disabled = true; out.style.display = ""; clear(out, "Running…"); try { clear(out, said(await api("tryRun", { code: text }))); } catch (x) { clear(out, x.message); } b.disabled = false; }, "go")) : null, out);
}
const said = r => r.mistakes ? r.mistakes.map(mistake) : [r.out || el("span.dim", {}, "(it prints nothing)"), r.err ? el("span.red", {}, r.err.replace(/^.*?(error|panicked)/s, "$1")) : null, r.late ? el("div.red", {}, "It was stopped after 10 seconds.") : null];
const mistake = m => el(".oops", {}, el("div", {}, el("b.red", {}, m.line ? `Line ${m.line}: ` : ""), ...tick(m.msg)), m.help ? el("div.dim", {}, "Hint: ", ...tick(m.help)) : null);
const tick = t => String(t).split("`").map((x, i) => i % 2 ? el("code.mono", {}, x) : x);

// ---- the course ----
function overview() {
  const done = lessons.filter(l => isDone(l.id)).length, n = next(), parts = [...new Set(lessons.map(l => l.part))];
  return el("div", {}, el(".learnhead", {}, el("h1", {}, done === lessons.length ? "You know Xoco!" : done ? "Welcome back" : "Learn Xoco from zero"), el("p.dim", {}, done === lessons.length ? "You finished the whole course. Now make something of your own." : `${lessons.length} short lessons. Each ends with an exercise that checks itself.`), el(".bar", { style: "width:100%;margin:10px 0" }, el("i", { style: `width:${done / lessons.length * 100}%` })), el(".row", {}, el("button.btn.main", { onclick: () => open(n.id) }, done === lessons.length ? "Look again" : done ? `Go on: ${n.title}` : "Start"), el("span.dim", {}, `${done} of ${lessons.length} done`), el(".grow"), done ? ib("clear-all", "Start all over…", async () => { if (await confirm("Start all over?", "This forgets which lessons you finished, and your answers.", "Start over", true)) { keep({ done: [], code: {} }); draw(); } }) : null)),
    parts.map(p => { const l = lessons.filter(x => x.part === p); return [el("h5.head", {}, p), l.map(x => el(".item", { style: "height:30px", role: "button", tabIndex: 0, onkeydown: e => e.key === "Enter" && open(x.id), onclick: () => open(x.id) }, icon(isDone(x.id) ? "pass-filled" : "circle-large", isDone(x.id) ? "green" : "dim"), el("span.n", {}, x.title), x === n && done < lessons.length ? el("span.changed", {}, "next") : null))]; }));
}
export function open(id) { at = id; tab = "Course"; draw(); }
const saveCode = later((id, text) => keep({ code: { ...state().code, [id]: text } }), 500);
function lesson(l) {
  const i = lessons.indexOf(l), result = el(".result"), host = el(".mini"), start = state().code[l.id] ?? l.code; let hints = 0;
  const was = mini?.getModel(); ed.retire(mini); was?.dispose(); mini = null; const m = monaco.editor.createModel(start, "xoco");
  setTimeout(() => {
    if (!host.isConnected) return; mini = ed.born(monaco.editor.create(host, { ...ed.options(), model: m, theme: "xoco", minimap: { enabled: false }, glyphMargin: false, folding: false, lineNumbersMinChars: 3, lineDecorationsWidth: 12, codeLens: false, stickyScroll: { enabled: false }, scrollBeyondLastLine: false, padding: { top: 8, bottom: 8 }, rulers: [], contextmenu: false, inlayHints: { enabled: "off" }, scrollbar: { alwaysConsumeMouseWheel: false } }));
    const fit = () => host.style.height = Math.max(110, Math.min(520, mini.getContentHeight())) + "px"; mini.onDidContentSizeChange(fit); fit(); mini.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, check);
  });
  m.onDidChangeContent(() => { saveCode(l.id, m.getValue()); monaco.editor.setModelMarkers(m, "lesson", []); });
  const showMistakes = r => monaco.editor.setModelMarkers(m, "lesson", (r.mistakes || []).filter(x => x.line).map(x => ({ startLineNumber: x.line, endLineNumber: x.line, startColumn: m.getLineFirstNonWhitespaceColumn(x.line) || 1, endColumn: m.getLineMaxColumn(x.line), message: x.msg, severity: 8 })));
  const busy = async f => { [b1, b2].forEach(b => b.disabled = true); result.className = "result"; clear(result, icon("loading~spin"), " One moment…"); try { await f(); } catch (e) { result.className = "result bad"; clear(result, e.message); } [b1, b2].forEach(b => b.disabled = false); };
  const run = () => busy(async () => { const r = await api("tryRun", { code: m.getValue(), input: l.input }); showMistakes(r); result.className = "result" + (r.mistakes ? " bad" : ""); clear(result, r.mistakes ? r.mistakes.map(mistake) : el("pre", {}, said(r))); });
  async function check() {
    await busy(async () => {
      const why = await verdict(l, m.getValue(), showMistakes); if (why) { result.className = "result bad"; return clear(result, el(".row", {}, icon("close", "red"), el("b", {}, "Not yet")), why); }
      const first = !isDone(l.id); if (first) keep({ done: [...state().done, l.id] }); result.className = "result good"; const n = lessons[i + 1];
      clear(result, el(".row", {}, icon("pass-filled", "green"), el("b.grow", {}, ["Right!", "Well done!", "That is it!", "Perfect!", "You got it!"][i % 5]), n ? el("button.btn.main", { onclick: () => open(n.id) }, "Next: " + n.title) : el("button.btn.main", { onclick: () => { at = null; draw(); } }, "Finish"))); if (!n && first) emit("tests", { end: { good: 1, bad: 0 } });
    });
  }
  const b1 = el("button.btn.main", { onclick: check, title: "Ctrl+Enter" }, "Check"), b2 = el("button.btn", { onclick: run }, "Run");
  return el("div.lesson", {}, el(".row", {}, el("a", { onclick: () => { at = null; draw(); } }, "‹ All lessons"), el(".grow"), el("span.dim", {}, `${i + 1} of ${lessons.length}`), ib("chevron-left", "The lesson before", () => open(lessons[Math.max(0, i - 1)].id)), ib("chevron-right", "The next lesson", () => open(lessons[Math.min(lessons.length - 1, i + 1)].id))),
    el("h1", {}, l.title, isDone(l.id) ? icon("pass-filled", "green") : null), markdown(l.text, code), host,
    el(".row", { style: "margin:10px 0;flex-wrap:wrap" }, b1, b2, el(".grow"), ib("question", "Give me a hint", () => { if (!hints++) { clear(result, icon("lightbulb", "yellow"), " ", ...tick(l.hint)); result.className = "result"; } else { result.className = "result"; clear(result, el("div", {}, icon("lightbulb", "yellow"), " ", ...tick(l.hint)), el("a", { onclick: async () => { m.setValue(l.answer); clear(result, "This is one way to do it. Read it well, change something, and see what happens."); } }, "Show me a good answer")); } }), ib("discard", "Start this exercise again", () => m.setValue(l.code)), S.project ? ib("link-external", "Work on it in the big editor", () => big(l, m.getValue())) : null), result);
}
/** null when the answer is right; otherwise what to show. */
async function verdict(l, text, show = () => {}) {
  for (const [re, say] of l.must || []) if (!re.test(text.replace(/\/\/.*$/gm, ""))) return el("div", {}, say);
  const r = await api("tryRun", { code: text, tests: l.tests, input: l.input }); show(r); if (r.mistakes) return r.mistakes.map(x => x.line ? mistake(x) : el(".oops", {}, "The check cannot use your program: ", ...tick(x.msg))); if (r.late) return el("div", {}, "The program did not stop. Is there a loop without an end?");
  if (l.tests) { const bad = r.tests.filter(t => !t.ok); if (!r.tests.length) return el("pre", {}, r.err || "The tests did not run."); return bad.length ? r.tests.map(t => el(".row", {}, icon(t.ok ? "pass" : "error", t.ok ? "green" : "red"), el("span", {}, t.name + (t.ok ? "" : ": " + String(t.msg || "").replace(/^an `assert` failed:? ?/, ""))))) : null; }
  if (l.has ? r.out.includes(l.has) : r.out.trimEnd().split("\n").map(x => x.trimEnd()).join("\n").trim() === l.out) return null;
  return [el("div", {}, "It prints:"), el("pre", {}, r.out || "(nothing)", r.err ? el("span.red", {}, r.err) : null), el("div", {}, "It should print:"), el("pre", {}, l.has || l.out)];
}
async function big(l, text) {
  const path = `lessons/${String(lessons.indexOf(l) + 1).padStart(2, "0")}-${l.id}.xoco`; try { await api("create", { path, text }); } catch { /* it is there already */ }
  await ed.open(path); const f = await ed.load(path); emit("files", { changed: [] }); toast("Write your answer there, and press Check in the Learn window: it uses this file as long as it is open.", "good"); bigFor = { id: l.id, f };
}
let bigFor = null; on("edited", f => { if (bigFor?.f === f && mini && at === bigFor.id && mini.getValue() !== f.model.getValue()) mini.setValue(f.model.getValue()); });

// ---- the guide, the examples and the list of what is built in ----
const loadDocs = async () => docs ??= Object.fromEntries((await api("docs")).map(d => [d.id, d.text]));
const slug = t => t.toLowerCase().replace(/[`*]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
let doc = "learn", goTo = null;
async function guide(box) {
  const all = await loadDocs(), names = { learn: "The language", libraries: "Libraries", ide: "The IDE", design: "The exact rules" }, find = el("input", { type: "search", placeholder: "Search in the guide", style: "width:100%;margin:8px 0" }), body = el("div");
  const show = () => { const q = find.value.trim().toLowerCase(), text = all[doc].replace(/^# .*\n/, ""); if (q.length > 1) { const parts = Object.entries(all).flatMap(([id, t]) => t.split(/\n(?=#{2,3} )/).filter(p => p.toLowerCase().includes(q)).map(p => [id, p])); clear(body, parts.length ? parts.slice(0, 30).map(([, p]) => el("div", { style: "border-bottom:1px solid var(--line);padding-bottom:10px" }, markdown(p, code))) : el(".empty", {}, "Nothing found")); return; } const md = markdown(text, code), heads = [...md.querySelectorAll("h2, h3")]; heads.forEach(h => h.id = slug(h.textContent)); clear(body, el("details.toc", {}, el("summary", {}, "Contents"), heads.map(h => el("a", { style: `padding-left:${h.tagName === "H3" ? 20 : 6}px`, onclick: () => h.scrollIntoView({ behavior: "smooth" }) }, h.textContent))), md); if (goTo) { const t = goTo; goTo = null; setTimeout(() => (heads.find(h => h.id === t) || heads.find(h => h.id.includes(t)))?.scrollIntoView(), 60); } };
  find.oninput = later(show, 150); clear(box, el(".tabs2", {}, Object.entries(names).map(([k, t]) => el("button" + (k === doc ? ".on" : ""), { onclick: () => { doc = k; draw(); } }, t))), find, body); show();
}
async function examples(box) {
  const l = await api("examples"); clear(box, el("p.dim", {}, "Bigger programs to read, run and change."), l.map(x => { const lines = x.text.split("\n"), about = lines[0].startsWith("//") ? lines[0].slice(2).trim() : ""; const show = el("div"); return el(".card", { style: "cursor:default;margin-bottom:10px" }, el(".row", {}, el("h4.grow", {}, x.id[0].toUpperCase() + x.id.slice(1)), el("span.dim", {}, plural(lines.length, "line")), el("button.btn", { onclick: () => show.firstChild ? clear(show) : clear(show, code(x.text, "xoco")) }, "Look"), S.project ? el("button.btn.main", { onclick: async () => { const { files } = await import("./tree.js"); let p = `examples/${x.id}.xoco`, i = 2; while (files().includes(p)) p = `examples/${x.id}${i++}.xoco`; await api("create", { path: p, text: x.text }); emit("files", { changed: [] }); await ed.open(p); } }, "Take a copy") : null), about ? el("p", {}, about) : null, show); }));
}
async function reference(box) {
  const all = await api("help"), find = el("input", { type: "search", placeholder: "Search: split, random, List…", style: "width:100%;margin-bottom:8px" }), body = el("div"), of = {}; for (const [k, v] of Object.entries(all)) { if (/^(local|param)\./.test(k)) continue; const g = k.includes(".") ? k.split(".")[0] : /^[A-Z]/.test(k) ? "Types" : "Functions"; (of[g] ??= []).push([k, v]); }
  const names = { word: "Words of the language", Any: "Every value" }, show = () => { const q = find.value.trim().toLowerCase(); clear(body, Object.entries(of).map(([g, l]) => { const m = l.filter(([k, v]) => !q || k.toLowerCase().includes(q) || v.text.toLowerCase().includes(q)); return m.length ? el("details", { open: !!q }, el("summary", {}, names[g] || g, el("span.dim", {}, "  " + m.length)), m.map(([k, v]) => el(".ref2", {}, el("b.mono", {}, k.replace(/^(word|Any)\./, "")), markdown(v.text), v.code ? code(v.code, "xoco-part") : null))) : null; })); };
  find.oninput = later(show, 100); show(); clear(box, el("p.dim", {}, "Everything that Xoco has built in."), find, body);
}

// ---- the window ----
function draw() {
  if (!ui) return; const l = at && lessons.find(x => x.id === at); clear(ui.tabs, ["Course", "Guide", "Examples", "Reference"].map(t => el("button" + (t === tab ? ".on" : ""), { onclick: () => { if (tab === t) at = null; tab = t; draw(); } }, t))); ui.body.scrollTop = 0; const box = el("div"); clear(ui.body, box);
  if (tab === "Course") box.append(l ? lesson(l) : overview()); else ({ Guide: guide, Examples: examples, Reference: reference })[tab](box).catch(fail);
}
const make = () => { ui = { tabs: el(".tabs2.grow"), body: el(".body.learn") }; const t = el(".tool", {}, el("header", {}, el("b", {}, "Learn"), ui.tabs), ui.body); draw(); return t; };
/** The page in the welcome window. */
export function welcome() { ui = { tabs: el(".tabs2"), body: el(".learn", { style: "max-width:820px" }) }; draw(); return el("div", {}, ui.tabs, ui.body); }
tool("learn", "Learn", "mortar-board", "right", make, { key: { idea: "Alt+8", code: [] }, shown: () => { if (ui && !ui.body.isConnected) draw(); } });
const page = async (d, where) => { if (d) doc = d; goTo = where ? slug(where) : null; tab = "Guide"; if (S.project) { const was = ui; toggle("learn", true); if (ui === was) draw(); else draw(); } else { const box = el("div.learn", { style: "width:min(820px,84vw);height:70vh;overflow:auto" }); dialog("Guide", box, [["Close", () => undefined, "main"]]); guide(box).catch(fail); } };
command("help.guide", "Guide", () => page("learn"), { icon: "book", key: { idea: "F1", code: "Ctrl+F1" } }); command("help.libraries", "How libraries work", () => page("libraries"), { icon: "book" }); command("help.ide", "How the IDE works", () => page("ide"), { icon: "book" });
command("help.reference", "What is built in", () => { tab = "Reference"; toggle("learn", true); draw(); }, { icon: "library", when: () => !!S.project });
on("doc", l => { const [f, h] = l.split("#"), d = { "learn.md": "learn", "design.md": "design", "libraries.md": "libraries", "ide.md": "ide" }[base(f).toLowerCase()] || (["learn", "design", "libraries", "ide"].includes(f) ? f : null); if (/examples/.test(f)) { tab = "Examples"; if (S.project) toggle("learn", true); return draw(); } page(d, h); });
on("setting", id => { if (id === "theme" && ui?.body.isConnected && tab !== "Course") draw(); });

// ---- mistakes, explained ----
export function explain(id) {
  const [title, text, bad, good] = why[id] || ["This is not right yet", "Read the message under the mark: it says what is wrong, and often how to repair it."];
  const d = dialog(title, el("div", { style: "width:min(620px,84vw)" }, markdown(text), bad ? [el("h5.head", { style: "margin-left:0" }, "Wrong"), code(bad, "xoco-bad")] : null, good ? [el("h5.head", { style: "margin-left:0" }, bad ? "Right" : "For example"), code(good, "xoco")] : null), [get("ai.kind") !== "off" ? ["Ask the assistant", () => { setTimeout(() => exec("ai.explain")); }] : null, ["Close", () => undefined, "main"]].filter(Boolean)); return d.result;
}
command("help.mistakes", "All kinds of mistakes", () => { const l = Object.entries(why); import("./core.js").then(c => c.pick({ hint: "Which mistake?", find: async t => l.filter(([k, v]) => c.fits(v[0] + " " + k, t)).map(([k, v]) => ({ label: v[0], note: k, icon: "error", run: () => explain(k) })) })); }, { icon: "error" });

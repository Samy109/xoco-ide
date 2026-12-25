// The Xoco language in the editor: colors, problems, help, completion, navigation and changes.
import { S, get, set, project, api, el, icon, ib, clear, on, emit, later, command, exec, toast, fail, menu, item, pick, ask, dialog, confirm, plural, base, kindIcon, keyText, fits, fileIcon } from "./core.js";
import * as ed from "./editor.js";
import { tool, toggle, isShown, setStatus, strips } from "./frame.js";
import { results } from "./search.js";

const L = "xoco";
const when = () => ed.current()?.endsWith(".xoco");
const isX = m => m.uri.scheme === "xoco" && m.uri.path.endsWith(".xoco");
const R = a => new monaco.Range(a[0], a[1], a[2], a[3]);

// ---- words and colors ----
const keywords = "function mutate fun val var class enum interface if else when for while in return break continue true false null this throw throws try catch mut own static private import is switch new".split(" ");
const soft = "abstract sealed final open override protected data object super init constructor finally do infix typealias get set field test by as inner async await yield native lazy late public void boolean int long double float char case default record extends implements permits instanceof package assert".split(" ");
monaco.languages.register({ id: L, extensions: [".xoco"] });
monaco.languages.setLanguageConfiguration(L, {
  comments: { lineComment: "//", blockComment: ["/*", "*/"] }, brackets: [["{", "}"], ["[", "]"], ["(", ")"]],
  autoClosingPairs: [{ open: "{", close: "}" }, { open: "[", close: "]" }, { open: "(", close: ")" }, { open: '"', close: '"', notIn: ["string", "comment"] }, { open: "'", close: "'", notIn: ["string", "comment"] }],
  surroundingPairs: [["{", "}"], ["[", "]"], ["(", ")"], ['"', '"'], ["'", "'"], ["<", ">"]].map(([open, close]) => ({ open, close })),
  wordPattern: /[\p{L}_][\p{L}\p{N}_]*|\d+(\.\d+)?/u, folding: { markers: { start: /^\s*\/\/\s*#?region\b/, end: /^\s*\/\/\s*#?endregion\b/ } },
  indentationRules: { increaseIndentPattern: /^((?!\/\/).)*(\{[^}"']*|\([^)"']*|\[[^\]"']*)$/, decreaseIndentPattern: /^\s*[}\])]/ },
  onEnterRules: [{ beforeText: /^\s*\/\/ .*$/, afterText: /\S/, action: { indentAction: 0, appendText: "// " } }, { beforeText: /^((?!\/\/).)*[{([]\s*$/, afterText: /^\s*[})\]]/, action: { indentAction: 2 } }],
});
monaco.languages.setMonarchTokensProvider(L, {
  unicode: true, keywords, soft, defaultToken: "",
  tokenizer: {
    root: [
      [/\/\/.*$/, "comment"], [/\/\*/, "comment", "@comment"],
      [/(function|fun)(\s+)(<)([^>]*)(>)/, ["keyword", "", "delimiter", "type", "delimiter"]],
      [/[A-Z][\p{L}\p{N}_]*/u, "type"], [/[\p{L}_][\p{L}\p{N}_]*(?=\s*\()/u, { cases: { "@keywords": "keyword", "@soft": "keyword", "@default": "function" } }],
      [/object(?=\s*:\s*[A-Z][^{]*\{)/, "keyword"],
      [/(get|set|field|by|as|data|object|open|test|final|init|inner|async|await|yield|native|lazy|case|default|record|extends|implements|permits|instanceof|package|assert)(?=\s*(?:[,.)=:;]|$))/, ""], [/@[\p{L}_][\p{L}\p{N}_]*/u, "keyword"],
      [/[\p{L}_][\p{L}\p{N}_]*/u, { cases: { "@keywords": "keyword", "@soft": "keyword", "@default": "" } }],
      [/0[xX][\da-fA-F_]+|0[bB][01_]+/, "number"], [/\d[\d_]*(\.\d[\d_]*)?([eE][+-]?\d+)?/, "number"],
      [/"""/, "string", "@long"], [/"/, "string", "@string"], [/'(\\.[^']*|[^'\\])'/, "string"],
      [/[{}()[\]]/, "@brackets"], [/[<>=!&|+\-*/%?:.^]+/, "operator"], [/[,;]/, "delimiter"],
    ],
    comment: [[/[^*/]+/, "comment"], [/\*\//, "comment", "@pop"], [/./, "comment"]],
    string: [[/\$\{/, { token: "string.tag", next: "@code" }], [/\$[\p{L}_][\p{L}\p{N}_]*/u, "string.tag"], [/\\(u\{[^}]*\}|.)/, "string.escape"], [/"/, "string", "@pop"], [/[^"\\$]+/, "string"], [/./, "string"]],
    long: [[/"""/, "string", "@pop"], [/\$\{/, { token: "string.tag", next: "@code" }], [/\$[\p{L}_][\p{L}\p{N}_]*/u, "string.tag"], [/[^"$]+/, "string"], [/./, "string"]],
    code: [[/\{/, "@brackets", "@inner"], [/\}/, { token: "string.tag", next: "@pop" }], { include: "root" }],
    inner: [[/\{/, "@brackets", "@push"], [/\}/, "@brackets", "@pop"], { include: "root" }],
  },
});

// Small color rules for the files that plugins are made of.
for (const [id, words] of [["js", "async await break case catch class const continue debugger default delete do else export extends false finally for from function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while yield"], ["json5", "true false null"], ["css5", ""]]) {
  monaco.languages.register({ id }); monaco.languages.setLanguageConfiguration(id, { comments: id === "css5" ? { blockComment: ["/*", "*/"] } : { lineComment: "//", blockComment: ["/*", "*/"] }, brackets: [["{", "}"], ["[", "]"], ["(", ")"]], autoClosingPairs: [["{", "}"], ["[", "]"], ["(", ")"], ['"', '"'], ["'", "'"], ["`", "`"]].map(([open, close]) => ({ open, close })) });
  monaco.languages.setMonarchTokensProvider(id, { keywords: words.split(" "), tokenizer: { root: [...(id === "css5" ? [] : [[/\/\/.*$/, "comment"]]), [/\/\*/, "comment", "@note"], ...(id === "json5" ? [[/"(\\.|[^"\\])*"(?=\s*:)/, "property"]] : id === "css5" ? [[/[\w-]+(?=\s*:)/, "property"], [/[.#][\w-]+/, "type"]] : [[/[A-Z]\w*/, "type"], [/[a-zA-Z_$][\w$]*(?=\s*\()/, { cases: { "@keywords": "keyword", "@default": "function" } }]]), [/[a-zA-Z_$][\w$]*/, { cases: { "@keywords": "keyword", "@default": "" } }], [/"(\\.|[^"\\])*"|'(\\.|[^'\\])*'/, "string"], [/`/, "string", "@tpl"], [/#?\d[\w.]*/, "number"], [/[{}()[\]]/, "@brackets"]], note: [[/[^*]+/, "comment"], [/\*\//, "comment", "@pop"], [/./, "comment"]], tpl: [[/`/, "string", "@pop"], [/\$\{[^}]*\}/, "string.tag"], [/[^`$]+/, "string"], [/./, "string"]] } });
}

// ---- asking the compiler ----
const sent = new WeakMap();
/** Ask about a file. The newest text goes along when the program does not have it yet. */
export function q(name, m, args = {}) {
  const v = m.getVersionId(), a = { path: ed.pathOf(m), ...args };
  if (sent.get(m) !== v) { a.text = m.getValue(); sent.set(m, v); }
  return api(name, a);
}
on("closed", () => {});
const at = p => ({ line: p.lineNumber, col: p.column });
export const known = new Map(); // path -> what the last look at the file said
const jobs = new Map();
/** The latest facts about a file; asks only once for each version of the text. */
export function facts(m) {
  const v = m.getVersionId(), rev = facts.rev, old = jobs.get(m);
  if (old && old.v === v && old.rev === rev) return old.job;
  const job = q("check", m).then(r => { if (m.isDisposed()) return r; const p = ed.pathOf(m), was = known.get(p); if (r.mended && was) { r.outline = r.outline.length >= was.outline.length * .6 ? r.outline : was.outline; } known.set(p, r); return r; });
  jobs.set(m, { v, rev, job }); job.catch(() => jobs.delete(m));
  return job;
}
facts.rev = 0;
on("closed", p => { known.delete(p); for (const m of jobs.keys()) if (m.isDisposed() || ed.pathOf(m) === p) jobs.delete(m); paintProblems(); });

const level = (code, sev) => sev === "error" ? "error" : get("check." + code) ?? get({ "unused-value": "check.unused", "needless-null-check": "check.needless-check" }[code] || "check.other");
const others = new Map(); // problems in files that are not open
async function look(f) {
  if (!f.path.endsWith(".xoco") || f.model.isDisposed()) return;
  let r; try { r = await facts(f.model); } catch (e) { return; }
  if (f.model.isDisposed() || jobs.get(f.model)?.v !== f.model.getVersionId()) return;
  const marks = [], S1 = monaco.MarkerSeverity;
  f.problems = r.problems.map(p => ({ ...p, sev: level(p.code, p.sev) })).filter(p => p.sev !== "off");
  if (!get("live")) f.problems = [];
  for (const p of f.problems) {
    const [startLineNumber, startColumn, endLineNumber, endColumn] = p.at;
    marks.push({ startLineNumber, startColumn, endLineNumber, endColumn, message: p.msg + (p.label && p.label !== p.msg ? `\n${p.label}` : "") + (p.help ? `\nHint: ${p.help}` : ""), severity: { error: S1.Error, warning: S1.Warning, hint: S1.Hint }[p.sev], code: p.code, source: "Xoco", tags: /^(unused|unreachable)$/.test(p.code) ? [1] : [],
      relatedInformation: p.notes.map(n => ({ resource: ed.uri(n.path), message: n.msg, startLineNumber: n.line, startColumn: n.col, endLineNumber: n.endLine, endColumn: n.end })) });
  }
  monaco.editor.setModelMarkers(f.model, "xoco", marks);
  others.delete(f.path);
  const bad = f.problems.filter(p => p.sev === "error").length; if (bad !== f.errors) { f.errors = bad; ed.drawTabs(); emit("problems"); }
  gutter(f, r); paintProblems(); if (isShown("structure")) drawStructure(); if (ed.current() === f.path) crumbs();
  emit("facts", f);
}
const soon = new Map();
const plan = f => { if (!f?.path.endsWith(".xoco")) return; clearTimeout(soon.get(f.path)); soon.set(f.path, setTimeout(() => look(f), get("liveDelay"))); };
on("edited", f => { plan(f); fresh.fire(); });
on("loaded", f => setTimeout(() => look(f)));
const again = later(() => { facts.rev++; for (const f of ed.files.values()) look(f); for (const e of [hintsChanged, tokensChanged, lensChanged]) e.fire(); }, 300);
on("saved", () => { again(); learn(); }); on("files", () => { again(); sweep(); }); on("setting", id => { if (/^check\.|^live$/.test(id)) again(); if (/Hints$|usageCounts|^\*$/.test(id)) { hintsChanged.fire(); lensChanged.fire(); } if (id === "gutterIcons") again(); });
const learn = later(() => S.project && api("learn").catch(() => {}), 4000), sweep = later(() => S.project && checkAll(true).catch(() => {}), 2500);
on("opening", () => { others.clear(); known.clear(); jobs.clear(); }); on("project", () => { learn(); sweep(); setTimeout(paintProblems, 50); });

const emitter = () => new monaco.Emitter();
const tokensChanged = emitter(), hintsChanged = emitter(), lensChanged = emitter(), fresh = { fire() { inlineTurn++; } };
let inlineTurn = 0;
const legend = { tokenTypes: ["namespace", "class", "enum", "interface", "typeParameter", "function", "method", "parameter", "variable", "property", "enumMember", "constant", "builtin"], tokenModifiers: ["mutable"] };
monaco.languages.registerDocumentSemanticTokensProvider(L, { onDidChange: tokensChanged.event, getLegend: () => legend, releaseDocumentSemanticTokens() {}, async provideDocumentSemanticTokens(m) { if (!isX(m)) return null; const r = await facts(m).catch(() => null); return r && !(r.mended && r.tokens.length < 5) ? { data: new Uint32Array(r.tokens) } : null; } });
monaco.languages.registerInlayHintsProvider(L, { onDidChangeInlayHints: hintsChanged.event, async provideInlayHints(m, range) {
  if (!isX(m)) return null; const r = await facts(m).catch(() => null); if (!r) return null; const types = get("typeHints"), names = get("paramHints");
  return { dispose() {}, hints: r.hints.filter(h => h[0] >= range.startLineNumber && h[0] <= range.endLineNumber && (h[3] === "name" ? names : types)).map(([lineNumber, column, label, k]) => ({ position: { lineNumber, column }, label, kind: k === "name" ? 2 : 1, paddingRight: k === "name", paddingLeft: k === "it", tooltip: k === "name" ? "The parameter that this value is for" : "Xoco worked this type out. Double-click to write it down.", ...(k === "type" ? { textEdits: [{ range: new monaco.Range(lineNumber, column, lineNumber, column), text: label }] } : {}) })) };
} });
const goUsages = monaco.editor.registerCommand("xoco.usages", (_, line, col) => { ed.editor()?.setPosition({ lineNumber: line, column: col }); exec("go.usages"); });
monaco.languages.registerCodeLensProvider(L, { onDidChange: lensChanged.event, async provideCodeLenses(m) {
  if (!isX(m) || !get("usageCounts") || !S.project) return null; const r = await q("counts", m).catch(() => []);
  return { dispose() {}, lenses: r.filter(x => x.name !== "main" && !x.name.startsWith("test ") && (x.n || !/\boverride\b/.test(m.getLineContent(Math.min(x.line, m.getLineCount()))))).map(x => ({ range: new monaco.Range(x.line, 1, x.line, 1), command: { id: "xoco.usages", title: x.n ? plural(x.n, "use") : "not used yet", arguments: [x.line, x.col] } })) };
}, resolveCodeLens: (_, l) => l });

// ---- marks beside the lines ----
function gutter(f, r) {
  const list = [], put = (line, cls, text) => list.push({ range: new monaco.Range(line, 1, line, 1), options: { glyphMarginClassName: cls, glyphMarginHoverMessage: { value: text } } });
  const starts = f.starts = new Map();
  if (r.main) { const n = r.outline.find(x => x.name === "main" && x.kind === "function"), line = n ? n.at[0] : (f.model.getLinesContent().findIndex(l => l.trim() && !/^\s*(\/\/|import\b|\/\*)/.test(l)) + 1) || 1; put(line, "grun", "Run this program"); starts.set(line, { kind: "run" }); }
  f.model.getLinesContent().forEach((l, i) => { const t = l.match(/^\s*test\s+"((?:[^"\\]|\\.)*)"/); if (t) { put(i + 1, "grun", `Run the test “${t[1]}”`); starts.set(i + 1, { kind: "test", name: t[1] }); } });
  f.over = new Map();
  if (get("gutterIcons")) for (const x of r.marks) { if (x.kind === "over") put(x.line, "gover", `Replaces \`${x.name}\` of \`${x.from}\``); else put(x.line, "gchild", (x.in.length > 6 ? plural(x.in.length, "version") : x.in.map(n => "`" + n + "`").join(", ")) + (x.in.length === 1 ? " has its own version" : " have their own versions")); f.over.set(x.line, x.kind); }
  f.marks ??= []; f.marks = f.model.deltaDecorations(f.marks, list);
}
on("editor", g => g.ed.onMouseDown(e => {
  if (e.target.type !== monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN || !e.event.leftButton) return;
  const f = ed.files.get(g.at), line = e.target.position.lineNumber, cls = e.target.element?.className || "", k = f?.over?.get(line);
  if (/\bgrun\b/.test(cls) && f?.starts?.has(line)) { const s = f.starts.get(line); const go = () => s.kind === "test" ? exec("run.test", f.path, s.name) : exec("run.file", f.path); menu([[s.kind === "test" ? "Run this test" : "Run", go, { icon: "play" }], s.kind === "run" && ["Debug", () => exec("debug.file", f.path), { icon: "debug-alt" }], s.kind === "test" && ["Run all tests", () => exec("run.tests"), { icon: "beaker" }], s.kind === "run" && item("run.configs")], e.event.browserEvent); e.event.preventDefault(); return; }
  if (/\bg(over|child)\b/.test(cls) && k) { const w = f.model.getLineContent(line).match(/(?:fun(?:ction)?(?:\s*<[^>]*>)?\s+|val\s+|class\s+|interface\s+|object\s+)([\p{L}_][\p{L}\p{N}_]*)/u); g.ed.setPosition({ lineNumber: line, column: w ? f.model.getLineContent(line).indexOf(w[1], w.index) + 1 : 1 }); exec(k === "over" ? "go.parent" : "go.implementations"); return; }
  emit("gutter", { group: g, line, right: false });
}));

// ---- explaining names ----
const esc = s => s.replace(/`/g, "'");
monaco.languages.registerHoverProvider(L, { async provideHover(m, p) {
  if (!isX(m)) return null; const extra = await import("./debug.js").then(d => d.hover?.(m, p)).catch(() => null); if (extra) return extra;
  const h = await q("hover", m, at(p)).catch(() => null); if (!h) return null;
  const parts = [{ value: "```xoco\n" + h.code + "\n```" }]; if (h.doc) parts.push({ value: h.doc }); if (h.from) parts.push({ value: `*in ${esc(h.from.path)}, line ${h.from.line}*` });
  return { range: R(h.at), contents: parts };
} });
monaco.languages.registerSignatureHelpProvider(L, { signatureHelpTriggerCharacters: ["(", ","], signatureHelpRetriggerCharacters: [")"], async provideSignatureHelp(m, p, _t, ctx) {
  if (!isX(m)) return null; const s = await q("signature", m, at(p)).catch(() => null); if (!s) return null;
  const signatures = s.list.map(x => { let label = x.name + "("; const parameters = x.params.map((t, i) => { if (i) label += ", "; const a = label.length; label += t; return { label: [a, label.length] }; }); return { label: label + ")" + (x.ret ? ": " + x.ret : ""), parameters, documentation: x.doc ? { value: x.doc } : undefined }; });
  const old = ctx.activeSignatureHelp; return { dispose() {}, value: { signatures, activeSignature: old && old.signatures.length === signatures.length && ctx.isRetrigger ? old.activeSignature : s.best, activeParameter: s.arg } };
} });

// ---- going places ----
const link = async p => { await ed.load(p.path).catch(() => {}); return { uri: ed.uri(p.path), range: new monaco.Range(p.line, p.col, p.endLine, p.end) }; };
const jump = p => { ed.remember(true); return ed.open(p.path, { line: p.line, col: p.col, endLine: p.endLine, end: p.end }); };
monaco.languages.registerDefinitionProvider(L, { async provideDefinition(m, p) { if (!isX(m)) return null; const r = await q("definition", m, at(p)); return Promise.all(r.places.map(link)); } });
monaco.languages.registerReferenceProvider(L, { async provideReferences(m, p) { if (!isX(m)) return null; const r = await q("usages", m, at(p)); return Promise.all(r.places.map(link)); } });
monaco.languages.registerImplementationProvider(L, { async provideImplementation(m, p) { const r = await q("below", m, at(p)); return Promise.all(r.places.map(link)); } });
monaco.languages.registerTypeDefinitionProvider(L, { async provideTypeDefinition(m, p) { const r = await q("typePlace", m, at(p)); return Promise.all(r.places.map(link)); } });
monaco.editor.registerEditorOpener({ openCodeEditor(_e, uri, sel) { if (uri.scheme !== "xoco") return false; const r = sel?.startLineNumber ? sel : sel ? { startLineNumber: sel.lineNumber, startColumn: sel.column, endLineNumber: sel.lineNumber, endColumn: sel.column } : null; ed.remember(true); ed.open(decodeURIComponent(uri.path.slice(1)), r ? { line: r.startLineNumber, col: r.startColumn, endLine: r.endLineNumber, end: r.endColumn } : {}).catch(fail); return true; } });
monaco.languages.registerDocumentHighlightProvider(L, { async provideDocumentHighlights(m, p) { if (!isX(m)) return null; const r = await q("usages", m, at(p)).catch(() => null); const here = ed.pathOf(m); return r?.places.filter(x => x.path === here).map(x => ({ range: new monaco.Range(x.line, x.col, x.endLine, x.end), kind: x.decl ? 2 : 1 })) || null; } });
monaco.languages.registerDocumentSymbolProvider(L, { displayName: "Xoco", async provideDocumentSymbols(m) { if (!isX(m)) return []; const K = monaco.languages.SymbolKind, kind = { class: K.Class, object: K.Object, enum: K.Enum, interface: K.Interface, function: K.Function, method: K.Method, field: K.Field, property: K.Property, constant: K.Constant, case: K.EnumMember, type: K.TypeParameter }; const conv = n => ({ name: n.name, detail: "", kind: kind[n.kind] ?? K.Variable, range: R(n.all), selectionRange: R(n.at), tags: [], children: n.kids.map(conv) }); return (await facts(m)).outline.map(conv); } });
monaco.languages.registerDocumentFormattingEditProvider(L, { async provideDocumentFormattingEdits(m) { const r = await q("format", m, { width: get("tabSize") }); return r.same ? [] : [{ range: m.getFullModelRange(), text: r.text }]; } });

const here = () => { const e = ed.editor(), p = e.getPosition(); return { m: e.getModel(), p }; };
const choose = (title, places) => pick({ hint: title, find: async t => places.map(p => [p, fits((p.what || p.name || "") + " " + p.path, t)]).filter(x => x[1] > 0).map(([p]) => ({ label: p.what || p.text.trim(), note: `${p.path}:${p.line}`, icon: "symbol-method", run: () => jump(p).catch(fail) })) });
const go = (name, none, title) => async () => { const { m, p } = here(), r = await q(name, m, at(p)); if (r.builtIn) return toast(`\`${r.name}\` is built into Xoco. Rest the mouse on it for help.`); if (r.here) return exec("go.usages"); if (!r.places.length) return toast(none(r)); if (r.places.length === 1) return jump(r.places[0]); choose(title, r.places); };
command("go.definition", "Go to where it was made", go("definition", () => "There is no name here."), { key: { idea: ["Ctrl+B", "F12"], code: "F12" }, when, icon: "go-to-file", text: true });
command("go.implementations", "Go to the versions in child classes", go("below", () => "No other class has its own version of this.", "Versions"), { key: { idea: "Ctrl+Alt+B", code: "Ctrl+F12" }, when, icon: "type-hierarchy-sub", text: true });
command("go.parent", "Go to the version in the parent", go("above", () => "This does not replace anything.", "Parents"), { key: { idea: "Ctrl+U", code: [] }, when, icon: "type-hierarchy-super", text: true });
command("go.type", "Go to its type", go("typePlace", r => r.name ? `\`${r.name}\` is built into Xoco.` : "There is no value here."), { key: { idea: "Ctrl+Shift+B", code: [] }, when, icon: "symbol-class", text: true });
let useBox, useHead;
tool("usages", "Uses", "references", "bottom", () => el(".tool", {}, el("header", {}, el("b", {}, "Uses"), useHead = el("span.dim")), useBox = el(".body", {}, el(".empty", {}, `Put the cursor on a name and press ${keyText("go.usages")}.`))));
command("go.usages", "Find all uses", async () => { const { m, p } = here(), r = await q("usages", m, at(p)); if (!r.places.length) return toast(r.name ? `\`${r.name}\` is built into Xoco, so its uses are not listed.` : "There is no name here."); toggle("usages", true); const n = r.places.filter(x => !x.decl).length; useHead.textContent = `${r.name}: ${n ? plural(n, "use") : "not used yet"}`; clear(useBox, results(r.places)); }, { key: { idea: ["Alt+F7", "Shift+F12"], code: "Shift+F12" }, when, icon: "references", text: true });
const problemsHere = () => (ed.files.get(ed.current())?.problems || []).filter(p => p.sev !== "hint").sort((a, b) => a.at[0] - b.at[0] || a.at[1] - b.at[1]);
const next = d => () => { const l = problemsHere(), p = ed.editor().getPosition(); if (!l.length) return toast("No mistakes in this file.", "good"); const after = x => x.at[0] > p.lineNumber || x.at[0] === p.lineNumber && x.at[1] > p.column, before = x => x.at[0] < p.lineNumber || x.at[0] === p.lineNumber && x.at[1] < p.column; const x = d > 0 ? l.find(after) || l[0] : [...l].reverse().find(before) || l.at(-1); const e = ed.editor(); e.setPosition({ lineNumber: x.at[0], column: x.at[1] }); e.revealLineInCenterIfOutsideViewport(x.at[0]); e.trigger("go", "editor.action.showHover", null); };
command("go.nextError", "Next mistake", next(1), { key: { idea: "F2", code: "F8" }, when, icon: "arrow-down" }); command("go.prevError", "Previous mistake", next(-1), { key: { idea: "Shift+F2", code: "Shift+F8" }, when, icon: "arrow-up" });
const flat = (ns, d = 0) => ns.flatMap(n => [{ ...n, depth: d }, ...flat(n.kids, d + 1)]);
const stepName = d => () => { const { p } = here(), l = flat(known.get(ed.current())?.outline || []).filter(n => /class|enum|interface|object|function|method/.test(n.kind)), x = d > 0 ? l.find(n => n.at[0] > p.lineNumber) : [...l].reverse().find(n => n.at[0] < p.lineNumber); if (x) { ed.editor().setPosition({ lineNumber: x.at[0], column: x.at[1] }); ed.editor().revealLineInCenterIfOutsideViewport(x.at[0]); } };
command("go.nextFun", "Next function", stepName(1), { key: { idea: "Alt+Down", code: [] }, when, text: true }); command("go.prevFun", "Previous function", stepName(-1), { key: { idea: "Alt+Up", code: [] }, when, text: true });

// ---- bookmarks ----
const marksOf = () => project("bookmarks", []);
const drawMarks = f => { if (!f?.model || f.model.isDisposed()) return; f.bm = f.model.deltaDecorations(f.bm || [], marksOf().filter(b => b.path === f.path && b.line <= f.model.getLineCount()).map(b => ({ range: new monaco.Range(b.line, 1, b.line, 1), options: { glyphMarginClassName: "gmark", stickiness: 1, overviewRuler: { color: "#d08c4a", position: 4 } } }))); f.bmIds = marksOf().filter(b => b.path === f.path && b.line <= f.model.getLineCount()); };
const syncMarks = f => { if (!f.bm?.length) return; let moved = false; f.bm.forEach((id, i) => { const r = f.model.getDecorationRange(id), b = f.bmIds[i]; if (r && b && b.line !== r.startLineNumber) { b.line = r.startLineNumber; moved = true; } }); if (moved) keepMarks(marksOf()); };
const keepMarks = l => import("./core.js").then(c => c.setProject("bookmarks", l));
on("loaded", f => setTimeout(() => drawMarks(f))); on("saved", syncMarks);
command("go.bookmark", "Set or remove a bookmark", async () => { const p = ed.current(), line = ed.editor().getPosition().lineNumber, l = marksOf(), i = l.findIndex(b => b.path === p && b.line === line); if (i >= 0) l.splice(i, 1); else l.push({ path: p, line, text: ed.model().getLineContent(line).trim().slice(0, 100) }); await keepMarks([...l]); for (const f of ed.files.values()) drawMarks(f); }, { key: { idea: "F11", code: "Ctrl+Alt+K" }, when: () => !!ed.current(), icon: "bookmark" });
command("go.bookmarks", "Bookmarks…", () => marksOf().length ? pick({ hint: "Bookmarks", find: async t => marksOf().filter(b => fits(b.text + " " + b.path, t)).map(b => ({ label: b.text || "(empty line)", note: `${b.path}:${b.line}`, icon: "bookmark", run: () => ed.open(b.path, { line: b.line }).catch(fail) })) }) : toast(`No bookmarks yet. ${keyText("go.bookmark")} sets one.`), { key: { idea: "Shift+F11", code: [] }, icon: "bookmark", when: () => !!S.project });

// ---- completion ----
const CK = monaco.languages.CompletionItemKind;
const kinds = { class: CK.Class, object: CK.Module, enum: CK.Enum, interface: CK.Interface, function: CK.Function, method: CK.Method, field: CK.Field, property: CK.Property, variable: CK.Variable, parameter: CK.Variable, constant: CK.Constant, case: CK.EnumMember, type: CK.TypeParameter, keyword: CK.Keyword, module: CK.Module, lambda: CK.Snippet, argument: CK.Property };
export const templates = {
  main: ["function main() {\n    $0\n}", "The start of a program"], fori: ["for (i in 0..<${1:n}) {\n    $0\n}", "Count from 0"], forin: ["for (${1:item} in ${2:items}) {\n    $0\n}", "Go through a list"], forindex: ["for ((i, ${1:item}) in ${2:items}.withIndex()) {\n    $0\n}", "Go through a list with positions"], formap: ["for ((key, value) in ${1:map}) {\n    $0\n}", "Go through a map"],
  pr: ["println($0)", "Print a line"], prv: ["println(\"${1:name}: $${1:name}\")$0", "Print a value with its name"], ifn: ["if (${1:value} != null) {\n    $0\n}", "If there is a value"], ife: ["if (${1:condition}) {\n    $2\n} else {\n    $0\n}", "If and else"], wh: ["while (${1:true}) {\n    $0\n}", "Repeat while"],
  cls: ["class ${1:Name}(${2:name: String}) {\n    $0\n}", "A class"], dcls: ["data class ${1:Name}(${2:x: Int, y: Int})$0", "A class for data"], enm: ["enum ${1:Name} { ${2:First, Second} }$0", "An enum"], intf: ["interface ${1:Name} {\n    function ${2:name}()$0\n}", "An interface"], obj: ["object ${1:Name} {\n    $0\n}", "One single object"], fn: ["function ${1:name}(${2}): ${3:Int} {\n    return $0\n}", "A function with a result"], fe: ["function ${1:name}(${2:x: Int}) = $0", "A short function"], tst: ["test \"${1:it works}\" {\n    assert($0)\n}", "A test"], tc: ["try {\n    $1\n} catch (e) {\n    println(\"Something went wrong: $e\")$0\n}", "Handle an error"], sw: ["when (${1:value}) {\n    $2 -> $3\n    else -> $0\n}", "Choose between cases"], swj: ["switch (${1:value}) {\n    case $2 -> $3;\n    default -> $0;\n}", "Choose between cases, as in Java"], ctor: ["public ${1:Name}(${2:String name}) {\n    this.${3:name} = ${3:name};$0\n}", "A constructor, as in Java"], psvm: ["public static void main(String[] args) {\n    $0\n}", "The start of a program, as in Java"], sout: ["println($0)", "Print a line"], rec: ["record ${1:Name}(${2:int x, int y}) {}$0", "A class for data, as in Java"], read: ["val ${1:answer} = ask(\"${2:Question?} \")$0", "Ask the user"], num: ["val ${1:number} = ask(\"${2:A number?} \").toInt() ?: 0$0", "Ask for a number"], loopask: ["while (true) {\n    val ${1:line} = ask(\"> \")\n    if (${1:line} == \"quit\") break\n    $0\n}", "Ask until the user quits"],
};
export const allTemplates = () => ({ ...templates, ...(get("templates") || {}) });
const postfix = [["if", "if ($E) {\n    $0\n}", "Only if it is true", t => t === "Bool"], ["not", "!$E", "The opposite", t => t === "Bool"], ["else", "if (!$E) {\n    $0\n}", "Only if it is not true", t => t === "Bool"], ["while", "while ($E) {\n    $0\n}", "As long as it is true", t => t === "Bool"], ["val", "val ${1:$N} = $E$0", "Give it a name"], ["var", "var ${1:$N} = $E$0", "Put it in a variable"], ["println", "println($E)", "Print it"], ["return", "return $E", "Give it back"],
  ["for", "for (${1:$O} in $E) {\n    $0\n}", "Go through it", t => /^(List|Set|Map|Range|String)/.test(t)], ["fori", "for (i in $E.indices) {\n    $0\n}", "Go through its positions", t => /^List/.test(t)], ["null", "if ($E == null) {\n    $0\n}", "If there is no value", t => t.endsWith("?")], ["nn", "if ($E != null) {\n    $0\n}", "If there is a value", t => t.endsWith("?")], ["when", "when ($E) {\n    $0\n}", "Choose by its value"], ["par", "($E)$0", "Put brackets around it"], ["str", "\"\\${$E}$0\"", "Put it into text"], ["try", "try {\n    $E$0\n} catch (e) {\n    println(e)\n}", "Handle its errors"], ["throw", "throw $E", "Report it as an error"], ["assert", "assert($E)", "Check that it is true", t => t === "Bool"], ["repeat", "repeat($E) {\n    $0\n}", "Do something this often", t => t === "Int"], ["spawn", "spawn { $E }", "Do it at the same time"]];
/** Where the value before `.if` starts: back over names, dots and brackets. */
function valueStart(s) {
  let i = s.length, deep = 0;
  while (i > 0) { const c = s[i - 1]; if (/[)\]]/.test(c)) deep++; else if (/[([]/.test(c)) { if (!deep) break; deep--; } else if (c === '"') { const k = s.lastIndexOf('"', i - 2); if (k < 0) break; i = k; continue; } else if (!deep && !/[\p{L}\p{N}_.!?]/u.test(c)) break; i--; }
  if (/[<>=!+*/%&|-]\s*$/.test(s.slice(0, i)) && !/[=(,]\s*$/.test(s.slice(0, i).replace(/[<>=!]=\s*$/, "x"))) { const k = s.search(/\S/); const r = s.slice(k); if (!/^(val|var|return|if|while|for|when|println)\b/.test(r)) return k; }
  return i;
}
export async function complete(m, p, manual) {
  const r = await q("complete", m, { ...at(p), imports: get("autoImport") }), text = m.getLineContent(p.lineNumber), stars = get("starred");
  if (r.from == null) return [];
  const range = new monaco.Range(p.lineNumber, r.from, p.lineNumber, r.to), full = new monaco.Range(p.lineNumber, r.from, p.lineNumber, r.end), dot = text[r.from - 2] === ".";
  const rank = i => i.score + (i.fits ? 30 : 0) + Math.min(18, Math.round(6 * Math.log2(1 + (i.used || 0))));
  const list = r.items.map(i => ({ i, n: rank(i) })).sort((a, b) => b.n - a.n), after = text.slice(r.end - 1), typed = text.slice(r.from - 1, r.to - 1).toLowerCase();
  const fit = list.filter(x => x.i.kind !== "keyword" && x.i.label.toLowerCase().startsWith(typed));
  const best = new Set(stars ? fit.filter(x => x.n >= 78 && (x.i.fits || x.i.used > 1)).slice(0, 3) : []);
  const out = list.map((x, k) => {
    const i = x.i, star = best.has(x); let ins = i.insert;
    // A `(` that is already there is not written twice.
    if (/^\s*\(/.test(after) && /\(/.test(ins) && !ins.includes("\n")) ins = ins.slice(0, ins.search(/[<(]/)); else if (/^\s*\{/.test(after) && / \{ .*\}$/.test(ins)) ins = ins.replace(/ \{ .*\}$/, "");
    if (i.kind === "argument" && /^\s*=/.test(after)) ins = i.label.replace(" =", "");
    const c = { label: { label: (star ? "★ " : "") + i.label, detail: i.detail || undefined, description: i.type || undefined }, kind: kinds[i.kind] ?? CK.Text, insertText: ins, insertTextRules: 4, range: { insert: range, replace: full }, sortText: (star ? "0" : "1") + String(k).padStart(5, "0"), filterText: i.filter || i.label, documentation: get("docs") && i.doc ? { value: i.doc } : undefined, additionalTextEdits: i.also ? [{ range: R(i.also.at), text: i.also.text }] : [] };
    if (i.safe && dot) { c.additionalTextEdits.push({ range: new monaco.Range(p.lineNumber, r.from - 1, p.lineNumber, r.from), text: "?." }); c.label.detail = (c.label.detail || "") + "  via ?."; }
    if (/\(\$0\)$|\(\$1/.test(ins)) c.command = { id: "editor.action.triggerParameterHints", title: "" }; else if (/^(import|override|is|in|private|static|abstract|protected) $|\.$/.test(ins) || / -> \$0$/.test(ins)) c.command = { id: "editor.action.triggerSuggest", title: "" };
    if (!i.insert.includes("(") && !i.insert.includes(" ") && /field|variable|parameter|property|constant/.test(i.kind)) c.commitCharacters = [".", ")", "]", ","];
    return c;
  });
  if (r.kind === "names" || !r.kind) { const start = text.slice(0, r.from - 1); if (get("snippets") && (!start.trim() || /[{;]\s*$|->\s*$/.test(start))) for (const [k, [body, about]] of Object.entries(allTemplates())) out.push({ label: { label: k, description: about }, kind: CK.Snippet, insertText: body, insertTextRules: 4, range: { insert: range, replace: full }, sortText: "15" + k, filterText: k, documentation: { value: "```xoco\n" + body.replace(/\$\{\d+:?([^}]*)\}|\$\d/g, "$1") + "\n```" } }); }
  if (dot && get("postfix") && r.of && !/^(Int|Float)$/.test(text.slice(0, r.from - 2).match(/[\p{L}\p{N}_]*$/u)[0])) {
    const line = text.slice(0, r.from - 2), s = valueStart(line), value = line.slice(s), whole = !line.slice(0, s).trim();
    if (value.trim()) { const last = value.replace(/[([].*$/s, "").split(".").pop().replace(/[^\p{L}\p{N}_]/gu, ""), name = r.of.split(/[<?]/)[0], O = last.endsWith("s") && last.length > 2 ? last.slice(0, -1) : "item", N = last && !/^\d/.test(last) && !new RegExp(`^${last}$`).test(value) ? last.replace(/^(get|to|find|make)(?=[A-Z])/, "").replace(/^./, c => c.toLowerCase()) : name.replace(/^./, c => c.toLowerCase());
      for (const [k, body, about, ok] of postfix) { if (ok && !ok(r.of)) continue; if (!whole && !/^(not|par|str|spawn)$/.test(k)) continue; const safe = value.replace(/[$}\\]/g, "\\$&"); out.push({ label: { label: k, description: about }, kind: CK.Snippet, insertText: body.replaceAll("$E", () => safe).replace("$N", N).replace("$O", O), insertTextRules: 4, range, filterText: k, sortText: "3" + k, additionalTextEdits: [{ range: new monaco.Range(p.lineNumber, s + 1, p.lineNumber, r.from), text: "" }] }); }
    }
  }
  return out;
}
monaco.languages.registerCompletionItemProvider(L, { triggerCharacters: [".", " ", ":", "(", "$"], async provideCompletionItems(m, p, ctx) {
  if (!isX(m)) return null;
  const before = m.getLineContent(p.lineNumber).slice(0, p.column - 1);
  if (ctx.triggerCharacter === " " && !/(\b(import|return|override|is|in|own|mut|mutate|private|throw)|[=:(,]|->|==|!=|&&|\|\|) $/.test(before)) return null;
  if (ctx.triggerCharacter === "(" && !/(\b(when|if|for|while) ?|[\p{L}\p{N}_>])\($/u.test(before)) return null;
  if (/\.\.$/.test(before) || /\d\.$/.test(before)) return null;
  try { return { suggestions: await complete(m, p, ctx.triggerKind === 0), incomplete: false }; } catch (e) { console.warn(e); return null; }
} });
monaco.languages.registerInlineCompletionsProvider(L, { async provideInlineCompletions(m, p, ctx, token) {
  if (!isX(m)) return { items: [] };
  const turn = ++inlineTurn, auto = ctx.triggerKind === 0; if (auto) { await new Promise(r => setTimeout(r, 180)); if (turn !== inlineTurn || token.isCancellationRequested) return { items: [] }; }
  if (get("wholeLine") || !auto) { const r = await q("rest", m, at(p)).catch(() => null); if (r?.text) return { items: [{ insertText: r.text, range: new monaco.Range(p.lineNumber, p.column, p.lineNumber, p.column + r.over) }] }; }
  if (get("ai.lines") && get("ai.kind") !== "off") { const { line } = await import("./ai.js"); const t = await line?.(m, p, token).catch(() => null); if (t && !token.isCancellationRequested) return { items: [{ insertText: t, range: new monaco.Range(p.lineNumber, p.column, p.lineNumber, p.column) }] }; }
  return { items: [] };
}, freeInlineCompletions() {}, disposeInlineCompletions() {} });

// ---- changing code ----
/** Carry out changes, also in files that are not open. */
export async function apply(edits, o = {}) {
  const by = new Map(); for (const e of edits) (by.get(e.path) || by.set(e.path, []).get(e.path)).push(e);
  for (const [p, es] of by) {
    let f = ed.files.get(p); const open = !!f;
    if (!f) { try { f = await ed.load(p); } catch { await api("create", { path: p, text: "" }); f = await ed.load(p); } }
    const e = ed.editor(), ops = es.map(x => ({ range: R(x.at), text: x.text, forceMoveMarkers: true }));
    f.model.pushStackElement();
    if (e?.getModel() === f.model) { e.executeEdits("change", ops); } else f.model.pushEditOperations([], ops, () => null);
    f.model.pushStackElement();
    if (!open || p !== ed.current()) { await ed.save(p, true); if (!open && !ed.groups.some(g => g.tabs.includes(p))) ed.forget(p); }
  }
  return by.size;
}
const fixesAt = async (m, r) => (await q("fixes", m, { line: r.startLineNumber, col: r.startColumn, endLine: r.endLineNumber, endCol: r.endColumn }));
monaco.editor.registerCommand("xoco.apply", (_, edits) => apply(edits).catch(fail));
monaco.editor.registerCommand("xoco.run", (_, id, ...a) => exec(id, ...a));
monaco.languages.registerCodeActionProvider(L, { async provideCodeActions(m, r, ctx) {
  if (!isX(m)) return null; const l = await fixesAt(m, r).catch(() => []);
  const actions = l.map(x => ({ title: x.title.replace(/`/g, ""), kind: x.kind === "refactor" ? "refactor.rewrite" : "quickfix", isPreferred: !!x.best, diagnostics: ctx.markers.filter(k => x.msg && k.message.startsWith(x.msg)), command: { id: "xoco.apply", title: "", arguments: [x.edits] } }));
  for (const k of ctx.markers) { const lib = /: xoco add ([\w-]+)/.exec(k.message)?.[1]; if (lib) actions.unshift({ title: `Get the library ${lib}`, kind: "quickfix", isPreferred: true, diagnostics: [k], command: { id: "xoco.run", title: "", arguments: ["libs.add", lib] } }); }
  if (ctx.markers.length && get("explain")) actions.push({ title: "Explain this mistake", kind: "quickfix", command: { id: "xoco.run", title: "", arguments: ["code.explain", ctx.markers[0].code] } });
  if (ctx.markers.length && get("ai.kind") !== "off") actions.push({ title: "Ask the assistant to repair it", kind: "quickfix", command: { id: "xoco.run", title: "", arguments: ["ai.fix"] } });
  if (!r.isEmpty()) for (const id of ["code.extractVal", "code.extractFun", "code.surround"]) actions.push({ title: commandTitle(id), kind: "refactor", command: { id: "xoco.run", title: "", arguments: [id] } });
  return { actions, dispose() {} };
} }, { providedCodeActionKinds: ["quickfix", "refactor", "refactor.rewrite"] });
const commandTitle = id => ({ "code.extractVal": "Give this value a name…", "code.extractFun": "Make this a function…", "code.surround": "Surround with…" })[id];
const E = (id, title, run, key, icon) => command("code." + id, title, run, { key, icon, when, text: true });
E("fix", "Show fixes and ideas", () => ed.editor().trigger("menu", "editor.action.quickFix", null), { idea: "Alt+Enter", code: "Ctrl+." }, "lightbulb");
command("code.format", "Tidy the code", async f => { const m = f?.model || ed.model(); if (!isX(m)) return; const r = await q("format", m, { width: get("tabSize") }); if (r.broken) return f?.model ? null : toast("A text or a comment is not closed, so the file cannot be tidied yet.", "error"); if (r.same) return; await put(m, r.text); }, { key: { idea: "Ctrl+Alt+L", code: "Alt+Shift+F" }, icon: "list-flat", when });
/** Take over a whole new text, but touch only the lines that differ. */
export function put(m, text) {
  const a = m.getValue().split(/\r?\n/), b = text.split(/\r?\n/); let i = 0, j = 0;
  if (a.length === b.length) { const ops = []; a.forEach((l, n) => { if (l !== b[n]) ops.push({ range: new monaco.Range(n + 1, 1, n + 1, l.length + 1), text: b[n] }); }); m.pushStackElement(); m.pushEditOperations([], ops, () => null); m.pushStackElement(); return; }
  while (i < a.length && i < b.length && a[i] === b[i]) i++; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const end = a.length - j, ins = b.slice(i, b.length - j).join("\n");
  m.pushStackElement(); m.pushEditOperations([], [i < end ? { range: new monaco.Range(i + 1, 1, end, a[end - 1].length + 1), text: ins } : { range: new monaco.Range(i + 1, 1, i + 1, 1), text: ins + "\n" }], () => null);
  if (i < end && !ins && b.length - j <= i) m.pushEditOperations([], [{ range: new monaco.Range(i + 1, 1, Math.min(i + 2, m.getLineCount()), 1), text: "" }], () => null); m.pushStackElement();
}
E("imports", "Tidy the imports", async () => { const r = await q("imports", ed.model()); if (!r.edits.length) return toast("The imports are in order.", "good"); await apply(r.edits); if (r.removed) toast(`Removed ${plural(r.removed, "import")} that nothing used.`, "good"); }, { idea: "Ctrl+Alt+O", code: "Alt+Shift+O" }, "references");
const sel = () => { const e = ed.editor(), s = e.getSelection(); return { line: s.startLineNumber, col: s.startColumn, endLine: s.endLineNumber, endCol: s.endColumn }; };
const agree = async (r, title) => !r.warn?.length || await confirm(title || "This would cause mistakes", r.warn.slice(0, 6).join("\n"), "Do it anyway", true);
E("rename", "Rename…", async () => {
  const { m, p } = here(), w = m.getWordAtPosition(p); if (!w) return toast("Put the cursor on a name first.");
  const first = await q("rename", m, { ...at(p), name: w.word });
  const n = await ask(`Rename ${w.word}`, w.word, { ok: "Rename", note: `${plural(first.edits.length, "place")} in ${plural(first.files, "file")}`, check: v => /^[\p{L}_][\p{L}\p{N}_]*$/u.test(v) && !keywords.includes(v) ? null : "This cannot be a name." });
  if (!n || n === w.word) return; const r = await q("rename", m, { ...at(p), name: n }); if (!await agree(r)) return; await apply(r.edits); toast(`Renamed ${plural(r.edits.length, "place")}.`, "good");
}, { idea: "Shift+F6", code: "F2" }, "edit");
const extract = what => async () => {
  const m = ed.model(), a = { what, ...sel() }, first = await q("refactor", m, a), all = el("input", { type: "checkbox", checked: first.count > 1 }), i = el("input", { type: "text", value: first.name, spellcheck: false, style: "width:100%" }), note = el(".red", { style: "min-height:20px" });
  await dialog(what === "val" ? "Give it a name" : what === "const" ? "Make a constant" : "Make a function", el("div", { style: "width:420px" }, i, first.count > 1 ? el("label.row", { style: "margin-top:10px" }, all, `Everywhere (${first.count} times)`) : null, first.type ? el(".dim", { style: "margin-top:8px" }, "Type: " + first.type) : null, note), [["Cancel", () => undefined], ["OK", async () => {
    if (!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(i.value) || keywords.includes(i.value)) { note.textContent = "This cannot be a name."; return false; }
    const r = await q("refactor", m, { ...a, name: i.value, all: all.checked && first.count > 1 }); if (!await agree(r)) return false; await apply(r.edits);
  }, "main"]]).result; ed.editor()?.focus();
};
E("extractVal", "Give this value a name…", extract("val"), { idea: "Ctrl+Alt+V", code: [] }, "symbol-variable"); E("extractConst", "Make a constant…", extract("const"), { idea: "Ctrl+Alt+C", code: [] }, "symbol-constant"); E("extractFun", "Make a function out of this…", extract("fun"), { idea: "Ctrl+Alt+M", code: [] }, "symbol-method");
E("inline", "Put its value in place", async () => { const r = await q("refactor", ed.model(), { what: "inline", ...sel() }); if (await agree(r)) await apply(r.edits); }, { idea: "Ctrl+Alt+N", code: [] }, "fold");
E("safeDelete", "Delete, if nothing needs it", async () => { const r = await q("refactor", ed.model(), { what: "safeDelete", ...sel() }); if (r.uses.length && !await dialog(`${r.name} is still used`, el("div", { style: "width:620px;max-height:300px;overflow:auto" }, results(r.uses)), [["Keep it", () => undefined, "main"], ["Delete anyway", () => true, "danger"]]).result) return; await apply(r.edits); toast(`Deleted ${r.name}.`, "good"); }, { idea: "Alt+Delete", code: [] }, "trash");
E("move", "Move to another file…", async () => { const { files } = await import("./tree.js"), me = ed.current(), list = files().filter(p => p.endsWith(".xoco") && p !== me); pick({ hint: "Move it to which file? A new name makes a new file.", find: async t => { const f = list.filter(p => fits(p, t)).map(p => ({ label: p, icon: "file", run: () => run(p) })); const n = t && (t.endsWith(".xoco") ? t : t + ".xoco"); if (n && !list.includes(n) && /^[\w\-/]+\.xoco$/.test(n)) f.push({ label: n, note: "a new file", icon: "new-file", run: () => run(n) }); return f; } }); const run = async to => { try { const r = await q("refactor", ed.model(), { what: "move", ...sel(), to }); if (!await agree(r)) return; await apply(r.edits); toast(`Moved ${r.name} to ${to}.`, "good", [["Open it", () => ed.open(to)]]); } catch (e) { fail(e); } }; }, { idea: "F6", code: [] }, "file-symlink-file");
E("signature", "Change parameters…", async () => {
  const m = ed.model(), s = await q("refactor", m, { what: "signatureOf", ...sel() }), rows = s.params.map((p, old) => ({ ...p, old, value: "" })), box = el("div");
  const inp = (r, k, w, hint) => el("input", { type: "text", value: r[k], placeholder: hint, spellcheck: false, style: `width:${w}px`, oninput: e => r[k] = e.target.value });
  const draw = () => clear(box, el(".row.dim", {}, el("span", { style: "width:70px" }, "Words"), el("span", { style: "width:130px" }, "Name"), el("span", { style: "width:150px" }, "Type"), el("span", { style: "width:100px" }, "Usual value"), el("span", {}, "Value for old calls")), rows.map((r, i) => el(".row", { style: "margin:5px 0" }, inp(r, "words", 70, ""), inp(r, "name", 130, "name"), inp(r, "type", 150, "Int"), inp(r, "default", 100, "none"), r.old == null ? inp(r, "value", 110, "0") : el("span", { style: "width:110px" }), ib("arrow-up", "Move up", () => { if (i) { rows.splice(i - 1, 0, rows.splice(i, 1)[0]); draw(); } }), ib("arrow-down", "Move down", () => { rows.splice(i + 1, 0, rows.splice(i, 1)[0]); draw(); }), ib("trash", "Remove", () => { rows.splice(i, 1); draw(); }))), el("button.btn", { type: "button", onclick: () => { rows.push({ old: null, words: "", name: "", type: "Int", default: "", value: "" }); draw(); } }, "Add a parameter")); draw();
  const target = (await ed.load(s.path)).model;
  dialog(`Parameters of ${s.name}`, box, [["Cancel", () => undefined], ["Change", async () => { if (rows.some(r => !/^[\p{L}_][\p{L}\p{N}_]*$/u.test(r.name) || !r.type.trim())) { toast("Every parameter needs a name and a type.", "error"); return false; } const r = await q("refactor", target, { what: "signature", line: s.line, col: s.col, params: rows }); if (!await agree(r)) return false; await apply(r.edits); }, "main"]], { style: "width:700px" });
}, { idea: "Ctrl+F6", code: [] }, "symbol-parameter");
const stubs = (title, need) => async () => { const { m, p } = here(), g = await q("generate", m, at(p)); if (!g.class) return toast("Put the cursor inside a class first."); const l = g.stubs.filter(s => !need || s.needed); if (!l.length) return toast(need ? "This class has everything it needs." : "There is nothing to replace: this class has no parent or interface."); const on = new Set(l.filter(s => s.needed).map(s => s.id)); dialog(`${title} in ${g.class}`, el("div", { style: "width:600px;max-height:50vh;overflow:auto" }, l.map(s => el("label.item", { style: "height:30px" }, el("input", { type: "checkbox", checked: on.has(s.id), onchange: e => e.target.checked ? on.add(s.id) : on.delete(s.id) }), el("span.mono.n", {}, s.head.replace("override ", "")), el("span.dim.grow", { style: "text-align:right" }, s.from)))), [["Cancel", () => undefined], ["Write them", async () => { if (!on.size) return false; const r = await q("generate", m, { ...at(p), override: [...on] }); await apply(r.edits); }, "main"]]); };
E("override", "Replace functions of the parent…", stubs("Replace functions", false), { idea: "Ctrl+O", code: [] }, "type-hierarchy-super"); E("implement", "Write missing functions…", stubs("Missing functions", true), { idea: "Ctrl+I", code: [] }, "symbol-interface");
E("generate", "Generate…", async () => { const { m, p } = here(), g = await q("generate", m, at(p)); const l = [...(g.stubs.some(s => s.needed) ? [item("code.implement")] : []), ...(g.stubs.length ? [item("code.override")] : []), ...g.parts.map(x => [x.title.replace(/`/g, ""), () => apply(x.edits).catch(fail), { icon: "add" }])]; if (!l.length) return toast("There is nothing to generate here. Try it inside a class."); const v = ed.editor(), c = v.getScrolledVisiblePosition(p), r = v.getDomNode().getBoundingClientRect(); menu([{ head: "Generate" }, ...l], { x: r.left + c.left, y: r.top + c.top + c.height }); }, { idea: "Alt+Insert", code: [] }, "add");
const around = [["if", "if (${1:true}) {\n$S\n}"], ["if / else", "if (${1:true}) {\n$S\n} else {\n    $0\n}"], ["while", "while (${1:true}) {\n$S\n}"], ["for", "for (${1:i} in ${2:1..10}) {\n$S\n}"], ["repeat", "repeat(${1:3}) {\n$S\n}"], ["try / catch", "try {\n$S\n} catch (e) {\n    println(\"Something went wrong: \\$e\")$0\n}"], ["function", "function ${1:name}() {\n$S\n}"], ["spawn", "spawn {\n$S\n}"], ["test", "test \"${1:it works}\" {\n$S\n}"], ["println( )", "println($V)"], ["( )", "($V)"], ["{ }", "{\n$S\n}"]];
const atCursor = () => { const v = ed.editor(), c = v.getScrolledVisiblePosition(v.getPosition()) || { left: 60, top: 60, height: 20 }, r = v.getDomNode().getBoundingClientRect(); return { x: r.left + c.left, y: r.top + c.top + c.height }; };
E("surround", "Surround with…", () => { const e = ed.editor(), m = e.getModel(); let s = e.getSelection(); menu([{ head: "Surround with" }, ...around.map(([n, body]) => [n, () => {
  const inline = body.includes("$V"); if (!inline || s.isEmpty()) { const last = s.endColumn === 1 && s.endLineNumber > s.startLineNumber ? s.endLineNumber - 1 : s.endLineNumber; s = new monaco.Selection(s.startLineNumber, m.getLineFirstNonWhitespaceColumn(s.startLineNumber) || 1, last, m.getLineMaxColumn(last)); }
  const code = m.getValueInRange(s).replace(/\r/g, ""), pad = " ".repeat(s.startColumn - 1), safe = code.split("\n").map(l => l.startsWith(pad) ? l.slice(pad.length) : l.trimStart()).map(l => l ? "    " + l : l).join("\n").replace(/[$}\\]/g, "\\$&"); e.setSelection(s);
  e.getContribution("snippetController2").insert(inline ? body.replace("$V", () => code.replace(/[$}\\]/g, "\\$&")) : body.replace("$S", () => safe)); e.focus();
}])], atCursor()); }, { idea: "Ctrl+Alt+T", code: [] }, "surround-with");
E("template", "Insert a template…", () => pick({ hint: "Which template?", find: async t => Object.entries(allTemplates()).filter(([k, v]) => fits(k + " " + v[1], t)).map(([k, [body, about]]) => ({ label: k, note: about, icon: "symbol-snippet", run: () => { const e = ed.editor(); e.focus(); e.getContribution("snippetController2").insert(body); } })) }), { idea: "Ctrl+J", code: [] }, "symbol-snippet");
command("code.exportHtml", "Save as a web page…", async () => { const m = ed.model(), html = await monaco.editor.colorize(m.getValue(), m.getLanguageId(), {}), css = [...document.querySelectorAll("style")].map(s => s.textContent).filter(t => t.includes(".mtk")).join("\n"), name = ed.current().replace(/\.\w+$/, "") + ".html"; const page = `<!DOCTYPE html>\n<meta charset="utf-8"><title>${base(ed.current())}</title>\n<style>body{background:${getComputedStyle(document.body).getPropertyValue("--bg")};color:${getComputedStyle(document.body).getPropertyValue("--text")};font:14px/1.6 Consolas,monospace;padding:24px;white-space:pre}\n${css}</style>\n${html}`; await api("write", { path: name, text: page }); toast(`Saved as ${name}.`, "good", [["Show it", () => api("reveal", { path: name })]]); }, { icon: "globe", when: () => !!ed.current() });

// ---- problems ----
let probBox, probHead, filter = "all";
tool("problems", "Problems", "warning", "bottom", () => el(".tool", {}, el("header", {}, el("b", {}, "Problems"), probHead = el(".tabs2"), el(".grow"), ib("refresh", "Check the whole project", () => exec("code.checkAll"))), probBox = el(".body")), { key: { idea: "Alt+6", code: "Ctrl+Shift+M" }, shown: () => paintProblems(), badge: () => [...allProblems()].reduce((n, [, l]) => n + l.filter(p => p.sev === "error").length, 0) });
function allProblems() { const all = new Map(others); for (const f of ed.files.values()) if (f.problems?.length) all.set(f.path, f.problems); else all.delete(f.path); return all; }
let lastBadge = -1;
function paintProblems() {
  const all = allProblems(); let e = 0, w = 0; for (const l of all.values()) for (const p of l) p.sev === "error" ? e++ : p.sev === "warning" ? w++ : 0;
  setStatus("problems", e || w ? `${e} · ${w}` : "No problems", e || w ? `${plural(e, "mistake")}, ${plural(w, "warning")}` : "Everything is fine", () => toggle("problems"), e ? "error" : w ? "warning" : "pass");
  if (lastBadge !== e) { lastBadge = e; strips(); } emit("problems", all);
  if (!probBox?.isConnected) return;
  const tab = (id, t) => el("button" + (filter === id ? ".on" : ""), { onclick: () => { filter = id; paintProblems(); } }, t); clear(probHead, tab("all", "All"), tab("file", "This file"), tab("error", `Mistakes ${e || ""}`), tab("warning", `Warnings ${w || ""}`));
  const me = ed.current(), rows = [...all].filter(([p]) => filter !== "file" || p === me).map(([p, l]) => [p, l.filter(x => x.sev !== "hint" && (!/error|warning/.test(filter) || x.sev === filter))]).filter(x => x[1].length).sort((a, b) => (b[0] === me) - (a[0] === me) || a[0].localeCompare(b[0]));
  clear(probBox, rows.length ? rows.map(([p, l]) => [el(".item", { onclick: () => ed.open(p) }, fileIcon(p), el("b.n", {}, base(p)), el("span.dim", {}, `${p.includes("/") ? p.slice(0, p.lastIndexOf("/")) + "  " : ""}${l.length}`)), l.sort((a, b) => a.at[0] - b.at[0]).map(x => el(".item.prob", { onclick: () => ed.open(p, { line: x.at[0], col: x.at[1], endLine: x.at[2], end: x.at[3] }), oncontextmenu: ev => { ev.preventDefault(); menu([["Go there", () => ed.open(p, { line: x.at[0], col: x.at[1] })], ["Show fixes", async () => { await ed.open(p, { line: x.at[0], col: x.at[1] }); exec("code.fix"); }, { icon: "lightbulb" }], ["Explain this", () => exec("code.explain", x.code), { icon: "mortar-board" }], ["Ask the AI assistant", () => exec("ai.ask", `Why do I get this mistake, and how do I fix it?\n\n${x.msg}`), { icon: "sparkle" }], ["Copy", () => navigator.clipboard.writeText(`${p}:${x.at[0]}: ${x.msg}${x.help ? "\n  hint: " + x.help : ""}`), { icon: "copy" }]], ev); } }, icon(x.sev === "error" ? "error" : "warning", x.sev === "error" ? "red" : "yellow"), el("span.n", {}, ticks(x.msg), x.help ? el("span.dim", {}, "  ", ticks(x.help)) : null), el("span.dim", { style: "margin-left:auto;padding-left:12px" }, `line ${x.at[0]}`)))]) : el(".empty", {}, icon("pass", "green"), el("div", { style: "margin-top:6px" }, "No problems found.")));
}
/** `code` in a sentence. */
export const ticks = s => s.split("`").map((p, i) => i % 2 ? el("code.tick", {}, p) : p);
on("active", () => { paintProblems(); if (isShown("structure")) drawStructure(); crumbs(); });
async function checkAll(quiet) { const r = await api("checkAll"); others.clear(); for (const x of r) others.set(x.path, x.problems.map(p => ({ ...p, sev: level(p.code, p.sev) })).filter(p => p.sev !== "off")); for (const f of ed.files.values()) if (f.model && f.path.endsWith(".xoco")) others.delete(f.path); paintProblems(); if (!quiet) { toggle("problems", true); const n = [...allProblems().values()].flat().length; toast(n ? `Found ${plural(n, "problem")}.` : "The whole project is fine.", n ? "" : "good"); } }
command("code.checkAll", "Check the whole project", () => checkAll(false), { icon: "checklist", when: () => !!S.project });
command("code.explain", "Explain this mistake", async code => { const c = code || problemsHere().find(p => p.at[0] === ed.editor().getPosition().lineNumber)?.code; if (!c) return toast("There is no mistake on this line."); (await import("./learn.js")).explain(c); }, { icon: "mortar-board", when });

// ---- structure and where the cursor is ----
let strBox, strFind;
tool("structure", "Structure", "list-tree", "left", () => el(".tool", {}, el("header", {}, el("b", {}, "Structure"), el(".grow"), ib("sort-precedence", "By name or by position", e => { byName = !byName; e.currentTarget.classList.toggle("on", byName); drawStructure(); })), el("div", { style: "padding:0 10px 6px" }, strFind = el("input", { type: "search", placeholder: "Filter", style: "width:100%", oninput: () => drawStructure() })), strBox = el(".body", { role: "tree" })), { key: { idea: "Alt+7", code: [] }, shown: () => drawStructure() });
let byName = false;
function drawStructure() {
  if (!strBox) return; const p = ed.current(), o = known.get(p)?.outline, line = ed.editor()?.getPosition()?.lineNumber || 0, t = strFind.value;
  if (!o) return clear(strBox, el(".empty", {}, p ? "Nothing to show for this file." : "Open a file to see what is in it."));
  let l = flat(byName ? sortNames(o) : o); if (t) l = l.filter(n => fits(n.name, t)); const me = [...l].filter(n => n.all[0] <= line && line <= n.all[2]).pop();
  clear(strBox, l.length ? l.map(n => el(".item" + (n === me ? ".on" : ""), { style: `padding-left:${10 + n.depth * 16}px`, onclick: () => { ed.open(p, { line: n.at[0], col: n.at[1] }); } }, kindIcon(n.kind), el("span.n", {}, n.name, el("span.dim", {}, n.detail)), n.private ? icon("lock", "dim") : null)) : el(".empty", {}, "Nothing here yet."));
}
const sortNames = ns => [...ns].sort((a, b) => a.name.localeCompare(b.name)).map(n => ({ ...n, kids: sortNames(n.kids) }));
command("code.structure", "Parts of this file", () => pick({ hint: "Go to a part of this file", find: async t => flat(known.get(ed.current())?.outline || []).map(n => [n, fits(n.name, t)]).filter(x => x[1] > 0).sort((a, b) => t ? b[1] - a[1] : 0).map(([n]) => ({ label: (t ? "" : "\u2003".repeat(n.depth)) + n.name, note: n.detail, kind: n.kind, run: () => ed.open(ed.current(), { line: n.at[0], col: n.at[1] }) })) }), { key: { idea: "Ctrl+F12", code: "Ctrl+Shift+O" }, when, icon: "list-tree" });
function crumbs() {
  for (const g of ed.groups) { if (!g.at) continue; const line = g.ed.getPosition()?.lineNumber || 1, path = []; let ns = known.get(g.at)?.outline || [];
    for (;;) { const n = ns.find(x => x.all[0] <= line && line <= x.all[2]); if (!n) break; path.push([n, ns]); ns = n.kids; }
    const parts = [...g.at.split("/").map((p, i, a) => i === a.length - 1 ? el("span", { onclick: () => exec("code.structure") }, p) : el("span", { onclick: () => emit("reveal", g.at) }, p)), ...path.map(([n, sib]) => el("span.row", { style: "gap:4px", onclick: e => menu(sib.map(s => [s.name, () => ed.open(g.at, { line: s.at[0], col: s.at[1] }), { on: s === n }]), e.currentTarget) }, kindIcon(n.kind), n.name))];
    clear(g.crumbs, parts.flatMap((p, i) => i ? [icon("chevron-right"), p] : [p])); }
}
on("cursor", later(() => { crumbs(); if (isShown("structure")) drawStructure(); }, 120));

// ---- hierarchy ----
let hierBox, hierHead;
tool("hierarchy", "Hierarchy", "type-hierarchy", "right", () => el(".tool", {}, el("header", {}, el("b", {}, "Hierarchy"), hierHead = el("span.dim")), hierBox = el(".body", {}, el(".empty", {}, `Put the cursor on a class or function and press ${keyText("code.hierarchy")}.`))));
E("hierarchy", "Show parents, children or callers", async () => {
  const { m, p } = here(), h = await q("hierarchy", m, at(p)); if (!h) return toast("Put the cursor on a class or function first."); toggle("hierarchy", true);
  const row = (n, d, extra) => el(".item" + (extra || ""), { style: `padding-left:${10 + d * 18}px`, onclick: () => { const t = n.use || n; if (t.path) ed.open(t.path, { line: t.line, col: t.col }).catch(fail); } }, kindIcon(n.kind), el("span.n", {}, n.name), el("span.dim.grow.clip", {}, n.path ? `${n.path}:${(n.use || n).line}` : "built in"));
  if (h.kind === "calls") { hierHead.textContent = "who calls it"; const more = (n, d, seen) => { const box = el("div"), r = row(n, d); const b = icon("chevron-right", "arrow"); r.prepend(b); let done; b.onclick = async e => { e.stopPropagation(); if (done) { box.hidden = !box.hidden; } else { done = true; const f = await ed.load(n.path), k = await q("hierarchy", f.model, { line: n.line, col: n.col }); clear(box, k.kids.length ? k.kids.map(x => more(x, d + 1)) : el(".item.dim", { style: `padding-left:${28 + d * 18}px` }, "nobody")); } b.className = "codicon arrow codicon-chevron-" + (box.hidden ? "right" : "down"); }; return el("div", {}, r, box); }; clear(hierBox, row(h.root, 0, ".on"), h.kids.length ? h.kids.map(k => more(k, 1)) : el(".empty", {}, "Nothing calls it.")); return; }
  hierHead.textContent = "parents and children"; const walk = (n, d) => [row(n, d, d === h.up.length ? ".on" : ""), n.kids.map(k => walk(k, d + 1))]; clear(hierBox, [...h.up].reverse().map((u, i) => row(u, i)), walk(h.root, h.up.length));
}, { idea: ["Ctrl+H", "Ctrl+Alt+H"], code: "Alt+Shift+H" }, "type-hierarchy");

// ---- the menu on the right mouse button ----
on("context", ({ group, event, position }) => {
  if (position && !group.ed.getSelection().containsPosition(position)) group.ed.setPosition(position);
  const x = when(), h = ed.editor()?.getSelection(), some = h && !h.isEmpty(); const more = []; emit("contextItems", more);
  const sub = (title, ic, ids) => [title, () => menu(ids.map(i => i === "-" ? i : item(i)), event), { icon: ic, note: "›" }];
  menu([x && item("code.fix"), x && item("go.definition"), x && item("go.usages"), x && sub("Go to", "compass", ["go.implementations", "go.parent", "go.type", "code.hierarchy", "code.structure"]), "-", x && item("code.rename"), x && sub("Refactor", "wand", ["code.extractVal", "code.extractFun", "code.extractConst", "code.inline", "code.signature", "code.move", "code.safeDelete"]), x && item("code.generate"), x && some && item("code.surround"), x && item("code.format"), "-", item("edit.cut"), item("edit.copy"), item("edit.paste"), "-", x && item("run.file", { title: `Run ${base(group.at)}` }), x && item("debug.file", { title: `Debug ${base(group.at)}` }), ...more, "-", ["Local history…", () => emit("history", group.at), { icon: "history" }], item("git.blame"), get("ai.kind") !== "off" && sub("Ask the assistant", "sparkle", ["ai.explain", "ai.fix", "ai.tests", "ai.better", "ai.ask"])], event);
});
export { flat };

// The basics every part uses: talking to the program, building the screen, commands, settings.
const key = location.hash.slice(1) || sessionStorage.key0 || "";
if (location.hash) { sessionStorage.key0 = key; history.replaceState(null, "", "/"); }

export async function api(name, args = {}) {
  const r = await fetch("/api/" + name, { method: "POST", headers: { "X-Xoco-Key": key }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

// ---- news from the program and between parts ----
const hearers = {};
export function on(type, f) { (hearers[type] ??= []).push(f); return () => { hearers[type] = hearers[type].filter(g => g !== f); }; }
export function emit(type, data) { for (const f of hearers[type] || []) { try { f(data); } catch (e) { console.error(type, e); } } }
export function connect() {
  const es = new EventSource("/events?key=" + key);
  es.onmessage = m => { const d = JSON.parse(m.data); emit(d.type, d); };
  es.onerror = () => emit("lost");
  es.onopen = () => emit("connected");
}

// ---- building elements ----
export function el(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split(".");
  const e = document.createElement(name || "div");
  if (cls.length) e.className = cls.join(" ");
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "style") e.style.cssText = v;
    else if (k === "class") e.className += " " + v;
    else if (k in e && k !== "list") e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.flat(9).filter(k => k != null && k !== false));
  return e;
}
export const icon = (n, cls = "") => el("i.codicon.codicon-" + n.replace("~", ".codicon-modifier-") + (cls ? "." + cls : ""));
export const ib = (n, title, onclick, cls = "") => el("button.ib" + (cls ? "." + cls : ""), { title, onclick, "aria-label": title }, icon(n));
export const clear = (e, ...kids) => { e.replaceChildren(...kids.flat(9).filter(k => k != null && k !== false)); return e; };
export const base = p => p.split("/").pop();
export const dir = p => p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "";
export const join = (d, n) => d ? d + "/" + n : n;
export const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
export function later(f, ms) { let t = null, last = []; const go = () => { t = null; return f(...last); }, g = (...a) => { last = a; clearTimeout(t); t = setTimeout(go, ms); }; g.stop = () => { clearTimeout(t); t = null; }; g.now = async () => { if (t !== null) { clearTimeout(t); await go(); } }; return g; }
export function ago(ms) {
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return "just now"; if (s < 3600) return plural(Math.floor(s / 60), "minute") + " ago"; if (s < 86400) return plural(Math.floor(s / 3600), "hour") + " ago";
  return new Date(ms).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

// ---- the project and settings that are open ----
export const S = { project: null, settings: {}, defaults: {}, recent: [], home: "", version: "" };
/** A setting: the project's own value wins, then the user's, then the default. */
export const get = id => S.project?.settings?.editor?.[id] ?? S.settings[id] ?? S.defaults[id];
const keep = later(() => api("saveSettings", { settings: S.settings }).catch(e => fail(e)), 300);
export function set(id, v) {
  if (JSON.stringify(v) === JSON.stringify(S.defaults[id])) delete S.settings[id]; else S.settings[id] = v;
  keep(); emit("setting", id);
}
const keepProject = later(() => S.project && api("saveProject", { settings: S.project.settings }).catch(e => fail(e)), 300);
/** Saves what was changed a moment ago, before the project changes. */
export const flush = () => Promise.all([keep.now(), keepProject.now()]);
export const project = (k, d) => S.project?.settings?.[k] ?? d;
export function setProject(k, v) { if (!S.project) return; (S.project.settings ??= {})[k] = v; keepProject(); emit("projectSetting", k); }

// ---- commands and keys ----
export const commands = new Map();
/** key: { idea: "Ctrl+B", code: "F12" } or one text for both. */
export function command(id, title, run, opts = {}) { commands.set(id, { id, title, run, group: id.split(".")[0], ...opts }); }
export async function exec(id, ...args) {
  const c = commands.get(id);
  if (!c || (c.when && !c.when())) return;
  try { return await c.run(...args); } catch (e) { fail(e); }
}
export function keysOf(id) {
  const own = get("keys")?.[id];
  if (own !== undefined) return own ? [].concat(own) : [];
  const k = commands.get(id)?.key;
  if (!k) return [];
  return [].concat(typeof k === "object" && !Array.isArray(k) ? k[get("keymap")] ?? k.idea ?? [] : k);
}
export const keyText = id => keysOf(id)[0] || "";
export function chord(e) {
  let k = e.key;
  if (/^(Control|Shift|Alt|Meta|AltGraph)$/.test(k)) return "";
  if (e.code.startsWith("Digit")) k = e.code.slice(5); else if (e.code.startsWith("Key")) k = e.code.slice(3); else if (e.code.startsWith("Numpad") && k.length === 1) k = k; else if (e.code === "Space") k = "Space";
  k = { ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right", Escape: "Esc", "?": "/", ":": ";", "_": "-", "+": "=", "{": "[", "}": "]", "|": "\\", "<": ",", ">": "." }[k] || k;
  if (k.length === 1) k = k.toUpperCase();
  return (e.ctrlKey || e.metaKey ? "Ctrl+" : "") + (e.altKey ? "Alt+" : "") + (e.shiftKey ? "Shift+" : "") + k;
}
let shiftAt = 0;
export function listenKeys() {
  window.addEventListener("keydown", e => {
    if (e.key === "Shift" && !e.repeat && !e.ctrlKey && !e.altKey) {
      if (e.timeStamp - shiftAt < 320) { shiftAt = 0; exec("search.everywhere"); } else shiftAt = e.timeStamp;
      return;
    }
    shiftAt = 0;
    const c = chord(e);
    if (!c || document.querySelector(".catching")) return;
    const typing = e.target.closest?.("input, textarea, select, .xterm") && !e.target.closest(".monaco-editor");
    const found = [];
    for (const cmd of commands.values()) if (keysOf(cmd.id).includes(c)) found.push(cmd);
    const cmd = found.find(x => (!x.when || x.when()) && !(typing && (x.text || !/^(Ctrl|Alt|F\d|Shift\+F)/.test(c))));
    if (!cmd || (document.querySelector(".shade") && !cmd.modal)) return;
    e.preventDefault(); e.stopPropagation(); exec(cmd.id);
  }, true);
}

// ---- small windows ----
export function toast(text, kind = "", acts = []) {
  let box = document.querySelector(".toasts") || document.body.appendChild(el(".toasts", { role: "status" }));
  const t = el(".toast" + (kind ? "." + kind : ""), {}, icon({ error: "error", good: "pass" }[kind] || "info", { error: "red", good: "green" }[kind] || "blue"),
    el(".grow", {}, text, acts.length ? el(".acts", {}, acts.map(([n, f]) => el("a", { onclick: () => { t.remove(); f(); } }, n))) : null),
    ib("close", "Close", () => t.remove()));
  box.append(t); while (box.children.length > 5) box.firstChild.remove();
  emit("notice", { text, kind, at: Date.now() });
  if (!acts.length) setTimeout(() => t.remove(), kind === "error" ? 9000 : 4500); else setTimeout(() => t.remove(), 20000);
  return t;
}
export const fail = e => { console.error(e); toast(e?.message || String(e), "error"); };

let openMenu;
/** items: [title, action, {icon, key, off, on}] or "-" or {head} */
export function menu(items, at) {
  openMenu?.();
  const m = el(".menu", { role: "menu" });
  const back = document.activeElement;
  const close = () => { m.remove(); window.removeEventListener("mousedown", away, true); window.removeEventListener("keydown", keys, true); window.removeEventListener("blur", close); openMenu = null; };
  const away = e => { if (!m.contains(e.target)) close(); };
  items = items.filter(Boolean);
  for (const i of items) {
    if (i === "-") { if (m.lastChild && m.lastChild.tagName !== "HR") m.append(el("hr")); continue; }
    if (i.head) { m.append(el("h4", {}, i.head)); continue; }
    const [title, run, o = {}] = i;
    m.append(el("button", { disabled: !!o.off, role: "menuitem", onclick: () => { close(); run && run(); } }, icon(o.on ? "check" : o.icon || "blank"), el("span.grow", {}, title), o.key ? el("kbd", {}, o.key) : o.note ? el("span.dim", {}, o.note) : null));
  }
  const keys = e => {
    const all = [...m.querySelectorAll("button:not(:disabled)")]; let i = all.findIndex(b => b.classList.contains("on"));
    if (e.key === "Escape") { close(); back?.focus?.(); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") { all[i]?.classList.remove("on"); i = (i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length; all[i]?.classList.add("on"); all[i]?.scrollIntoView({ block: "nearest" }); }
    else if (e.key === "Enter" && all[i]) all[i].click(); else return;
    e.preventDefault(); e.stopPropagation();
  };
  document.body.append(m);
  const r = at instanceof Element ? at.getBoundingClientRect() : { left: at.clientX ?? at.x, bottom: at.clientY ?? at.y, top: at.clientY ?? at.y };
  const w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.max(4, Math.min(r.left, innerWidth - w - 6)) + "px";
  m.style.top = (r.bottom + h + 6 > innerHeight ? Math.max(4, (at instanceof Element ? r.top : r.bottom) - h - 2) : r.bottom + 2) + "px";
  window.addEventListener("mousedown", away, true); window.addEventListener("keydown", keys, true); window.addEventListener("blur", close);
  openMenu = close;
  return close;
}
export const item = (id, o = {}) => { const c = commands.get(id); return c && [o.title || c.title, () => exec(id, ...(o.args || [])), { key: keyText(id), icon: c.icon, off: c.when && !c.when(), ...o }]; };

/** A window in front. `body` is an element; buttons: [title, action → false keeps it open, class] */
export function dialog(title, body, buttons = [], opts = {}) {
  const back = document.activeElement;
  let done; const result = new Promise(r => done = r);
  const close = v => { shade.remove(); window.removeEventListener("keydown", keys, true); back?.focus?.(); done(v); };
  const act = async (f) => { try { const v = f ? await f() : undefined; if (v !== false) close(v); } catch (e) { fail(e); } };
  const main = buttons.find(b => b[2] === "main");
  const box = el(".dialog", { role: "dialog", "aria-label": title, style: opts.style || "" }, title ? el("h3", {}, title) : null, el(".in", {}, body), buttons.length ? el("footer", {}, opts.foot, buttons.map(([t, f, c]) => el("button.btn" + (c ? "." + c : ""), { onclick: () => act(f) }, t))) : null);
  const shade = el(".shade", { onmousedown: e => { if (e.target === shade && !opts.stay) close(); } }, box);
  const keys = e => {
    if (document.querySelector(".menu") || [...document.querySelectorAll(".shade")].pop() !== shade) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === "Enter" && main && !e.target.closest("textarea, button, .monaco-editor, .free")) { e.preventDefault(); e.stopPropagation(); act(main[1]); }
    else if (e.key === "Tab") { const f = [...box.querySelectorAll("input, select, textarea, button, a[tabindex]")].filter(x => !x.disabled && x.offsetParent); const i = f.indexOf(document.activeElement); if (i < 0 || (e.shiftKey ? i === 0 : i === f.length - 1)) { e.preventDefault(); f.at(e.shiftKey ? -1 : 0)?.focus(); } }
  };
  document.body.append(shade); window.addEventListener("keydown", keys, true);
  const first = box.querySelector("input:not([type=checkbox]):not([type=radio]), textarea") || box.querySelector("footer .main"); first?.focus(); first?.select?.();
  return { box, close, result };
}
export function ask(title, value = "", opts = {}) {
  const i = el("input", { type: "text", value, placeholder: opts.hint || "", style: "width:100%", spellcheck: false });
  const note = el(".dim", { style: "margin-top:6px;min-height:18px" }, opts.note || "");
  i.addEventListener("input", () => { const bad = opts.check?.(i.value.trim()); note.textContent = bad || opts.note || ""; note.className = bad ? "red" : "dim"; });
  const d = dialog(title, el("div", { style: "width:420px" }, i, note), [["Cancel", () => undefined], [opts.ok || "OK", () => { const v = i.value.trim(); const bad = !v ? "Type something first." : opts.check?.(v); if (bad) { note.textContent = bad; note.className = "red"; return false; } return v; }, "main"]]);
  if (opts.stem) { const dot = value.lastIndexOf("."); i.setSelectionRange(0, dot > 0 ? dot : value.length); }
  return d.result;
}
export const confirm = (title, text, ok = "OK", danger) => dialog(title, el("div", { style: "max-width:460px;white-space:pre-line" }, text), [["Cancel", () => undefined], [ok, () => true, danger ? "danger" : "main"]]).result;

/** A list to choose from while typing. find(text, tab) gives [{label, note, icon, kind, run}]. */
export function pick({ hint = "", tabs, tab, find, value = "", foot, wait = 60 }) {
  let items = [], at = 0, turn = 0, current = tab ?? tabs?.[0];
  const input = el("input", { type: "text", placeholder: hint, value, spellcheck: false });
  const list = el(".list"), bar = tabs ? el(".tabs2") : null, bottom = el("footer", {}, foot || "Enter opens, Esc closes");
  const back = document.activeElement;
  const box = el(".palette", {}, bar, input, list, bottom), shade = el(".shade.clear", { onmousedown: e => { if (e.target === shade) close(); } }, box);
  const close = (focus = true) => { shade.remove(); if (focus) back?.focus?.(); };
  const choose = i => { const x = items[i]; if (!x) return; close(!x.run); x.run?.(); };
  const draw = () => clear(list, items.length ? items.map((x, i) => {
    const n = el("span.n"); mark(n, x.label, input.value);
    return el(".item" + (i === at ? ".on" : ""), { onmousemove: () => { if (at !== i) { at = i; paint(); } }, onclick: () => choose(i) }, x.kind ? kindIcon(x.kind) : icon(x.icon || "file"), n, el("span.dim.grow.clip", {}, x.note || ""), x.key ? el("kbd", {}, x.key) : null);
  }) : el(".empty", {}, input.value ? "Nothing found" : "Type to search"));
  const paint = () => { [...list.children].forEach((c, i) => c.classList.toggle("on", i === at)); list.children[at]?.scrollIntoView({ block: "nearest" }); };
  const load = async () => { const t = ++turn; const r = await find(input.value.trim(), current); if (t !== turn) return; items = r.slice(0, 200); at = 0; draw(); };
  const soon = later(() => load().catch(fail), wait);
  const setTab = t => { current = t; drawTabs(); load().catch(fail); input.focus(); };
  const drawTabs = () => bar && clear(bar, tabs.map(t => el("button" + (t === current ? ".on" : ""), { onclick: () => setTab(t), tabIndex: -1 }, t)));
  input.addEventListener("input", soon);
  shade.addEventListener("keydown", e => {
    if (e.key === "Escape") close(); else if (e.key === "ArrowDown") { at = Math.min(at + 1, items.length - 1); paint(); } else if (e.key === "ArrowUp") { at = Math.max(at - 1, 0); paint(); }
    else if (e.key === "PageDown") { at = Math.min(at + 10, items.length - 1); paint(); } else if (e.key === "PageUp") { at = Math.max(at - 10, 0); paint(); }
    else if (e.key === "Enter") choose(at); else if (e.key === "Tab" && tabs) setTab(tabs[(tabs.indexOf(current) + (e.shiftKey ? tabs.length - 1 : 1)) % tabs.length]); else return;
    e.preventDefault(); e.stopPropagation();
  });
  document.body.append(shade); drawTabs(); input.focus(); input.select(); load().catch(fail);
  return { close, input, reload: load };
}
/** How well does `text` fit? 0 is not at all. Letters may be skipped: "gn" fits "getName". */
export function fits(text, q) {
  if (!q) return 1;
  const t = text.toLowerCase(), s = q.toLowerCase();
  const i = t.indexOf(s);
  if (i === 0) return 1000 - text.length; if (i > 0) return (/[a-z]/.test(text[i - 1]) && !/[A-Z]/.test(text[i]) ? 400 : 700) - text.length;
  let at = 0, score = 200;
  for (const c of s) { if (c === " ") continue; const n = t.indexOf(c, at); if (n < 0) return 0; if (n > at && !/[A-Z_.\/ ]/.test(text[n]) && !/[._\/ ]/.test(text[n - 1] || " ")) score -= 12; at = n + 1; }
  return Math.max(1, score - text.length / 4);
}
function mark(e, text, q) {
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i >= 0) return e.append(text.slice(0, i), el("b", {}, text.slice(i, i + q.length)), text.slice(i + q.length));
  let at = 0; const s = q.toLowerCase().replace(/ /g, "");
  for (const c of text) { if (at < s.length && c.toLowerCase() === s[at]) { e.append(el("b", {}, c)); at++; } else e.append(c); }
}
export const kindIcon = k => el("span.k." + k, { title: k }, { class: "C", object: "O", enum: "E", interface: "I", function: "f", method: "m", constructor: "c", field: "v", variable: "v", property: "p", constant: "K", case: "e", type: "T" }[k] || "?");
export const fileIcon = n => n.endsWith(".xoco") ? el("span.ic-xoco", {}, "X") : icon({ md: "markdown", json: "json", txt: "file-text", png: "file-media", jpg: "file-media", exe: "gear" }[n.split(".").pop()] || "file");

// ---- a little Markdown, always escaped ----
const esc = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const line = s => esc(s).replace(/`([^`]+)`/g, (_, c) => "<code>" + c.replace(/\*/g, "&#42;") + "</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/(^|\W)\*([^*\n]+)\*/g, "$1<i>$2</i>").replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a data-link="$2">$1</a>');
export function markdown(src, code) {
  const out = el(".md"); const lines = src.replace(/\r/g, "").split("\n"); let i = 0;
  const add = (tag, html) => { const e = document.createElement(tag); e.innerHTML = html; out.append(e); return e; };
  while (i < lines.length) {
    const l = lines[i]; let m;
    if ((m = l.match(/^```(.*)/))) { const b = []; i++; while (i < lines.length && !lines[i].startsWith("```")) b.push(lines[i++]); i++; const text = b.join("\n"); out.append((code && code(text, m[1].trim())) || el("pre", {}, el("code", {}, text))); }
    else if ((m = l.match(/^(#{1,4}) (.*)/))) { add("h" + m[1].length, line(m[2])); i++; }
    else if (/^\s*([-*]|\d+\.) /.test(l)) { const ol = /^\s*\d/.test(l); let h = ""; while (i < lines.length && /^\s*([-*]|\d+\.) |^ {2,}\S/.test(lines[i])) { const t = lines[i++]; if (/^\s*([-*]|\d+\.) /.test(t)) h += "<li>" + line(t.replace(/^\s*([-*]|\d+\.) /, "")); else h += " " + line(t.trim()); } add(ol ? "ol" : "ul", h); }
    else if (l.startsWith("|")) { let h = "", n = 0; while (i < lines.length && lines[i].startsWith("|")) { const r = lines[i++]; if (/^\|[-| :]+\|$/.test(r)) continue; const t = n++ ? "td" : "th"; h += "<tr>" + r.replace(/^\||\|$/g, "").replace(/\\\|/g, "\u0001").split("|").map(c => `<${t}>${line(c.trim().replace(/\u0001/g, "|"))}</${t}>`).join("") + "</tr>"; } add("table", h); }
    else if (!l.trim()) i++;
    else { const b = []; while (i < lines.length && lines[i].trim() && !/^(```|#{1,4} |\||\s*[-*] )/.test(lines[i])) b.push(lines[i++]); if (!b.length) b.push(lines[i++]); add("p", line(b.join(" "))); }
  }
  out.addEventListener("click", e => { const a = e.target.closest("a[data-link]"); if (a) emit("link", a.dataset.link); });
  return out;
}

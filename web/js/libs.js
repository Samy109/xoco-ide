// Libraries of the project: what is there, getting new ones, taking them away.
import { S, api, el, icon, ib, clear, on, emit, command, exec, toast, fail, confirm } from "./core.js";
import { tool, toggle } from "./frame.js";
import * as ed from "./editor.js";

const known = [
  ["regex", "Find patterns in text"], ["chrono", "Dates and times"], ["semver", "Compare version numbers"], ["uuid with v4", "Names that nobody else has"], ["heck", "camelCase, snake_case and others"],
  ["unicode-segmentation", "Letters and words in every language"], ["textwrap", "Break long text into lines"], ["strsim", "How alike two words are"],
];
let box, input, news, list, busy = false;

async function show() {
  if (!list?.isConnected || !S.project) return; let all; try { all = await api("libs"); } catch (e) { return fail(e); }
  const have = new Set(all.map(l => l.name));
  clear(list, el("h5.head", {}, "In this project"), all.length ? all.map(l => el(".item.lib", { title: "Look at what it offers", onclick: () => ed.open(l.path).catch(fail) }, icon("library"), el(".grow", {}, el("div", {}, el("b", {}, l.name), el("span.dim", {}, "  " + l.made)), l.about ? el(".dim.about", {}, l.about) : null), ib("trash", `Remove ${l.name}`, async e => { e.stopPropagation(); if (!await confirm(`Remove ${l.name}?`, "Its folder in libraries is deleted, with everything in it.", "Remove", true)) return; try { await api("libs.remove", { name: l.name }); changed(); } catch (x) { fail(x); } }))) : el("p.dim", {}, "None yet. Write a name above, or pick one below."),
    el("h5.head", {}, "Good ones to start with"), known.filter(([n]) => !have.has(n.split(" ")[0].replaceAll("-", "_"))).map(([n, about]) => el(".item.lib", { title: `Add ${n}`, onclick: () => add(n) }, icon("add"), el(".grow", {}, el("b", {}, n.split(" ")[0]), el("span.dim", {}, "  " + about)))));
}
const changed = () => { emit("files", { changed: [] }); show(); };

export async function add(what) {
  what = (what || "").trim(); if (!what || busy) return; toggle("libs", true); busy = true; box.classList.add("busy"); clear(news, icon("loading~spin"), el("span", {}, `Getting ${what} …`));
  try { const r = await api("libs.add", { what }); clear(news, icon("pass", "green"), el("span", {}, r.text)); if (input.value.trim() === what) input.value = ""; changed(); }
  catch (e) { clear(news, icon("error", "red"), el("span.sel", { style: "white-space:pre-wrap" }, e.message)); }
  finally { busy = false; box.classList.remove("busy"); }
}
on("libs", m => { if (busy) clear(news, icon("loading~spin"), el("span", {}, m.text)); });

tool("libs", "Libraries", "library", "right", () => {
  input = el("input.grow", { type: "text", spellcheck: false, placeholder: "regex, or a folder, Git address or .h file", "aria-label": "Library to add", onkeydown: e => { if (e.key === "Enter") add(input.value); } });
  news = el(".row.news"); list = el("div");
  box = el(".tool", {}, el("header", {}, el("b", {}, "Libraries"), el(".grow"), ib("question", "How libraries work", () => exec("help.libraries")), ib("refresh", "Look again", show)),
    el(".body.libs", {}, el(".row", {}, input, el("button.btn.main", { onclick: () => add(input.value) }, "Add")), el("p.dim", {}, "Libraries for Rust from crates.io, and ones in C and C++. You use them with plain Xoco."), news, list)); setTimeout(show); return box;
}, { shown: () => show() });
on("files", () => show());
command("libs.add", "Add a library…", w => { toggle("libs", true); if (typeof w === "string") return add(w); setTimeout(() => input.focus(), 50); }, { icon: "library", when: () => !!S.project });

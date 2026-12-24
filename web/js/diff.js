// Two versions of a text next to each other.
import { get, set, el, ib, dialog, clear, plural } from "./core.js";
import * as ed from "./editor.js";

/** A view that shows an old and a new text. `now` is a text, or an open file's model that may be changed. */
export function viewer() {
  const host = el("div", { style: "flex:1;min-height:0;min-width:0;position:relative" }), count = el("span.dim"); let de, mine = [], canEdit = false;
  const look = () => ({ renderSideBySide: get("diffSide"), useInlineViewWhenSpaceIsLimited: false, readOnly: !canEdit, renderMarginRevertIcon: canEdit });
  const make = () => {
    if (de) return; de = ed.born(monaco.editor.createDiffEditor(host, { ...ed.options(), ...look(), originalEditable: false, minimap: { enabled: false }, glyphMargin: false, stickyScroll: { enabled: false }, codeLens: false, inlayHints: { enabled: "off" }, ignoreTrimWhitespace: false, hideUnchangedRegions: { enabled: true, contextLineCount: 4, minimumLineCount: 5 }, rulers: [], scrollBeyondLastLine: false, contextmenu: true, theme: "xoco" }));
    de.onDidUpdateDiff(() => { const n = de.getLineChanges()?.length; count.textContent = n == null ? "" : n ? plural(n, "change") : "No differences"; });
  };
  const show = (old, now, path = "") => {
    make(); const was = mine, l = ed.language(path); canEdit = typeof now !== "string";
    const a = monaco.editor.createModel(old, l), b = canEdit ? now : monaco.editor.createModel(now, l); mine = canEdit ? [a] : [a, b];
    de.updateOptions(look()); de.setModel({ original: a, modified: b }); was.forEach(m => m.dispose());
  };
  const side = ib("split-horizontal", "Side by side", () => { set("diffSide", !get("diffSide")); de?.updateOptions(look()); side.classList.toggle("on", get("diffSide")); }, get("diffSide") ? "on" : "");
  let hide = true; const all = ib("unfold", "Show the unchanged lines too", () => { hide = !hide; de?.updateOptions({ hideUnchangedRegions: { enabled: hide } }); all.classList.toggle("on", !hide); });
  const bar = el(".row", { style: "gap:2px" }, count, el(".grow"), ib("arrow-up", "Previous change", () => de?.goToDiff("previous")), ib("arrow-down", "Next change", () => de?.goToDiff("next")), side, all);
  return { host, bar, show, dispose: () => { ed.retire(de); mine.forEach(m => m.dispose()); de = null; } };
}
/** A window with the differences. buttons as in dialog(). */
export function compare(title, old, now, { path = "", names = ["Before", "Now"], buttons, foot } = {}) {
  const v = viewer(), body = el("div", { style: "display:flex;flex-direction:column;width:min(1280px,89vw);height:76vh;gap:6px" }, v.bar, el(".row.dim", {}, el(".grow", {}, names[0]), el(".grow", {}, names[1])), el("div", { style: "flex:1;display:flex;min-height:0;border:1px solid var(--line);border-radius:8px;overflow:hidden" }, v.host));
  const d = dialog(title, body, buttons || [["Close", () => undefined, "main"]], { foot }); v.show(old, now, path); d.result.then(v.dispose); return d;
}
/** A list on the left, and the differences of the chosen one on the right. load(item) gives [old, now, path, names]. */
export function browse(title, items, row, load, { buttons = [], start = 0, foot } = {}) {
  const v = viewer(), list = el("div", { style: "width:290px;flex:none;overflow:auto;border-right:1px solid var(--line);padding:4px 0" }), names = el(".dim.grow"); let at = -1;
  const pick = async i => { at = i; [...list.children].forEach((c, n) => c.classList.toggle("on", n === i)); const [a, b, p, n] = await load(items[i]); if (at === i) { v.show(a, b, p); names.textContent = n || ""; } };
  const draw = () => clear(list, items.map((x, i) => el(".item" + (i === at ? ".on" : ""), { style: "height:auto;min-height:27px", onclick: () => pick(i) }, row(x)))); draw();
  const d = dialog(title, el("div", { style: "display:flex;width:min(1320px,89vw);height:76vh;border:1px solid var(--line);border-radius:8px;overflow:hidden" }, list, el("div", { style: "flex:1;display:flex;flex-direction:column;min-width:0" }, el(".row", { style: "padding:3px 10px" }, names, v.bar), v.host)), [...buttons.map(([t, f, c]) => [t, () => f(items[at], { redraw: draw, pick })  , c]), ["Close", () => undefined, "main"]], { foot });
  d.result.then(v.dispose); if (items.length) pick(Math.min(start, items.length - 1)); return d;
}

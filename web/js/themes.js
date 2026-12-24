// Colors: each theme sets the screen's own colors and the editor's.
import { S, get, on } from "./core.js";

const dark = {
  kw: "d98c57", str: "7fb378", num: "63b6c8", com: "7f848e", type: "e0b978", fn: "7eb0ee", par: "dfe1e5", prop: "c3a0dd", con: "c792d9", op: "c0c4cc", err: "f2777a", builtin: "6cc0b6", esc: "d9a06a", mut: "e6dfd2",
};
const light = {
  kw: "a34d14", str: "2f7d32", num: "1668b8", com: "87898f", type: "8a5a00", fn: "1f5fb8", par: "222428", prop: "7a3e9d", con: "8a2f9b", op: "44474d", err: "c62828", builtin: "0b7a70", esc: "a05a00", mut: "222428",
};
const V = (bg, panel, raised, line, text, dim, accent, accentText, select, hover, input, more = {}) => ({ bg, panel, raised, line, text, dim, accent, "accent-text": accentText, select, hover, input, ...more });
const day = { red: "#c93a3e", green: "#2f8a3e", yellow: "#9a6b00", blue: "#2468c2", purple: "#7a3ec0", shadow: "0 8px 28px rgba(0,0,0,.18)" };

export const themes = {
  "Dark Chocolate": { base: "vs-dark", css: V("#1e1f22", "#26282b", "#2f3136", "#393b40", "#dfe1e5", "#9da0a8", "#d08c4a", "#1e1206", "#43352a", "#34363b", "#1b1c1f"), code: dark },
  "Milk Chocolate": { base: "vs-dark", css: V("#2a211c", "#332822", "#3d312a", "#4d3f36", "#eee3d9", "#b3a294", "#e0a064", "#24160a", "#5a4230", "#43362e", "#241c18"), code: { ...dark, com: "94867a", par: "eee3d9", op: "d3c5b8" } },
  "White Chocolate": { base: "vs", css: V("#fffdf9", "#f6f1e9", "#fffdf9", "#e2d9cc", "#2b2622", "#7a7168", "#a8642a", "#ffffff", "#f0dfca", "#ece4d8", "#ffffff", day), code: light },
  "Light": { base: "vs", css: V("#ffffff", "#f4f5f8", "#ffffff", "#dcdfe5", "#1f2126", "#6c707b", "#3574f0", "#ffffff", "#d6e3fd", "#e8eaef", "#ffffff", day), code: light },
  "Midnight": { base: "vs-dark", css: V("#0f1420", "#151b2a", "#1c2436", "#2a344b", "#dbe3f3", "#8b98b5", "#6ea8fe", "#07101f", "#24375a", "#202a40", "#0c101a"), code: { ...dark, kw: "8fa8ff", type: "7fd6d0", str: "9bd08a", num: "f0a987", com: "6b7a99" } },
  "High Contrast": { base: "hc-black", css: V("#000000", "#000000", "#0a0a0a", "#8a8a8a", "#ffffff", "#d0d0d0", "#ffc168", "#000000", "#4a3000", "#262626", "#000000", { red: "#ff8a8a", green: "#7dff9a", yellow: "#ffe06a", blue: "#8ac6ff" }), code: { ...dark, kw: "ffb070", str: "9dff9d", num: "8ae9ff", com: "b8b8b8", type: "ffe08a", fn: "a8d0ff", par: "ffffff", op: "ffffff" } },
};

export function rules(c) {
  const r = (token, foreground, fontStyle) => ({ token, foreground, ...(fontStyle ? { fontStyle } : {}) });
  return [
    r("", c.par), r("keyword", c.kw), r("string", c.str), r("string.escape", c.esc), r("string.tag", c.esc), r("number", c.num), r("comment", c.com, "italic"), r("type", c.type), r("operator", c.op), r("delimiter", c.op),
    r("class", c.type), r("enum", c.type), r("interface", c.type, "italic"), r("typeParameter", c.builtin), r("function", c.fn), r("method", c.fn), r("parameter", c.par), r("variable", c.par), r("variable.mutable", c.mut, "underline"), r("parameter.mutable", c.mut, "underline"),
    r("property", c.prop), r("property.mutable", c.prop, "underline"), r("enumMember", c.con), r("constant", c.con), r("builtin", c.builtin), r("namespace", c.type), r("invalid", c.err),
  ];
}
export function applyTheme() {
  const t = themes[get("theme")] || themes["Dark Chocolate"], v = t.css, root = document.documentElement;
  root.removeAttribute("style");
  for (const [k, x] of Object.entries(v)) root.style.setProperty("--" + k, x);
  root.style.setProperty("--ui", get("uiSize") + "px"); root.style.setProperty("--mono", `"${get("font")}", "Cascadia Code", Consolas, monospace`);
  root.style.colorScheme = t.base === "vs" ? "light" : "dark";
  const own = get("colors") || {}, code = { ...t.code };
  for (const k in own) if (own[k]) code[k] = own[k].replace("#", "");
  const day = t.base === "vs";
  monaco.editor.defineTheme("xoco", {
    base: t.base, inherit: true, rules: rules(code), semanticHighlighting: true,
    colors: {
      "editor.background": v.bg, "editorOverviewRuler.background": v.bg, "minimap.background": v.bg, "editorRuler.foreground": v.line + "90", "editor.foreground": v.text, "editorLineNumber.foreground": v.dim + "80", "editorLineNumber.activeForeground": v.text, "editor.lineHighlightBackground": day ? "#00000008" : "#ffffff08", "editor.lineHighlightBorder": "#00000000",
      "editor.selectionBackground": v.accent + "44", "editor.inactiveSelectionBackground": v.accent + "26", "editorCursor.foreground": v.accent, "editorWidget.background": v.panel, "editorWidget.border": v.line, "editorSuggestWidget.background": v.raised, "editorSuggestWidget.border": v.line, "editorSuggestWidget.selectedBackground": v.select, "editorSuggestWidget.selectedForeground": v.text, "editorSuggestWidget.highlightForeground": v.accent, "editorSuggestWidget.focusHighlightForeground": v.accent, "editorHoverWidget.background": v.raised, "editorHoverWidget.border": v.line,
      "editorIndentGuide.background1": v.line + "90", "editorIndentGuide.activeBackground1": v.dim + "90", "editorInlayHint.background": v.raised, "editorInlayHint.foreground": v.dim, "editorGhostText.foreground": v.dim + "b0", "input.background": v.input, "input.border": v.line, "focusBorder": v.accent, "diffEditor.insertedLineBackground": "#4caf6a20", "diffEditor.insertedTextBackground": "#4caf6a38", "diffEditor.removedLineBackground": "#f2555a20", "diffEditor.removedTextBackground": "#f2555a3a", "diffEditor.diagonalFill": v.line + "70", "diffEditor.unchangedRegionBackground": v.panel, "diffEditor.border": v.line, "list.hoverBackground": v.hover, "list.activeSelectionBackground": v.select, "list.activeSelectionForeground": v.text, "list.focusBackground": v.select, "minimap.background": v.bg, "editorRuler.foreground": v.line + "90", "editorGutter.background": v.bg, "editorBracketMatch.border": v.accent, "editorBracketMatch.background": v.accent + "26", "editorStickyScroll.background": v.panel, "menu.background": v.raised, "menu.foreground": v.text, "menu.selectionBackground": v.select, "menu.border": v.line, "widget.shadow": "#00000055", "peekViewEditor.background": v.panel, "peekViewResult.background": v.panel, "peekViewTitle.background": v.raised, "peekView.border": v.accent, "scrollbarSlider.background": v.line + "aa", "editorError.foreground": v.red || "#f2777a", "editorWarning.foreground": v.yellow || "#e0b25c",
      "editorBracketHighlight.foreground1": "#" + code.op, "editorBracketHighlight.foreground2": "#" + code.type, "editorBracketHighlight.foreground3": "#" + code.fn, "textLink.foreground": v.blue || "#6aa5ee",
    },
  });
  monaco.editor.setTheme("xoco");
}
export function termTheme() { const v = (themes[get("theme")] || themes["Dark Chocolate"]).css; return { background: v.bg, foreground: v.text, cursor: v.accent, selectionBackground: v.accent + "55", ...(v.red ? { red: v.red, green: v.green, yellow: v.yellow, blue: v.blue, magenta: v.purple, white: v.text, brightWhite: v.text } : {}) }; }
on("setting", id => { if (["theme", "colors", "uiSize", "font", "*"].includes(id)) applyTheme(); });

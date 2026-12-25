// Every setting, once. The settings window, search and defaults all come from this list.
import { S } from "./core.js";
import { themes } from "./themes.js";

export const settings = [];
const add = (page, id, title, value, type = typeof value, more = {}) => { settings.push({ page, id, title, value, type, ...more }); S.defaults[id] = value; };
const choice = (page, id, title, value, options, more) => add(page, id, title, value, "choice", { options, ...more });

choice("Appearance", "theme", "Theme", "Dark Chocolate", () => Object.keys(themes));
add("Appearance", "uiSize", "Text size of menus and panels", 13, "number", { min: 10, max: 22 });
add("Appearance", "crumbs", "Show where you are above the code", true);
add("Appearance", "statusBar", "Show the status bar", true);
add("Appearance", "reopen", "Open the last project at start", true);

add("Editor", "font", "Font", "Cascadia Code", "string", { help: "Any fixed-width font on this computer, such as Consolas or JetBrains Mono" });
add("Editor", "fontSize", "Text size", 14, "number", { min: 8, max: 40 });
add("Editor", "lineHeight", "Line height", 1.55, "number", { min: 1, max: 3, step: .05 });
add("Editor", "ligatures", "Join characters such as -> and !=", false);
add("Editor", "tabSize", "Spaces per indent", 4, "number", { min: 1, max: 8 });
choice("Editor", "wrap", "Wrap long lines", "off", { off: "Never", on: "At the window's edge", bounded: "At the right margin" });
add("Editor", "margin", "Right margin (0 hides it)", 120, "number", { min: 0, max: 300 });
choice("Editor", "lineNumbers", "Line numbers", "on", { on: "Normal", relative: "Counted from the cursor", off: "Hidden" });
add("Editor", "minimap", "Show a small map of the file", true);
add("Editor", "sticky", "Keep the current function's first line in sight", true);
add("Editor", "folding", "Allow folding blocks", true);
add("Editor", "guides", "Show indentation lines", true);
add("Editor", "brackets", "Color brackets in pairs", true);
choice("Editor", "whitespace", "Show spaces", "selection", { none: "Never", selection: "In the selection", all: "Always" });
choice("Editor", "cursor", "Cursor", "line", { line: "Line", block: "Block", underline: "Underline" });
add("Editor", "smooth", "Smooth scrolling", true);
add("Editor", "wheelZoom", "Zoom with Ctrl and the mouse wheel", true);
add("Editor", "autoClose", "Close brackets and quotes for you", true);
add("Editor", "colorNames", "Color names by what they mean", true);

choice("Saving", "autosave", "Save by itself", "delay", { delay: "Shortly after you stop typing", focus: "When you leave the file", off: "Never" });
add("Saving", "formatOnSave", "Tidy the code when you save with Ctrl+S", false);
add("Saving", "trimOnSave", "Remove spaces at the ends of lines when saving", true);
add("Saving", "finalLine", "End files with an empty line", true);

add("Autocomplete", "suggest", "Suggest while typing", true);
add("Autocomplete", "suggestDelay", "Wait before suggesting (milliseconds)", 10, "number", { min: 0, max: 2000 });
add("Autocomplete", "starred", "Put likely choices first, marked with a star", true, "boolean", { help: "Learns on this computer from the code you write. Nothing is sent anywhere." });
add("Autocomplete", "wholeLine", "Suggest the rest of the line in grey (Tab accepts)", true);
add("Autocomplete", "enterAccepts", "Enter accepts a suggestion", true);
add("Autocomplete", "dotAccepts", "Characters such as . and ( accept a suggestion", true);
add("Autocomplete", "snippets", "Offer templates such as `main` and `fori`", true);
add("Autocomplete", "postfix", "Offer endings such as `.if` and `.val`", true);
add("Autocomplete", "autoImport", "Offer names from other files and import them", true);
add("Autocomplete", "docs", "Show help next to the suggestions", true);
add("Autocomplete", "paramInfo", "Show a function's parameters while typing", true);

add("Hints", "typeHints", "Show the types that Xoco worked out", true);
add("Hints", "paramHints", "Show parameter names at calls", true);
add("Hints", "usageCounts", "Show how often functions and classes are used", true);
add("Hints", "gutterIcons", "Show marks for overriding and overridden functions", true);
add("Hints", "bulb", "Show a light bulb when there is a quick fix", true);
add("Hints", "hover", "Explain names when the mouse rests on them", true);

add("Checks", "live", "Look for mistakes while typing", true);
add("Checks", "liveDelay", "Wait before looking (milliseconds)", 250, "number", { min: 50, max: 5000 });
choice("Checks", "check.unused", "Values that are never used", "warning", { error: "Error", warning: "Warning", hint: "Faint", off: "Off" });
choice("Checks", "check.needless-var", "`var` that could be `val`", "warning", { error: "Error", warning: "Warning", hint: "Faint", off: "Off" });
choice("Checks", "check.needless-check", "Checks that are always true", "warning", { error: "Error", warning: "Warning", hint: "Faint", off: "Off" });
choice("Checks", "check.needless-try", "`try` around code that cannot fail", "warning", { error: "Error", warning: "Warning", hint: "Faint", off: "Off" });
choice("Checks", "check.unreachable", "Code that can never run", "warning", { error: "Error", warning: "Warning", hint: "Faint", off: "Off" });
choice("Checks", "check.other", "All other warnings", "warning", { error: "Error", warning: "Warning", hint: "Faint", off: "Off" });

add("Running", "clearOutput", "Empty the output before each run", true);
add("Running", "saveBeforeRun", "Save all files before running", true);
add("Running", "stopBefore", "Stop the old run before starting it again", true);
add("Running", "outputSize", "Lines of output to keep", 20000, "number", { min: 100, max: 1000000 });
add("Running", "shell", "Terminal program (empty: the usual one)", "", "string", { help: "For example powershell.exe, cmd.exe or a full path" });

add("Version control", "gitMarks", "Mark changed lines next to the line numbers", true);
add("Version control", "gitBlame", "Show who last changed the current line", false);
add("Version control", "diffSide", "Show changes side by side", true);
add("Version control", "confirmPush", "Ask before sending commits to the server", true);

add("Learning", "tips", "Show a tip when the IDE starts", true);
add("Learning", "explain", "Offer an explanation for every mistake", true);

choice("AI assistant", "ai.kind", "Service", "off", { off: "Off", ollama: "Ollama (runs on this computer)", anthropic: "Claude (Anthropic)" }, { help: "With Ollama nothing leaves this computer. With Claude, your question and the code you choose to include are sent to Anthropic." });
add("AI assistant", "ai.model", "Model", "", "string", { help: "Empty picks a sensible one: with Ollama the Xoco tutor, if you have it" });
add("AI assistant", "ai.url", "Address of Ollama", "http://127.0.0.1:11434", "string");
add("AI assistant", "ai.room", "How much the model keeps in mind", 32768, "number", { min: 2048, max: 1048576, step: 1024, help: "In tokens, which are pieces of words. More needs more memory" });
choice("AI assistant", "ai.effort", "How hard Claude thinks", "medium", { low: "Little: fast and cheap", medium: "Normal", high: "Hard", max: "As hard as it can" });
choice("AI assistant", "ai.edits", "When the assistant changes files", "ask", { ask: "Show me every change first", auto: "Change them right away (Local history can undo it)" });
add("AI assistant", "ai.lines", "Suggest code with AI while typing", false, "boolean", { help: "Sends the code around the cursor to the service above" });
add("AI assistant", "ai.fast", "Model for suggestions while typing", "", "string", { help: "Empty: the same model. A small one is faster, such as claude-haiku-5-5" });

choice("Keymap", "keymap", "Shortcuts like", "idea", { idea: "IntelliJ IDEA", code: "VS Code" });
export const pages = ["Appearance", "Editor", "Saving", "Autocomplete", "Hints", "Checks", "Keymap", "Running", "Version control", "Learning", "AI assistant"];
Object.assign(S.defaults, { keys: {}, colors: {}, templates: {}, plugins: {}, pluginData: {}, learn: {}, layout: {} });

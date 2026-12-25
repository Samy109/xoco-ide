# The Xoco IDE

One program to write, run, test, debug and learn Xoco. This guide goes through all of it. In the
IDE it opens with **F1**, under *The IDE*.

The shortcuts here are the ones that IntelliJ IDEA has too. In **Settings › Keymap** you can switch
to the ones of VS Code, or change any of them.

## Start

| You want to | Do this |
|---|---|
| start the IDE | run `xoco-ide`, or `xoco-ide FOLDER` to open a project at once |
| make a project | **New project**, pick a name and what to start with |
| open a folder | **Open**. Every folder with `.xoco` files is a project |
| get one from the web | **Get from Git**, and paste the address |

To carry the IDE around, put `xoco-ide` and `xoco` in one folder and make a folder `xoco-data` next
to them. Settings, plugins, chats and built programs are then kept in there and nowhere else.

Three keys are worth learning first:

- **Shift twice** searches everything: files, classes, functions, actions and settings.
- **Alt+Enter** shows what can be done here: repair a mistake, change the code, ask for help.
- **Shift+F10** runs the program.

You do not have to save. The IDE does that shortly after you stop typing, and remembers every
version in the *local history*.

## The window

- **Left:** Project (the files), Structure (the parts of the open file) and Commit (what changed).
- **Right:** Hierarchy (parents and children of a class), Learn, Assistant, Libraries and To do.
- **Bottom:** Find, Problems, Run, Tests, Terminal, Debug and Git.
- **Top:** the project, the branch, what will run, and the buttons to run, debug, test and stop.

A click on a mark at the side shows or hides a window. Pull the edges to make one bigger.
**Ctrl+Shift+F12** hides all of them, and brings them back.

Click a tab with the right mouse button to split the window, copy a path or close other tabs.

## Write code

**Suggestions** come while you type. The likely ones have a star and stand first; the IDE learns
them from the code you write, only on this computer. **Enter** or **Tab** takes one. Grey text
behind the cursor is a guess at the rest of the line: **Tab** takes it, **Esc** hides it.

Some short words turn into code. Type them and press **Tab**:

| Type | You get |
|---|---|
| `main` | the start of a program |
| `fori`, `forin` | a loop |
| `cls`, `dcls`, `enm`, `intf` | a class, data class, enum or interface |
| `tst` | a test |

They work behind a value too: `ready.if`, `names.for`, `total.println`, `answer.val`. All of them
are in **Settings › Templates**, where you can also write your own.

**Mistakes** get a red line right away. Rest the mouse on it to read what is wrong. **Alt+Enter**
offers repairs, and *Explain this mistake* shows a wrong and a right example. **F2** jumps to the
next one. The Problems window lists the whole project.

**Hints** in grey show types and the names of parameters. Above functions you see how often they
are used; click it to see where.

| Keys | What it does |
|---|---|
| Ctrl+Space | show suggestions |
| Ctrl+P | show the parameters of this function |
| Ctrl+Q | explain the name under the cursor |
| Ctrl+/ | turn lines into a note, or back |
| Ctrl+D | copy the line |
| Ctrl+Y | remove the line |
| Alt+Shift+Up, Alt+Shift+Down | move the line |
| Ctrl+W | select more and more around the cursor |
| Alt+J | also select the next same word |
| Ctrl+Alt+L | tidy the code |
| Alt+Insert | write code for me: functions of a parent, a property, a test |

## Find your way

| Keys | What it does |
|---|---|
| Ctrl+B or Ctrl+click | go to where a name was made |
| Alt+F7 | all places that use it |
| Ctrl+Alt+B | the versions in child classes |
| Ctrl+U | the version in the parent |
| Ctrl+N, Ctrl+Shift+N | go to a class, to a file |
| Ctrl+E | recent files |
| Ctrl+F12 | the parts of this file |
| Ctrl+Shift+F, Ctrl+Shift+R | find, replace in all files |
| Ctrl+Alt+Left, Ctrl+Alt+Right | back and forward |
| F11, Shift+F11 | set a bookmark, show them all |

Notes that start with `// TODO` or `// FIXME` are collected in the To do window.

## Change code safely

These change every place that uses a name, in all files, and show you first what will happen.

| Keys | What it does |
|---|---|
| Shift+F6 | rename |
| Ctrl+Alt+V | give a value its own name |
| Ctrl+Alt+M | make a function of the selected lines |
| Ctrl+Alt+C | make a constant |
| Ctrl+Alt+N | put a value back where it is used |
| Ctrl+F6 | change the parameters of a function |
| F6 | move to another file |
| Alt+Delete | remove, but only if nobody uses it |

## Run

**Shift+F10** runs what the box at the top says. *Current file* is the usual choice. The green
arrow next to `main` works too. The Run window shows what the program prints, and you type answers
there. Click a line number in an error to go to it.

**Run settings** in that box hold other ways to run: a file, words behind the program's name, a
folder, variables, text to feed in, and a fast build.

**Build a program to share** makes one file that runs on computers without Xoco.

## Use libraries

The *Libraries* window gets libraries for you. Write a name from crates.io such as `regex`, or a
folder, a Git address or a C header, and press **Add**. Then write `import regex`: suggestions,
explanations and **Ctrl+B** work as with your own code. When an import is missing, **Alt+Enter** on
it offers to get the library.

Libraries are other people's code and run with your rights, so add only the ones you trust.

## Test

A test is a block in any file:

```
test "half of ten" {
    assert(half(10) == 5)
}
```

**Ctrl+Shift+F11** runs all of them. The arrow next to a test runs only that one. The Tests window
shows which ones failed and where.

## Debug

Click next to a line number to make the program stop there. With the right mouse button the point
gets a condition such as `i > 100`, or only writes a message and goes on. Start with **Shift+F9**.

| Keys | What it does |
|---|---|
| F8 | the next line |
| F7 | step into the function |
| Shift+F8 | finish this function |
| Alt+F9 | run to the cursor |
| F9 | go on |
| Alt+F8 | work out a value |

The values stand behind the lines and in the Debug window, with the functions that led here. Add a
*watch* to keep an eye on something.

## Terminal

The Terminal window is the usual one of this computer, in the project's folder. `xoco` works there
even if you never installed it.

## Git and history

Git keeps the versions of a project and lets people work on it together.

- **Commit (Ctrl+K):** tick the files, write what you did, press *Commit*. *… and push* also sends
  it to the server. The star button lets the assistant write the message.
- **Pull (Ctrl+T)** gets the work of others, **Push (Ctrl+Shift+K)** sends yours.
- **Branches:** click the name at the top to switch, make, merge or remove one.
- **Settle:** when two people changed the same lines, this shows both sides and the result.
- **Colored marks** next to line numbers show what changed since the last commit. Click one to undo it.
- The **Git** window shows all commits. The right mouse button offers what can be done with one.

*Local history* works without Git. It has every saved version of a file, also of files that are
gone: **File menu › Local history** and **Bring back a deleted file**.

## Learn

The Learn window has a course with 51 lessons, from the first `println` to windows, games and 3D. Each
has an exercise that checks itself, with a hint or the answer if you ask, and a few questions. A wrong
answer can be tried again; the score counts the first try.

At the end comes **the Project**: in ten steps you build Xoco Finance, a whole program with a window,
charts, a file and several threads. Whoever finishes it gets a certificate, which is only for fun.

Next to the course are the guide of the language, examples to copy,
and everything that is built in.

## Assistant

The assistant explains code, repairs mistakes, writes tests and builds things with you. It reads
your files, asks the compiler and runs programs. It shows every change before it happens, unless
you turn that off, and it only gets to files inside the project. Every change can be undone.

Pick who answers in **Settings › AI assistant**:

- **Ollama** runs models on this computer. It is free, and nothing leaves the computer. You need
  [Ollama](https://ollama.com) and a model that can use tools.
- **Claude** from Anthropic. This costs money per use. You need an account at the Claude Console
  and a key from there, typed in the settings. Your question, the open file and what the assistant
  reads are sent to Anthropic. The usual model, Claude Opus 5.6, needs an account that lets
  Anthropic keep data for 30 days.

**The Xoco tutor** is a small model that learned Xoco and runs in Ollama under the name
`xoco-tutor`. It answers questions, explains mistakes and shows examples. It does not change your
files. Before you get to use a program from it, the compiler looks at it: if there is a mistake, the
tutor sees the message and tries again, up to two times. If it still is not right, the IDE says so.
A program that compiles can still do the wrong thing, so run it and look. The model is private and not
part of the download. Any other Ollama model that can use tools works as the assistant.

*Suggest code with AI while typing* is off until you turn it on.

## Settings

**Ctrl+Alt+S** opens them. The search box at the top finds a setting on any page. *Only this
project* changes something for one project; it is kept in `.xoco/project.json`, so others who work
on the project get it too.

There are three themes: Dark, Milk and White Chocolate. **Colors** changes single colors on top.

## Plugins

A plugin adds something to the IDE. **Settings › Plugins** has four examples to install, a button to
add one from a folder, and *Write a new one*. That opens the new plugin as a project: change it,
save, and it loads again by itself.

A plugin runs inside the IDE and can read and change your files. Only add those you trust.

It is a folder with two files. `plugin.json` says what it is:

```json
{ "id": "loud", "name": "Loud", "about": "Writes in capitals", "main": "main.js" }
```

`main.js` gets `xoco`, and everything it adds goes away again when the plugin is turned off:

```js
export default function (xoco) {
  xoco.command("loud", "Write in capitals", () => {
    const s = xoco.editor.selection;
    if (s?.text) xoco.editor.replace(s.text.toUpperCase());
    else xoco.ui.toast("Select some text first.");
  }, { key: "Ctrl+Alt+U" });
}
```

| Part | What it does |
|---|---|
| `xoco.command(name, title, run, { key, icon })` | adds an action, with a shortcut if you like |
| `xoco.run(name)` | does an action, also those of the IDE such as `"run.run"` |
| `xoco.tool(name, title, icon, side, make)` | adds a window: `"left"`, `"right"` or `"bottom"`. `make(box)` fills it |
| `xoco.status(text, title, run)` | shows a text at the bottom |
| `xoco.theme(name, base, css, code)` | adds a theme on top of another one |
| `xoco.template(name, body, about)` | adds a word that turns into code |
| `xoco.check((text, path) => [...])` | adds remarks: `{ line, col, endCol, message, kind }` |
| `xoco.suggest((before, path) => [...])` | adds suggestions: `{ label, insert, about }` |
| `xoco.on(event, run)` | `"saved"`, `"edited"`, `"active"`, `"cursor"`, `"project"`, `"tests"`, `"exit"`, `"setting"` |
| `xoco.every(seconds, run)` | does something again and again |
| `xoco.editor` | `path`, `text`, `selection`, `replace(text, where)`, `open(path, line)`, `mark(list)` |
| `xoco.project` | `name`, `path`, `files`, `read(path)`, `write(path, text)` |
| `xoco.settings` | `get(name, usual)` and `set(name, value)`, kept for this plugin |
| `xoco.ui` | `toast`, `ask`, `confirm`, `pick`, `menu`, `dialog` |
| `xoco.el(tag, attributes, ...children)` | makes a piece of the page |
| `xoco.style(css)` | adds CSS |
| `xoco.undo(run)` | runs when the plugin is turned off |

## When something does not work

- **"Rust is missing":** Xoco uses the Rust compiler to make programs. Get it at
  [rustup.rs](https://rustup.rs), then start the IDE again.
- **The first run takes long:** later runs of the same program start at once.
- **Git asks for a password:** sign in once in the terminal, with `git push`.
- **The assistant does not answer:** look in **Settings › AI assistant** whether the service is
  found and has a model.
- **Settings went wrong:** they are in `settings.json` in the IDE's own folder. *About Xoco IDE*
  shows where. Remove that file to start fresh.

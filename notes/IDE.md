# The Xoco IDE: how it is put together

This is the desktop program `xoco-ide`: a window (WebView2, through `wry`), a small local server,
running, debugging, git, settings. The compiler is a library from the project Xoco
(https://github.com/Samy109/xoco): `src/driver.rs` there loads files (also unsaved ones), checks and builds, and `src/ide.rs`
answers what an editor asks. `web/` is the screen itself; `web/vendor` holds Monaco (MIT) and xterm.js (MIT).

The server only listens on 127.0.0.1 and every request needs the key made at start-up.
A debug build serves `web` from disk and has the key `test`: run
`xoco-ide --no-window --port 4870 --home SOME_FOLDER PROJECT` and open `http://127.0.0.1:4870/#test`.

How to use it: `docs/IDE.md`, which is also the guide inside the program (compiled in, so rebuild after a change).

## The server, `src`

- `main.rs` window, start-up, requests. `app.rs` projects, files, settings; its `call` is the list of
  everything the page can ask. `icon.rs` draws the icon, `build.rs` puts it into the .exe.
- `lang.rs` and `change.rs` code help and refactoring. One request works with one picture of all
  open texts (`SEEN`), because the user goes on typing. `guess.rs` is the grey rest of a line.
- `run.rs`, `debug.rs`, `pty.rs` running, tests, debugger, terminal. `git.rs`, `files.rs` Git, files, local history.
- `extra.rs` and what it uses: the assistant (Claude or Ollama) and plugins.
- A crash inside a request becomes an error message; locks stay usable (`Hold`).

## The page, `web/js`

- `core.js` settings, commands, shortcuts, events. `main.js` start-up. `frame.js` menus, windows, tabs.
- `editor.js` files and Monaco. Make and drop editors with `born` and `retire`: the tooltips of all
  editors come from the newest one.
- `lang.js` code help, `search.js`, `run.js`, `debug.js`, `git.js`, `diff.js`, `learn.js`, `ai.js`, `libs.js`, `plugins.js`, `settings.js`, `themes.js`.
- Icons: names from `css/icons.css`, which was made from Monaco's own list. Make it again after a new Monaco.

What the user has lives in one folder (`--home`): settings, recent projects, plugins, history, `window.json`.

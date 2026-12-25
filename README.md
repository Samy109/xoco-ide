# Xoco IDE

A full IDE for [Xoco](https://github.com/Samy109/xoco), a small, safe programming language. One
program to write, run, test, debug and learn it.

![The IDE, stopped at a breakpoint](docs/screenshot.jpg)

- **Code help:** suggestions sorted by type, explanations, repairs with Alt+Enter, hints, live mistakes
- **Changing code safely:** rename, extract, inline, change parameters, move, in all files at once
- **Debugger:** breakpoints with conditions, stepping, variables, working out values
- **Tests, Git, local history, a terminal**, and search over everything with Shift twice
- **Libraries** from crates.io, folders, Git and C headers with one click
- **Learning:** a course of 51 lessons with exercises and quizzes, a big final project, the guide, and
  mistakes explained
- **An assistant** that works with Ollama on your computer or with Claude, if you turn it on
- **Plugins** in JavaScript, and themes

The shortcuts are the ones of IntelliJ IDEA, or of VS Code if you like those better.

## Get it

You need [Rust](https://rustup.rs) 1.98 or newer, also for running Xoco programs.

```
cargo install --git https://github.com/Samy109/xoco-ide --tag v1.0.0
xoco-ide
```

For Windows there is a finished program under
[Releases](https://github.com/Samy109/xoco-ide/releases). Unpack it and start `xoco-ide.exe`; it
keeps everything in its own folder.

It is made and tested on Windows. The code for Linux and macOS is there, but nobody has really used
it yet. On Linux the window needs WebKitGTK 4.1 (`libwebkit2gtk-4.1-dev`).

## Read more

- [How to use it](docs/IDE.md), and how to write plugins
- [How it is put together](notes/IDE.md)

## Work on it

`cargo run -- --no-window --port 4870 --home SOME_FOLDER PROJECT`, then open
`http://127.0.0.1:4870/#test`. A debug build reads the page from `web/`, so a reload shows a change.
To work on the compiler at the same time, add this to the end of `Cargo.toml`:

```toml
[patch."https://github.com/Samy109/xoco"]
xoco = { path = "../xoco" }
```

## License

[MIT](LICENSE). The editor is [Monaco](https://github.com/microsoft/monaco-editor) (MIT, Microsoft)
and the terminal is [xterm.js](https://github.com/xtermjs/xterm.js) (MIT); their licenses are next
to them in `web/vendor`.

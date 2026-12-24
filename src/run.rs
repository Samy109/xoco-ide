//! Building and running programs, their tests, and terminals.
use crate::app::Hold;
use crate::app::{App, Res, text};
use crate::pty::{self, Pty, Start};
use serde_json::{Value, json};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering::Relaxed};
use std::sync::{Arc, Mutex};
use xoco::driver::{Make, build, compile_as, failed, quiet};

pub struct Session {
    pub input: Mutex<Box<dyn Write + Send>>,
    pub inner: pty::Inner,
    pub debug: Mutex<Option<crate::debug::Debug>>,
}
static NEXT: AtomicU64 = AtomicU64::new(1);

/// Turns bytes into text, and keeps the start of a character for the next piece.
#[derive(Default)]
struct Decoder(Vec<u8>);
impl Decoder {
    fn add(&mut self, b: &[u8]) -> String {
        self.0.extend(b);
        let mut out = String::new();
        loop {
            match std::str::from_utf8(&self.0) {
                Ok(s) => {
                    out.push_str(s);
                    self.0.clear();
                    return out;
                }
                Err(e) => {
                    let n = e.valid_up_to();
                    out.push_str(std::str::from_utf8(&self.0[..n]).unwrap());
                    match e.error_len() {
                        Some(k) => {
                            out.push('\u{fffd}');
                            self.0.drain(..n + k);
                        }
                        None => {
                            self.0.drain(..n);
                            return out;
                        }
                    }
                }
            }
        }
    }
}

fn strings(v: &Value) -> Vec<String> {
    v.as_array().into_iter().flatten().filter_map(|x| x.as_str().map(String::from)).collect()
}
fn vars(v: &Value) -> HashMap<String, String> {
    v.as_object().into_iter().flatten().filter_map(|(k, v)| Some((k.clone(), v.as_str()?.to_string()))).collect()
}

impl App {
    /// Compile a file. The text in the editor counts, not the one on disk.
    fn make(&self, rel: &str, make: Make, quick: bool) -> Result<PathBuf, Value> {
        let say = |e: String| json!({ "failed": e });
        let root = self.root().map_err(say)?;
        let entry = crate::files::inside(&root, rel).map_err(say)?;
        let u = self.unsaved.hold().clone();
        let texts: HashMap<PathBuf, String> = u.into_iter().filter_map(|(k, v)| Some((crate::files::inside(&root, &k).ok()?, v))).collect();
        let get = |p: &Path| texts.get(p).cloned().or_else(|| texts.get(&crate::app::plain(&p.canonicalize().ok()?)).cloned());
        let c = compile_as(&entry, make, Some(&get)).map_err(say)?;
        if failed(&c.diags) || c.code.is_none() {
            let color = |s: &str| s.to_string();
            let list: Vec<String> = c.diags.iter().map(|d| color(&d.render(&c.files))).collect();
            return Err(json!({ "mistakes": list, "count": c.diags.iter().filter(|d| d.sev == xoco::diag::Severity::Error).count() }));
        }
        build(&entry, &c.code.unwrap(), quick).map_err(say)
    }

    /// Start a program in a terminal and send what it prints to the screen.
    fn launch(self: &Arc<Self>, what: Start, more: Value, debug: Option<crate::debug::Debug>) -> Res<u64> {
        let Pty { input, output, inner } = pty::start(&what)?;
        let id = NEXT.fetch_add(1, Relaxed);
        let s = Arc::new(Session { input: Mutex::new(input), inner, debug: Mutex::new(debug) });
        self.sessions.hold().insert(id, s.clone());
        let mut start = more;
        start["type"] = "started".into();
        start["id"] = id.into();
        self.tell(start);
        let (app, mut output) = (self.clone(), output.unwrap());
        let reader = std::thread::spawn(move || {
            let mut buf = vec![0u8; 32 << 10];
            let mut d = Decoder::default();
            while let Ok(n) = output.read(&mut buf) {
                if n == 0 {
                    break;
                }
                let t = d.add(&buf[..n]);
                if !t.is_empty() {
                    app.tell(json!({ "type": "out", "id": id, "text": t }));
                }
            }
        });
        let app = self.clone();
        std::thread::spawn(move || {
            let code = s.inner.wait();
            let _ = reader.join();
            app.sessions.hold().remove(&id);
            app.tell(json!({ "type": "exit", "id": id, "code": code }));
        });
        Ok(id)
    }

    fn run(self: &Arc<Self>, a: &Value) -> Res<Value> {
        let rel = text(a, "path")?;
        let debug = a["debug"] == true;
        let from = std::time::Instant::now();
        let make = Make { debug, tests: a["test"].is_string(), ..Make::default() };
        let exe = match self.make(rel, make, debug || a["quick"] == true) {
            Ok(e) => e,
            Err(v) => return Ok(v),
        };
        let took = from.elapsed().as_millis() as u64;
        let root = self.root()?;
        let dir = match a["dir"].as_str().filter(|d| !d.is_empty()) {
            Some(d) => crate::files::inside(&root, d)?,
            None => root.clone(),
        };
        let mut env = vars(&a["env"]);
        if let Some(t) = a["test"].as_str().filter(|t| !t.is_empty()) {
            env.insert("XOCO_TEST".into(), t.into());
        }
        let d = if debug { Some(crate::debug::listen(self, &mut env, a, &root)?) } else { None };
        let size = (a["cols"].as_i64().unwrap_or(100) as i16, a["rows"].as_i64().unwrap_or(24) as i16);
        let args = strings(&a["args"]);
        let link = d.as_ref().map(|d| d.session.clone());
        let id = self.launch(Start { program: &exe.to_string_lossy(), args: &args, dir: &dir, env: &env, size }, json!({ "path": rel, "name": a["name"], "debug": debug, "took": took }), d)?;
        if let Some(l) = link {
            l.store(id, Relaxed);
        }
        Ok(json!({ "id": id, "took": took }))
    }

    /// Run the tests of some files, one file after the other.
    fn tests(self: &Arc<Self>, a: &Value) -> Res<Value> {
        let mut paths = strings(&a["paths"]);
        if paths.is_empty() {
            paths = self.sources()?.into_iter().filter(|p| self.now(p).is_ok_and(|t| t.lines().any(|l| l.trim_start().starts_with("test \"")))).collect();
        }
        if paths.is_empty() {
            return Err("There are no tests yet. Write one like this: test \"adding works\" { assert(1 + 1 == 2) }".into());
        }
        let id = NEXT.fetch_add(1, Relaxed);
        let stop = Arc::new(Mutex::new(None::<std::process::Child>));
        let halted = Arc::new(std::sync::atomic::AtomicBool::new(false));
        self.testing.hold().insert(id, (stop.clone(), halted.clone()));
        let (app, only) = (self.clone(), a["only"].as_str().map(String::from));
        let root = self.root()?;
        let work = move || {
            app.tell(json!({ "type": "tests", "id": id, "begin": paths }));
            for p in &paths {
                if halted.load(Relaxed) {
                    break;
                }
                app.tell(json!({ "type": "tests", "id": id, "file": p }));
                let exe = match app.make(p, Make { tests: true, ..Make::default() }, true) {
                    Ok(e) => e,
                    Err(e) => {
                        app.tell(json!({ "type": "tests", "id": id, "broken": p, "why": e }));
                        continue;
                    }
                };
                let mut c = Command::new(exe);
                quiet(&mut c).current_dir(&root).env("XOCO_REPORT", "1").stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
                if let Some(o) = &only {
                    c.env("XOCO_TEST", o);
                }
                let mut child = match c.spawn() {
                    Ok(c) => c,
                    Err(e) => {
                        app.tell(json!({ "type": "tests", "id": id, "broken": p, "why": { "failed": e.to_string() } }));
                        continue;
                    }
                };
                let (out, mut errs) = (child.stdout.take().unwrap(), child.stderr.take().unwrap());
                *stop.hold() = Some(child);
                let mut open: Option<String> = None;
                let mut said = String::new();
                for l in BufReader::new(out).split(b'\n').map_while(Result::ok) {
                    let l = String::from_utf8_lossy(&l).trim_end_matches('\r').to_string();
                    let (before, mark) = match l.split_once('\u{1}') {
                        Some((b, m)) => (b.to_string(), m.to_string()),
                        None => (l + "\n", String::new()),
                    };
                    said += &before;
                    let f: Vec<&str> = mark.split('\t').collect();
                    match f[..] {
                        ["start", at, name] => {
                            open = Some(name.into());
                            app.tell(json!({ "type": "tests", "id": id, "file": p, "start": name, "at": at }));
                        }
                        ["pass", ms] => app.tell(json!({ "type": "tests", "id": id, "file": p, "done": open.take(), "ok": true, "ms": ms, "out": std::mem::take(&mut said) })),
                        ["fail", ms, at, msg] => app.tell(json!({ "type": "tests", "id": id, "file": p, "done": open.take(), "ok": false, "ms": ms, "at": app.near(&root, at), "msg": msg, "out": std::mem::take(&mut said) })),
                        _ => {}
                    }
                }
                let mut e = String::new();
                let _ = errs.read_to_string(&mut e);
                let _ = stop.hold().as_mut().map(|c| c.wait());
                if let Some(n) = open {
                    app.tell(json!({ "type": "tests", "id": id, "file": p, "done": n, "ok": false, "ms": "", "msg": if halted.load(Relaxed) { "stopped" } else { e.trim().lines().next().unwrap_or("the program ended") }, "out": said + &e }));
                }
            }
            app.testing.hold().remove(&id);
            app.tell(json!({ "type": "tests", "id": id, "end": true }));
        };
        std::thread::Builder::new().stack_size(256 << 20).spawn(work).map_err(|e| e.to_string())?;
        Ok(json!({ "id": id }))
    }
    /// `D:/work/zoo.xoco:12` as a path in the project.
    pub fn near(&self, root: &Path, at: &str) -> Value {
        let (p, line) = at.rsplit_once(':').unwrap_or((at, "1"));
        let r = root.to_string_lossy().replace('\\', "/");
        let p = p.strip_prefix(&format!("{r}/")).unwrap_or(p);
        json!({ "path": p, "line": line.parse::<u32>().unwrap_or(1) })
    }

    fn shell(self: &Arc<Self>, a: &Value) -> Res<Value> {
        let own = a["shell"].as_str().unwrap_or("").trim().to_string();
        let usual = if cfg!(windows) { "powershell.exe".to_string() } else { std::env::var("SHELL").unwrap_or("/bin/sh".into()) };
        let program = if own.is_empty() { usual } else { own };
        let args: Vec<String> = if program.to_lowercase().contains("powershell") || program.to_lowercase().contains("pwsh") { vec!["-NoLogo".into()] } else { vec![] };
        let dir = match a["dir"].as_str().filter(|d| !d.is_empty()) {
            Some(d) => crate::files::inside(&self.root()?, d)?,
            None => self.root().unwrap_or_else(|_| std::env::current_dir().unwrap_or_default()),
        };
        // `xoco` works in the terminal even if it is not installed.
        let mut env = HashMap::from([("TERM_PROGRAM".to_string(), "Xoco IDE".to_string())]);
        if let Some(d) = std::env::current_exe().ok().and_then(|e| Some(e.parent()?.to_string_lossy().to_string())) {
            let sep = if cfg!(windows) { ";" } else { ":" };
            env.insert("PATH".into(), format!("{}{sep}{d}", std::env::var("PATH").unwrap_or_default()));
        }
        let size = (a["cols"].as_i64().unwrap_or(100) as i16, a["rows"].as_i64().unwrap_or(24) as i16);
        let id = self.launch(Start { program: &program, args: &args, dir: &dir, env: &env, size }, json!({ "shell": true, "name": program }), None)?;
        Ok(json!({ "id": id }))
    }

    pub fn session(&self, a: &Value) -> Res<Arc<Session>> {
        let id = a["id"].as_u64().ok_or("missing `id`")?;
        self.sessions.hold().get(&id).cloned().ok_or_else(|| "This program has ended.".into())
    }

    pub fn stop_all(&self) {
        self.sessions.hold().values().for_each(|s| s.inner.kill());
        for (c, h) in self.testing.hold().values() {
            h.store(true, Relaxed);
            if let Some(c) = c.hold().as_mut() {
                let _ = c.kill();
            }
        }
    }

    pub fn running(self: &Arc<Self>, name: &str, a: &Value) -> Option<Res<Value>> {
        Some(match name {
            "run" => self.run(a),
            "tests" => self.tests(a),
            "shell" => self.shell(a),
            "input" => (|| {
                let s = self.session(a)?;
                let mut i = s.input.hold();
                i.write_all(text(a, "text")?.as_bytes()).and_then(|_| i.flush()).map_err(|e| e.to_string())?;
                Ok(Value::Null)
            })(),
            "resize" => self.session(a).map(|s| {
                s.inner.resize(a["cols"].as_i64().unwrap_or(80) as i16, a["rows"].as_i64().unwrap_or(24) as i16);
                Value::Null
            }),
            "kill" => {
                if let Some((c, h)) = self.testing.hold().get(&a["id"].as_u64().unwrap_or(0)) {
                    h.store(true, Relaxed);
                    if let Some(c) = c.hold().as_mut() {
                        let _ = c.kill();
                    }
                }
                if let Ok(s) = self.session(a) {
                    s.inner.kill();
                }
                Ok(Value::Null)
            }
            // The program itself, to take along.
            "export" => (|| {
                let rel = text(a, "path")?;
                Ok(match self.make(rel, Make::default(), false) {
                    Ok(exe) => {
                        let to = self.root()?.join(rel).with_extension(std::env::consts::EXE_EXTENSION);
                        std::fs::copy(&exe, &to).map_err(crate::files::say)?;
                        json!({ "made": crate::files::rel(&self.root()?, &to), "size": std::fs::metadata(&to).map_or(0, |m| m.len()) })
                    }
                    Err(v) => v,
                })
            })(),
            "warm" => {
                // Build ahead of time, so that Run starts at once.
                let _ = text(a, "path").map(|p| self.make(p, Make::default(), false));
                Ok(Value::Null)
            }
            "debug" => crate::debug::order(self, a),
            _ => return None,
        })
    }
}

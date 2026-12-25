//! The assistant, plugins, lessons and documents.
use crate::app::Hold;
use crate::app::{App, Res, text};
use crate::files;
use serde_json::{Value, json};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

// ---- the key for the assistant, locked with the user's own login ----
#[cfg(windows)]
mod lock {
    use std::ffi::c_void;
    #[repr(C)]
    struct Blob {
        n: u32,
        p: *mut u8,
    }
    #[link(name = "crypt32")]
    unsafe extern "system" {
        fn CryptProtectData(i: *const Blob, name: *const u16, e: *const Blob, r: *const c_void, ui: *const c_void, flags: u32, o: *mut Blob) -> i32;
        fn CryptUnprotectData(i: *const Blob, name: *mut *mut u16, e: *const Blob, r: *const c_void, ui: *const c_void, flags: u32, o: *mut Blob) -> i32;
    }
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn LocalFree(p: *mut c_void) -> *mut c_void;
    }
    pub fn turn(data: &[u8], open: bool) -> Option<Vec<u8>> {
        let null = std::ptr::null();
        let i = Blob { n: data.len() as u32, p: data.as_ptr() as *mut u8 };
        let mut o = Blob { n: 0, p: std::ptr::null_mut() };
        unsafe {
            let ok = if open { CryptUnprotectData(&i, std::ptr::null_mut(), std::ptr::null(), null, null, 1, &mut o) } else { CryptProtectData(&i, std::ptr::null(), std::ptr::null(), null, null, 1, &mut o) };
            if ok == 0 {
                return None;
            }
            let v = std::slice::from_raw_parts(o.p, o.n as usize).to_vec();
            LocalFree(o.p as _);
            Some(v)
        }
    }
}
#[cfg(not(windows))]
mod lock {
    pub fn turn(data: &[u8], _: bool) -> Option<Vec<u8>> {
        Some(data.to_vec())
    }
}

impl App {
    fn key_file(&self) -> PathBuf {
        self.home.join("assistant.key")
    }
    fn stored_key(&self) -> Option<String> {
        String::from_utf8(lock::turn(&std::fs::read(self.key_file()).ok()?, true)?).ok()
    }
    fn client(&self) -> Res<anthropic::Client> {
        match self.stored_key() {
            Some(k) => anthropic::Client::new(k).map_err(|e| e.to_string()),
            // ANTHROPIC_API_KEY, or a sign-in made with `ant auth login`.
            None => anthropic::Client::from_env().map_err(|_| "There is no key for Claude yet. Add one in Settings, AI assistant.".to_string()),
        }
    }
}

fn runtime() -> &'static tokio::runtime::Runtime {
    static R: OnceLock<tokio::runtime::Runtime> = OnceLock::new();
    R.get_or_init(|| tokio::runtime::Builder::new_multi_thread().worker_threads(2).thread_stack_size(8 << 20).enable_all().build().expect("threads"))
}
static ASKED: Mutex<Option<HashMap<u64, tokio::task::AbortHandle>>> = Mutex::new(None);

/// One turn with Claude. The request and the answer keep the shape of the API.
async fn claude(app: Arc<App>, id: u64, client: anthropic::Client, body: Value) -> Result<Value, String> {
    use anthropic::types::beta::messages::MessageCreateParams;
    let say = |e: String| if e.contains("authentication") || e.contains("401") { format!("Claude did not accept the key. {e}") } else { e };
    let notes = body["thinking"]["display"] == "updates";
    let params: MessageCreateParams = serde_json::from_value(body).map_err(|e| e.to_string())?;
    let mut params = params.add_beta("server-side-fallback-2026-07-01");
    if notes {
        params = params.add_beta("thinking-display-updates-2026-08-18");
    }
    let mut stream = client.beta().messages().create_stream(params).accumulate().await.map_err(|e| say(e.to_string()))?;
    while let Some(event) = stream.try_next().await.map_err(|e| say(e.to_string()))? {
        if let Some(t) = event.text_delta() {
            app.tell(json!({ "type": "ai", "id": id, "text": t }));
        }
    }
    let m = stream.final_message().await.map_err(|e| say(e.to_string()))?;
    let m = serde_json::to_value(&m).map_err(|e| e.to_string())?;
    let mut content = m["content"].as_array().cloned().unwrap_or_default();
    // What a refusing model said before another one took over does not count.
    if let Some(at) = content.iter().rposition(|b| b["type"] == "fallback") {
        let mut n = 0;
        content.retain(|b| {
            n += 1;
            n > at || !matches!(b["type"].as_str(), Some("thinking" | "redacted_thinking" | "tool_use"))
        });
    }
    content.retain(|b| !(b["type"] == "text" && b["text"] == ""));
    Ok(json!({ "content": content, "stop": m["stop_reason"], "why": m["stop_details"], "usage": m["usage"], "model": m["model"] }))
}

/// A request to Ollama on this computer; `each` gets every line of the answer.
fn ollama(url: &str, path: &str, body: Option<&Value>, each: &mut dyn FnMut(Value) -> bool) -> Res<()> {
    let rest = url.trim().trim_end_matches('/').strip_prefix("http://").ok_or("The address of Ollama starts with http://")?;
    let host = if rest.contains(':') { rest.to_string() } else { format!("{rest}:11434") };
    let mut s = std::net::TcpStream::connect(&host).map_err(|_| format!("Ollama does not answer at {url}. Is it running? You can get it from https://ollama.com"))?;
    let b = body.map(|b| b.to_string()).unwrap_or_default();
    // The old version of HTTP sends the answer as it is, without packing it in pieces.
    write!(s, "{} {path} HTTP/1.0\r\nHost: {host}\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{b}", if body.is_some() { "POST" } else { "GET" }, b.len()).map_err(|e| e.to_string())?;
    let mut r = BufReader::new(s);
    let mut line = String::new();
    r.read_line(&mut line).map_err(|e| e.to_string())?;
    let good = line.contains(" 200");
    while line.trim() != "" {
        line.clear();
        if r.read_line(&mut line).map_err(|e| e.to_string())? == 0 {
            break;
        }
    }
    if !good {
        let mut t = String::new();
        let _ = r.read_to_string(&mut t);
        let v: Value = serde_json::from_str(&t).unwrap_or(Value::Null);
        return Err(format!("Ollama says: {}", v["error"].as_str().unwrap_or(&t)));
    }
    for l in r.lines() {
        let l = l.map_err(|e| e.to_string())?;
        if let Ok(v) = serde_json::from_str::<Value>(&l) {
            if let Some(e) = v["error"].as_str() {
                return Err(format!("Ollama says: {e}"));
            }
            if !each(v) {
                break;
            }
        }
    }
    Ok(())
}
fn ollama_models(url: &str) -> Res<Vec<String>> {
    let mut all = vec![];
    ollama(url, "/api/tags", None, &mut |v| {
        all.extend(v["models"].as_array().into_iter().flatten().filter_map(|m| m["name"].as_str().map(String::from)));
        true
    })?;
    Ok(all)
}

/// The same request in the words of Ollama.
fn for_ollama(body: &Value, model: &str, room: u64) -> Value {
    let mut out = vec![];
    if let Some(s) = body["system"].as_str() {
        out.push(json!({ "role": "system", "content": s }));
    }
    let mut names: HashMap<String, String> = HashMap::new();
    for m in body["messages"].as_array().into_iter().flatten() {
        if let Some(s) = m["content"].as_str() {
            out.push(json!({ "role": m["role"], "content": s }));
            continue;
        }
        let (mut said, mut calls) = (String::new(), vec![]);
        for b in m["content"].as_array().into_iter().flatten() {
            match b["type"].as_str() {
                Some("text") => said += b["text"].as_str().unwrap_or(""),
                Some("tool_use") => {
                    names.insert(b["id"].as_str().unwrap_or("").into(), b["name"].as_str().unwrap_or("").into());
                    calls.push(json!({ "function": { "name": b["name"], "arguments": b["input"] } }));
                }
                Some("tool_result") => out.push(json!({ "role": "tool", "tool_name": names.get(b["tool_use_id"].as_str().unwrap_or("")), "content": b["content"] })),
                _ => {}
            }
        }
        if !said.is_empty() || !calls.is_empty() {
            let mut v = json!({ "role": m["role"], "content": said });
            if !calls.is_empty() {
                v["tool_calls"] = calls.into();
            }
            out.push(v);
        }
    }
    let mut v = json!({ "model": model, "messages": out, "stream": true, "options": { "num_ctx": room } });
    if let Some(t) = body["think"].as_bool() {
        v["think"] = t.into();
    }
    let tools: Vec<Value> = body["tools"].as_array().into_iter().flatten().map(|t| json!({ "type": "function", "function": { "name": t["name"], "description": t["description"], "parameters": t["input_schema"] } })).collect();
    if !tools.is_empty() {
        v["tools"] = tools.into();
    }
    v
}
fn local(app: &App, id: u64, url: &str, model: &str, body: &Value, room: u64) -> Res<Value> {
    // The tutor of Xoco comes first, if it is there.
    let first = |all: Vec<String>| all.iter().find(|n| n.starts_with("xoco-tutor")).or(all.first()).cloned();
    let model = if model.is_empty() { first(ollama_models(url)?).ok_or("Ollama has no model yet. Get one in a terminal, for example with: ollama pull qwen3")? } else { model.to_string() };
    let (mut said, mut calls, mut n) = (String::new(), vec![], 0);
    let gone = || ASKED.hold().as_ref().is_none_or(|a| !a.contains_key(&id));
    ollama(url, "/api/chat", Some(&for_ollama(body, &model, room)), &mut |v| {
        if let Some(t) = v["message"]["content"].as_str().filter(|t| !t.is_empty()) {
            said += t;
            app.tell(json!({ "type": "ai", "id": id, "text": t }));
        }
        for c in v["message"]["tool_calls"].as_array().into_iter().flatten() {
            n += 1;
            calls.push(json!({ "type": "tool_use", "id": format!("call_{id}_{n}"), "name": c["function"]["name"], "input": c["function"]["arguments"] }));
        }
        !gone()
    })?;
    let stop = if calls.is_empty() { "end_turn" } else { "tool_use" };
    let mut content = vec![];
    if !said.is_empty() {
        content.push(json!({ "type": "text", "text": said }));
    }
    content.extend(calls);
    Ok(json!({ "content": content, "stop": stop, "model": model }))
}

const DOCS: &[(&str, &str)] = &[("learn", xoco::books::LEARN), ("libraries", xoco::books::LIBRARIES), ("design", xoco::books::DESIGN), ("ide", include_str!("../docs/IDE.md"))];
use xoco::books::EXAMPLES;

fn good_id(id: &str) -> Res<&str> {
    if !id.is_empty() && id.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-') { Ok(id) } else { Err("The name of a plugin has only small letters, digits and `-`.".into()) }
}
fn copy(from: &Path, to: &Path, left: &mut u32) -> Res<()> {
    std::fs::create_dir_all(to).map_err(files::say)?;
    for e in std::fs::read_dir(from).map_err(files::say)?.flatten() {
        *left = left.checked_sub(1).ok_or("That folder has too many files for a plugin.")?;
        let (p, t) = (e.path(), to.join(e.file_name()));
        match e.file_type() {
            Ok(k) if k.is_dir() => copy(&p, &t, left)?,
            Ok(k) if k.is_file() => drop(std::fs::copy(&p, &t).map_err(files::say)?),
            _ => {}
        }
    }
    Ok(())
}

impl App {
    /// Run a small program for a lesson: at most ten seconds, without a terminal.
    fn try_run(&self, a: &Value) -> Res<Value> {
        use xoco::driver::{Make, build, compile_as, failed, quiet};
        static ONE: Mutex<()> = Mutex::new(());
        static WINDOW: Mutex<()> = Mutex::new(());
        let mine = text(a, "code")?;
        // A program with a window runs until somebody closes it, and others may run next to it.
        let quiet_run = a["quiet"] == true || a["only"] == "check";
        let window = !quiet_run && mine.lines().any(|l| l.trim().trim_end_matches(';').trim() == "import ui");
        let _window = if window { Some(WINDOW.try_lock().map_err(|_| "Close the window of the last program first.")?) } else { None };
        let _one = if window { None } else { Some(ONE.lock().unwrap_or_else(|e| e.into_inner())) };
        let dir = self.home.join("try");
        let file = dir.join(if window { "window.xoco" } else { "program.xoco" });
        // A piece with only tests in it runs those.
        let starts = |w: &str| mine.lines().any(|l| l.starts_with(w));
        let tests = a["tests"].as_str().or(if starts("test \"") && !["fun", "function", "void"].iter().any(|w| starts(&format!("{w} main("))) { Some("") } else { None });
        files::write(&file, &format!("{mine}\n{}", tests.unwrap_or("")))?;
        let c = compile_as(&file, Make { tests: tests.is_some(), ..Make::default() }, None)?;
        let lines = mine.lines().count();
        // Only look for mistakes, and say them the way the compiler does.
        if a["only"] == "check" {
            let bad: Vec<_> = c.diags.iter().filter(|d| d.sev == xoco::diag::Severity::Error).collect();
            let said: Vec<String> = bad.iter().map(|d| d.render(&c.files).lines().map(|l| if l.trim_start().starts_with("-->") { format!("  --> program.xoco{}", l.rfind(".xoco").map_or("", |i| &l[i + 5..])) } else { l.to_string() }).collect::<Vec<_>>().join("\n")).collect();
            return Ok(json!({ "codes": bad.iter().map(|d| d.code).collect::<Vec<_>>(), "said": said.join("\n\n") }));
        }
        if failed(&c.diags) || c.code.is_none() {
            let all: Vec<Value> = c.diags.iter().filter(|d| d.sev == xoco::diag::Severity::Error).map(|d| {
                let line = c.files[d.span.file as usize].text[..d.span.lo as usize].matches('\n').count() + 1;
                json!({ "line": if line > lines { Value::Null } else { line.into() }, "code": d.code, "msg": d.msg, "help": d.help })
            }).collect();
            return Ok(json!({ "mistakes": all }));
        }
        let notes: Vec<Value> = c.diags.iter().map(|d| json!({ "code": d.code, "msg": d.msg })).collect();
        let exe = build(&file, &c.code.unwrap(), true)?;
        let mut cmd = std::process::Command::new(exe);
        quiet(&mut cmd).current_dir(&dir).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
        if tests.is_some() {
            cmd.env("XOCO_REPORT", "1");
        }
        if quiet_run {
            cmd.env("XOCO_WINDOW", "off");
        }
        let most = Duration::from_secs(if window { 3600 } else { 10 });
        let mut p = cmd.spawn().map_err(|e| e.to_string())?;
        let _ = p.stdin.take().unwrap().write_all(a["input"].as_str().unwrap_or("").as_bytes());
        // Read a limited amount, so that an endless loop cannot fill the memory.
        let take = |r: Box<dyn Read + Send>| std::thread::spawn(move || {
            let mut b = vec![];
            let _ = r.take(200_000).read_to_end(&mut b);
            String::from_utf8_lossy(&b).replace("\r\n", "\n")
        });
        let (o, e) = (take(Box::new(p.stdout.take().unwrap())), take(Box::new(p.stderr.take().unwrap())));
        let from = std::time::Instant::now();
        let code = loop {
            if let Ok(Some(s)) = p.try_wait() {
                break s.code();
            }
            if from.elapsed() > most {
                let _ = p.kill();
                let _ = p.wait();
                break None;
            }
            std::thread::sleep(Duration::from_millis(10));
        };
        let (out, err) = (o.join().unwrap_or_default(), e.join().unwrap_or_default());
        let mut said = String::new();
        let mut done = vec![];
        let mut open = String::new();
        for l in out.split_inclusive('\n') {
            let Some((before, mark)) = l.split_once('\u{1}') else {
                said += l;
                continue;
            };
            said += before;
            match mark.trim_end().split('\t').collect::<Vec<_>>()[..] {
                ["start", _, name] => open = name.into(),
                ["pass", _] => done.push(json!({ "name": open, "ok": true })),
                ["fail", _, _, msg] => done.push(json!({ "name": open, "ok": false, "msg": msg })),
                _ => {}
            }
        }
        Ok(json!({ "out": said, "err": err, "code": code, "late": code.is_none(), "tests": done, "notes": notes }))
    }

    fn plugin_list(&self) -> Vec<Value> {
        let mut v: Vec<Value> = std::fs::read_dir(self.home.join("plugins"))
            .into_iter()
            .flatten()
            .flatten()
            .filter_map(|e| {
                let id = e.file_name().to_string_lossy().to_string();
                good_id(&id).ok()?;
                let mut p = crate::app::read_json(&e.path().join("plugin.json"));
                if !p.is_object() {
                    p = json!({ "name": id, "broken": "plugin.json is missing or has a mistake in it" });
                }
                p["id"] = id.into();
                p["at"] = e.path().to_string_lossy().into();
                Some(p)
            })
            .collect();
        v.sort_by_key(|p| p["id"].to_string());
        v
    }

    pub fn extra(self: &Arc<Self>, name: &str, a: &Value) -> Option<Res<Value>> {
        Some(match name {
            "ai.key" => (|| {
                match a["key"].as_str().map(str::trim).filter(|k| !k.is_empty()) {
                    Some(k) => {
                        let data = lock::turn(k.as_bytes(), false).ok_or("Windows could not store the key.")?;
                        std::fs::create_dir_all(&self.home).map_err(files::say)?;
                        std::fs::write(self.key_file(), data).map_err(files::say)?;
                        #[cfg(unix)]
                        {
                            use std::os::unix::fs::PermissionsExt;
                            let _ = std::fs::set_permissions(self.key_file(), std::fs::Permissions::from_mode(0o600));
                        }
                    }
                    None => drop(std::fs::remove_file(self.key_file())),
                }
                Ok(Value::Null)
            })(),
            "libs" => self.root().map(|r| {
                xoco::shop::list(&r).into_iter().map(|(n, about)| {
                    let dir = r.join("libraries").join(&n);
                    let told = std::fs::read_to_string(dir.join("library.toml")).unwrap_or_default();
                    let told = told.lines().next().and_then(|l| l.strip_prefix("# ")).unwrap_or("").to_string();
                    json!({ "path": files::rel(&r, &dir.join(&n).with_extension("xoco")), "name": n, "made": about, "about": told })
                }).collect()
            }),
            "libs.add" => (|| {
                let root = self.root()?;
                let what = text(a, "what")?.trim();
                let mut words = what.split_whitespace();
                let mut first = words.next().ok_or("Write the name of a library.")?.to_string();
                let mut rest: Vec<String> = words.map(String::from).collect();
                // A folder or a header, which may have spaces in it.
                for p in [PathBuf::from(what), root.join(what)] {
                    if (p.is_dir() && what.contains(['/', '\\'])) || (p.is_file() && what.ends_with(".h")) {
                        first = p.to_string_lossy().to_string();
                        rest.clear();
                        break;
                    }
                }
                let said = xoco::shop::add(&root, &first, &rest, &|s| self.tell(json!({ "type": "libs", "text": s })))?;
                self.tree_rev.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                Ok(json!({ "text": said }))
            })(),
            "libs.remove" => (|| {
                let said = xoco::shop::remove(&self.root()?, text(a, "name")?)?;
                self.tree_rev.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                Ok(json!({ "text": said }))
            })(),
            "ai.state" => Ok(json!({ "stored": self.stored_key().is_some(), "found": anthropic::Client::from_env().is_ok() })),
            "ai.models" => {
                if a["kind"] == "ollama" {
                    ollama_models(a["url"].as_str().unwrap_or("")).map(|m| m.into())
                } else {
                    self.client().and_then(|c| {
                        runtime().block_on(async move {
                            let p = c.models().list(anthropic::types::models::ModelListParams::new()).await.map_err(|e| e.to_string())?;
                            Ok(p.data.iter().map(|m| Value::from(m.id.to_string())).collect())
                        })
                    })
                }
            }
            "ai.stop" => {
                if let Some(h) = ASKED.hold().as_mut().and_then(|m| m.remove(&a["id"].as_u64().unwrap_or(0))) {
                    h.abort();
                }
                Ok(Value::Null)
            }
            "ai.send" => (|| {
                let id = a["id"].as_u64().ok_or("missing `id`")?;
                let mut body = a["body"].clone();
                let (app, model) = (self.clone(), a["model"].as_str().unwrap_or("").to_string());
                let done = move |app: &App, r: Res<Value>| {
                    if ASKED.hold().as_mut().and_then(|m| m.remove(&id)).is_some() {
                        app.tell(match r {
                            Ok(v) => json!({ "type": "ai", "id": id, "done": v }),
                            Err(e) => json!({ "type": "ai", "id": id, "error": e }),
                        });
                    }
                };
                let mut asked = ASKED.hold();
                let task = if a["kind"] == "ollama" {
                    let (url, room) = (a["url"].as_str().unwrap_or("").to_string(), a["room"].as_u64().unwrap_or(32768).clamp(2048, 1 << 20));
                    runtime().spawn_blocking(move || {
                        let r = local(&app, id, &url, &model, &body, room);
                        done(&app, r)
                    })
                } else {
                    let client = self.client()?;
                    body["model"] = if model.is_empty() { "claude-opus-5-6".into() } else { model.into() };
                    // If one of these declines a question, Claude may let another model answer it.
                    let m = body["model"].as_str().unwrap_or("");
                    if ["claude-opus-5", "claude-fable-5", "claude-sonnet-5-5", "claude-sonnet-5-6"].iter().any(|n| m.starts_with(n)) {
                        body["fallbacks"] = "default".into();
                    }
                    runtime().spawn(async move {
                        let r = claude(app.clone(), id, client, body).await;
                        done(&app, r)
                    })
                };
                asked.get_or_insert_default().insert(id, task.abort_handle());
                Ok(Value::Null)
            })(),
            // Earlier talks with the assistant, for each project.
            "ai.chats" => (|| {
                let root = self.root()?.to_string_lossy().to_string();
                let mut v: Vec<Value> = std::fs::read_dir(self.home.join("chats")).into_iter().flatten().flatten().map(|e| crate::app::read_json(&e.path())).filter(|c| c["project"] == root.as_str()).map(|c| json!({ "id": c["id"], "title": c["title"], "at": c["at"] })).collect();
                v.sort_by_key(|c| std::cmp::Reverse(c["at"].as_u64()));
                Ok(v.into())
            })(),
            "ai.chat" => text(a, "id").and_then(good_id).map(|id| crate::app::read_json(&self.home.join("chats").join(format!("{id}.json")))),
            "ai.keep" => (|| {
                let mut c = a["chat"].clone();
                let id = good_id(text(&c, "id")?)?.to_string();
                c["project"] = self.root()?.to_string_lossy().to_string().into();
                files::write(&self.home.join("chats").join(format!("{id}.json")), &c.to_string())?;
                Ok(Value::Null)
            })(),
            "ai.drop" => text(a, "id").and_then(good_id).map(|id| {
                let _ = std::fs::remove_file(self.home.join("chats").join(format!("{id}.json")));
                Value::Null
            }),
            "tryRun" => self.try_run(a),
            // A project of its own for the lessons.
            "lessons" => (|| {
                let dir = self.home.join("lessons");
                std::fs::create_dir_all(&dir).map_err(files::say)?;
                Ok(json!({ "path": dir.to_string_lossy() }))
            })(),
            "docs" => Ok(DOCS.iter().map(|d| json!({ "id": d.0, "text": d.1.replace("\r\n", "\n") })).collect()),
            "examples" => Ok(EXAMPLES.iter().map(|d| json!({ "id": d.0, "text": d.1.replace("\r\n", "\n") })).collect()),
            "plugins" => Ok(self.plugin_list().into()),
            "pluginAdd" => (|| {
                let from = Path::new(text(a, "path")?);
                let p = crate::app::read_json(&from.join("plugin.json"));
                if !p.is_object() {
                    return Err("There is no plugin.json in that folder, so it is not a plugin.".into());
                }
                let id = p["id"].as_str().map(String::from).unwrap_or_else(|| from.file_name().unwrap_or_default().to_string_lossy().to_lowercase());
                let to = self.home.join("plugins").join(good_id(&id)?);
                if to.exists() {
                    files::discard(&to)?;
                }
                copy(from, &to, &mut 2000)?;
                Ok(id.into())
            })(),
            "pluginNew" => (|| {
                let id = good_id(text(a, "id")?)?;
                let dir = self.home.join("plugins").join(id);
                if dir.exists() {
                    return Err("There is already a plugin with that name.".into());
                }
                let title = text(a, "title")?;
                files::write(&dir.join("plugin.json"), &serde_json::to_string_pretty(&json!({ "id": id, "name": title, "version": "1.0", "description": a["about"].as_str().unwrap_or("Made with Xoco IDE"), "main": "main.js" })).unwrap())?;
                files::write(&dir.join("main.js"), text(a, "main")?)?;
                Ok(json!({ "path": dir.to_string_lossy() }))
            })(),
            "pluginShow" => text(a, "id").and_then(good_id).map(|id| {
                crate::app::open_outside(&self.home.join("plugins").join(id).to_string_lossy());
                Value::Null
            }),
            "pluginRemove" => text(a, "id").and_then(good_id).and_then(|id| files::discard(&self.home.join("plugins").join(id))).map(|_| Value::Null),
            _ => return None,
        })
    }
}

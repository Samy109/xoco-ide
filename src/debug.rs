//! Talking to a program that runs under the debugger, and working out watches.
use crate::app::Hold;
use crate::app::{App, Res, text};
use serde_json::{Value, json};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering::Relaxed};
use std::sync::{Arc, Mutex};
use xoco::ast::{BinOp, EK, Expr, UnOp};
use xoco::lexer;

#[derive(Default)]
struct Inside {
    link: Option<TcpStream>,
    /// Paths in the project, by the number that the program uses.
    files: Vec<String>,
    lines: Vec<u64>,
    /// `path`, `line`, `on`, `when`, `log`, `skip`
    points: Vec<Value>,
    hits: HashMap<(String, u64), u64>,
    errors: bool,
    /// Where it stands now.
    frames: Value,
}
#[derive(Clone)]
pub struct Debug {
    pub session: Arc<AtomicU64>,
    inside: Arc<Mutex<Inside>>,
}

impl Inside {
    fn send(&mut self, s: &str) {
        if let Some(l) = &mut self.link {
            let _ = l.write_all(format!("{s}\n").as_bytes());
        }
    }
    /// The first line at or after this one where the program can stop.
    fn stop_line(&self, file: usize, line: u64) -> Option<u64> {
        self.lines.iter().filter(|l| (**l >> 20) as usize == file && **l & 0xfffff >= line).map(|l| l & 0xfffff).min()
    }
    fn send_points(&mut self) {
        let mut s = String::from("breaks");
        for p in self.points.iter().filter(|p| p["on"] != false) {
            if let (Some(i), Some(l)) = (self.files.iter().position(|f| p["path"] == f.as_str()), p["line"].as_u64()) {
                if let Some(l) = self.stop_line(i, l) {
                    s += &format!(" {}", (i as u64) << 20 | l);
                }
            }
        }
        self.send(&s);
        let e = format!("errors {}", self.errors as u8);
        self.send(&e);
    }
}

/// Wait for the program that is about to start.
pub fn listen(app: &Arc<App>, env: &mut HashMap<String, String>, a: &Value, root: &Path) -> Res<Debug> {
    let l = TcpListener::bind(("127.0.0.1", 0)).map_err(|e| e.to_string())?;
    let key: String = format!("{:x}{:x}", std::hash::BuildHasher::hash_one(&std::hash::RandomState::new(), 1), std::hash::BuildHasher::hash_one(&std::hash::RandomState::new(), 2));
    env.insert("XOCO_DEBUG".into(), format!("127.0.0.1:{}/{key}", l.local_addr().unwrap().port()));
    let d = Debug { session: Arc::default(), inside: Arc::new(Mutex::new(Inside { points: a["points"].as_array().cloned().unwrap_or_default(), errors: a["errors"] == true, ..Inside::default() })) };
    let (me, app, root) = (d.clone(), app.clone(), root.to_path_buf());
    std::thread::Builder::new().stack_size(16 << 20).spawn(move || {
        let _ = l.set_nonblocking(true);
        let from = std::time::Instant::now();
        let s = loop {
            match l.accept() {
                Ok((s, _)) => break s,
                Err(_) if from.elapsed().as_secs() > 30 => return,
                Err(_) => std::thread::sleep(std::time::Duration::from_millis(5)),
            }
        };
        let _ = s.set_nonblocking(false);
        let _ = s.set_nodelay(true);
        let _ = me.talk(s, &key, &app, &root);
    }).map_err(|e| e.to_string())?;
    Ok(d)
}

impl Debug {
    fn talk(&self, s: TcpStream, key: &str, app: &Arc<App>, root: &Path) -> std::io::Result<()> {
        let mut input = BufReader::new(s.try_clone()?);
        let mut l = String::new();
        input.read_line(&mut l)?;
        let hello: Value = serde_json::from_str(&l).unwrap_or(Value::Null);
        if hello["key"] != key {
            return Ok(());
        }
        {
            let mut i = self.inside.hold();
            i.link = Some(s);
            i.files = hello["files"].as_array().into_iter().flatten().map(|f| app.near(root, &format!("{}:1", f.as_str().unwrap_or("")))["path"].as_str().unwrap().to_string()).collect();
            i.lines = hello["lines"].as_array().into_iter().flatten().filter_map(|x| x.as_u64()).collect();
            i.send_points();
            i.send("start");
        }
        loop {
            l.clear();
            if input.read_line(&mut l)? == 0 {
                return Ok(());
            }
            let v: Value = serde_json::from_str(&l).unwrap_or(Value::Null);
            let id = loop {
                // The number of the session is known a moment after the start.
                match self.session.load(Relaxed) {
                    0 => std::thread::sleep(std::time::Duration::from_millis(2)),
                    n => break n,
                }
            };
            if !v["note"].is_null() {
                app.tell(json!({ "type": "debug", "id": id, "note": v["note"] }));
                continue;
            }
            if v["stop"].is_null() {
                app.tell(json!({ "type": "debug", "id": id, "going": true }));
                continue;
            }
            let mut i = self.inside.hold();
            let files = i.files.clone();
            let mut frames = v["frames"].clone();
            for f in frames.as_array_mut().into_iter().flatten() {
                let loc = f["loc"].as_u64().unwrap_or(0);
                f["path"] = files.get((loc >> 20) as usize).cloned().unwrap_or_default().into();
                f["line"] = (loc & 0xfffff).into();
            }
            if v["stop"] == "breakpoint" {
                let (path, line) = (frames[0]["path"].as_str().unwrap_or("").to_string(), frames[0]["line"].as_u64().unwrap_or(0));
                let file = files.iter().position(|f| *f == path).unwrap_or(0);
                let hit = i.points.iter().filter(|p| p["on"] != false && p["path"] == path.as_str() && p["line"].as_u64().and_then(|l| i.stop_line(file, l)) == Some(line)).cloned().next().unwrap_or(Value::Null);
                let vars = &frames[0]["vars"];
                let mut note = None;
                let mut go = false;
                if let Some(c) = hit["when"].as_str().filter(|c| !c.trim().is_empty()) {
                    match eval(c, vars) {
                        Ok(v) => go = v["v"] != "true",
                        Err(e) => note = Some(format!("the condition `{c}` cannot be worked out: {e}")),
                    }
                }
                if !go {
                    let n = i.hits.entry((path.clone(), line)).or_insert(0);
                    *n += 1;
                    if *n <= hit["skip"].as_u64().unwrap_or(0) {
                        go = true;
                    }
                }
                if let (false, Some(t)) = (go, hit["log"].as_str().filter(|c| !c.trim().is_empty())) {
                    let shown = eval(t, vars).map_or_else(|_| t.to_string(), |v| v["v"].as_str().unwrap_or("").trim_matches('"').to_string());
                    app.tell(json!({ "type": "debug", "id": id, "log": shown, "path": path, "line": line }));
                    go = true;
                }
                if go {
                    i.send("go");
                    continue;
                }
                if let Some(n) = note {
                    app.tell(json!({ "type": "debug", "id": id, "note": n }));
                }
            }
            i.frames = frames.clone();
            drop(i);
            app.tell(json!({ "type": "debug", "id": id, "stop": v["stop"], "msg": v["msg"], "thread": v["thread"], "frames": frames }));
        }
    }
}

pub fn order(app: &App, a: &Value) -> Res<Value> {
    let s = app.session(a)?;
    let g = s.debug.hold();
    let d = g.as_ref().ok_or("This program does not run in the debugger.")?;
    let mut i = d.inside.hold();
    match text(a, "do")? {
        "points" => {
            i.points = a["points"].as_array().cloned().unwrap_or_default();
            i.errors = a["errors"] == true;
            i.send_points();
        }
        "eval" => return eval(text(a, "code")?, &i.frames[a["frame"].as_u64().unwrap_or(0) as usize]["vars"]),
        "set" => {
            let v = eval(text(a, "value")?, &i.frames[0]["vars"])?;
            let v = v["v"].as_str().unwrap_or("").replace('\n', "\\n");
            let n = text(a, "name")?;
            i.send(&format!("set {n} {v}"));
        }
        "to" => {
            let f = i.files.iter().position(|f| a["path"] == f.as_str()).ok_or("This file is not part of the program.")?;
            let l = i.stop_line(f, a["line"].as_u64().unwrap_or(1)).ok_or("The program never stops there.")?;
            i.send(&format!("to {}", (f as u64) << 20 | l));
        }
        w @ ("go" | "into" | "over" | "out" | "pause") => i.send(w),
        w => return Err(format!("unknown order `{w}`")),
    }
    Ok(Value::Null)
}

// ---- working out `price * count` from what the program shows ----
fn val(v: impl Into<String>, k: Vec<Value>) -> Value {
    json!({ "n": "", "t": "", "v": v.into(), "k": k })
}
enum V {
    I(i64),
    F(f64),
    B(bool),
    S(String),
    Null,
    Other(Value),
}
fn read(v: &Value) -> V {
    let s = v["v"].as_str().unwrap_or("");
    if v["k"].as_array().is_some_and(|k| !k.is_empty()) {
        return V::Other(v.clone());
    }
    match s {
        "true" => V::B(true),
        "false" => V::B(false),
        "null" => V::Null,
        _ if s.starts_with('"') && s.ends_with('"') && s.len() > 1 => V::S(s[1..s.len() - 1].into()),
        _ if s.starts_with('\'') && s.ends_with('\'') && s.len() > 2 => V::S(s[1..s.len() - 1].into()),
        _ => s.parse::<i64>().map(V::I).or_else(|_| s.parse::<f64>().map(V::F)).unwrap_or_else(|_| V::Other(v.clone())),
    }
}
fn show(v: V) -> Value {
    match v {
        V::I(n) => val(n.to_string(), vec![]),
        V::F(n) => val(format!("{n:?}"), vec![]),
        V::B(b) => val(b.to_string(), vec![]),
        V::S(s) => val(format!("\"{s}\""), vec![]),
        V::Null => val("null", vec![]),
        V::Other(v) => v,
    }
}
fn plain(v: &V) -> String {
    match v {
        V::I(n) => n.to_string(),
        V::F(n) => format!("{n:?}"),
        V::B(b) => b.to_string(),
        V::S(s) => s.clone(),
        V::Null => "null".into(),
        V::Other(v) => v["v"].as_str().unwrap_or("").into(),
    }
}

pub fn eval(code: &str, vars: &Value) -> Res<Value> {
    let toks = lexer::lex(&format!("{{ {code} }}"), 1).map_err(|d| d.msg)?;
    let e = xoco::parser::parse_template(toks).map_err(|d| d.msg)?;
    let EK::Block(b) = &e.kind else { return Err("write a value".into()) };
    let [s] = &b.stmts[..] else { return Err("write one value".into()) };
    let xoco::ast::SK::Expr(e) = &s.kind else { return Err("write a value, not a statement".into()) };
    Ok(show(work(e, vars)?))
}
fn kid(v: &Value, name: &str) -> Option<V> {
    v["k"].as_array()?.iter().find(|k| k["n"] == name).map(read)
}
fn work(e: &Expr, vars: &Value) -> Res<V> {
    let sorry = || Err("the debugger can only look at variables, fields, items and simple sums".into());
    let go = |e: &Expr| work(e, vars);
    Ok(match &e.kind {
        EK::Int(n) => V::I(*n),
        EK::Float(n) => V::F(*n),
        EK::Bool(b) => V::B(*b),
        EK::Str(s) => V::S(s.clone()),
        EK::Char(c) => V::S(c.to_string()),
        EK::Null => V::Null,
        EK::Template(ps) => {
            let mut s = String::new();
            for p in ps {
                match p {
                    xoco::ast::TemplatePart::Lit(l) => s += l,
                    xoco::ast::TemplatePart::Code(e) => s += &plain(&go(e)?),
                }
            }
            V::S(s)
        }
        EK::This => vars.as_array().and_then(|v| v.iter().rfind(|x| x["n"] == "this")).map(read).ok_or("there is no `this` here")?,
        EK::Name(n) => match vars.as_array().and_then(|v| v.iter().rfind(|x| x["n"] == n.as_str())) {
            Some(v) => read(v),
            None => vars.as_array().and_then(|v| v.iter().find(|x| x["n"] == "this")).and_then(|t| kid(t, n)).ok_or(format!("there is no `{n}` here"))?,
        },
        EK::Unary(op, x) => match (op, go(x)?) {
            (UnOp::Neg, V::I(n)) => V::I(-n),
            (UnOp::Neg, V::F(n)) => V::F(-n),
            (UnOp::Not, V::B(b)) => V::B(!b),
            _ => return sorry(),
        },
        EK::Binary(op, a, b) => {
            let a = go(a)?;
            match (op, &a) {
                (BinOp::And, V::B(false)) => return Ok(V::B(false)),
                (BinOp::Or, V::B(true)) => return Ok(V::B(true)),
                _ => {}
            }
            let b = go(b)?;
            let f = |v: &V| match v { V::I(n) => Some(*n as f64), V::F(n) => Some(*n), _ => None };
            use BinOp::*;
            match (op, &a, &b) {
                (And | Or, _, V::B(b)) => V::B(*b),
                (Eq, a, b) => V::B(plain(a) == plain(b)),
                (Ne, a, b) => V::B(plain(a) != plain(b)),
                (Add, V::S(_), _) | (Add, _, V::S(_)) => V::S(plain(&a) + &plain(&b)),
                (Add, V::I(x), V::I(y)) => V::I(x.wrapping_add(*y)),
                (Sub, V::I(x), V::I(y)) => V::I(x.wrapping_sub(*y)),
                (Mul, V::I(x), V::I(y)) => V::I(x.wrapping_mul(*y)),
                (Div | Rem, V::I(_), V::I(0)) => return Err("cannot divide by zero".into()),
                (Div, V::I(x), V::I(y)) => V::I(x.wrapping_div(*y)),
                (Rem, V::I(x), V::I(y)) => V::I(x.wrapping_rem(*y)),
                (Lt | Gt | Le | Ge, V::S(x), V::S(y)) => V::B(match op { Lt => x < y, Gt => x > y, Le => x <= y, _ => x >= y }),
                _ => {
                    let (Some(x), Some(y)) = (f(&a), f(&b)) else { return sorry() };
                    match op {
                        Add => V::F(x + y),
                        Sub => V::F(x - y),
                        Mul => V::F(x * y),
                        Div => V::F(x / y),
                        Rem => V::F(x % y),
                        Lt => V::B(x < y),
                        Gt => V::B(x > y),
                        Le => V::B(x <= y),
                        Ge => V::B(x >= y),
                        _ => return sorry(),
                    }
                }
            }
        }
        EK::Field { obj, name, .. } => {
            let o = go(obj)?;
            match (&o, name.s.as_str()) {
                (V::S(s), "size") => V::I(s.chars().count() as i64),
                (V::Null, n) => return Err(format!("this is `null`, so it has no `{n}`")),
                (V::Other(v), "size") if v["v"].as_str().is_some_and(|s| s.starts_with(['[', '{'])) => V::I(size(v)),
                (V::Other(v), n) => kid(v, n).or_else(|| kid(v, &format!(".{n}"))).ok_or(format!("there is no `{n}` in it"))?,
                _ => return sorry(),
            }
        }
        EK::Index(o, i) => {
            let (o, i) = (go(o)?, go(i)?);
            match (&o, &i) {
                (V::S(s), V::I(n)) => V::S(s.chars().nth(*n as usize).ok_or("there is no such position")?.to_string()),
                (V::Other(v), i) => {
                    let q = match i { V::S(s) => format!("[\"{s}\"]"), i => format!("[{}]", plain(i)) };
                    kid(v, &q).unwrap_or(V::Null)
                }
                _ => return sorry(),
            }
        }
        EK::Call { callee, args, .. } => {
            let EK::Field { obj, name, .. } = &callee.kind else { return sorry() };
            let o = go(obj)?;
            let a = args.first().map(|a| go(&a.expr)).transpose()?;
            let kids = |v: &Value| v["k"].as_array().cloned().unwrap_or_default();
            match (&o, name.s.as_str(), &a) {
                (V::S(s), "isEmpty", _) => V::B(s.is_empty()),
                (V::S(s), "isNotEmpty", _) => V::B(!s.is_empty()),
                (V::S(s), "contains", Some(x)) => V::B(s.contains(&plain(x))),
                (V::S(s), "startsWith", Some(x)) => V::B(s.starts_with(&plain(x))),
                (V::S(s), "endsWith", Some(x)) => V::B(s.ends_with(&plain(x))),
                (V::S(s), "uppercase", _) => V::S(s.to_uppercase()),
                (V::S(s), "lowercase", _) => V::S(s.to_lowercase()),
                (V::S(s), "trim", _) => V::S(s.trim().into()),
                (V::I(n), "abs", _) => V::I(n.abs()),
                (V::I(n), "isEven", _) => V::B(n % 2 == 0),
                (V::I(n), "isOdd", _) => V::B(n % 2 != 0),
                (V::I(n), "toFloat", _) => V::F(*n as f64),
                (V::F(n), "toInt", _) => V::I(*n as i64),
                (V::F(n), "abs", _) => V::F(n.abs()),
                (V::F(n), "sqrt", _) => V::F(n.sqrt()),
                (_, "toString", _) => V::S(plain(&o)),
                (V::Other(v), "isEmpty", _) => V::B(size(v) == 0),
                (V::Other(v), "isNotEmpty", _) => V::B(size(v) > 0),
                (V::Other(v), "first", _) => kids(v).first().map_or(V::Null, read),
                (V::Other(v), "last", _) => kids(v).last().map_or(V::Null, read),
                (V::Other(v), "contains", Some(x)) => V::B(kids(v).iter().any(|k| plain(&read(k)) == plain(x))),
                (V::Other(v), "containsKey", Some(x)) => V::B(kids(v).iter().any(|k| k["n"].as_str().is_some_and(|n| n.trim_matches(['[', ']', '"', '\'']) == plain(x)))),
                (V::Other(v), "sum", _) => kids(v).iter().map(read).try_fold(V::I(0), |a, b| match (a, b) { (V::I(a), V::I(b)) => Some(V::I(a + b)), (V::I(a), V::F(b)) => Some(V::F(a as f64 + b)), (V::F(a), V::F(b)) => Some(V::F(a + b)), _ => None }).ok_or("only numbers can be added up")?,
                _ => return Err(format!("the debugger cannot call `{}`", name.s)),
            }
        }
        _ => return sorry(),
    })
}
fn size(v: &Value) -> i64 {
    let k = v["k"].as_array().map_or(&[][..], |k| k);
    match k.last() {
        Some(l) if l["n"] == "…" => k.len() as i64 - 1 + l["v"].as_str().and_then(|s| s.split(' ').next()?.parse::<i64>().ok()).unwrap_or(0),
        _ => k.len() as i64,
    }
}
